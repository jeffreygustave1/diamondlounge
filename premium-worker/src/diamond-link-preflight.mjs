// Operator-only, read-only capability probe. Synthetic nonexistent IDs only.
// Return booleans/status categories; never return service credentials or raw records.
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("");
export const REQUIRED_LINK_PERMISSIONS=["firebaseauth.users.get","datastore.entities.get","datastore.entities.create","datastore.entities.update","datastore.entities.delete"];
export async function probeLinkCredentials({project,serviceProject,token,fetcher=fetch}){
 const result={sameServiceProject:false,firestoreRead:false,firebaseAdminLookup:false,iamCapabilities:false,missingPermissions:[...REQUIRED_LINK_PERMISSIONS]};
 if(!/^[a-z0-9-]+$/.test(project)||serviceProject!==project)return result;
 result.sameServiceProject=true;
 const id="diamond-link-preflight-"+random();
 const request=async(url,scope,opts={})=>fetcher(url,{redirect:"error",cache:"no-store",...opts,headers:{Authorization:"Bearer "+await token(scope),"Content-Type":"application/json"}});
 try{
  const r=await request("https://firestore.googleapis.com/v1/projects/"+project+"/databases/(default)/documents/diamondLinkChallenges/"+id,"https://www.googleapis.com/auth/datastore");
  result.firestoreRead=r.status===404;
 }catch{}
 try{
  const r=await request("https://identitytoolkit.googleapis.com/v1/projects/"+project+"/accounts:lookup","https://www.googleapis.com/auth/identitytoolkit",{method:"POST",body:JSON.stringify({localId:[id]})});
  // Only successful admin lookup and absent synthetic account confirms permission.
  if(r.ok){const value=await r.json();result.firebaseAdminLookup=(!Object.hasOwn(value,"users")||Array.isArray(value.users)&&value.users.length===0);}
  else if(r.status===400){const value=await r.json();result.firebaseAdminLookup=value.error?.message==="USER_NOT_FOUND";}
 }catch{}
 try{
  const r=await request("https://cloudresourcemanager.googleapis.com/v1/projects/"+project+":testIamPermissions","https://www.googleapis.com/auth/cloud-platform",{method:"POST",body:JSON.stringify({permissions:REQUIRED_LINK_PERMISSIONS})});
  if(r.ok){const value=await r.json();result.missingPermissions=REQUIRED_LINK_PERMISSIONS.filter(p=>!value.permissions?.includes(p));result.iamCapabilities=result.missingPermissions.length===0;}
 }catch{}
 return result;
}
