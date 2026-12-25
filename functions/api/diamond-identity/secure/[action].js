// Same-origin server binding only. No token is sent to an arbitrary public URL.
const ORIGIN="https://diamond-lounge.pages.dev";
const ALLOWED=new Set(["readiness","status","link-start","link-complete","link-check-start","link-check-complete","link-confirm","login-start","login-complete"]);
const reply=(error,status)=>new Response(JSON.stringify({enabled:false,error}),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function onRequest({request,env,params}){
 if(request.method!=="POST"||new URL(request.url).origin!==ORIGIN||request.headers.get("Origin")!==ORIGIN)return reply("invalid_request",403);
 if(!ALLOWED.has(params.action)||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))return reply("invalid_request",400);
 if(!env?.DIAMOND_PREMIUM_BRIDGE?.fetch||!env.DIAMOND_SECURE_LINK_BRIDGE_SECRET)return reply("secure_identity_unavailable",503);
 const reader=request.body?.getReader();if(!reader)return reply("invalid_request",400);
 let chunks=[],size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)return reply("invalid_request",400);chunks.push(value);}
 const body=new Uint8Array(size);let offset=0;for(const part of chunks){body.set(part,offset);offset+=part.byteLength;}
 const secret=env.DIAMOND_SECURE_LINK_BRIDGE_SECRET;
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const h=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(ip));
 const rate=Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,"0")).join("");
 const headers=new Headers({"Origin":ORIGIN,"Content-Type":"application/json","X-Diamond-Link-Ingress":secret,"X-Diamond-Link-Rate-Key":rate});
 const authorization=request.headers.get("Authorization");if(authorization)headers.set("Authorization",authorization);
 const cookie=request.headers.get("Cookie")?.split(";").map(x=>x.trim()).find(x=>/^__Host-diamond-login=[a-f0-9]{64}$/.test(x));if(cookie)headers.set("Cookie",cookie);
 const upstream=await env.DIAMOND_PREMIUM_BRIDGE.fetch(new Request("https://diamond-lounge-premium.jeffreygustave1.workers.dev/diamond-identity/secure/"+params.action,{method:"POST",headers,body,redirect:"manual"}));
 const out=new Headers({"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
 const set=upstream.headers.get("Set-Cookie");if(set&&/^__Host-diamond-login=(?:[a-f0-9]{64})?; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=(?:300|0)$/.test(set))out.set("Set-Cookie",set);
 return new Response(upstream.body,{status:upstream.status,headers:out});
 }catch{return reply("secure_identity_unavailable",503);}finally{await reader.cancel().catch(()=>{});}
}
