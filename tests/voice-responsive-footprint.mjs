import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const html=readFileSync('dashboard.html','utf8');
const layout=readFileSync('voice-stage-layout.js','utf8');
const cssLinks=[...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
const styles=await Promise.all(cssLinks.map(async u=>u.startsWith('https:')?fetch(u).then(r=>r.ok?r.text():''):readFileSync(u.split('?')[0].replace(/^\//,''),'utf8')));
const browser=await chromium.launch(process.env.EDGE_QA?{executablePath:process.env.EDGE_QA}:undefined);
const root='https://diamond-lounge.pages.dev';
const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'').replace(/<head>/i,'<head><base href="'+root+'/">');
const cases=[[320,640],[375,812],[390,844],[820,1180],[1024,768],[1366,768],[1536,864],[1920,1080],[2560,1440]];
const kinds=['created-server-voice-tile','created-server-voice-tile dl-watch-voice-tile','created-server-voice-tile dl-watch-voice-tile dl-watch-source-activity','remote-video-screen created-server-screen-share-tile','created-server-voice-tile dl-social-stage-tile'];
try{
 for(const [width,height] of cases){
  const mobile=width<=900;
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  await p.route('**/*',r=>r.abort());
  await p.setContent(markup);
  for(const css of styles)await p.addStyleTag({content:css});
  for(const stageId of ['loungeVoiceStage','createdServerVoiceStage']){
   await p.evaluate(({stageId,kinds,width,height})=>{
    // Keep real CSS/layout selectors and simulate the actual rail+channel
    // allocation. All media and participant contents are inert fixtures.
    document.body.replaceChildren();
    const host=document.createElement('div');host.id=stageId==='loungeVoiceStage'?'loungeVoiceCallView':'createdServerMessages';
    host.style.cssText='position:fixed;top:65px;right:0;bottom:0;left:'+(width<=900?0:350)+'px;min-width:0;';
    const call=document.createElement('div');call.className='created-server-voice-call';
    const stage=document.createElement('div');stage.className='created-server-voice-stage';stage.id=stageId;
    for(const type of kinds){const tile=document.createElement('article');tile.className=type;tile.style.cssText='position:absolute!important;width:900px!important;height:900px!important;grid-area:1/1!important';tile.innerHTML=type.includes('watch')||type.includes('social')?'<div class="dl-watch-voice-title"><strong>Watch</strong></div><div class="dl-watch-video-screen"><video muted></video></div>':'<video muted></video>';stage.append(tile);}
    call.append(stage);host.append(call);document.body.append(host);
   },{stageId,kinds,width,height});
   await p.addScriptTag({content:layout});
   await p.waitForFunction(id=>document.getElementById(id).dataset.voiceCardCount==='5',stageId);
   const measure=()=>p.evaluate(id=>{const s=document.getElementById(id),c=getComputedStyle(s),r=s.getBoundingClientRect(),b=e=>{const q=e.getBoundingClientRect();return {x:q.x,y:q.y,w:q.width,h:q.height,right:q.right,bottom:q.bottom}};return {size:s.dataset.voiceSize,stage:b(s),available:s.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight),scroll:s.scrollWidth,client:s.clientWidth,cards:[...s.children].map(b)}},stageId);
   const check=g=>{assert.ok(g.scroll<=g.client+1,JSON.stringify(g));for(let i=0;i<g.cards.length;i++)for(let j=i+1;j<g.cards.length;j++){const a=g.cards[i],b=g.cards[j];assert.ok(a.right<=b.x+.5||b.right<=a.x+.5||a.bottom<=b.y+.5||b.bottom<=a.y+.5,JSON.stringify([a,b]));}};
   const g=await measure();check(g);
   const expected=mobile?(width===320?152:165):width===2560?467:180;
   assert.ok(Math.abs(g.cards[0].w-expected)<=2,JSON.stringify(g));
   assert.ok(Math.abs(g.cards[0].h-(width===2560?293:expected))<=2,JSON.stringify(g));
   if(mobile){assert.ok(Math.abs(g.cards[0].y-g.cards[1].y)<1);assert.ok(g.cards[2].y>g.cards[0].bottom-.5);}
   for(let i=0;i<kinds.length;i++){
    await p.evaluate(({stageId,i})=>document.getElementById(stageId).children[i].classList.add('dl-media-expanded'),{stageId,i});
    await p.waitForFunction(({stageId,i})=>document.getElementById(stageId).children[i].style.gridColumn==='1 / -1',{stageId,i});
    const e=await measure();check(e);assert.ok(Math.abs(e.cards[i].w-e.available)<=1,JSON.stringify(e));
    assert.ok(e.cards[i].h<=(mobile?Math.max(120,Math.round(e.available*9/16))+1:width===2560?900:520)+1,JSON.stringify(e));
    assert.ok(e.cards.filter((_,j)=>i!==j).every(c=>c.y>=e.cards[i].bottom-.5),JSON.stringify(e));
    await p.evaluate(({stageId,i})=>document.getElementById(stageId).children[i].classList.remove('dl-media-expanded'),{stageId,i});
    await p.waitForFunction(({stageId,i})=>document.getElementById(stageId).children[i].style.gridColumn!=='1 / -1',{stageId,i});
   }
   console.log(stageId,width,height,g.size,JSON.stringify(g.cards[0]),'five normal/expanded kinds passed');
  }
  // Private-call media retains compact responsive sizing and no overflow.
  await p.evaluate(({width})=>{document.body.innerHTML='<div id="remoteVideoGrid"><div id="dmCallVideos" class="dm-call-main-stage"><video muted></video><video muted></video></div></div>';const stage=document.querySelector('#remoteVideoGrid');stage.style.cssText='position:fixed;top:65px;right:0;left:'+(width<=900?0:350)+'px;width:'+(width<=900?width:width-350)+'px!important;';},{width});
  const dm=await p.evaluate(()=>{const el=document.querySelector('#dmCallVideos'),r=el.getBoundingClientRect();return {width:r.width,scroll:el.scrollWidth,client:el.clientWidth,cards:[...el.children].map(v=>{const b=v.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right}})}});
  assert.ok(dm.scroll<=dm.client+1&&dm.cards.every(c=>c.w>0&&c.w<=(mobile?165:width===2560?467:180)+1),JSON.stringify(dm));
  assert.ok(dm.cards[0].right<=dm.cards[1].x+1&&dm.cards[1].right<=width+1,JSON.stringify(dm));console.log('DM',width,height,JSON.stringify(dm));
  await p.close();
 }
}finally{await browser.close();}