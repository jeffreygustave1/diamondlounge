import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {chromium} from 'playwright';
const source=readFileSync(new URL('../watch-feature-youtube-v1.js',import.meta.url),'utf8');
const from=source.indexOf('  function validVideoId'),to=source.indexOf('  function renderVoiceActivity',from);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.setContent('<main id="stage"></main>');
 await page.addScriptTag({content:`const activityCards=new Map,activityData=new Map,localActivityData=new Map,remoteVideoData=new Map,localActivityIds=new Set,user={uid:'me',isAnonymous:false},auth={currentUser:user},voice={roomId:'room1',connected:true};let ownTile=null;const stage=document.querySelector('#stage');function makeTile(name,personal){const tile=document.createElement('article'),title=document.createElement('strong'),screen=document.createElement('div');screen.className='screen';tile.append(title,screen);return {tile,title,screen}}function applyResponsiveWatchTileSizing(){}function attachWatchLinkCardMenu(){}function setStatus(){}function parseVideo(raw){try{return new URL(raw).searchParams.get('v')}catch{return null}}`+source.slice(from,to)+`;window.testRender=(id,data)=>renderYoutubeLauncher(id,data,stage)`});
 await page.evaluate(()=>{testRender('my_local',{uid:'me',name:'Me',localOnly:true,sourceType:'video',videoId:''});testRender('friend',{uid:'friend',name:'Friend',localOnly:false,sourceType:'video',videoId:'A1234567890'});testRender('forbidden',{uid:'friend',name:'Friend',localOnly:true,sourceType:'video',videoId:''})});
 assert.equal(await page.locator('#stage article').count(),2);
 assert.equal(await page.locator('#stage iframe').count(),0);
 assert.equal(await page.locator('#stage article').first().getByRole('link',{name:'Open YouTube ↗'}).getAttribute('href'),'https://www.youtube.com/');
 assert.equal(await page.locator('#stage article').nth(1).getByRole('link',{name:'Open selected link ↗'}).getAttribute('href'),'https://www.youtube.com/watch?v=A1234567890');
 assert.equal(await page.locator('#stage article').first().getByRole('button',{name:'Remove my card'}).count(),1);
 const field=page.locator('#stage article').first().getByRole('searchbox');await field.fill('synthetic video');await page.locator('#stage article').first().getByRole('button',{name:'Search',exact:true}).click();assert.equal(await page.getByRole('link',{name:'Open official search results ↗'}).getAttribute('href'),'https://www.youtube.com/results?search_query=synthetic+video');
 assert.equal(await page.locator('#stage article').nth(1).getByRole('button',{name:'Stop sharing'}).count(),0);
 assert.match(await page.locator('#stage article').nth(1).textContent(),/Link only, not synchronized playback/);
 console.log('Real mobile DOM: private and shared launch links, owner controls, no iframe, remote private ignored.');
}finally{await browser.close()}
