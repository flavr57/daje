import {spawn} from 'child_process';import fs from 'fs';import os from 'os';import path from 'path';
// Uses CHROME_BIN if set, else a Playwright headless browser, else the installed Google Chrome.
const BIN=[process.env.CHROME_BIN,...fs.globSync(os.homedir()+'/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell').sort().reverse(),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&fs.existsSync(p));
if(!BIN){console.error('These tests need Google Chrome. Install it, or set CHROME_BIN to a Chromium browser.');process.exit(1)}
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function launch(dir=fs.mkdtempSync(path.join(process.env.TMPDIR||'/tmp','daje-'))){
 const p=spawn(BIN,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--hide-scrollbars','--no-first-run','--mute-audio'],{stdio:['ignore','ignore','pipe']});
 process.on('exit',()=>p.kill());setTimeout(()=>{console.error('browser watchdog: 80s');process.exit(1)},8e4).unref();
 const url=await new Promise((res,rej)=>{let b='';p.stderr.on('data',d=>{b+=d;const m=/ws:\/\/\S+/.exec(b);if(m)res(m[0])});setTimeout(()=>rej(new Error('no browser '+b)),15000)});
 const ws=new WebSocket(url);await new Promise(r=>ws.onopen=r);let id=0;const wait=new Map(),subs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const w=wait.get(m.id);wait.delete(m.id);m.error?w[1](new Error(m.error.message)):w[0](m.result)}else subs.forEach(f=>f(m))};
 const send=(method,params={},sessionId)=>new Promise((a,b)=>{wait.set(++id,[a,b]);ws.send(JSON.stringify({id,method,params,sessionId}))});
 async function page({w=393,h=852,dpr=2,mobile=true,dark=false}={}){
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const c=(m,p)=>send(m,p,sessionId),errors=[];subs.push(m=>{if(m.sessionId!==sessionId)return;if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(m.params.entry.text+' '+(m.params.entry.url||''))});
  await c('Page.enable');await c('Runtime.enable');await c('Network.enable');await c('Log.enable');
  await c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:dpr,mobile});if(mobile)await c('Emulation.setTouchEmulationEnabled',{enabled:true});
  await c('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:dark?'dark':'light'}]});
  const P={c,errors,async goto(u){await c('Page.navigate',{url:u});await sleep(900)},
   async ev(x){const r=await c('Runtime.evaluate',{expression:`(async()=>{${x}})()`,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);return r.result.value},
   async shot(f){const {data}=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(f,Buffer.from(data,'base64'))},
   async tap(x,y){for(const type of['mousePressed','mouseReleased'])await c('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})},
   async key(k){await c('Input.dispatchKeyEvent',{type:'keyDown',key:k,text:k.length===1?k:k==='Enter'?'\r':undefined,windowsVirtualKeyCode:k==='Enter'?13:k==='Escape'?27:undefined});await c('Input.dispatchKeyEvent',{type:'keyUp',key:k})},
   insets:i=>c('Emulation.setSafeAreaInsetsOverride',{insets:i}),offline:b=>c('Network.emulateNetworkConditions',{offline:b,latency:0,downloadThroughput:-1,uploadThroughput:-1}),close:()=>send('Target.closeTarget',{targetId})};return P}
 return{page,dir,send,close:async()=>{try{await send('Browser.close')}catch{}p.kill()}}}
