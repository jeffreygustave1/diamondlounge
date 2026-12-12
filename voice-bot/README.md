# Diamond Lounge real voice bot

This is a real authenticated browser participant. It uses the same Firebase authentication, Firestore presence, WebRTC signaling, and microphone path as a normal Diamond Lounge member. It does not create a visual placeholder or write a pretend roster-only member.

The same runner supports two modes:

- **Local:** a visible Chromium browser on your Windows PC.
- **Remote:** a headless Chromium browser on a Linux cloud VM.

Only one instance can hold the bot's Firestore lease at a time. The lease is renewed while the process is running and expires automatically if the machine or process stops. This prevents the local and remote copies from joining simultaneously.

## 1. Create the bot's member account

Create a separate account at https://diamond-lounge.pages.dev/create-account.html.

Use:
- Display name: **Diamond Lounge Bot**
- A dedicated email address
- A unique password

Do not use your personal Diamond Lounge owner account. A registered member account is required because anonymous Guest sessions have the site's 30-minute limit.

## 2. Windows local mode

Install Node.js 20 or newer, then open PowerShell in this folder:

```powershell
npm install
npx playwright install chromium
Copy-Item .env.example .env
```

Edit `.env` with the dedicated bot account email/password. Keep that file private; it is ignored by Git.

Start the local bot:

```powershell
npm run local
```

A Chromium window opens and signs in, selects the configured voice room, and joins. Leave the terminal and browser running while you want the bot online. When the PC sleeps, shuts down, or loses internet, the bot disconnects.

## 3. Remote 24/7 mode

The remote copy uses the same account and code. A Linux VM with at least 2 vCPU and 4 GB RAM is recommended for Chromium.

A $0 option worth trying is Oracle Cloud Infrastructure Always Free Ampere A1 in your account's home region. Oracle currently documents up to 2 OCPUs and 12 GB RAM as Always Free, subject to capacity and account eligibility. Availability is not guaranteed. Oracle may reclaim an Always Free compute instance if its published idle criteria are met. See:
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm

On an Ubuntu VM:

```bash
sudo apt-get update
sudo apt-get install -y nodejs npm
npm install
npx playwright install --with-deps chromium
cp .env.example .env
nano .env
```

Set `BOT_MODE=remote` and `BOT_HEADLESS=true`, then start:

```bash
npm run remote
```

For automatic restart after a VM reboot, use a systemd service. Keep the `.env` file readable only by the Linux account running the bot:

```bash
chmod 600 .env
```

A paid VM is not required by this code, but a free always-available VM is not guaranteed. Do not upgrade to a paid Oracle account or enable billing just to run this bot.

## 4. Switching between local and remote

Stop the active instance first (Ctrl+C locally, or stop its systemd service remotely). The process releases its Firestore lease on a clean shutdown. If a machine crashes, the lease expires after about one minute. The other mode can then start with the same bot account.

Do not run both modes concurrently with separate bot accounts.

## Audio

By default, Chromium sends a real silent microphone track, so the bot establishes a genuine WebRTC audio connection without transmitting a constant test tone. To make it speak, set `BOT_AUDIO_FILE` to a WAV recording; Chromium will loop that file as its microphone input. Use a WAV file compatible with Chromium's fake audio capture.

## Scope and safety

- Default server voice channels are selected by exact visible channel name; the default is `General Voice`.
- The bot does not send chat messages, DMs, friend requests, or screen shares.
- It does not bypass Firebase security rules or the guest timer.
- Credentials belong only in the ignored `.env` file or the remote host's protected environment.
- Keep the browser profile directory private; it contains the authenticated session.
