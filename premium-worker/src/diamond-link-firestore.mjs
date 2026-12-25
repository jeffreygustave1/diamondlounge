// Firestore REST adapter: private server-only collections, service account access.
// The two index documents are atomically inserted with exists:false preconditions.
export function createFirestoreLinkStore({project,token,fetcher=fetch}){
  if(!/^[a-z0-9-]+$/.test(project)||!token)throw Error("private registry credentials required");
  const db="projects/"+project+"/databases/(default)", api="https://firestore.googleapis.com/v1/"+db;
  const name=(collection,key)=>db+"/documents/"+collection+"/"+encodeURIComponent(key);
  const request=async (url,options={})=>{
    const response=await fetcher(url,{...options,redirect:"manual",cache:"no-store",headers:{Authorization:"Bearer "+await token(),"Content-Type":"application/json",...options.headers}});
    if(response.status>=300&&response.status<400)throw Error("registry redirect rejected");return response;
  };
  const get=async (collection,key)=>{
    const r=await request("https://firestore.googleapis.com/v1/"+name(collection,key));if(r.status===404)return null;if(!r.ok)throw Error("registry unavailable");return r.json();
  };
  const commit=async writes=>{
    const r=await request(api+"/documents:commit",{method:"POST",body:JSON.stringify({writes})});
    if(r.ok)return true;if([409,412].includes(r.status)||(r.status===400&&(await r.clone().json().catch(()=>({}))).error?.status==="FAILED_PRECONDITION"))return false;throw Error("registry commit unavailable");
  };
  const str=v=>({stringValue:v}),num=v=>({integerValue:String(v)}), read=(x,k)=>x?.fields?.[k]?.stringValue;
  const insert=(collection,key,fields)=>({update:{name:name(collection,key),fields},currentDocument:{exists:false}});
  const bind=async ({subjectHash,uid,diamondId})=>{
    const writes=[insert("diamondLinkSubjects",subjectHash,{uid:str(uid),...(diamondId?{diamondId:str(diamondId)}:{})}),insert("diamondLinkUids",uid,{subjectHash:str(subjectHash)})];
    if(await commit(writes))return;
    const [a,b]=await Promise.all([get("diamondLinkSubjects",subjectHash),get("diamondLinkUids",uid)]);
    if(read(a,"uid")===uid&&read(b,"subjectHash")===subjectHash)return;
    throw Error("diamond_link_collision");
  };
  return {
    async createChallenge(key,value){
      if(!await commit([insert("diamondLinkChallenges",key,{uid:str(value.uid),nonce:str(value.nonce),verifier:str(value.verifier),expiresAt:num(value.expiresAt),...(value.subjectHash?{subjectHash:str(value.subjectHash),legacyUid:str(value.legacyUid),diamondId:str(value.diamondId)}:{})})]))throw Error("challenge collision");
    },
    async consumeChallenge(key,uid,now,{reportExpired=false}={}){
      const doc=await get("diamondLinkChallenges",key);
      if(!doc||read(doc,"uid")!==uid)return;
      if(Number(doc.fields.expiresAt.integerValue)<=now){
        // Reveal expiry only to the already-verified exact challenge owner.
        if(reportExpired&&uid.startsWith("check:"))throw Error("link_challenge_expired");
        return;
      }
      if(!await commit([{delete:doc.name,currentDocument:{updateTime:doc.updateTime}}]))return;
      return {uid,nonce:read(doc,"nonce"),verifier:read(doc,"verifier"),expiresAt:Number(doc.fields.expiresAt.integerValue),...(read(doc,"subjectHash")?{subjectHash:read(doc,"subjectHash"),legacyUid:read(doc,"legacyUid"),diamondId:read(doc,"diamondId")}:{})};
    },
    bindExclusive:bind,
    async inspectBinding({subjectHash,uid}){
      const [a,b]=await Promise.all([get("diamondLinkSubjects",subjectHash),get("diamondLinkUids",uid)]);
      if(!a&&!b)return {linked:false};
      if(read(a,"uid")===uid&&read(b,"subjectHash")===subjectHash)return {linked:true};
      if((a&&read(a,"uid")!==uid)||(b&&read(b,"subjectHash")!==subjectHash))throw Error("diamond_link_collision");
      throw Error("registry integrity mismatch");
    },
    // Compatibility bridge may only reserve its pre-existing deterministic UID.
    // Never resolve a mapped nonlegacy UID from bearer-token-only sign-in.
    async reserveLegacy({subjectHash,legacyUid,diamondId}){
      const current=await get("diamondLinkSubjects",subjectHash);
      if(current){
        if(read(current,"uid")!==legacyUid)throw Error("diamond_link_collision");
        const reverse=await get("diamondLinkUids",legacyUid);
        if(read(reverse,"subjectHash")!==subjectHash)throw Error("registry integrity mismatch");
        return legacyUid;
      }
      await bind({subjectHash,uid:legacyUid,diamondId});
      return legacyUid;
    },
    async linkedIdForUid(uid){
      const reverse=await get("diamondLinkUids",uid);
      if(!reverse)return "";
      const f=await get("diamondLinkSubjects",read(reverse,"subjectHash"));
      if(read(f,"uid")!==uid)throw Error("registry integrity mismatch");
      return read(f,"diamondId")||"";
    },
    async resolveOrReserve({subjectHash,legacyUid,diamondId}){
      const existing=await get("diamondLinkSubjects",subjectHash);
      if(existing) {
        const uid=read(existing,"uid"), reverse=await get("diamondLinkUids",uid);
        if(read(reverse,"subjectHash")!==subjectHash)throw Error("registry integrity mismatch");
        return uid;
      }
      try{await bind({subjectHash,uid:legacyUid,diamondId});return legacyUid;}
      catch(e){if(e.message!=="diamond_link_collision")throw e;const winner=await get("diamondLinkSubjects",subjectHash);if(!winner)throw e;const uid=read(winner,"uid"),reverse=await get("diamondLinkUids",uid);if(read(reverse,"subjectHash")!==subjectHash)throw Error("registry integrity mismatch");return uid;}
    }
  };
}
