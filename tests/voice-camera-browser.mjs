import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync('voice-camera-picker.js','utf8').replace('export function','function');
const browser=await chromium.launch({headless:true});
for(const [width,height,touch] of [[390,844,true],[820,1180,true],[1366,768,false],[1920,1080,false]]){
 const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
 await page.setContent('<button id="cameraToggleBtn">Camera</button><button data-voice-action="camera">Created room camera</button>');
 await page.addScriptTag({content:code+'\nwindow.on=false;window.toggles=0;window.chosen=[];window.listings=0;document.addEventListener("click",e=>{if(e.target.closest("#cameraToggleBtn,[data-voice-action]"))toggles++;});mountCameraPicker({getState:()=>({connected:true,cameraOn:on}),devices:async touch=>{listings++;return touch?[{label:"Front camera",facingMode:"user"},{label:"Rear camera",facingMode:"environment"}]:[{label:"Camera 1",deviceId:"a"},{label:"USB camera",deviceId:"b"}]},choose:async c=>chosen.push(c)});'});
 const trigger=page.locator('[data-voice-action="camera"]');
 if(touch){
  await trigger.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true,pointerId:1,clientX:20,clientY:20});await page.waitForTimeout(560);
  await trigger.dispatchEvent('pointerup',{pointerType:'touch',isPrimary:true,pointerId:1});
  await trigger.dispatchEvent('click',{detail:1});
 }else await trigger.click({button:'right'});
 await page.locator('#diamondCameraDeviceMenu').waitFor();
 assert.equal(await page.evaluate(()=>toggles),0);
 assert.equal(await page.evaluate(()=>listings),1);
 assert.deepEqual(await page.evaluate(()=>chosen),[]);
 await page.getByRole('button',{name:touch?'Rear camera':'USB camera'}).click();
 await page.locator('#diamondCameraDeviceMenu').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>chosen.length),1);
 await page.waitForTimeout(1300);
 await trigger.click();assert.equal(await page.evaluate(()=>toggles),1);
 await trigger.press('Shift+F10');await page.locator('#diamondCameraDeviceMenu').waitFor();await page.keyboard.press('Escape');await page.locator('#diamondCameraDeviceMenu').waitFor({state:'detached'});
 await page.close();console.log('PASS camera picker '+width+'x'+height);
}
await browser.close();
