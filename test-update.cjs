'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8')
const tick=()=>new Promise(r=>setImmediate(r))
async function workerTest(){
 const callbacks={},removed=[],assets=[]
 let skip=0,claimed=0,stale=true
 const cache={addAll:async requests=>assets.push(...requests),match:async url=>({text:async()=>stale?'old':read(new URL(url).pathname.slice(1))})}
 const context={self:{registration:{scope:'https://site.example/'},addEventListener:(e,f)=>callbacks[e]=f,skipWaiting:async()=>{skip++},clients:{claim:async()=>{claimed++}}},caches:{open:async()=>cache,keys:async()=>['bike-logger-web:https://site.example/0.2.2','bike-logger-web:https://site.example/0.2.10','bike-logger-web:https://site.example/0.2.78','other'],delete:async k=>removed.push(k)},URL,Request,fetch:async()=>{}}
 vm.runInNewContext(read('sw.js'),context)
 let job;const waitUntil=p=>job=p
 callbacks.install({waitUntil});await assert.rejects(job,/Incomplete/);assert.equal(skip,0)
 stale=false;callbacks.install({waitUntil});await job
 assert.ok(assets.some(x=>x.url.endsWith('/index.html?bl=0.2.78')))
 assert.ok(assets.some(x=>x.url.endsWith('/radio.js?bl=0.2.78')))
 assert.equal(skip,1)
 assert.ok(!assets.some(x=>x.url.includes('update.html')||x.url.includes('update-client.js')))
 let intercepted=false
 callbacks.fetch({request:{method:'GET',url:'https://site.example/update.html'},respondWith:()=>{intercepted=true}})
 assert.equal(intercepted,false)
 callbacks.fetch({request:{method:'GET',url:'https://station.example/live.mp3'},respondWith:()=>{intercepted=true}})
 assert.equal(intercepted,false,'radio is never cached by the worker')
 let response
 callbacks.message({data:{type:'BIKELOGGER_VERSION'},ports:[{postMessage:m=>response=m}]})
 assert.equal(response.version,'0.2.78')
 callbacks.message({data:{type:'BIKELOGGER_ACTIVATE_UPDATE'},waitUntil});await job;assert.equal(skip,2)
 callbacks.activate({waitUntil});await job;assert.equal(claimed,1);assert.deepEqual(removed,['bike-logger-web:https://site.example/0.2.2','bike-logger-web:https://site.example/0.2.10'])
}
async function automaticTest(){
 function app({version='0.2.78',dialog='opening',phase='',offline=false}={}){
  let checks=0,reloads=0
  const events={},timers={},nodes={offline:{},checkUpdate:{},updateStatus:{},mainDestination:{value:''}}
  const controller={postMessage(m,ports){
   assert.equal(m.type,'BIKELOGGER_VERSION')
   ports[0].postMessage({version})
  }}
  class Channel{constructor(){this.port1={close(){}};this.port2={postMessage:v=>this.port1.onmessage({data:v})}}}
  const listen=(k,cb)=>events[k]=cb
  const reg={active:{state:'activated'},installing:null,waiting:null,addEventListener:listen,update:async()=>{checks++}}
  const sw={controller,register:async(path,options)=>{assert.equal(options.updateViaCache,'none');return reg},addEventListener:listen}
  const scope={APP_VERSION:'0.2.78',MessageChannel:Channel,document:{hidden:false,getElementById:id=>nodes[id],addEventListener:listen,
    querySelector:selector=>dialog&&!selector.includes(':not(#'+dialog+')')},window:{addEventListener:listen},
    navigator:{onLine:!offline,serviceWorker:sw},setTimeout,clearTimeout,setInterval:(f,ms)=>timers[ms]=f,
    location:{reload:()=>reloads++},phase,r:null,saved:true}
  vm.runInNewContext(read('offline.js'),scope)
  return {events,scope,nodes,reg,run:()=>timers[1000](),checks:()=>checks,reloads:()=>reloads,
   change:()=>{version='9.9.9';events.controllerchange()},close:()=>{dialog=null;events.close()}}
 }
 let a=app();await tick();assert.equal(a.checks(),1);assert.equal(a.reloads(),0)
 a.change();a.run();assert.equal(a.reloads(),1,'upgrade during splash requires no input and reloads once')
 a=app({version:'9.9.9',dialog:null});await tick();assert.equal(a.reloads(),1,'missed controllerchange')
 a=app({phase:'live'});await tick();a.change();a.run();assert.equal(a.reloads(),0)
 a.scope.phase='';a.scope.saved=false;a.scope.r={};a.run();assert.equal(a.reloads(),0)
 a.scope.saved=true;a.scope.r.normal={rows:['unsaved']};a.run();assert.equal(a.reloads(),0)
 a.scope.r=null;a.scope.LogFolder={busy:true};a.run();assert.equal(a.reloads(),0)
 a.scope.LogFolder.busy=false;a.scope.document.hidden=true;a.run();assert.equal(a.reloads(),0)
 a.scope.document.hidden=false;a.nodes.mainDestination.value='draft';a.run();assert.equal(a.reloads(),0)
 a.nodes.mainDestination.value='';a.scope.Radio={active:true};a.run();assert.equal(a.reloads(),0)
 a.scope.Radio.active=false;a.run();assert.equal(a.reloads(),1)
 a=app({dialog:'viewer'});await tick();a.change();assert.equal(a.reloads(),0);a.close();assert.equal(a.reloads(),1)
 a=app({dialog:'preferences'});await tick();a.change();assert.equal(a.reloads(),0)
 await a.nodes.checkUpdate.onclick();assert.equal(a.reloads(),1,'one click without recovery page')
 a=app({offline:true});await tick();assert.equal(a.checks(),0)
 a.scope.navigator.onLine=true;a.events.online();await tick();assert.equal(a.checks(),1)
}
async function recoveryTest(){
 const nodes=Object.fromEntries(['apply','status','back'].map(id=>[id,{disabled:false,hidden:false,textContent:''}]))
 let clock=0,nav=null,promoted=0
 const reg={waiting:null,active:{},installing:null,update:async()=>{reg.waiting=worker}}
 const worker={state:'installed',postMessage(m,ports){
  if(m.type==='BIKELOGGER_VERSION')ports[0].postMessage({version:'0.2.78'})
  if(m.type==='BIKELOGGER_ACTIVATE_UPDATE'){promoted++;worker.state='activated';reg.active=worker;reg.waiting=null}
 }}
 class Channel{constructor(){this.port1={close(){}};this.port2={postMessage:v=>this.port1.onmessage({data:v})}}}
 const timers=new Map();let seq=0
 const scope={document:{getElementById:id=>nodes[id]},navigator:{onLine:true,serviceWorker:{register:async()=>reg}},location:{replace:p=>nav=p},Date:{now:()=>clock},MessageChannel:Channel,setTimeout:(f,ms)=>{let id=++seq;timers.set(id,f);setImmediate(()=>{if(timers.has(id)){timers.delete(id);clock+=ms;f()}});return id},clearTimeout:id=>timers.delete(id)}
 vm.runInNewContext(read('update-client.js'),scope)
 await nodes.apply.onclick()
 assert.equal(promoted,1);assert.equal(nav,'./');assert.match(nodes.status.textContent,/更新完了：0.2.78/)
 // Already active with no waiting worker: still opens app without forcing another activation.
 reg.update=async()=>{};nav=null;await nodes.apply.onclick();assert.equal(nav,'./');assert.equal(promoted,1)
 scope.navigator.onLine=false;nav=null;await nodes.apply.onclick();assert.equal(nav,null);assert.equal(nodes.apply.disabled,false)
}
;(async()=>{await workerTest();await automaticTest();await recoveryTest();console.log('Updater bypasses old cache, activates automatically when idle and protects active rides, dialogs and unsaved logs')})().catch(e=>{console.error(e);process.exitCode=1})
