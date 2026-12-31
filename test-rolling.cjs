'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const core=require('./traffic-core.js')
const m=new core.Monitor(),settings={speed:true,diagrams:true,stopVoice:false}
let value=40,rail=true
const data={speed:()=>value,passive:()=>({point:{lat:35,lon:137},rail,meters:15})}
function fix(t,speed,lat=35,h=0){m.update(data,{lat,lon:137,acc:5,speed,t},h,{active:false},settings,t)}
fix(1,30);fix(2,25);assert.equal(m.speed,40);assert.equal(m.notice,null)
value=null;rail=false
fix(3,12);fix(4,10);assert.equal(m.speed,40);assert.equal(m.notice.meters,15)
fix(5,0,35,null);assert.equal(m.speed,40)
fix(6,4,35.001,null);assert.equal(m.speed,null);assert.equal(m.notice,null)
const read=n=>fs.readFileSync(n,'utf8')
const memory=new Map(),deleted=[]
const localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}
const rotate=vm.runInNewContext(read('ride.js').split('async function rotateRide')[1].split('function save(')[0].replace(/^/,'(async function rotateRide')+')',{localStorage,prefix:'blweb1:',DetailStore:{driver:{remove:id=>deleted.push(id)}}})
const controls={},files=new Map(),prefs=new Map()
let fail=false
const folder={name:'logs',queryPermission:async()=>'granted',removeEntry:async name=>files.delete(name),
 async getFileHandle(name,opts){
  if(!files.has(name)){
   if(!opts?.create)throw Object.assign(Error(),{name:'NotFoundError'})
   let blob=new Blob()
   files.set(name,{name,getFile:async()=>blob,isSameEntry:async h=>files.get(name)===h,
    createWritable:async()=>({write:async b=>{blob=fail?new Blob(['bad']):b},close:async()=>{},abort:async()=>{}})})
  }
  return files.get(name)
 }}
prefs.set('folder',folder)
const indexedDB={open(){const r={result:{transaction(){
 const tx={objectStore:()=>({get:k=>({result:prefs.get(k)}),put:(v,k)=>({result:prefs.set(k,v)})})}
 queueMicrotask(()=>tx.oncomplete());return tx
}}};queueMicrotask(()=>r.onsuccess());return r}}
const launch=()=>vm.runInNewContext(read('log-folder.js')+';LogFolder',{phase:'',window:{showDirectoryPicker:async()=>folder},navigator:{userActivation:{isActive:true}},document:{getElementById:id=>controls[id]??={}},indexedDB,localStorage})
const log=launch()
;(async()=>{
 await log.ready
 async function add(id,overwrite,persisted=1){
  const x={id,overwrite,normal:{persisted},normalLog:true}
  memory.set('blweb1:'+id,JSON.stringify(x));await rotate(x)
 }
 await add(1,true);await add(2,false);await add(3,true,0)
 assert.ok(memory.has('blweb1:1'))
 await add(4,true)
 assert.ok(memory.has('blweb1:2')&&!memory.has('blweb1:1')&&memory.has('blweb1:4'))
 assert.deepEqual(deleted,[1,-1,'events:1'])
 const save=(id,overwrite=true,auto=true)=>log.reserve({id,overwrite},auto)(async()=>({blob:new Blob(['zip'])}))
 await save(1000);const first=[...files.keys()][0]
 await save(2000,false);await save(3000,true,false)
 fail=true;assert.equal(await save(4000),false);assert.ok(files.has(first))
 fail=false;assert.equal(await save(5000),true);assert.ok(!files.has(first))
 assert.ok(files.has(log.filename({id:2000})+'.zip')&&files.has(log.filename({id:3000})+'.zip'))
 // STOP can have transient activation even in an installed PWA.
 let prompts=0
 folder.requestPermission=async()=>{prompts++;return 'granted'}
 const count=files.size
 for(const state of ['prompt','prompt','denied']){
  folder.queryPermission=async()=>state
  assert.equal(await save(6000),null)
  assert.equal(controls.zipGrant.hidden,false)
  assert.equal(files.size,count)
  assert.equal(prompts,0)
  assert.equal(log.busy,false)
 }
 folder.queryPermission=async()=>'prompt'
 assert.equal(await save(7000,true,false),false)
 assert.equal(prompts,0)
 await controls.zipGrant.onclick()
 assert.equal(log.writable,true)
 assert.equal(prompts,1)
 folder.queryPermission=async()=>'granted'
 await controls.zipGrant.onclick()
 assert.equal(await save(8000),true)
 assert.equal(await save(9000),true)
 assert.equal(controls.zipGrant.hidden,true)
 assert.equal(prompts,1)
 // Select a folder with an existing grant and restore it without another prompt.
 prefs.delete('folder')
 const fresh=launch()
 await fresh.ready
 await controls.zipFolder.onclick()
 assert.equal(prefs.get('folder'),folder)
 const restarted=launch()
 await restarted.ready
 assert.equal(restarted.writable,true)
 assert.equal(await restarted.reserve({id:10000},true)(async()=>({blob:new Blob(['zip'])})),true)
 assert.equal(prompts,1)
 console.log('Verified rolling log rotation, archives, failed writes, passive stop and low-speed limits')
})().catch(e=>{console.error(e);process.exitCode=1})
