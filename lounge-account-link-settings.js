/** Only pass the already-verified, current member's label from diamond-id-display.js. */
export function diamondMethodState(verifiedId) {
  const linked = typeof verifiedId === "string" && /^[a-z0-9._-]+@Diamond\.com$/i.test(verifiedId);
  return linked
    ? {linked:true,button:"DIAMOND ID linked",description:"This Lounge account is signed in with "+verifiedId+"."}
    : {linked:false,button:"Continue with DIAMOND",description:"Checking the secure DIAMOND connection. Your current account and messages remain unchanged."};
}

/** Presentation only: never infer a credential request from cached browser providers. */
export function loungeReauthPresentation(verifiedMethod){
 return ["google","password","original-google-required","original-provider-required"].includes(verifiedMethod)?verifiedMethod:"original-provider-required";
}
