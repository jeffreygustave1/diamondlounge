import "dotenv/config";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const mode = (process.env.BOT_MODE || "local").toLowerCase();
const remote = mode === "remote";
const siteUrl = (process.env.BOT_SITE_URL || "https://diamond-lounge.pages.dev").replace(/\/$/, "");
const roomName = process.env.BOT_ROOM_NAME || "General Voice";
const displayName = (process.env.BOT_DISPLAY_NAME || "Diamond Lounge Bot").slice(0, 80);
const email = process.env.BOT_EMAIL || "";
const password = process.env.BOT_PASSWORD || "";
const headless = process.env.BOT_HEADLESS
  ? process.env.BOT_HEADLESS.toLowerCase() === "true"
  : remote;
const heartbeatMs = Math.max(5000, Number(process.env.BOT_HEARTBEAT_MS) || 15000);
const leaseMs = Math.max(30000, Number(process.env.BOT_LEASE_MS) || 60000);
const dataDir = path.resolve(process.env.BOT_DATA_DIR || "./data/browser-profile");
const instanceFile = path.resolve(process.env.BOT_INSTANCE_FILE || "./data/instance-id");
const roomId = roomName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

if (!["local", "remote"].includes(mode)) {
  throw new Error("BOT_MODE must be 'local' or 'remote'.");
}
if (!email || !password) {
  throw new Error("Set BOT_EMAIL and BOT_PASSWORD in voice-bot/.env. Use a dedicated bot member account, not your personal account.");
}
if (!roomId) throw new Error("BOT_ROOM_NAME must identify a voice channel.");

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(path.dirname(instanceFile), { recursive: true });
let instanceId = fs.existsSync(instanceFile)
  ? fs.readFileSync(instanceFile, "utf8").trim()
  : "";
if (!instanceId) {
  instanceId = crypto.randomUUID();
  fs.writeFileSync(instanceFile, instanceId, { mode: 0o600 });
}

const audioArgs = [];
if (process.env.BOT_AUDIO_FILE) {
  const audioFile = path.resolve(process.env.BOT_AUDIO_FILE);
  if (!fs.existsSync(audioFile)) throw new Error("BOT_AUDIO_FILE does not exist: " + audioFile);
  audioArgs.push("--use-file-for-fake-audio-capture=" + audioFile);
} else {
  const silenceFile = path.resolve(dataDir, "bot-silence.wav");
  if (!fs.existsSync(silenceFile)) writeSilentWav(silenceFile);
  audioArgs.push("--use-file-for-fake-audio-capture=" + silenceFile);
}

let browserContext;
let page;
let heartbeat;
let stopping = false;
let leaseClaimed = false;
let participantRef = null;

function writeSilentWav(file) {
  const sampleRate = 48000;
  const samples = sampleRate * 2;
  const dataSize = samples * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataSize, 40);
  fs.writeFileSync(file, wav);
}

async function loginIfNeeded() {
  await page.goto(siteUrl + "/login.html?redirect=dashboard.html", { waitUntil: "domcontentloaded" });
  const emailField = page.locator("#loginEmail");
  if (await emailField.isVisible().catch(() => false)) {
    await emailField.fill(email);
    await page.locator("#loginPassword").fill(password);
    await page.locator("#loginButton").click();
    await page.waitForURL(url => url.pathname.endsWith("/dashboard.html") || url.pathname === "/dashboard.html", { timeout: 60000 });
  }
  await page.goto(siteUrl + "/dashboard.html", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".voice-channel[data-voice-name]", { timeout: 60000 });
}

async function claimGlobalLease() {
  const result = await page.evaluate(async ({ roomId, instanceId, displayName, leaseMs, expectedEmail }) => {
    const [{ auth, db }, fs] = await Promise.all([
      import("/firebase.js"),
      import("https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js")
    ]);
    await auth.authStateReady();
    const current = auth.currentUser;
    if (!current || current.isAnonymous) {
      throw new Error("The bot must use its own registered member account, not a Guest session.");
    }
    const ref = fs.doc(db, "voiceRooms", roomId, "participants", current.uid);
    await fs.runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const existing = snap.exists() ? snap.data() : {};
      const now = Date.now();
      if (existing.botLeaseId && existing.botLeaseId !== instanceId &&
          Number(existing.botLeaseExpiresAt || 0) > now) {
        throw new Error("Another local/remote Diamond Lounge bot instance already holds the voice lease.");
      }
      tx.set(ref, {
        uid: current.uid,
        name: displayName,
        sessionId: "bot-reservation-" + instanceId,
        heartbeatAt: now,
        botLeaseId: instanceId,
        botLeaseExpiresAt: now + leaseMs
      }, { merge: true });
    });
    return { uid: current.uid, path: ref.path };
  }, { roomId, instanceId, displayName, leaseMs, expectedEmail: email });
  participantRef = result.path;
  leaseClaimed = true;
  console.log("Global bot lease claimed for", result.uid, "in", roomId);
}

async function renewLease() {
  if (!page || page.isClosed() || !leaseClaimed) return;
  await page.evaluate(async ({ roomId, instanceId, leaseMs }) => {
    const [{ auth, db }, fs] = await Promise.all([
      import("/firebase.js"),
      import("https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js")
    ]);
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("Bot authentication was lost.");
    const ref = fs.doc(db, "voiceRooms", roomId, "participants", uid);
    const snap = await fs.getDoc(ref);
    const data = snap.exists() ? snap.data() : {};
    if (data.botLeaseId !== instanceId) throw new Error("Bot lease was taken by another instance.");
    await fs.updateDoc(ref, {
      botLeaseExpiresAt: Date.now() + leaseMs,
      botLeaseHeartbeatAt: Date.now()
    });
  }, { roomId, instanceId, leaseMs });
}

async function joinRoom() {
  const channel = page.locator(".voice-channel[data-voice-name]").filter({ hasText: roomName }).first();
  if (!(await channel.count())) {
    throw new Error('Voice channel "' + roomName + '" was not found in the default VIP-LOUNGE channel list.');
  }
  const exactChannel = page.locator('.voice-channel[data-voice-name="' + roomName.replace(/"/g, '\\"') + '"]').first();
  await exactChannel.click();
  await page.waitForFunction(() => {
    const status = document.getElementById("voiceStatus")?.textContent || "";
    const leave = document.getElementById("leaveVoiceButton");
    return Boolean(leave && !leave.hidden) || /connected/i.test(status);
  }, null, { timeout: 90000 });
  console.log("Voice join requested for", roomName);
}

async function cleanup() {
  if (stopping) return;
  stopping = true;
  if (heartbeat) clearInterval(heartbeat);
  if (page && !page.isClosed()) {
    try {
      await page.evaluate(async ({ roomId, instanceId }) => {
        try { await window.diamondLeaveVoice?.(); } catch (_) {}
        try {
          const [{ auth, db }, fs] = await Promise.all([
            import("/firebase.js"),
            import("https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js")
          ]);
          const uid = auth.currentUser?.uid;
          if (!uid) return;
          const ref = fs.doc(db, "voiceRooms", roomId, "participants", uid);
          const snap = await fs.getDoc(ref);
          if (snap.exists() && snap.data().botLeaseId === instanceId) {
            await fs.updateDoc(ref, { botLeaseExpiresAt: 0, botLeaseHeartbeatAt: Date.now() });
          }
        } catch (error) {
          console.warn("Could not release bot lease cleanly:", error.message);
        }
      }, { roomId, instanceId });
    } catch (_) {}
  }
  try { await browserContext?.close(); } catch (_) {}
  console.log("Diamond Lounge voice bot stopped.");
}

process.on("SIGINT", () => void cleanup().finally(() => process.exit(0)));
process.on("SIGTERM", () => void cleanup().finally(() => process.exit(0)));

console.log("Starting Diamond Lounge voice bot:", { mode, roomName, headless, siteUrl });
browserContext = await chromium.launchPersistentContext(dataDir, {
  headless,
  viewport: { width: 1440, height: 960 },
  args: [
    "--no-sandbox",
    "--autoplay-policy=no-user-gesture-required",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    ...audioArgs
  ]
});
page = browserContext.pages()[0] || await browserContext.newPage();
await browserContext.grantPermissions(["microphone"], { origin: siteUrl });

try {
  await loginIfNeeded();
  await claimGlobalLease();
  await joinRoom();
  heartbeat = setInterval(() => {
    renewLease().catch(error => {
      console.error("Bot lease renewal failed:", error.message);
      void cleanup().finally(() => process.exit(1));
    });
  }, heartbeatMs);
  console.log("Diamond Lounge bot is online. Keep this process running.");
  await new Promise(resolve => browserContext.on("close", resolve));
} catch (error) {
  console.error("Bot startup failed:", error.message);
  await cleanup();
  process.exitCode = 1;
}
