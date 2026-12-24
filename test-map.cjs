const assert=require('node:assert/strict'),map=require('./map.js'),{Timeline}=require('./replay-graph.js')
const a={lat:35.7,lon:139.7},b={lat:35.7004,lon:139.7},foreign={lat:45,lon:-73}
for(let z=4;z<=19;z++){const p=map.project(a,z),q=map.unproject(p.x,p.y,z);assert.ok(Math.abs(q.lat-a.lat)<1e-8);assert.ok(Math.abs(q.lon-a.lon)<1e-8)}
assert.ok(map.distance(a,b)>44&&map.distance(a,b)<45);assert.equal(map.bearing(a,b),0)
assert.ok(map.distance({lat:0,lon:179.999},{lat:0,lon:-179.999})<223)
assert.equal(map.effective('gsi_std',a,16),'gsi_std');assert.equal(map.effective('gsi_photo',a,16),'gsi_photo')
assert.equal(map.effective('gsi_photo',a,9),'osm');assert.equal(map.effective('gsi_std',foreign,16),'osm')
assert.equal(map.url('osm',4,-1,3),'https://tile.openstreetmap.org/4/15/3.png')
assert.equal(map.url('osm',4,0,-1),null)
assert.equal(map.url('gsi_photo',16,1,2),'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/16/1/2.jpg')
assert.equal(map.visibleTiles(384,384,100,100,4,0).length,1)
assert.ok(map.visibleTiles(512,512,420,220,4,45).length<=8)
const points=map.csvPoints(['2026,0,live,10,20,0,,,','2026,1,live,10,20,0,35.7,139.7,4','2026,2,live,12,20,44,35.7004,139.7,4','2026,3,live,12,0,44,,,'])
assert.equal(map.valid(points[0]),false);assert.equal(points[0].lastGpsIndex,-1);assert.equal(points[3].lastGpsIndex,2);assert.equal(points[2].heading,0)
assert.equal(map.components(points).length,1)
assert.match(map.kml(points,'a & b'),/a &amp; b/);assert.match(map.kml(points,'test'),/139.7,35.7,0 139.7,35.7004,0/)
assert.match(map.kml([a],'one'),/<Point>/)
const timeline=new Timeline(points,map)
assert.ok(timeline.usable);assert.ok(timeline.total>44);assert.ok(Math.abs(timeline.distanceAt(1.5)-timeline.total/2)<1e-6)
assert.equal(timeline.timeAt(timeline.total/2),1.5)
assert.equal(new Timeline([{...a,t:0},{...a,t:10}],map).usable,false)
assert.equal(new Timeline([{...a,t:0},{...foreign,t:25}],map).usable,false)
assert.equal(map.components([{...a,t:0},{...foreign,t:25}]).length,2)
console.log('Map projection, rotated viewport, provider fallback, CSV, KML, distance graph and GPS gap tests passed')

// Long-press selection uses CSS coordinates, including rotated/180° mounting.
// Timers and pointer events are deterministic; no browser/network is needed.
{
 const before={setTimeout:global.setTimeout,clearTimeout:global.clearTimeout,document:global.document}
 let timers=new Map(),next=0,handlers={},picked=[],allowed=true,visible=true,inverted=false
 global.setTimeout=(fn,ms)=>{assert.equal(ms,550);timers.set(++next,fn);return next}
 global.clearTimeout=id=>timers.delete(id)
 global.document={body:{classList:{contains:c=>c==='inverted'&&inverted}}}
 const canvas={getContext:()=>({}),getBoundingClientRect:()=>({left:20,top:40,width:300,height:200}),addEventListener:(k,f)=>handlers[k]=f,setPointerCapture(){}}
 const view=new map.View({canvas,active:()=>visible,onLongPress:p=>picked.push(p),canLongPress:()=>allowed,headingUp:false})
 view.center={...a};view.schedule=()=>{}
 const fire=(key,x=170,y=140,id=1)=>handlers[key]({pointerId:id,clientX:x,clientY:y,button:0,preventDefault(){}})
 const expire=()=>{for(const [id,f] of [...timers]){timers.delete(id);f()}}
 const close=(x,y)=>assert.ok(map.distance(x,y)<.01)
 const release=()=>fire('pointerup')
 try{
  close(view.pointAt(170,140),a)
  const expected=view.pointAt(230,140)
  assert.ok(expected.lon>a.lon)
  fire('pointerdown',230,140);fire('pointermove',234,143);expire();assert.equal(picked.length,1);close(picked[0],expected)
  fire('pointermove',250,160);close(view.center,a);release()
  // Short tap, natural drag including accumulated jitter, and pinch do not select.
  fire('pointerdown');release();expire();assert.equal(picked.length,1)
  fire('pointerdown');fire('pointermove',175,143);fire('pointermove',195,140);expire();release();assert.equal(picked.length,1);assert.ok(view.center.lon<a.lon)
  view.center={...a};fire('pointerdown');fire('pointerdown',220,140,2);fire('pointermove',265,140,2);expire();fire('pointerup',265,140,2);release();assert.equal(picked.length,1)
  for(const event of ['pointercancel','lostpointercapture']){fire('pointerdown');fire(event);expire();assert.equal(picked.length,1)}
  allowed=false;fire('pointerdown');expire();release();assert.equal(picked.length,1);allowed=true
  fire('pointerdown');visible=false;expire();release();assert.equal(picked.length,1);visible=true
  fire('pointerdown');view.center=b;expire();release();assert.equal(picked.length,1)
  view.center={...a};view.angle=90
  assert.ok(view.pointAt(230,140).lat<a.lat)
  inverted=true;assert.ok(view.pointAt(230,140).lat>a.lat)
  fire('pointerdown',230,140);expire();release();assert.equal(picked.length,2);close(picked.at(-1),view.pointAt(230,140))
 }finally{Object.assign(global,before)}
 console.log('Map long press: exact coordinate, rotation, inverted mount, jitter, tap, drag, pinch, cancel and safety guard OK')
}

// Android guidance follows the rider at 30% across, including heading-up.
// The same screen-to-map projection is used for touches and the first pan.
{
 const v=Object.create(map.View.prototype)
 Object.assign(v,{canvas:{getBoundingClientRect:()=>({width:400,height:450,left:0,top:0})},center:a,zoom:16,follow:true,guidance:true})
 for(const angle of [0,90,137,180,270]){
  v.angle=angle
  assert.ok(map.distance(v.pointAt(120,225),a)<.01)
 }
 v.follow=false
 assert.ok(map.distance(v.pointAt(200,225),a)<.01)
 v.follow=true;v.guidance=false
 assert.ok(map.distance(v.pointAt(200,225),a)<.01)
}
for(const sign of [-1,1]){
 assert.deepEqual([0,.099,.1,.219,.22].map(n=>map.poseIndex(sign*n,'car')),[0,0,1,1,2])
 assert.deepEqual([0,4.99,5,19.99,20].map(n=>map.poseIndex(sign*n,'bike')),[0,0,1,1,2])
 assert.equal(map.mirrorPose('car',sign),sign>0)
 assert.equal(map.mirrorPose('bike',sign),sign<0)
}

// A long drive releases old images, while large, simultaneous views stay pinned.
{
 const scope={Image:class{},setTimeout(){},clearTimeout(){},addEventListener(k,cb){this[k]=cb}}
 require('node:vm').runInNewContext(require('node:fs').readFileSync('map.js','utf8'),scope)
 const m=scope.BikeMap,live={active:()=>true},junction={active:()=>true}
 function load(i){
  const tile=m.tile('tile'+i)
  if(tile.state==='loading')tile.image.onload()
  return tile
 }
 const old=load(0)
 old.ink={width:256,height:256}
 const overlay=old.ink
 for(let i=1;i<150;i++)load(i)
 assert.equal(overlay.width,0)
 assert.notEqual(load(0),old)
 const render=(v,n,start)=>m.paintTiles(v,()=>Array.from({length:n},(_,i)=>load(start+i)))
 const a=render(live,30,201),b=render(junction,24,301)
 scope.blur()
 render(live,30,201).forEach((v,i)=>assert.equal(v,a[i]))
 render(junction,24,301).forEach((v,i)=>assert.equal(v,b[i]))
 junction.active=()=>false
 scope.blur()
 assert.notEqual(load(301),b[0])
 assert.equal(load(201),a[0])
}
