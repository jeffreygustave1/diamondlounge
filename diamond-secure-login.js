const endpoint="/api/diamond-identity/secure/";
const button=document.getElementById("diamondIdButton"),status=document.getElementById("diamondIdStatus");
async function request(action,body={}) {
 const r=await fetch(endpoint+action,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const v=await r.json();if(!r.ok)throw Error(v.error||"DIAMOND could not complete sign-in.");return v;
}
const secureUrl=value=>{const url=new URL(value);if(url.origin!=="https://diamondcloud.pages.dev"||url.pathname!=="/identity/authorize")throw Error("Invalid DIAMOND sign-in destination.");return url.href;};
function legacy(callback){
 const script=document.createElement("script");script.src="https://diamondcloud.pages.dev/diamond-identity.js?v=cloud-2";
 Object.assign(script.dataset,{clientId:"2zX1FarFbtg1dn5mgru4acm0cFGOSXvn",buttonId:"diamondIdButton",statusId:"diamondIdStatus",redirectUri:"https://diamond-lounge.pages.dev/login.html?diamond_auth_callback=1",firebaseBridgeUrl:"/api/diamond-identity/firebase-token"});
 script.addEventListener("load",()=>{if(!callback)button.disabled=false;});script.addEventListener("error",()=>{status.textContent="DIAMOND sign-in could not load. Refresh and try again.";});document.head.append(script);
}
async function run(){
 const params=new URLSearchParams(location.search),callback=params.get("diamond_secure_callback")==="1",pilot=params.get("diamond_secure_pilot")==="1";
 button.disabled=params.get("diamond_auth_callback")!=="1";
 const ready=await request("readiness").catch(()=>({enabled:false}));
 if((!ready.enabled||!ready.loginDefault)&&pilot){status.textContent="Secure DIAMOND sign-in pilot is unavailable. Regular sign-in remains available.";return;}
 if((!ready.enabled||(!ready.loginDefault&&!pilot))&&!callback){legacy(params.get("diamond_auth_callback")==="1");return;}
 if(!ready.enabled&&callback){status.textContent="DIAMOND sign-in is temporarily unavailable. Please try again.";return;}
 if(callback){
  try{
   const returnPath=sessionStorage.getItem("diamond-secure-return");sessionStorage.removeItem("diamond-secure-return");
   const clean=new URL(location.href);clean.search="";if(returnPath)clean.searchParams.set("redirect",returnPath);history.replaceState(history.state,"",clean.href);
   const value=await request("login-complete",{state:params.get("state"),code:params.get("code")});
   const detail={firebaseCustomToken:value.customToken,diamondId:value.diamondId,accountVerified:value.accountVerified,secureLinkedIdentity:true};
   window.__diamondIdentityLastAuthEvent=detail;window.dispatchEvent(new CustomEvent("diamond:authenticated",{detail}));
  }catch(e){status.textContent="DIAMOND sign-in could not be verified. Please try again.";button.disabled=false;}
 }
 if(!callback)button.disabled=false;
 button.addEventListener("click",async()=>{button.disabled=true;try{const v=await request("login-start");sessionStorage.setItem("diamond-secure-return",new URL(location.href).searchParams.get("redirect")||"");location.assign(secureUrl(v.authorizationUrl));}catch{status.textContent="DIAMOND sign-in is temporarily unavailable. Please try again.";button.disabled=false;}});
}
run();
