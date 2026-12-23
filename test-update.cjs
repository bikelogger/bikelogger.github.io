'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8')
const tick=()=>new Promise(r=>setImmediate(r))
async function workerTest(){
 const callbacks={},removed=[],assets=[]
 let skip=0,claimed=0
 const cache={addAll:async requests=>assets.push(...requests),match:async()=>undefined}
 const context={self:{registration:{scope:'https://site.example/'},addEventListener:(e,f)=>callbacks[e]=f,skipWaiting:async()=>{skip++},clients:{claim:async()=>{claimed++}}},caches:{open:async()=>cache,keys:async()=>['bike-logger-web:https://site.example/0.2.2','bike-logger-web:https://site.example/0.2.10','bike-logger-web:https://site.example/0.2.33','other'],delete:async k=>removed.push(k)},URL,Request,fetch:async()=>{}}
 vm.runInNewContext(read('sw.js'),context)
 let job;const waitUntil=p=>job=p
 callbacks.install({waitUntil});await job;assert.ok(assets.some(x=>x.url.endsWith('/index.html')))
 assert.ok(!assets.some(x=>x.url.includes('update.html')||x.url.includes('update-client.js')))
 let intercepted=false
 callbacks.fetch({request:{method:'GET',url:'https://site.example/update.html'},respondWith:()=>{intercepted=true}})
 assert.equal(intercepted,false)
 assert.equal(skip,0)
 let response
 callbacks.message({data:{type:'BIKELOGGER_VERSION'},ports:[{postMessage:m=>response=m}]})
 assert.equal(response.version,'0.2.33')
 callbacks.message({data:{type:'BIKELOGGER_ACTIVATE_UPDATE'},waitUntil});await job;assert.equal(skip,1)
 callbacks.activate({waitUntil});await job;assert.equal(claimed,1);assert.deepEqual(removed,['bike-logger-web:https://site.example/0.2.2','bike-logger-web:https://site.example/0.2.10'])
}
async function uiTest(){
 const nodes=Object.fromEntries(['offline','updateAvailable','checkUpdate','updateStatus'].map(id=>[id,{hidden:id==='updateAvailable',textContent:''}]))
 const navigation=[],alerts=[],reg={waiting:{},active:{},installing:null,addEventListener(){},update:async()=>{}}
 const scope={document:{getElementById:id=>nodes[id],addEventListener(){}},navigator:{onLine:true,serviceWorker:{controller:{},register:async()=>reg,ready:Promise.resolve(reg),addEventListener(){}}},location:{assign:u=>navigation.push(u)},alert:t=>alerts.push(t),Date,phase:'live',r:null,saved:true}
 vm.runInNewContext(read('offline.js'),scope);await tick()
 assert.equal(nodes.updateAvailable.hidden,false)
 nodes.updateAvailable.onclick();assert.equal(navigation.length,0)
 scope.phase='';scope.r={normal:{rows:['pending'],count:1,persisted:0}};nodes.updateAvailable.onclick();assert.equal(navigation.length,0)
 scope.r.normal={rows:[],count:1,persisted:1};nodes.updateAvailable.onclick();assert.deepEqual(navigation,['./update.html'])
}
async function automaticTest(){
 const events={},timers={},nodes={offline:{},updateAvailable:{},checkUpdate:{},updateStatus:{}}
 let promoted=0,reloads=0,dialog=true
 const worker={postMessage(m){assert.equal(m.type,'BIKELOGGER_ACTIVATE_UPDATE');promoted++}}
 const reg={waiting:worker,active:{},installing:null,addEventListener(){},update:async()=>{}}
 const scope={document:{hidden:false,getElementById:id=>nodes[id],addEventListener(){},querySelector:()=>dialog},window:{addEventListener(){}},
 navigator:{onLine:true,serviceWorker:{controller:{},register:async()=>reg,ready:Promise.resolve(reg),addEventListener:(k,cb)=>events[k]=cb}},
 setInterval:(f,ms)=>{timers[ms]=f},location:{reload:()=>reloads++},phase:'live',r:null,saved:true}
 vm.runInNewContext(read('offline.js'),scope);await tick()
 const check=timers[2500]
 dialog=false;check();assert.equal(promoted,0)
 scope.phase='';scope.saved=false;scope.r={};check();assert.equal(promoted,0)
 scope.saved=true;dialog=true;check();assert.equal(promoted,0)
 dialog=false;scope.LogFolder={busy:true};check();assert.equal(promoted,0)
 scope.LogFolder.busy=false;check();check();assert.equal(promoted,1)
 scope.phase='live';events.controllerchange();assert.equal(reloads,0)
 scope.phase='';scope.document.hidden=true;check();assert.equal(reloads,0)
 scope.document.hidden=false;check();check();assert.equal(reloads,1)
}
async function recoveryTest(){
 const nodes=Object.fromEntries(['apply','status','back'].map(id=>[id,{disabled:false,hidden:false,textContent:''}]))
 let clock=0,nav=null,promoted=0
 const reg={waiting:null,active:{},installing:null,update:async()=>{reg.waiting=worker}}
 const worker={state:'installed',postMessage(m,ports){
  if(m.type==='BIKELOGGER_VERSION')ports[0].postMessage({version:'0.2.33'})
  if(m.type==='BIKELOGGER_ACTIVATE_UPDATE'){promoted++;worker.state='activated';reg.active=worker;reg.waiting=null}
 }}
 class Channel{constructor(){this.port1={close(){}};this.port2={postMessage:v=>this.port1.onmessage({data:v})}}}
 const timers=new Map();let seq=0
 const scope={document:{getElementById:id=>nodes[id]},navigator:{onLine:true,serviceWorker:{register:async()=>reg}},location:{replace:p=>nav=p},Date:{now:()=>clock},MessageChannel:Channel,setTimeout:(f,ms)=>{let id=++seq;timers.set(id,f);setImmediate(()=>{if(timers.has(id)){timers.delete(id);clock+=ms;f()}});return id},clearTimeout:id=>timers.delete(id)}
 vm.runInNewContext(read('update-client.js'),scope)
 await nodes.apply.onclick()
 assert.equal(promoted,1);assert.equal(nav,'./');assert.match(nodes.status.textContent,/更新完了：0.2.33/)
 // Already active with no waiting worker: still opens app without forcing another activation.
 reg.update=async()=>{};nav=null;await nodes.apply.onclick();assert.equal(nav,'./');assert.equal(promoted,1)
 scope.navigator.onLine=false;nav=null;await nodes.apply.onclick();assert.equal(nav,null);assert.equal(nodes.apply.disabled,false)
}
;(async()=>{await workerTest();await uiTest();await automaticTest();await recoveryTest();console.log('Updater bypasses old cache, activates automatically when idle and protects active rides, dialogs and unsaved logs')})().catch(e=>{console.error(e);process.exitCode=1})
