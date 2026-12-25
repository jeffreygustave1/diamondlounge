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
