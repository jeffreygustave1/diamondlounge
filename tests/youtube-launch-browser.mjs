import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {chromium} from 'playwright';
const source=readFileSync(new URL('../watch-feature-youtube-v1.js',import.meta.url),'utf8');
const from=source.indexOf('  function youtubeOfficialUrl'),to=source.indexOf('  function renderVoiceActivity',from);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.setContent('<main id="stage"></main>');
 await page.addScriptTag({content:`const activityCards=new Map,localActivityIds=new Set,user={uid:'me'},voice={roomId:'room1',connected:true};const stage=document.querySelector('#stage');function makeTile(name,personal){const tile=document.createElement('article'),title=document.createElement('strong'),screen=document.createElement('div');screen.className='screen';tile.append(title,screen);return {tile,title,screen}}function applyResponsiveWatchTileSizing(){}function setStatus(){}function parseVideo(raw){return new URL(raw).searchParams.get('v')}`+source.slice(from,to)+`;window.testRender=(id,data)=>renderYoutubeLauncher(id,data,stage)`});
 await page.evaluate(()=>{testRender('my_local',{uid:'me',name:'Me',localOnly:true,sourceType:'video',videoId:''});testRender('friend',{uid:'friend',name:'Friend',localOnly:false,sourceType:'video',videoId:'vDMwHnG2foI'});testRender('forbidden',{uid:'friend',name:'Friend',localOnly:true,sourceType:'video',videoId:''})});
 assert.equal(await page.locator('#stage article').count(),2);
 assert.equal(await page.locator('#stage iframe').count(),0);
 assert.equal(await page.locator('#stage article').first().getByRole('link',{name:'Open YouTube ↗'}).getAttribute('href'),'https://www.youtube.com/');
 assert.equal(await page.locator('#stage article').nth(1).getByRole('link',{name:'Open video on YouTube ↗'}).getAttribute('href'),'https://www.youtube.com/watch?v=vDMwHnG2foI');
 assert.equal(await page.locator('#stage article').first().getByRole('button',{name:'Remove my card'}).count(),1);
 assert.equal(await page.locator('#stage article').nth(1).getByRole('button',{name:'Stop sharing'}).count(),0);
 assert.match(await page.locator('#stage article').nth(1).textContent(),/Link only, not synchronized playback/);
 console.log('Real mobile DOM: private and shared launch links, owner controls, no iframe, remote private ignored.');
}finally{await browser.close()}
