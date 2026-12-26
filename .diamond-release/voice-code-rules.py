#!/usr/bin/env python3
# Run only under the established authorized Firebase Rules CI credential.
# Default is read-only; activation explicitly requires an exact candidate SHA and mode.
import os, sys, json, hashlib, pathlib, urllib.request, time
PROJECT='diamond-lounge-7caf6'
NAME=f'projects/{PROJECT}/releases/cloud.firestore'
BASE=f'projects/{PROJECT}/rulesets/1b88c0e2-43d2-4295-abc0-b2260f238c50'
BASE_HASH='a3219708a259d5fc29a54258575921d9e8e373ce7a76c821f6bdca05099cee9f'
CANDIDATE_HASH='79b0033f922d8511592bd581d114fca56f846fafdd70b7c78dab64632fdd97bb'
mode=sys.argv[1] if len(sys.argv)>1 else 'read-only'
assert mode in ('read-only','activate','rollback')
dest=pathlib.Path(os.environ.get('RULES_BACKUP_DIR','rules-readback'))
dest.mkdir(mode=0o700,exist_ok=False)
def save(name,data):
    path=dest/name
    with path.open('xb') as f: f.write(data)
    path.chmod(0o600)
def digest(b): return hashlib.sha256(b).hexdigest()
def norm(text): return text.replace(chr(13)+chr(10),chr(10)).strip().encode()
def req(path,method='GET',data=None):
    assert path.startswith(f'projects/{PROJECT}/')
    if method!='GET': assert mode in ('activate','rollback')
    headers={'Authorization':'Bearer '+os.environ['READBACK_TOKEN'],'Content-Type':'application/json'}
    request=urllib.request.Request('https://firebaserules.googleapis.com/v1/'+path,headers=headers,method=method,data=json.dumps(data).encode() if data is not None else None)
    with urllib.request.urlopen(request,timeout=20) as r:return json.load(r)
def release(): return req(NAME)
def get_source(ruleset):
    assert ruleset.startswith(f'projects/{PROJECT}/rulesets/')
    active=req(ruleset);files=active.get('source',{}).get('files',[])
    assert len(files)==1 and files[0].get('name')=='firestore.rules'
    return active,files[0]['content']
def point(ruleset):return req(NAME,'PATCH',{'release':{'name':NAME,'rulesetName':ruleset},'updateMask':'rulesetName'})
if mode=='rollback':
    assert len(sys.argv)==3
    expected=sys.argv[2]
    assert expected.startswith(f'projects/{PROJECT}/rulesets/') and expected!=BASE
    prior=release()
    assert prior['name']==NAME and prior['rulesetName']==expected, 'not this candidate; no write'
    current_rules,current_text=get_source(expected)
    assert digest(current_text.encode())==CANDIDATE_HASH, 'candidate source does not match; no write'
    immutable,old_text=get_source(BASE)
    assert digest(old_text.encode())==BASE_HASH
    save('current-candidate-firestore.rules',current_text.encode())
    save('current-candidate-release.json',json.dumps(prior,indent=2).encode())
    save('rollback-original-firestore.rules',old_text.encode())
    check=release()
    assert check['rulesetName']==expected and check['updateTime']==prior['updateTime']
    try: point(BASE)
    except Exception:
        if release()['rulesetName']!=BASE: raise
    observed=release()
    assert observed['rulesetName']==BASE, 'rollback not observed; operator review'
    _,live_text=get_source(BASE)
    assert digest(live_text.encode())==BASE_HASH
    save('restored-active-release.json',json.dumps(observed,indent=2).encode())
    print('verified rollback from',expected,'to',BASE,'exact source SHA256',BASE_HASH)
    sys.exit(0)
before=release();assert before['name']==NAME and before['rulesetName']==BASE
old,old_text=get_source(BASE)
assert digest(norm(old_text))==BASE_HASH, 'unexpected live source, do not expose or alter'
# Exact bytes as returned in the source content, not whitespace-normalized.
save('active-firestore.rules',old_text.encode())
save('active-ruleset.json',json.dumps(old,indent=2,ensure_ascii=False).encode())
save('active-release.json',json.dumps(before,indent=2).encode())
print('readback exact source SHA256',digest(old_text.encode()),'normalized',BASE_HASH,'ruleset',BASE)
if mode=='read-only':sys.exit(0)
assert len(sys.argv)==3 and digest(pathlib.Path(sys.argv[2]).read_bytes())==CANDIDATE_HASH
candidate=pathlib.Path(sys.argv[2]).read_bytes()
created=req(f'projects/{PROJECT}/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':candidate.decode()}]}})
new=created['name'];assert new.startswith(f'projects/{PROJECT}/rulesets/') and new!=BASE
_,new_text=get_source(new);assert digest(new_text.encode())==CANDIDATE_HASH
# Final compare immediately before pointer update. Firebase API exposes no CAS field:
# use operator-exclusive release window; do not run parallel rules deployments.
check=release();assert check['rulesetName']==BASE and check['updateTime']==before['updateTime']
save('new-ruleset-pointer.json',json.dumps({'previous':BASE,'candidate':new}).encode())
try:
    point(new)
    for i in range(5):
        now=release()
        if now['rulesetName']==new:
            _,live_text=get_source(new);assert digest(live_text.encode())==CANDIDATE_HASH
            save('new-active-release.json',json.dumps(now,indent=2).encode())
            print('verified new active rule pointer',new,'source SHA256',CANDIDATE_HASH)
            break
        if now['rulesetName']!=BASE: raise RuntimeError('unexpected concurrent rules change; do not overwrite')
        time.sleep(2)
    else:raise RuntimeError('new active rule pointer not observed')
except Exception:
    # Only rollback if the live pointer is definitely this candidate. Never overwrite a third concurrent release.
    current=release()
    if current['rulesetName']==new:
        point(BASE)
        assert release()['rulesetName']==BASE,'rollback pointer requires operator repair'
        print('rolled back to original immutable rule pointer',BASE)
    raise
