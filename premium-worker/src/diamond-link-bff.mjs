import {LOUNGE_OWNER_UID} from "./diamond-link-owner.mjs";
import {createLinkService} from "./diamond-link.mjs";
import {createFirestoreLinkStore} from "./diamond-link-firestore.mjs";
import {firebaseOwnerVerifier,cloudCodeVerifier,CLOUD_URL,CLOUD_ISSUER} from "./diamond-link-verifiers.mjs";
const site="https://diamond-lounge.pages.dev";
const REVIEWED_CLIENT_ID="d11ad08b6574ac9636e6fbe66fad5ba7abe349db68ff3399b7464fcefa1f92bf";
const linkRedirect=site+"/account-linking.html?diamond_link_callback=1";
const loginRedirect=site+"/login.html?diamond_secure_callback=1";
const cookieName="__Host-diamond-login";
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const response=(data,status=200,cookie)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...(cookie?{"Set-Cookie":cookie}:{})}});
const cookie=value=>cookieName+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+(value?300:0);
const getBinding=req=>req.headers.get("Cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(cookieName+"="))?.slice(cookieName.length+1);
export function secureLinkHandler({store,verifyFirebase,exchangeAndVerify,verifyExistingUid,clientId,mint,linkEnabled=true,checkEnabled=false,loginDefault=true,directLinkEnabled=false,bindOwnerOnly=false,now=()=>Date.now()}){
 const svc=createLinkService({store,verifyFirebase,exchangeAndVerify,verifyExistingUid,clientId,issuer:CLOUD_ISSUER,authorizationUrl:CLOUD_URL+"/authorize",redirectUri:linkRedirect,loginRedirectUri:loginRedirect,now});
 return async (req,action)=>{
  if(req.method!=="POST"||req.headers.get("Origin")!==site||!/^application\/json(?:;|$)/i.test(req.headers.get("Content-Type")||""))return response({error:"invalid_request"},403);
  let body;const reader=req.body?.getReader();
  try{if(!reader)throw Error("body");let length=0,raw="";const dec=new TextDecoder();
   for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>8192)throw Error("limit");raw+=dec.decode(value,{stream:true});}
   body=JSON.parse(raw+dec.decode());
  }catch{return response({error:"invalid_request"},400);}finally{await reader?.cancel().catch(()=>{});}
  const firebaseToken=(req.headers.get("Authorization")||"").match(/^Bearer ([-\w.]+)$/)?.[1];
  try{
   switch(action){
    case "readiness":{
      let canLink=linkEnabled;
      if(canLink&&bindOwnerOnly){
       canLink=false;
       if(firebaseToken)try{canLink=(await verifyFirebase(firebaseToken,{requireRecent:false})).uid===LOUNGE_OWNER_UID;}catch{}
      }
      return response({enabled:true,linkEnabled:canLink,checkEnabled,loginDefault});
    }
    case "status":{
      if(!linkEnabled&&!checkEnabled)return response({enabled:true,linkEnabled:false},503);
      const owner=await verifyFirebase(firebaseToken,{requireRecent:false});
      const id=await store.linkedIdForUid(owner.uid);
      return response({enabled:true,linked:!!id,diamondId:id,needsReauth:owner.requiresOriginalGoogle===true||!Number.isFinite(owner.authTime)||now()-owner.authTime>300000,reauthMethod:owner.reauthMethod||"original-provider-required"});
    }
    case "link-check-start":return checkEnabled?response(await svc.startCheck(firebaseToken)):response({error:"secure_identity_unavailable"},503);
    case "link-check-complete":return checkEnabled?response(await svc.completeCheck({firebaseToken,state:body.state,code:body.code})):response({error:"secure_identity_unavailable"},503);
    case "link-confirm":return linkEnabled?response(await svc.confirm({firebaseToken,approval:body.approval,allowedUid:bindOwnerOnly?LOUNGE_OWNER_UID:undefined})):response({error:"secure_identity_unavailable"},503);
    case "link-start":return linkEnabled&&directLinkEnabled&&!bindOwnerOnly?response(await svc.start(firebaseToken)):response({error:"secure_identity_unavailable"},503);
    case "link-complete":return linkEnabled&&directLinkEnabled&&!bindOwnerOnly?response(await svc.complete({firebaseToken,state:body.state,code:body.code})):response({error:"secure_identity_unavailable"},503);
    case "login-start":{if(!loginDefault)return response({error:"secure_identity_unavailable"},503);const binding=random();return response(await svc.startLogin(binding),200,cookie(binding));}
    case "login-complete":{
      if(!loginDefault)return response({error:"secure_identity_unavailable"},503);
      const {uid,id}=await svc.completeLogin({binding:getBinding(req),state:body.state,code:body.code});
      // Mint only after atomic subject reservation. Preserve existing Firebase UID.
      return response({customToken:await mint(uid,id),diamondId:id.diamondId,accountVerified:true,deviceVerified:id.deviceVerified===true},200,cookie(""));
    }
    default:return response({error:"unknown_operation"},404);
   }
  }catch(e){const c=e.code||e.message;const known=["fresh_firebase_reauthentication_required","invalid_or_replayed_challenge","link_challenge_expired","link_confirmation_not_available","diamond_account_already_has_lounge_identity","diamond_link_collision","invalid_identity_proof","invalid_callback","diamond_code_exchange_failed","invalid_diamond_proof","invalid_browser_binding"];return response({error:known.includes(c)?c:"secure_identity_unavailable"},known.includes(c)?(c==="link_confirmation_not_available"?403:c.includes("collision")||c.includes("already_has")?409:401):503);}
 };
}
export function productionSecureHandler(env,{dbToken,verifyExistingUid,mint}){
 if(env.DIAMOND_SECURE_LINK_READY!=="1"||env.DIAMOND_SECURE_LINK_CLIENT_ID!==REVIEWED_CLIENT_ID||!env.FIREBASE_PROJECT_ID||!env.FIREBASE_API_KEY||!env.DIAMOND_SECURE_LINK_BRIDGE_SECRET||typeof env.DIAMOND_SECURE_LINK_RATE_LIMITER?.limit!=="function")return async()=>response({enabled:false,error:"secure_identity_unavailable"},503);
 const bindOwnerOnly=env.DIAMOND_SECURE_LINK_BIND_OWNER_ONLY!=="0";
 const bindReady=env.DIAMOND_SECURE_LINK_CHECK_READY==="1"&&env.DIAMOND_SECURE_LINK_BIND_READY==="1"&&env.DIAMOND_SECURE_LINK_REGISTRY_REQUIRED==="1"&&env.DIAMOND_SECURE_LINK_RESERVE_LEGACY==="1"&&env.DIAMOND_SECURE_LOGIN_DEFAULT==="1"&&Number.isFinite(Date.parse(env.DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE))&&Date.now()-Date.parse(env.DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE)>=3600000;
 const handler=secureLinkHandler({
  store:createFirestoreLinkStore({project:env.FIREBASE_PROJECT_ID,token:dbToken}),
  verifyFirebase:firebaseOwnerVerifier({project:env.FIREBASE_PROJECT_ID,apiKey:env.FIREBASE_API_KEY}),
  exchangeAndVerify:cloudCodeVerifier(),verifyExistingUid,mint,clientId:env.DIAMOND_SECURE_LINK_CLIENT_ID,
  loginDefault:env.DIAMOND_SECURE_LOGIN_DEFAULT==="1",
  checkEnabled:env.DIAMOND_SECURE_LINK_CHECK_READY==="1"&&env.DIAMOND_SECURE_LINK_RESERVE_LEGACY==="1"&&Number.isFinite(Date.parse(env.DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE))&&Date.now()-Date.parse(env.DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE)>=3600000,
  // Require the compatible legacy bridge to have operated with reservation for
  // a full hour before links can leave the deterministic UID namespace.
  linkEnabled:bindReady,bindOwnerOnly
 });
 return async(req,action)=>{
  const supplied=req.headers.get("X-Diamond-Link-Ingress")||"",secret=env.DIAMOND_SECURE_LINK_BRIDGE_SECRET;
  let mismatch=supplied.length^secret.length;for(let i=0;i<secret.length;i++)mismatch|=(supplied.charCodeAt(i)||0)^secret.charCodeAt(i);
  if(mismatch)return response({error:"invalid_request"},403);
  if(action!=="readiness"||(bindReady&&bindOwnerOnly&&req.headers.get("Authorization"))){
   const key=req.headers.get("X-Diamond-Link-Rate-Key")||"";
   if(!/^[0-9a-f]{64}$/.test(key))return response({error:"invalid_request"},403);
   const decision=await env.DIAMOND_SECURE_LINK_RATE_LIMITER.limit({key});
   if(!decision.success)return response({error:"try_again_later"},429);
  }
  return handler(req,action);
 };
}
