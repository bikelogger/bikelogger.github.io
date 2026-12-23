'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const source=fs.readFileSync('log-folder.js','utf8')
const mode={mode:'readwrite'}
let saved=null,state='granted',picker,corrupt=false
const files=new Map()
const dir={
 name:'Ride logs',
 async requestPermission(opts){assert.equal(opts.mode,mode.mode);return state='granted'},
 async queryPermission(){return state},
 async getFileHandle(name,opts){
  if(!files.has(name)){
   if(!opts?.create)throw Object.assign(Error(),{name:'NotFoundError'})
   files.set(name,new Blob())
  }
  return {
   async getFile(){return files.get(name)},
   async createWritable(){
    let bytes
    return {async write(blob){bytes=blob},async close(){files.set(name,corrupt?new Blob([new Uint8Array(bytes.size)]):bytes)},async abort(){}}
   }
  }
 }
}
const indexedDB={open(){
 const req={result:{transaction(){
  const tx={objectStore:()=>({get:()=>({result:saved}),put:f=>{saved=f;return {}},delete:()=>{saved=null;return {}}})}
  queueMicrotask(()=>tx.oncomplete());return tx
 }}}
 queueMicrotask(()=>req.onsuccess());return req
}}
async function open(){
 const nodes={}
 const ctx={phase:'',indexedDB,window:{showDirectoryPicker:()=>picker()},navigator:{userActivation:{isActive:true}},
  document:{getElementById:id=>nodes[id]??={}}}
 const folder=vm.runInNewContext(source+'\nLogFolder',ctx)
 await folder.ready
 return {nodes,folder}
}
;(async()=>{
 const ride={id:new Date(2026,11,22,1,2,3).getTime(),vehicle:'bike'}
 const zip={blob:new Blob(['PK',new Uint8Array(90000)])}
 const first=await open()
 picker=()=>dir
 await first.nodes.zipFolder.onclick()
 assert.equal(saved,dir)
 picker=()=>{throw Object.assign(Error(),{name:'AbortError'})}
 await first.nodes.zipFolder.onclick()
 assert.equal(saved,dir)
 const {nodes,folder}=await open()
 assert.ok(folder.chosen)
 const base=folder.filename(ride)
 assert.equal(base,'BL261222_010203_BIKE')
 assert.equal(folder.filename({...ride,vehicle:'car'}),'BL261222_010203_CAR')
 files.set(base+'.zip','original')
 const send=folder.reserve(ride)
 assert.equal(folder.reserve(ride),null)
 assert.ok(folder.busy&&nodes.zipReset.disabled)
 assert.ok(await send(()=>zip))
 assert.equal(files.get(base+'.zip'),'original')
 assert.equal(files.get(base+'_1.zip'),zip.blob)
 assert.ok(!folder.busy)
 state='denied'
 let made=false
 assert.equal(await folder.reserve(ride)(()=>{made=true;return zip}),false)
 assert.ok(!made&&!nodes.zipGrant.hidden)
 state='prompt'
 assert.ok(await folder.reserve(ride)(()=>zip))
 corrupt=true
 assert.equal(await folder.reserve(ride)(()=>zip),false)
 assert.match(nodes.zipStatus.textContent,/失敗/)
 corrupt=false
 assert.ok(await folder.reserve(ride)(()=>zip),'retry after verification failure')
 assert.equal(await folder.reserve(ride)(()=>{throw Error('missing chunks')}),false)
 assert.ok(!folder.busy)
 await nodes.zipReset.onclick()
 assert.equal(saved,null)
 assert.equal(folder.reserve(ride),null)
 assert.equal(files.get(base+'.zip'),'original')
 console.log('ZIP folder: permission, restore, cancel, name collision, verification, error and reset passed')
})().catch(e=>{console.error(e);process.exitCode=1})
