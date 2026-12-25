/*
 * Server-side account-link transaction service. Not wired to production: both
 * OAuth client callbacks and the identity registry must be activated together.
 * All verifier results are authenticated server-to-server, never client claims.
 */
const enc=new TextEncoder();
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(text))),b=>b.toString(16).padStart(2,"0")).join("");
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const challengeOf=async text=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(text))))).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
const die=(code)=>{throw Object.assign(new Error(code),{code});};
export const diamondSubjectHash=hash;
export const legacyDiamondUid=async sub=>"d_"+(await hash("diamond-id:"+sub)).slice(0,40);
function validSubject(s){return typeof s==="string"&&s.length>0&&s.length<=255;}
export function createLinkService({store,verifyFirebase,exchangeAndVerify,verifyExistingUid,clientId,issuer,authorizationUrl,redirectUri,loginRedirectUri=redirectUri,now=()=>Date.now()}) {
  if(!store||!verifyFirebase||!exchangeAndVerify||!verifyExistingUid||!clientId||!issuer||!authorizationUrl||!redirectUri) throw new Error("Link service configuration incomplete");
  async function owner(token){
    const f=await verifyFirebase(token);
    if(!f?.uid||f.anonymous||f.disabled||!Number.isFinite(f.authTime)||f.authTime>now()+5000||now()-f.authTime>300000)die("fresh_firebase_reauthentication_required");
    return f;
  }
  async function start(firebaseToken){
    const proof=await owner(firebaseToken),uid=proof.uid;
    const state=random(),nonce=random(),verifier=random();
    const record={uid:"owner:"+uid,nonce,verifier,expiresAt:now()+300000};
    await store.createChallenge(await hash(state),record);
    const url=new URL(authorizationUrl);
    url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:"code",scope:"openid profile",state,nonce,code_challenge:await challengeOf(verifier),code_challenge_method:"S256",prompt:"login"}).toString();
    return {authorizationUrl:url.toString()};
  }
  async function complete({firebaseToken,state,code}){
    const proof=await owner(firebaseToken),uid=proof.uid;
    if(!/^[0-9a-f]{64}$/.test(state||"")||typeof code!=="string"||!code||code.length>4096)die("invalid_callback");
    // Unique, atomic delete/consume; the adapter must check both uid and expiry
    // before consumption, preventing another account from burning the challenge.
    const record=await store.consumeChallenge(await hash(state),"owner:"+uid,now());
    if(!record||record.uid!=="owner:"+uid||record.expiresAt<=now())die("invalid_or_replayed_challenge");
    const id=await exchangeAndVerify({code,verifier:record.verifier,redirectUri,clientId,issuer,nonce:record.nonce});
    if(!validSubject(id?.sub)||id.iss!==issuer||id.aud!==clientId||id.nonce!==record.nonce||id.accountVerified!==true||!Number.isFinite(id.exp)||id.exp*1000<=now())die("invalid_diamond_proof");
    if(proof.diamondSub&&proof.diamondSub!==id.sub)die("diamond_account_already_has_lounge_identity");
    const legacyUid=await legacyDiamondUid(id.sub);
    // Independent legacy UID cannot be merged, even if its email/name matches.
    if(legacyUid!==uid&&await verifyExistingUid(legacyUid))die("diamond_account_already_has_lounge_identity");
    await store.bindExclusive({subjectHash:await hash(id.sub),uid,diamondId:id.diamondId});
    return {linked:true};
  }
  async function resolveAuthenticatedDiamond(id){
    // Only use after real server-side signed token+nonce validation of normal sign-in.
    if(!validSubject(id?.sub)||id.iss!==issuer||id.aud!==clientId||id.accountVerified!==true||!Number.isFinite(id.exp)||id.exp*1000<=now())die("invalid_diamond_proof");
    return store.resolveOrReserve({subjectHash:await hash(id.sub),legacyUid:await legacyDiamondUid(id.sub),diamondId:id.diamondId});
  }
  async function startLogin(binding){
    if(!/^[0-9a-f]{64}$/.test(binding||""))die("invalid_browser_binding");
    const state=random(),nonce=random(),verifier=random();
    await store.createChallenge(await hash(state),{uid:"browser:"+binding,nonce,verifier,expiresAt:now()+300000});
    const url=new URL(authorizationUrl);
    url.search=new URLSearchParams({client_id:clientId,redirect_uri:loginRedirectUri,response_type:"code",scope:"openid profile",state,nonce,code_challenge:await challengeOf(verifier),code_challenge_method:"S256"}).toString();
    return {authorizationUrl:url.toString()};
  }
  async function completeLogin({binding,state,code}){
    if(!/^[0-9a-f]{64}$/.test(binding||"")||!/^[0-9a-f]{64}$/.test(state||"")||typeof code!=="string"||!code||code.length>4096)die("invalid_callback");
    const record=await store.consumeChallenge(await hash(state),"browser:"+binding,now());
    if(!record||record.uid!=="browser:"+binding||record.expiresAt<=now())die("invalid_or_replayed_challenge");
    const id=await exchangeAndVerify({code,verifier:record.verifier,redirectUri:loginRedirectUri,clientId,issuer,nonce:record.nonce});
    if(id.nonce!==record.nonce)die("invalid_diamond_proof");
    return {uid:await resolveAuthenticatedDiamond(id),id};
  }
  return {start,complete,startLogin,completeLogin,resolveAuthenticatedDiamond};
}
