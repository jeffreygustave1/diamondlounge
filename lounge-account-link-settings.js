/** Only pass the already-verified, current member's label from diamond-id-display.js. */
export function diamondMethodState(verifiedId) {
  const linked = typeof verifiedId === "string" && /^[a-z0-9._-]+@Diamond\.com$/i.test(verifiedId);
  return linked
    ? {linked:true,button:"DIAMOND ID linked",description:"This Lounge account is signed in with "+verifiedId+"."}
    : {linked:false,button:"Link DIAMOND ID",description:"Connecting an existing Lounge account to DIAMOND ID is not enabled yet. Your current account and messages remain unchanged."};
}
