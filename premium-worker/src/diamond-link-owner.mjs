import {diamondSubjectHash} from "./diamond-link.mjs";
// Founder role is preserved only on the exact pre-existing Google-owned UID.
// Keep this decision server-side; neither display names nor DIAMOND email aliases grant it.
export const LOUNGE_OWNER_UID="NlOxj6tdInP9SMKcYIUtz1MeZ2z2";
const OWNER_EMAIL="jeffreygustave1@gmail.com";
export function isVerifiedOriginalGoogleOwner(owner,uid){
 return uid===LOUNGE_OWNER_UID&&owner?.localId===uid&&owner.disabled!==true&&owner.email===OWNER_EMAIL&&owner.emailVerified===true&&owner.providerUserInfo?.some(p=>p.providerId==="google.com"&&(!p.email||p.email===OWNER_EMAIL))===true;
}
export async function verifiedOwnerLinkClaim({uid,subjectHash,lookupOwner,inspectBinding}){
 if(uid!==LOUNGE_OWNER_UID)return {};
 if(!/^[0-9a-f]{64}$/.test(subjectHash)||typeof lookupOwner!=="function"||typeof inspectBinding!=="function")throw Error("owner link proof unavailable");
 const [owner,link]=await Promise.all([lookupOwner(uid),inspectBinding({uid,subjectHash})]);
 if(!isVerifiedOriginalGoogleOwner(owner,uid)||link?.linked!==true)throw Error("owner link proof unavailable");
 return {diamondLoungeOwnerLink:subjectHash};
}
export async function mintLinkedDiamondToken(env,uid,id,ownerClaims={}){
 const founderClaim=ownerClaims.diamondLoungeOwnerLink;
 if(founderClaim!==undefined&&(uid!==LOUNGE_OWNER_UID||founderClaim!==await diamondSubjectHash(id.sub)))throw Error("invalid owner claim");
 const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON),now=Math.floor(Date.now()/1000);
 const enc=value=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
 const unsigned=enc({alg:"RS256",typ:"JWT"})+"."+enc({iss:sa.client_email,sub:sa.client_email,aud:"https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",iat:now,exp:now+3600,uid,claims:{diamondId:id.diamondId,diamondSub:id.sub,identityProvider:"diamond",diamondAccountVerified:true,diamondDeviceVerified:id.deviceVerified===true,...(founderClaim?{diamondLoungeOwnerLink:founderClaim}:{})}});
 const der=Uint8Array.from(atob(sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"")),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey("pkcs8",der,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned));
 return unsigned+"."+btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
}
