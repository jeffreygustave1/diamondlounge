// Operator-only, read-only capability probe. Synthetic nonexistent IDs only.
// Return booleans/status categories; never return service credentials or raw records.
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("");
export const REQUIRED_LINK_PERMISSIONS=["firebaseauth.users.get","datastore.entities.get","datastore.entities.create","datastore.entities.update","datastore.entities.delete"];
export async function probeLinkCredentials({project,serviceProject,token,fetcher=fetch}){
 const result={sameServiceProject:false,firestoreRead:false,firebaseAdminLookup:false,iamCapabilities:false,iamChecked:false,missingPermissions:null,diagnostics:{}};
 if(!/^[a-z0-9-]+$/.test(project)||serviceProject!==project)return result;
 result.sameServiceProject=true;
 const id="diamond-link-preflight-"+random();
 const request=async(url,scope,opts={})=>{
  let access;try{access=await token(scope);}catch(e){throw Object.assign(new Error("token_exchange_failed"),{safeStatus:e?.probeStatus||"token_exchange_failed"});}
  try{
   // Workers compatibility_date 2026-11-20 predates redirect:error support.
   // Manual mode still never follows a redirect or forwards credentials.
   const response=await fetcher(url,{redirect:"manual",cache:"no-store",...opts,headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"}});
   if(response.status>=300&&response.status<400)throw Object.assign(new Error("redirect_rejected"),{safeStatus:"redirect_rejected"});
   return response;
  }
  catch(e){throw Object.assign(new Error("endpoint_transport_failed"),{safeStatus:e?.safeStatus==="redirect_rejected"?"redirect_rejected":"endpoint_transport_failed"});}
 };
 const errorStatus=e=>e.safeStatus||"probe_failed";
 try{
  const r=await request("https://firestore.googleapis.com/v1/projects/"+project+"/databases/(default)/documents/diamondLinkChallenges/"+id,"https://www.googleapis.com/auth/datastore");
  result.firestoreRead=r.status===404;result.diagnostics.firestore="http_"+r.status;
 }catch(e){result.diagnostics.firestore=errorStatus(e);}
 try{
  const r=await request("https://identitytoolkit.googleapis.com/v1/projects/"+project+"/accounts:lookup","https://www.googleapis.com/auth/identitytoolkit",{method:"POST",body:JSON.stringify({localId:[id]})});
  // Only successful admin lookup and absent synthetic account confirms permission.
  result.diagnostics.firebaseAdmin="http_"+r.status;
  if(r.ok){const value=await r.json();result.firebaseAdminLookup=(!Object.hasOwn(value,"users")||Array.isArray(value.users)&&value.users.length===0);}
  else if(r.status===400){const value=await r.json();result.firebaseAdminLookup=value.error?.message==="USER_NOT_FOUND";}
 }catch(e){result.diagnostics.firebaseAdmin=errorStatus(e);}
 try{
  const r=await request("https://cloudresourcemanager.googleapis.com/v1/projects/"+project+":testIamPermissions","https://www.googleapis.com/auth/cloud-platform",{method:"POST",body:JSON.stringify({permissions:REQUIRED_LINK_PERMISSIONS})});
  result.diagnostics.iam="http_"+r.status;
  if(r.ok){const value=await r.json();result.iamChecked=true;result.missingPermissions=REQUIRED_LINK_PERMISSIONS.filter(p=>!value.permissions?.includes(p));result.iamCapabilities=result.missingPermissions.length===0;}
 }catch(e){result.diagnostics.iam=errorStatus(e);}
 return result;
}
