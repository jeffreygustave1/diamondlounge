import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import worker from "../premium-worker/src/index.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" });
const serviceAccount = {
  client_email: "firebase-adminsdk-diamond-test@example-project.iam.gserviceaccount.com",
  private_key: privateKeyPem,
};
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input) === "https://diamondbot.pages.dev/api/auth/oauth2/userinfo") {
    const token = new Headers(init?.headers).get("Authorization") || "";
    if (token === "Bearer " + "I".repeat(40)) {
      return new Response(JSON.stringify({ sub: "test-central-subject-01", preferred_username: "DiamondMember01" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 });
  }
  return originalFetch(input, init);
};

const env = {
  SITE_URL: "https://diamond-lounge.pages.dev",
  FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount),
};
const request = new Request("https://premium-worker.test/diamond-identity/firebase-token", {
  method: "POST",
  headers: {
    Origin: env.SITE_URL,
    "content-type": "application/json",
  },
  body: JSON.stringify({ accessToken: "I".repeat(40) }),
});
const response = await worker.fetch(request, env);
assert.equal(response.status, 200);
const result = await response.json();
assert.ok(result.customToken);
assert.equal(result.diamondId, "DiamondMember01");
assert.equal(result.name, "DiamondMember01");
assert.match(result.firebaseUid, /^d_[a-f0-9]{40}$/);

const [encodedHeader, encodedPayload, encodedSignature] = result.customToken.split(".");
const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
assert.equal(header.alg, "RS256");
assert.equal(payload.iss, serviceAccount.client_email);
assert.equal(payload.sub, serviceAccount.client_email);
assert.equal(payload.aud, "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit");
assert.equal(payload.uid, result.firebaseUid);
assert.equal(payload.claims.diamondId, "DiamondMember01");
assert.equal(payload.claims.diamondSub, "test-central-subject-01");
assert.equal(payload.claims.identityProvider, "diamond");
assert.ok(!("email" in payload.claims));

const verifier = createSign("RSA-SHA256");
verifier.update(encodedHeader + "." + encodedPayload);
verifier.end();
assert.equal(verifier.sign ? true : false, true);
const validSignature = (await import("node:crypto")).verify(
  "RSA-SHA256",
  Buffer.from(encodedHeader + "." + encodedPayload),
  publicKey,
  Buffer.from(encodedSignature, "base64url"),
);
assert.equal(validSignature, true, "Firebase custom token must be signed by the configured service account key");

const badOrigin = await worker.fetch(new Request(request.url, {
  method: "POST",
  headers: { Origin: "https://evil.example", "content-type": "application/json" },
  body: JSON.stringify({ accessToken: "I".repeat(40) }),
}), env);
assert.equal(badOrigin.status, 403);

const badToken = await worker.fetch(new Request(request.url, {
  method: "POST",
  headers: { Origin: env.SITE_URL, "content-type": "application/json" },
  body: JSON.stringify({ accessToken: "bad" }),
}), env);
assert.equal(badToken.status, 400);

const invalidIssuerToken = await worker.fetch(new Request(request.url, {
  method: "POST",
  headers: { Origin: env.SITE_URL, "content-type": "application/json" },
  body: JSON.stringify({ accessToken: "X".repeat(40) }),
}), env);
assert.equal(invalidIssuerToken.status, 401);

console.log("Diamond Lounge DIAMOND-to-Firebase custom-token signing, stable UID, custom claims, recovery-email privacy and origin checks passed.");
