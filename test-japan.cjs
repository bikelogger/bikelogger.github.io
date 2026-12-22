'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),J=require('./traffic-japan'),C=require('./traffic-core')
const tokyo={lat:35.7,lon:139.7},fukuoka={lat:33.59,lon:130.4},sapporo={lat:43.06,lon:141.34},naha={lat:26.21,lon:127.68}
for(const p of [tokyo,sapporo,fukuoka,naha])assert.ok(J.regions(p).length)
const corridor=J.corridor([tokyo,fukuoka])
for(const id of [...J.regions(tokyo),...J.regions(fukuoka)])assert.ok(corridor.includes(id))
assert.equal(new Set(corridor).size,corridor.length)
const a=new C.Index(),b=new C.Index()
const q={lat:35.7005,lon:139.7}
a.stop(q,0,tokyo)
assert.equal(a.passive(tokyo,0).meters,56)
assert.equal(a.passive(tokyo,180),null)
assert.equal(a.passive({...tokyo,lon:139.701},0),null)
const step=()=>new Promise(r=>setImmediate(r))
async function test(){
 const calls=[]
 let pending,signal
 const load=(id,s,ahead)=>{
  calls.push(id)
  if(!ahead)return Promise.resolve(a)
  signal=s;return new Promise(resolve=>pending=resolve)
 }
 const d=new J.Loader(()=>{},load)
 const trip={active:true,route:[tokyo,fukuoka],progress:0}
 assert.equal(d.update(tokyo,trip,null),null)
 await step()
 const win=d.update(tokyo,trip,null)
 assert.equal(win.passive(tokyo,0).meters,56)
 assert.equal(calls.length,2)
 d.update(tokyo,{active:false},null);assert.ok(signal.aborted);pending(b);await step()
 assert.equal(calls.length,2)
 d.reset()
 assert.equal(win.parts.length,0)
 assert.ok(d.update(sapporo,{},b));d.reset();await step()
 assert.equal(d.loaded.size,0)
 // Read an actual shard, then simulate an offline restart.
 global.BikeLoggerInflate=require('./pako-inflate.js')
 const cache=new Map()
 global.caches={open:async()=>({match:async k=>cache.get(k)?.clone(),put:async(k,v)=>cache.set(k,v),keys:async()=>[...cache.keys()]})}
 global.fetch=async k=>new Response(fs.readFileSync(k))
 const key=J.regions(tokyo)[0]
 const idx=await J.read(key,{},false);assert.ok(idx.count)
 global.fetch=async()=>{throw Error('offline')}
 assert.equal((await J.read(key,{},false)).count,idx.count)
 const text=await cache.values().next().value.clone().text()
 const hash=require('node:crypto').createHash('sha256').update(text).digest('hex')
 const catalog={schema:1,month:'202611',release:'20270101',count:[...J.keys].filter(x=>x<10000000||x>=20000000).length,revision:hash,removed:[],changes:{[key]:hash}}
 const allowed=()=>true
 global.fetch=async()=>Response.json(catalog)
 assert.equal(await J.refresh(()=>false,true),undefined)
 assert.equal(await J.refresh(allowed,true),true)
 assert.equal(J.edition,'202611')
 global.fetch=async()=>new Response('invalid')
 assert.equal((await J.read(key,{},false)).previousEdition,true)
 global.fetch=async()=>new Response(text)
 assert.equal((await J.read(key,{},false)).count,idx.count)
 global.fetch=async()=>{throw Error('offline')}
 assert.equal((await J.read(key,{},false)).previousEdition,undefined)
 assert.equal(await J.refresh(allowed,true),false)
 assert.equal(J.edition,'202611')
 console.log('Japan: regional lookup, route changes, stop cancellation, passive direction, offline reuse passed')
}
test().catch(err=>{console.error(err);process.exitCode=1})
// Each prefectural capital should resolve to at least one regional source.
const cities=[[43.06,141.35],[40.82,140.74],[39.7,141.15],[38.27,140.87],[39.72,140.1],[38.25,140.34],[37.75,140.47],[36.34,140.45],[36.56,139.88],[36.39,139.06],[35.86,139.65],[35.61,140.12],[35.69,139.69],[35.45,139.64],[37.9,139.03],[36.7,137.21],[36.59,136.63],[36.06,136.22],[35.66,138.57],[36.65,138.18],[35.39,136.72],[34.98,138.38],[35.18,136.91],[34.73,136.51],[35.0,135.87],[35.02,135.76],[34.69,135.52],[34.69,135.18],[34.69,135.83],[34.23,135.17],[35.5,134.24],[35.47,133.05],[34.66,133.93],[34.4,132.46],[34.19,131.47],[34.07,134.56],[34.34,134.04],[33.84,132.77],[33.56,133.53],[33.59,130.42],[33.25,130.3],[32.75,129.87],[32.79,130.74],[33.24,131.61],[31.91,131.42],[31.56,130.56],[26.21,127.68]]
for(const [lat,lon] of cities)assert.ok(J.regions({lat,lon}).length)
