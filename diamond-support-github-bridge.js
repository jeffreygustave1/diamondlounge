// Diamond Support GitHub Repair Bridge — owner-authenticated, exact-match patch PRs only.
// GitHub credentials remain in Worker secrets. The bridge never writes to main or auto-merges.
const REPO="jeffreygustave1/diamond-lounge";
const ORIGIN="https://diamond-lounge.pages.dev";
const MAX_FILES=6,MAX_FILE_SIZE=120000,MAX_TOTAL=300000,MAX_EDITS=8;
const ALLOWED=new Set([
"dashboard.html","firebase.js","script.js","voice.js","dm-call.js","watch-feature.js","media.js",
"voice-sounds.js","watchdog.js","supportbot.js","supportbot.css","style.css","luxury.css",
"branding-polish.css","brand.css","dm.css","dm-call.css","firestore.rules","storage.rules",
"diamond-support-worker.js","diamond-support-github-bridge.js","README.md"
]);
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin"};
const out=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers});
async function api(env,path,method="GET",body){
 const r=await fetch("https://api.github.com/repos/"+REPO+path,{method,headers:{
  Authorization:"Bearer "+env.GITHUB_TOKEN,Accept:"application/vnd.github+json",
  "X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"
 },body:body?JSON.stringify(body):undefined});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error("GitHub "+r.status+": "+(d.message||"error"));
 return d;
}
function decodeUtf8Base64(value){
 const binary=atob(value.replace(/\s/g,""));
 const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
 return new TextDecoder().decode(bytes);
}
function encodeUtf8Base64(value){
 const bytes=new TextEncoder().encode(value);
 let binary="";
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(binary);
}
async function ownerOnly(req,env){
 if(!env.GITHUB_TOKEN||!env.ADMIN_UID)throw Object.assign(Error("Worker secrets missing"),{status:503});
 const bearer=req.headers.get("Authorization")||"";
 if(!bearer.startsWith("Bearer "))throw Object.assign(Error("Firebase login required"),{status:401});
 const verify=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyCyYt66fWu-jMN8PrU6SA7eEZ0XBIYl9to",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:bearer.slice(7)})
 });
 const identity=await verify.json().catch(()=>({}));
 if(!verify.ok||identity.users?.[0]?.localId!==env.ADMIN_UID)throw Object.assign(Error("Owner authorization required"),{status:403});
}
export default {async fetch(req,env){
 const origin=req.headers.get("Origin");
 if(origin!==ORIGIN)return out({error:"Origin denied"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{
  "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST,OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"
 }});
 if(req.method!=="POST")return out({error:"POST required"},405);
 if(Number(req.headers.get("Content-Length")||0)>350000)return out({error:"Request too large"},413);
 try{
  await ownerOnly(req,env);
  const raw=await req.text();
  if(raw.length>350000)return out({error:"Request too large"},413);
  const d=JSON.parse(raw);
  const title=String(d.title||"Diamond Lounge repair").slice(0,120);
  const summary=String(d.summary||"Proposed code fix").slice(0,3000);
  const base=await api(env,"/git/ref/heads/main");
  const branch="diamond-support/fix-"+Date.now()+"-"+crypto.randomUUID().slice(0,8);
  const files=new Map();

  // Preferred path: exact-match edits against the current main-branch file.
  // Every find string must occur exactly once; stale or ambiguous patches are rejected.
  if(Array.isArray(d.edits)){
   if(d.edits.length<1||d.edits.length>MAX_EDITS)return out({error:"Provide 1–8 exact-match edits"},400);
   let total=0;
   for(const edit of d.edits){
    const path=edit?.path,find=edit?.find,replace=edit?.replace;
    if(typeof path!=="string"||!ALLOWED.has(path)||typeof find!=="string"||!find.length||typeof replace!=="string"||find.length>16000||replace.length>32000)return out({error:"Invalid exact-match edit"},400);
    total+=find.length+replace.length;
    if(total>100000)return out({error:"Patch size limit"},413);
    let current=files.get(path);
    if(current===undefined){
     const item=await api(env,"/contents/"+path+"?ref=main");
     if(item.type!=="file"||typeof item.content!=="string")return out({error:"File is not a readable text file: "+path},400);
     current=decodeUtf8Base64(item.content);
    }
    const first=current.indexOf(find);
    if(first<0)return out({error:"Patch context no longer matches "+path+". Refresh the source and prepare a new repair."},409);
    if(current.indexOf(find,first+find.length)>=0)return out({error:"Patch context is ambiguous in "+path+". Narrow the exact-match text."},409);
    files.set(path,current.slice(0,first)+replace+current.slice(first+find.length));
   }
  }else if(Array.isArray(d.files)){
   if(d.files.length<1||d.files.length>MAX_FILES)return out({error:"Provide 1–6 files"},400);
   let total=0;
   for(const f of d.files){
    if(typeof f?.path!=="string"||typeof f.content!=="string"||!ALLOWED.has(f.path)||f.content.length>MAX_FILE_SIZE||!f.content.trim()||files.has(f.path))return out({error:"Invalid, duplicate, or oversized file"},400);
    total+=f.content.length;if(total>MAX_TOTAL)return out({error:"Patch size limit"},413);
    files.set(f.path,f.content);
   }
  }else return out({error:"Provide exact-match edits"},400);

  await api(env,"/git/refs","POST",{ref:"refs/heads/"+branch,sha:base.object.sha});
  for(const [path,content] of files){
   const old=await api(env,"/contents/"+path+"?ref="+branch);
   await api(env,"/contents/"+path,"PUT",{
    message:"Diamond Support: "+title,content:encodeUtf8Base64(content),branch,sha:old.sha
   });
  }
  const pr=await api(env,"/pulls","POST",{
   title,body:summary+"\n\nGenerated by Diamond Support. Exact-match patch context was verified against main. Review and test before merging.",head:branch,base:"main"
  });
  return out({ok:true,branch,pr_url:pr.html_url,pr_number:pr.number,files:[...files.keys()],mode:Array.isArray(d.edits)?"exact-match-edits":"full-file"});
 }catch(e){return out({error:String(e.message||e).slice(0,500)},e.status||500);}
}};
