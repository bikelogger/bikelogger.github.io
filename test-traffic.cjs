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
fix(36,5,34.70023,90);assert.equal(m.speed,null)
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
