// Presentation only; never use a display label for sign-in or authorization.
export function verifiedDiamondIdLabel(claims, sdk=globalThis.DiamondIdentity) {
    const id=claims?.diamondId;
    if (claims?.identityProvider !== "diamond" || claims?.diamondAccountVerified !== true ||
        typeof id !== "string" || !/^[A-Za-z0-9._-]{3,32}$/.test(id)) return "";
    const expected=id+"@Diamond.com";
    if (typeof sdk?.formatId==="function") {
        try { if (sdk.formatId(id)===expected) return expected; } catch {}
    }
    return expected;
}
export async function readOwnDiamondIdLabel(user, auth) {
    if (!user?.uid || user.isAnonymous !== false || auth.currentUser !== user) return "";
    try {
        const result=await user.getIdTokenResult();
        return auth.currentUser===user ? verifiedDiamondIdLabel(result.claims) : "";
    } catch { return ""; }
}
export function renderDiamondIdLabel(element,label) {
    if (!element) return;
    element.textContent=label;
    element.hidden=!label;
}
