import {isVerifiedOriginalGoogleOwner,LOUNGE_OWNER_UID} from "./diamond-link-owner.mjs";
/* Pinned server-side JWT verification; no key URL or claim is trusted from JWT. */
const decoder=new TextDecoder();
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const parse=s=>JSON.parse(decoder.decode(bytes(s)));
const failure=()=>{throw Error("invalid_identity_proof");};
export const CLOUD_URL="https://diamondcloud.pages.dev/identity";
export const CLOUD_ISSUER="https://diamondbot.pages.dev/api/auth"; // Verified live metadata; visible authority is Cloud.
const accountClaim="https://diamondbot.pages.dev/claims/diamond_account_verified";
const deviceClaim="https://diamondbot.pages.dev/claims/diamond_device_verified";
const diamondClaim="https://diamondbot.pages.dev/claims/diamond_id";
async function getJson(url,fetcher,options={}){
 const result=await fetcher(url,{redirect:"manual",cache:"no-store",...options});
 if(!result.ok)failure();return await result.json();
}
export async function verifyJwt(token,{keys,algorithms,iss,aud,nonce,now=Date.now(),maxAge=300}){
 if(typeof token!=="string"||token.length>16384||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))failure();
 const [h,p,s]=token.split(".");const header=parse(h),claims=parse(p);
 if(!header.kid||typeof header.kid!=="string"||header.crit||header.jku||header.jwk||header.x5u||!algorithms.includes(header.alg))failure();
 const candidates=keys.filter(k=>k.kid===header.kid&&(!k.alg||k.alg===header.alg)&&(!k.use||k.use==="sig"));
 if(candidates.length!==1)failure();
 const options={
  RS256:[{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},{name:"RSASSA-PKCS1-v1_5"},"RSA"],
  EdDSA:[{name:"Ed25519"},{name:"Ed25519"},"OKP"],
  ES256:[{name:"ECDSA",namedCurve:"P-256"},{name:"ECDSA",hash:"SHA-256"},"EC"],
  PS256:[{name:"RSA-PSS",hash:"SHA-256"},{name:"RSA-PSS",saltLength:32},"RSA"]
 }[header.alg];
 if(!options||candidates[0].kty!==options[2])failure();
 const key=await crypto.subtle.importKey("jwk",candidates[0],options[0],false,["verify"]);
 if(!await crypto.subtle.verify(options[1],key,bytes(s),new TextEncoder().encode(h+"."+p)))failure();
 const t=Math.floor(now/1000);
 // Single exact audience: no multi-party or ambiguous authorized-party assertions.
 if(claims.iss!==iss||claims.aud!==aud||(claims.azp!==undefined&&claims.azp!==aud)||typeof claims.sub!=="string"||!claims.sub||claims.sub.length>255||
 !Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||claims.iat>t+30||t-claims.iat>maxAge||claims.exp<=t||
 (claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>t))||
 (nonce!==undefined&&(typeof nonce!=="string"||claims.nonce!==nonce)))failure();
 return claims;
}
// Only return a coarse provider choice from the verified Firebase lookup.
// The founder must always prove the original Google account, not a password.
export function verifiedLoungeReauthMethod(claims,user){
 if(claims.sub===LOUNGE_OWNER_UID)return isVerifiedOriginalGoogleOwner(user,claims.sub)?"google":"original-google-required";
 const providers=new Set((Array.isArray(user.providerUserInfo)?user.providerUserInfo:[]).map(p=>p.providerId));
 if(providers.has("google.com"))return "google";
 if(user.email&&(providers.has("password")||claims.firebase?.sign_in_provider==="password"))return "password";
 return "original-provider-required";
}
export function firebaseOwnerVerifier({project,apiKey,fetcher=fetch,now=()=>Date.now()}){
 if(!project||!apiKey)throw Error("Firebase verifier unconfigured");
 return async (token,{requireRecent=true}={})=>{
  const jwks=await getJson("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",fetcher);
  const claims=await verifyJwt(token,{keys:jwks.keys,algorithms:["RS256"],iss:"https://securetoken.google.com/"+project,aud:project,now:now(),maxAge:3600});
  if(!Number.isSafeInteger(claims.auth_time)||claims.auth_time>Math.floor(now()/1000)||!claims.firebase?.sign_in_provider||claims.firebase.sign_in_provider==="anonymous")failure();
  const lookup=await getJson("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(apiKey),fetcher,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token})});
  const u=lookup.users?.length===1?lookup.users[0]:null;
  if(!u||u.localId!==claims.sub||u.disabled===true||!/^\d+$/.test(String(u.validSince))||Number(u.validSince)>claims.auth_time)failure();
  // An owner link must begin and be confirmed using the original Google login.
  if(requireRecent&&claims.sub===LOUNGE_OWNER_UID&&(claims.firebase.sign_in_provider!=="google.com"||!isVerifiedOriginalGoogleOwner(u,claims.sub)))failure();
  if(requireRecent&&now()-claims.auth_time*1000>300000)throw Error("fresh_firebase_reauthentication_required");
  return {uid:claims.sub,authTime:claims.auth_time*1000,anonymous:false,disabled:false,reauthMethod:verifiedLoungeReauthMethod(claims,u),requiresOriginalGoogle:claims.sub===LOUNGE_OWNER_UID&&(claims.firebase.sign_in_provider!=="google.com"||!isVerifiedOriginalGoogleOwner(u,claims.sub)),...(claims.identityProvider==="diamond"&&claims.diamondAccountVerified===true&&typeof claims.diamondSub==="string"?{diamondSub:claims.diamondSub}:{})};
 };
}
export function cloudCodeVerifier({fetcher=fetch,now=()=>Date.now()}={}){
 return async ({code,verifier,redirectUri,clientId,issuer,nonce})=>{
  if(issuer!==CLOUD_ISSUER||typeof nonce!=="string"||!nonce)throw Error("invalid_diamond_proof");
  // Never retry a code after issuer exchange has started: transport failures
  // are ambiguous and the code may already be consumed. Only a fresh Google
  // proof error raised before the challenge is consumed allows callback retry.
  let tokens;
  try{tokens=await getJson(CLOUD_URL+"/token",fetcher,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",code,code_verifier:verifier,redirect_uri:redirectUri,client_id:clientId})});}
  catch{throw Error("diamond_code_exchange_failed");}
  try{
   if(typeof tokens.access_token!=="string"||!tokens.access_token||!tokens.id_token)failure();
   const jwks=await getJson(CLOUD_URL+"/keys",fetcher);
   const claims=await verifyJwt(tokens.id_token,{keys:jwks.keys,algorithms:["EdDSA","RS256","ES256","PS256"],iss:issuer,aud:clientId,nonce,now:now()});
   const profile=await getJson(CLOUD_URL+"/userinfo",fetcher,{headers:{Authorization:"Bearer "+tokens.access_token}});
   if(profile.sub!==claims.sub||claims[accountClaim]!==true||profile[accountClaim]!==true)failure();
   const id=profile[diamondClaim]||profile.preferred_username;
   if(typeof id!=="string"||!/^[-A-Za-z0-9._]{3,32}$/.test(id)||(claims[diamondClaim]&&claims[diamondClaim]!==id))failure();
   return {...claims,accountVerified:true,diamondId:id,deviceVerified:claims[deviceClaim]===true&&profile[deviceClaim]===true};
  }catch{throw Error("invalid_diamond_proof");}
 };
}
