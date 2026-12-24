/* Transactional camera-only switching. The existing microphone/screen senders
 * are never included. Roll back every successful replacement on error. */
export function cameraConstraint(choice) {
    if (choice?.deviceId) return {deviceId:{exact:choice.deviceId}};
    if (choice?.facingMode) return {facingMode:{exact:choice.facingMode}};
    return true;
}
export async function listCameras(mediaDevices, touch=false) {
    const devices = await mediaDevices?.enumerateDevices?.() || [];
    const list = devices.filter(d=>d.kind==="videoinput" && d.deviceId).map((d,i)=>({deviceId:d.deviceId,label:d.label||"Camera "+(i+1)}));
    if(touch) list.unshift({facingMode:"user",label:"Front camera"},{facingMode:"environment",label:"Rear camera"});
    list.unshift({label:"Default camera"});
    return list;
}
export async function replaceCameraSenders({senders,track,stream,previousTrack,previousStream,valid=()=>true}) {
    const changed=new Set();
    const update=async(sender)=>{
        await sender.replaceTrack(track||null);
        changed.add(sender);
        if(track && stream) sender.setStreams?.(stream);
    };
    try {
        // Include peers which negotiate while the permission prompt is open.
        for(let attempt=0;attempt<8;attempt++){
            if(!valid()) throw new Error("Voice room changed");
            const pending=[...new Set(senders())].filter(sender=>sender&&!changed.has(sender));
            if(!pending.length) return;
            const results=await Promise.allSettled(pending.map(update));
            const rejected=results.find(r=>r.status==="rejected");
            if(rejected) throw rejected.reason;
        }
        throw new Error("Voice peers changed during camera switch. Try again.");
    } catch(error) {
        if(valid()) await Promise.allSettled([...changed].map(async sender=>{
            await sender.replaceTrack(previousTrack||null);
            if(previousTrack&&previousStream) sender.setStreams?.(previousStream);
        }));
        throw error;
    }
}
