'use strict'
const assert=require('node:assert/strict'),C=require('./traffic-core.js'),O=require('./traffic-osm.js')
const a={lat:34.7,lon:137.72},b={lat:34.7005,lon:137.72},here={lat:34.7001,lon:137.72}
function row(code,pts,approach=false){
 const r=Buffer.alloc((approach?1:4)+pts.length*8)
 if(approach)r.writeUInt8(pts.length);else{r.writeInt16BE(code);r.writeUInt16BE(pts.length,2)}
 let p=approach?1:4;for(const pt of pts){r.writeInt32BE(Math.round(pt.lat*1e6),p);r.writeInt32BE(Math.round(pt.lon*1e6),p+4);p+=8}return r
}
const buf=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
const base=Buffer.concat([row(40,[a,b]),row(400,[b]),Buffer.alloc(2)])
const idx=C.decode(buf(base));C.decode(buf(Buffer.concat([row(0,[b,a],true),Buffer.alloc(1)])),idx,true)
const path=[[.5,.7],[.5,.5],[.3,.5]]
assert.equal(idx.symbols(b,0,path).length,1);assert.equal(idx.symbols(b,0,[...path].reverse()).length,0);assert.equal(idx.symbols(b,90,path.slice(0,2)).length,0)
assert.equal(idx.passive(here,0).meters,44);assert.equal(idx.passive(here,180),null);assert.equal(idx.passive({lat:34.6999,lon:137.72},0),null);assert.equal(idx.passive({lat:34.7001,lon:137.721},0),null)
assert.equal(idx.notice(here,[a,b],0).meters,44);assert.equal(idx.notice(here,[b,a],0),null)
const rail=new C.Index();rail.stop(b,-1);rail.approach([b,a]);assert.ok(rail.symbols(b,0,[...path].reverse())[0].rail);assert.ok(rail.passive(here,0).rail)
assert.equal(idx.speed(here,0),40);assert.equal(idx.speed(here,180),40);assert.equal(idx.speed(here,90),null)
const m=new C.Monitor(),settings={speed:true,diagrams:true},nav={active:false,arrived:false}
const fix=(s,t,lat=here.lat,heading=0,acc=4)=>m.update(idx,{lat,lon:here.lon,acc,speed:s,t},heading,nav,settings,t)
assert.equal(fix(36,1),null);assert.equal(m.speed,null)
assert.equal(fix(36,1),null);assert.equal(m.speed,null)
const hit=fix(36,2,34.70015);assert.equal(m.speed,40);assert.equal(hit.meters,39);m.mark(hit)
assert.equal(fix(36,3,34.7002),null)
fix(0,4,34.70022,null);assert.equal(m.speed,40)
fix(36,5,34.70023,90);assert.equal(m.speed,40);fix(36,5.5,34.70023,90);assert.equal(m.speed,null)
fix(36,6,34.70024,0,18);assert.equal(m.notice,null)
const routeNav={active:true,arrived:false,route:[a,b],progress:0,turnMeters:15}
const p={...here,acc:4,speed:36,t:8};assert.equal(m.update(idx,p,0,routeNav,settings,8),null)
assert.equal(m.update(idx,p,0,routeNav,settings,12),null);assert.equal(m.notice,null)
idx.line(a,b,50);assert.equal(idx.speed(here,0),null,'conflicting limits hidden')
assert.throws(()=>C.decode(buf(base.subarray(0,-1))),/切れ/);assert.throws(()=>C.decode(buf(Buffer.concat([base,Buffer.alloc(1)]))),/余分/)
assert.ok(C.inJapan(a));assert.ok(!C.inJapan({lat:51.5,lon:-.12}))
assert.equal(O.maxspeed({maxspeed:'30 mph'}),48);assert.equal(O.maxspeed({maxspeed:'50','maxspeed:conditional':'30 @ wet'}),null)
const oa={lat:51.5,lon:-.12},ob={lat:51.5002,lon:-.12},oc={lat:51.5004,lon:-.12}
let osm=O.index([{type:'way',id:1,nodes:[1,2,3],geometry:[oa,ob,oc],tags:{highway:'residential',maxspeed:'30 mph'}},{type:'node',id:2,...ob,tags:{highway:'stop',direction:'forward'}}],oa)
assert.equal(osm.speed({lat:51.5001,lon:-.12},0),48);assert.ok(osm.notice(oa,[oa,ob,oc],0));assert.equal(osm.notice(oc,[oc,ob,oa],0),null)
assert.match(O.query(oa),/around:2000,51.500000,-0.120000/);assert.throws(()=>O.query(oa,2001))
console.log('Traffic: native roadbook tests, direction, distance, stationary speed hold, duplicate/stale GPS, conflict, strict binary, bounded OSM passed')
// Android 0.5.2. Speeds arrive in km/h, G is bounded for traffic only.
assert.equal(C.warningMeters(0,3,.2),30)
assert.equal(C.warningMeters(36,4,.2),44)
assert.equal(C.warningMeters(36,4,.1),69)
assert.equal(C.warningMeters(36,4,.4),44)
assert.equal(C.warningMeters(110,5,.05),250)
const point=m=>({lat:a.lat+m/111195,lon:a.lon}),large=new C.Index()
for(const m of [160,169,270])large.stop(point(m),0)
const route=[a,point(350)],guide={active:true,route,progress:0}
assert.deepEqual(large.notices(a,route,0).map(q=>q.meters),[160,169])
const trial=new C.Monitor()
const runAt=(t,s,options={})=>trial.update(large,{...point(s),speed:72,acc:3,t},0,guide,{stopVoice:true,decelG:.15,...options},t)
assert.equal(runAt(1,0,{stopVoice:false}),null)
const first=runAt(2,0);assert.equal(first.meters,160)
assert.ok(runAt(3,20),'retry before voice starts')
trial.mark(first);assert.equal(runAt(4,140),null)
assert.equal(runAt(5,156).meters,13)
const limits=new C.Monitor()
let value=30
function limit(t,speed=35){limits.update({speed:()=>value},{...a,speed,t,acc:3},0,nav,{speed:false,speedVoice:true},t);return limits.change}
assert.equal(limit(1),null);assert.equal(limit(2),null)
value=40;assert.equal(limit(3),null);assert.equal(limit(4),40);assert.equal(limits.speed,null)
assert.equal(limit(5,0),null);assert.equal(limit(6),null);assert.equal(limit(7),null)
const learner=new C.BrakeLearner()
for(const min of [1,4,6])for(const dt of [0,150,300])learner.observe(min*60000+dt,.1)
assert.equal(learner.finish(1199999,.2),null)
assert.ok(Math.abs(learner.finish(1200000,.2)-.15)<1e-6)
assert.equal(learner.finish(1440000,.2),null)

// A roadside sign 6m off-line requires a real corroborating approach on the route.
{
const side=(p,x)=>({...p,lon:p.lon+x/(111195*Math.cos(p.lat*Math.PI/180))})
const offset=new C.Index(),route=[point(0),point(50),point(100)]
const sign=side(point(80),6)
offset.stop(sign,12,side(point(60),2))
assert.equal(offset.notice(point(10),route,0).meters,70)
assert.equal(offset.notice(point(90),route.slice().reverse(),0),null)
for(const inbound of [null,side(point(60),6),point(85),point(20)]){
 const rejected=new C.Index()
 rejected.stop(sign,12,inbound)
 assert.equal(rejected.notice(point(10),route,0),null)
}
const domestic=new (require('./traffic-japan').Loader)(()=>{})
const official=new C.Index(),extra=new C.Index()
official.stop(point(95),0)
extra.stop(point(94),0);extra.stop(point(65),0)
domestic.index.use([official]);domestic.index.supplement(extra,false,true)
assert.deepEqual(domestic.index.notices(point(10),route,0).map(q=>q.meters),[55,85])
}

{
 const style=new C.RidingStyleLearner(),p={bank:20,decelG:.2}
 for(const m of [1,2,12])for(const dt of [0,150,300]){
  style.observeBank(m*60000+dt,-30)
  style.observe(m*60000+dt,.1)
 }
 assert.equal(style.result(1199999,p),null)
 const result=style.result(1200000,p)
 assert.equal(result.bank,25)
 assert.ok(Math.abs(result.decelG-.15)<1e-6)
 assert.equal(style.result(1320000,p),null)
 const bankOnly=new C.RidingStyleLearner()
 for(const m of [2,5,8])for(const dt of [0,200,300]){
  bankOnly.observeBank(m*60000+dt,80)
  bankOnly.observe(m*60000+dt,.02)
 }
 assert.deepEqual(bankOnly.result(1200000,p),{bank:40,decelG:null})
 const gap=new C.RidingStyleLearner()
 for(const m of [0,2,4])for(const dt of [0,299,301])gap.observeBank(m*60000+dt,40)
 assert.equal(gap.result(1200000,p),null)
}

// Regional speed layers are decoded once and filtered when a ride selects its vehicle.
const Japan=require('./traffic-japan')
const windowIndex=new Japan.Loader(()=>{}).index
const region=(...codes)=>C.decode(buf(Buffer.concat([...codes.map(v=>row(v,[a,b])),Buffer.alloc(2)])),undefined,false,true)
const split=region(1040,2050)
for(const [vehicle,part,limit,gray] of [
 ['bike',split,40,false],['car',split,50,false],['car',region(1040),null,false],
 ['bike',region(6040),40,true],['car',region(6040),40,false],
 ['bike',region(40),40,true],['car',region(12040),40,true],
 ['car',region(2040,2060),null,false],['bike',region(2050),null,false]
]){
 windowIndex.use([],[part],vehicle)
 assert.equal(windowIndex.speed(here,0),limit)
 assert.equal(windowIndex.reference,gray)
}
