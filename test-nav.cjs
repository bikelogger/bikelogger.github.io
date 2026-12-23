const assert=require('node:assert/strict'),N=require('./nav-core.js'),G=require('./map.js')
const a={lat:35,lon:139},p=(x,y=0)=>({lat:a.lat+y/111195,lon:a.lon+x/(111195*Math.cos(a.lat*Math.PI/180))})
function encode(points){let lat=0,lon=0,out='';const code=n=>{n=n<0?-n*2-1:n*2;let s='';while(n>=32){s+=String.fromCharCode((n%32+32)+63);n=Math.floor(n/32)}return s+String.fromCharCode(n+63)}
 for(const pt of points){const l=Math.round(pt.lat*1e6),o=Math.round(pt.lon*1e6);out+=code(l-lat)+code(o-lon);lat=l;lon=o}return out}
function trip(legs,turns=[]){return {trip:{status:0,summary:{length:1,time:120},legs:legs.map((line,i)=>({shape:encode(line),maneuvers:turns[i]||[]}))}}}
const base=N.request([a,p(100)],'normal',{tolls:true,ferries:true,living:true},-10)
assert.equal(base.costing,'motorcycle');assert.equal(base.locations[0].heading,350)
assert.deepEqual(base.costing_options.motorcycle,{use_ferry:0,use_trails:0,maneuver_penalty:25,use_tolls:0,use_living_streets:0})
assert.deepEqual(N.request([a,p(100)],'short',{tolls:true,ferries:true}).costing_options.motorcycle,{use_ferry:1,use_trails:0,shortest:true})
assert.equal(N.request([a,p(100)],'curvy').costing_options.motorcycle.use_curvature,1)
assert.throws(()=>N.request(Array(12).fill(a)))
const line=[p(0),p(50),p(100),p(150),p(200,50),p(200,100),p(200,200)]
const t={type:13,instruction:'左折',begin_shape_index:3,bearing_before:90,bearing_after:0}
const r=N.parseTrip(trip([line],[[t]]),2)
assert.equal(r.points.length,7);assert.equal(N.turnDegrees(r.turns[0]),-90);assert.equal(N.turnText(r.turns[0]),'左90°')
assert.throws(()=>N.parseTrip(trip([line]),3));assert.throws(()=>N.decode('_'))
const two=N.parseTrip(trip([[p(0),p(100),p(200)],[p(200),p(300),p(400)]]),3)
assert.equal(two.points.length,5);assert.equal(two.roadStops[0].shapeIndex,2);assert.equal(two.roadStops[1].shapeIndex,4)
assert.equal(N.goalFixes(5,40,40,40,1,4,1),0);assert.equal(N.goalFixes(5,40,40,40,1,4,0),2);assert.equal(N.goalFixes(10,280,120,280,100,0,0),4);assert.equal(N.goalFixes(30,20,20,20,0,1,0),0)
assert.equal(N.finalCue(19,10,5),true);assert.equal(N.finalCue(25,10,5),false);assert.equal(N.finalCue(7,0,5),false)
const tr=new N.Tracker(r,line.at(-1),0);const f=(pt,speed=36,acc=5)=>({...pt,speed,acc})
const d=tr.fix(f(p(135)),1000);assert.ok(d.instruction.includes('左'));assert.ok(d.diagram?.line.length>=2);assert.deepEqual(d.diagram.center,r.points[3]);assert.ok(Math.abs(d.diagram.heading-90)<.1);assert.ok(d.diagram.marker[1]>.5);assert.ok(d.events.some(e=>e.urgent&&e.text==='ひだり'))
assert.ok(!tr.fix(f(p(140)),2000).events.some(e=>e.urgent))
const sparse=N.parseTrip(trip([[p(0),p(1000)]]),2),m=N.projection(sparse,p(500),0)
assert.ok(m.off<1,'sparse straight segment should not be off route')
const s=new N.Tracker(sparse,p(1000),0)
for(let i=0;i<6;i++)assert.notEqual(s.fix(f(p(500)),i*1000).event,'offroute')
for(let i=0;i<4;i++)assert.notEqual(s.fix(f(p(500,150)),(i+6)*1000).event,'offroute')
assert.equal(s.fix(f(p(500,150)),10000).event,'offroute')
const replayTracker=new N.Tracker(sparse,p(1000),0,true)
for(let i=0;i<12;i++){const d=replayTracker.fix(f(p(500,150)),i*1000);assert.notEqual(d.event,'offroute');assert.ok(!d.events.some(e=>e.text.includes('外れ')))}
const w=new N.Tracker(two,p(400),1)
assert.notEqual(w.fix(f(p(195)),1000).event,'waypoint');assert.equal(w.fix(f(p(200)),2000).event,'waypoint')
const final=new N.Tracker(sparse,p(1000),0).fix(f(p(500)),2000);assert.equal(final.finalApproach,true);assert.ok(Math.abs(final.turnMeters-500)<1);
const g=new N.Tracker(sparse,p(1000),0);assert.notEqual(g.fix(f(p(980,0),0),1000).event,'arrived');assert.equal(g.fix(f(p(990,0),0),2000).event,'arrived')
const found=N.photonResults({features:[{geometry:{coordinates:[139,35]},properties:{name:'別の候補'}},{geometry:{coordinates:[140,36]},properties:{name:'目的地 A',city:'市'}}]},'目的地',a)
assert.equal(found[0].name,'目的地 A');assert.equal(found[0].address,'市');assert.ok(G.valid(found[0]))
console.log('Native route profiles, polyline6 and leg validation, turn cue, sparse road, GPS arrival and waypoint tests passed')

assert.deepEqual(N.request([a,p(100)],'curvy',{tolls:true,ferries:true,living:true},-10,'car').costing_options,{auto:{use_ferry:0,maneuver_penalty:25,use_tolls:0,use_living_streets:0}})
assert.equal(N.request([a,p(100)],'time',{},null,'car').costing,'auto')
assert.deepEqual(N.request([a,p(100)],'short',{tolls:true},null,'car').costing_options,{auto:{use_ferry:1,shortest:true}})
console.log('Native CAR costing auto, motorcycle-only curvature fallback, separate avoidance options OK')
{
 const m=new N.JunctionMotion()
 assert.equal(m.update(1,100,10,5,1000),100)
 assert.ok(Math.abs(m.update(1,92,10,5,2000)-90)<1)
 assert.equal(m.update(1,20,0,5,6200),20)
 assert.equal(m.update(2,200,10,5,7200),200)
 const loop=[p(-70,-70),p(70,-70),p(70,70),p(-70,70),p(-70,-70)]
 const inside=N.streetBlock(a,[loop])
 assert.ok(inside(p(22,12))&&!inside(p(100,10)))
 assert.equal(N.streetBlock(a,[loop.slice(1)]),null)
}
