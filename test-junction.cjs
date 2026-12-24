'use strict'
const assert=require('node:assert/strict'),J=require('./junction.js'),G=require('./map.js'),N=require('./nav-core.js')
const origin={lat:35,lon:139},p=(x,y)=>({lat:origin.lat+y/111195,lon:origin.lon+x/(111195*Math.cos(origin.lat*Math.PI/180))})
const pts=[p(-200,0),p(-80,0),p(-35,0),origin,p(0,80),p(0,200)]
const distances=[0];for(let i=1;i<pts.length;i++)distances.push(distances[i-1]+G.distance(pts[i-1],pts[i]))
const route={points:pts,distances}
const diagram=N.junction(route,3,distances[3]-25)
assert.equal(diagram.heading,90);assert.deepEqual(diagram.center,origin)
assert.ok(diagram.marker[1]>.5);assert.ok(diagram.line.at(-1)[0]<0,'true diagonal/long segments are clipped by canvas, not clamped')
const relative=J.screen([.5,.5],340,170);assert.deepEqual(relative,[170,85])
// Project turn/route points through the native raster transform and verify
// the overlay agrees with the real local route in both panel shapes.
for(const [w,h] of [[170,170],[340,170],[170,340]]){
 const g=J.geometry(origin,diagram.heading,w,h);assert.ok(g.tiles.length>0&&g.tiles.length<=12)
 const next=G.project(p(0,80),16),dx=(next.x-g.world.x)*g.scale,dy=(next.y-g.world.y)*g.scale
 const rad=-g.heading*Math.PI/180,x=w/2+dx*Math.cos(rad)-dy*Math.sin(rad),y=h/2+dx*Math.sin(rad)+dy*Math.cos(rad)
 const q=J.screen(diagram.line.at(-2),w,h)
 assert.ok(Math.hypot(q[0]-x,q[1]-y)<.25,'raster alignment')
}
assert.equal(J.inkAlpha(255,255,255),0);assert.equal(J.inkAlpha(0,0,0),255);assert.ok(J.inkAlpha(180,0,0)>200)
assert.equal(J.rasterEligible({diagram,turnMeters:2500}),true);assert.equal(J.rasterEligible({diagram,turnMeters:2501}),false)
assert.equal(J.hasCard({finalApproach:true,turnMeters:30}),true);assert.equal(J.hasCard(null),false)
assert.equal(J.distanceLabel(1732),'1.7km');assert.equal(J.distanceLabel(30.3),'30m')
// Real renderer, no external tiles: route remains visible; credits/status
// switch based only on actual tile result.
const methods=[],ctx=new Proxy({},{get:(o,k)=>o[k]??((...args)=>methods.push([k,...args])),set:(o,k,v)=>{o[k]=v;return true}})
const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:200,height:150})},credits={dataset:{}},status={}
const view=new J.View({canvas,credits,status,active:()=>false});view.data={diagram,turnMeters:50,turnDirection:'左'}
const tile=G.tile;try{
 let calls=0;G.tile=()=>{calls++;return {state:'error'}}
 view.draw();assert.ok(calls>0);assert.ok(methods.some(x=>x[0]==='stroke'));assert.equal(status.textContent,'地図未取得・経路表示')
 methods.length=0;calls=0;view.data.turnMeters=2600;view.draw();assert.equal(calls,0);assert.ok(methods.some(x=>x[0]==='stroke'))
 view.set({finalApproach:true,turnMeters:30});assert.equal(view.data.diagram,diagram)
}finally{G.tile=tile}
console.log('Roadbook fixed approach rotation, raster alignment, ink mask, bounded tiles, route-only fallback and G display OK')
// Ground and overlays stay aligned at local zoom; the badge floats
// clear of the rider while its tip stays at the actual destination.
const goal=N.goalDiagram(route,p(12,200),{...p(0,0),acc:4},200)
assert.equal(goal.zoom,16)
const world=J.geometry(goal.center,goal.heading,200,150,goal.zoom)
const car=G.project(origin,goal.zoom),divisor=2**(16-goal.zoom)
assert.ok(Math.abs((car.y-world.world.y)*world.scale-(goal.marker[1]-.5)*150/divisor)<.25)
try{
 const zooms=[]
 G.tile=url=>{zooms.push(url);return {state:'ready',image:{}}}
 view.source='osm';view.data={finalApproach:true,turnMeters:200,diagram:goal}
 methods.length=0;view.draw()
 assert.ok(zooms.length&&zooms.every(url=>url.includes('/'+goal.zoom+'/')))
 assert.ok(methods.some(x=>x[0]==='drawImage'))
 assert.ok(methods.some(x=>x[0]==='stroke'))
 assert.ok(methods.some(x=>x[0]==='translate'&&x[2]>75))
 assert.ok(!methods.some(x=>x[0]==='fillText'&&x[1]==='G'))
 view.data.diagram=N.goalDiagram(route,p(12,200),{...p(0,190),acc:4},10)
 methods.length=0;view.draw()
 assert.ok(methods.some(x=>x[0]==='moveTo'&&x[1]===100&&x[2]===75))
 assert.ok(methods.some(x=>x[0]==='fillText'&&x[1]==='G'&&x[2]!==100&&x[3]<75))
}finally{G.tile=tile}

// Arrival keeps the background, route and selected pin, even after the GPS moves.
try{
 G.tile=()=>({state:'ready',image:{}})
 const goal=p(75,200),tracker=new N.Tracker({...route,turns:[]},goal,0)
 const card=tracker.arrivalCard({...p(0,190),acc:5})
 view.set(card);methods.length=0;view.draw()
 const draw=methods.map(x=>x[0])
 assert.ok(draw.includes('drawImage')&&draw.includes('lineTo')&&draw.indexOf('drawImage')<draw.indexOf('fillText'))
 assert.ok(methods.some(x=>x[0]==='fillText'&&x[1]==='G'))
 assert.deepEqual(card.diagram.center,goal)
 assert.deepEqual(card.diagram.pin,[.5,.5])
 assert.notDeepEqual(card.diagram.line.at(-1),card.diagram.pin)
 const next=tracker.arrivalCard({...p(60,200),acc:5})
 assert.notDeepEqual(next.diagram.marker,card.diagram.marker)
 assert.deepEqual(next.diagram.pin,card.diagram.pin)
}finally{G.tile=tile}
