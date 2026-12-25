// Same-origin transport for the existing DIAMOND-to-Firebase bridge.
// The upstream Worker alone validates canonical identity and signs tokens.
const ORIGIN = "https://diamond-lounge.pages.dev";
const BRIDGE = "https://diamond-lounge-premium.jeffreygustave1.workers.dev/diamond-identity/firebase-token";
const HEADERS = {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const unavailable = code => reply({error:"DIAMOND Lounge sign-in is temporarily unavailable. Please try again.",code},503);
const reply = (value,status) => new Response(JSON.stringify(value),{status,headers:HEADERS});

async function limitedJson(source, maxBytes) {
  if (!source.body || Number(source.headers.get("content-length") || "0") > maxBytes) throw new Error("body limit");
  const reader = source.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, raw = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error("body limit");
      raw += decoder.decode(value,{stream:true});
    }
    return JSON.parse(raw + decoder.decode());
  } finally { await reader.cancel().catch(()=>{}); }
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return reply({error:"Method not allowed."},405);
  if (new URL(request.url).origin !== ORIGIN || request.headers.get("Origin") !== ORIGIN) {
    return reply({error:"Same-origin DIAMOND sign-in required."},403);
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) {
    return reply({error:"A DIAMOND access token is required."},400);
  }
  let body;
  try { body = await limitedJson(request,1024); } catch { return reply({error:"Invalid DIAMOND sign-in request."},400); }
  const token = body?.accessToken;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{24,256}$/.test(token)) {
    return reply({error:"A valid DIAMOND access token is required."},400);
  }
  let stage = "bridge_transport";
  try {
    if (!env?.DIAMOND_PREMIUM_BRIDGE || typeof env.DIAMOND_PREMIUM_BRIDGE.fetch !== "function") {
      return unavailable("bridge_binding_missing");
    }
    const result = await env.DIAMOND_PREMIUM_BRIDGE.fetch(new Request(BRIDGE,{
      method:"POST",
      headers:{"Origin":ORIGIN,"Content-Type":"application/json","Cache-Control":"no-store"},
      body:JSON.stringify({accessToken:token}),
      redirect:"manual"
    }));
    stage = "bridge_response";
    if (result.status === 401 || result.status === 403) return reply({error:"DIAMOND could not verify this account. Sign in again."},result.status);
    if (result.status === 400) return reply({error:"Invalid DIAMOND sign-in request."},400);
    if (result.status === 429) return reply({error:"Too many sign-in attempts. Please try again later."},429);
    if (!result.ok) return unavailable("bridge_http_"+result.status);
    const value = await limitedJson(result,16384);
    if (!value || typeof value.accountVerified !== "boolean") return unavailable("bridge_response_invalid");
    const diamondId = value.diamondId;
    if (typeof diamondId !== "string" || !/^[A-Za-z0-9._-]{3,32}$/.test(diamondId)) return reply({error:"DIAMOND Lounge could not confirm your account."},503);
    const data = {accountVerified:value.accountVerified,deviceVerified:value.deviceVerified===true,diamondId,name:String(value.name||diamondId).slice(0,120)};
    if (value.accountVerified === true) {
      if (typeof value.customToken !== "string" || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value.customToken) || value.customToken.length > 8192) {
        return reply({error:"DIAMOND Lounge could not complete your verified sign-in."},503);
      }
      data.customToken = value.customToken;
    } else if (value.customToken) {
      return reply({error:"DIAMOND verification changed. Please sign in again."},401);
    }
    return reply(data,200);
  } catch {
    return unavailable(stage);
  }
}
