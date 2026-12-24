// Browser Canvas port of BikeLoggerLiveNativeMap's viewport and BikeLoggerMapSources.
// Tile rendering is independent of GPS/IMU acquisition, with viewport-only requests.
(function(root){
 'use strict'
 const TILE=256,R=Math.PI/180,finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mod=(a,b)=>((a%b)+b)%b
 const valid=p=>!!p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180
 const world=z=>TILE*2**z
 function project(p,z){const n=world(z),phi=clamp(p.lat,-85.05112878,85.05112878)*R;return {x:(p.lon+180)/360*n,y:(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n}}
 function unproject(x,y,z){const n=world(z);return {lat:Math.atan(Math.sinh(Math.PI*(1-2*clamp(y,0,n)/n)))/R,lon:mod(x/n*360,360)-180}}
 const nearX=(x,c,n)=>c+mod(x-c+n/2,n)-n/2
 const delta=(a,b)=>mod(a-b+180,360)-180
 function bearing(a,b){const p=a.lat*R,q=b.lat*R,d=delta(b.lon,a.lon)*R;return mod(Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d))/R,360)}
 function distance(a,b){const dLat=(b.lat-a.lat)*R,dLon=delta(b.lon,a.lon)*R;return 6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(dLat/2)**2+Math.cos(a.lat*R)*Math.cos(b.lat*R)*Math.sin(dLon/2)**2)))}
 const between=(x,a,b)=>x>=a&&x<=b
 function japan(p){return valid(p)&&[[41.3,45.7,139,146.2],[33.2,41.7,130.5,142.3],[32.5,34.6,132,134.9],[30.5,34.3,128.5,132.5],[23.9,31.6,122.5,131.3],[20,28.3,139,144]].some(([a,b,c,d])=>between(p.lat,a,b)&&between(p.lon,c,d))}
 function effective(source,p,z){if(!japan(p))return 'osm';if(source==='gsi_std'&&between(z,5,18))return source;if(source==='gsi_photo'&&between(z,14,18))return source;return 'osm'}
 function url(source,z,x,y){const n=2**z;x=mod(x,n);if(y<0||y>=n)return null;return source==='gsi_std'?'https://cyberjapandata.gsi.go.jp/xyz/std/'+z+'/'+x+'/'+y+'.png':source==='gsi_photo'?'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/'+z+'/'+x+'/'+y+'.jpg':'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'}
 const mpp=(lat,z)=>156543.03392*Math.cos(clamp(lat,-80,80)*R)/2**z
 function tilt(c){
  if(typeof displayTurnQ==='undefined'||!displayTurnQ||!c.closest?.('#app,#navSearchDialog,#viewer'))return 0
  return displayTurnQ===1?Math.PI/2:-Math.PI/2
 }
 function bounds(c){
  const r=c.getBoundingClientRect()
  return tilt(c)?{width:r.height,height:r.width}:r
 }
 function rot(x,y,a){return {x:x*Math.cos(a)-y*Math.sin(a),y:x*Math.sin(a)+y*Math.cos(a)}}
 // Oriented viewport vs. tile rectangle (four separating axes).
 function visibleTiles(cx,cy,w,h,z,angle){
  const a=angle*R,c=Math.cos(a),s=Math.sin(a),ac=Math.abs(c),as=Math.abs(s),half=TILE/2
  const ew=(w*ac+h*as)/2,eh=(w*as+h*ac)/2,out=[],n=2**z
  for(let x=Math.floor((cx-ew)/TILE);x<=Math.floor((cx+ew)/TILE);x++)for(let y=Math.max(0,Math.floor((cy-eh)/TILE));y<=Math.min(n-1,Math.floor((cy+eh)/TILE));y++){
   const dx=(x+.5)*TILE-cx,dy=(y+.5)*TILE-cy
   if(Math.abs(dx*c+dy*s)>w/2+half*(ac+as)||Math.abs(-dx*s+dy*c)>h/2+half*(ac+as))continue
   out.push({x,y,d:dx*dx+dy*dy})
  }
  return out.sort((a,b)=>a.d-b.d)
 }
 function components(line){let parts=[],part=[],previous=null;for(const p of line){
   if(!valid(p)){if(part.length)parts.push(part);part=[];previous=null;continue}
   if(previous&&finite(p.t)&&finite(previous.t)&&p.t-previous.t>15&&distance(previous,p)>=150){parts.push(part);part=[]}
   if(!part.length||p.lat!==part.at(-1).lat||p.lon!==part.at(-1).lon)part.push(p)
   previous=p
  }if(part.length)parts.push(part);return parts}
 function csvPoints(rows){
  let course=null,last=null,lastGpsIndex=-1,index=0
  return rows.map(line=>{
   const c=line.split(','),num=i=>c[i]?.trim()&&finite(+c[i])?+c[i]:null
   const p={vehicle:c[2]==='CAR GPS'?'car':'bike',t:num(1),bank:num(3),speed:num(4),distance:num(5),lat:num(6),lon:num(7),acc:num(8),g:num(15),right:num(27),heading:null}
   if(valid(p)&&(!last||p.lat!==last.lat||p.lon!==last.lon)){
    if(last&&p.t-last.t<=15&&p.speed>=7.2&&p.acc!=null&&p.acc<=25&&distance(last,p)>=Math.max(3,p.acc*.4))course=bearing(last,p)
    last=p
   }
   p.heading=course
   if(p.t!=null){if(valid(p))lastGpsIndex=index;p.lastGpsIndex=lastGpsIndex;index++}
   return p
  }).filter(p=>p.t!=null)
 }
 function kml(points,name){
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
  const all=components(points),parts=all.filter(a=>a.length>=2)
  // A single valid fix is a point, not a fabricated track.
  const singles=all.filter(a=>a.length===1).map(a=>'<Placemark><Point><coordinates>'+a[0].lon+','+a[0].lat+',0</coordinates></Point></Placemark>')
  return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+esc(name)+'</name><Style id="track"><LineStyle><color>ffe56a1c</color><width>4</width></LineStyle></Style>'+parts.map(a=>'<Placemark><styleUrl>#track</styleUrl><LineString><tessellate>1</tessellate><coordinates>'+a.map(p=>p.lon+','+p.lat+',0').join(' ')+'</coordinates></LineString></Placemark>').join('')+singles.join('')+'</Document></kml>'
 }
 // Shared bounded in-memory images; browser HTTP cache honors tile expiry.
 // No offline region download, prefetch, or service-worker tile cache.
 const cache=new Map(),views=new Set(),tileListeners=new Set();let pending=0
 // Keep the visible base, rain and junction layers even on large screens.
 // Hold only a small LRU reserve when driving out of a previously drawn area.
 const frames=new Map()
 let painting=null
 function paintTiles(view,draw){
  const before=painting
  painting=new Set();frames.set(view,painting)
  try{return draw()}finally{painting=before;trimTiles()}
 }
 function trimTiles(limit=32){
  if(cache.size<=limit)return
  const visible=new Set()
  for(const [view,keys] of frames){
   if(!view.active()){frames.delete(view);continue}
   for(const k of keys)visible.add(k)
  }
  for(const [k,v] of cache){
   if(cache.size<=limit)break
   if(v.state==='loading'||visible.has(k))continue
   if(v.ink){v.ink.width=v.ink.height=0;v.ink=null}
   cache.delete(k)
  }
 }
 root.addEventListener?.('blur',()=>trimTiles(0))
 const sprites=[]
 if(typeof root.Image==='function')for(const path of ['map-bike-0.webp','map-bike-1.webp','map-bike-2.webp','map-car-0.webp','map-car-1.webp','map-car-2.webp']){const i=new root.Image();i.onload=()=>invalidate();i.src=path;sprites.push(i)}
 // Web bank is left-negative. Android's vehicle art mirrors on positive right G.
 const poseIndex=(value,vehicle='bike')=>{
  const n=finite(value)?Math.abs(value):0
  return vehicle==='car'?(n<.10?0:n<.22?1:2):(n<5?0:n<20?1:2)
 }
 const markerSprite=(vehicle,i)=>sprites[(vehicle==='car'?3:0)+i]
 const mirrorPose=(vehicle,sign)=>vehicle==='car'?sign>0:sign<0
 function invalidate(){for(const v of views)v.schedule();for(const fn of tileListeners)fn()}
 function onTiles(fn){tileListeners.add(fn);return ()=>tileListeners.delete(fn)}
 function tile(address,cors=false){
  if(!address)return null
  const key=cors?address+"|cors":address
  painting?.add(key)
  let item=cache.get(key)
  if(item&&item.state==='error'&&Date.now()>=item.retry){cache.delete(key);item=null}
  if(item){cache.delete(key);cache.set(key,item);return item}
  if(pending>=2||typeof root.Image!=='function')return null
  item={state:'loading',image:new root.Image()};cache.set(key,item);pending++
  item.image.referrerPolicy='strict-origin-when-cross-origin';if(cors)item.image.crossOrigin='anonymous'
  const done=(ok)=>{if(item.state!=='loading')return;clearTimeout(timer);pending--;item.state=ok?'ready':'error';item.retry=Date.now()+60000;item.image.onload=item.image.onerror=null
   if(!ok){item.image.src='';item.image=null}
   trimTiles()
   invalidate()
  }
  item.image.onload=()=>done(true);item.image.onerror=()=>done(false)
  const timer=setTimeout(()=>done(false),12000)
  item.image.src=address
  return item
 }
 // Original compact bird's-eye car (adapted from the native generic CAR
 // artwork). Center and heading use the same coordinates as BIKE.
 function drawCarMarker(ctx,size,known=true){
  ctx.save();ctx.scale(size/100,size/100)
  ctx.fillStyle='#273d4a';for(const x of [-24,16])for(const y of [-32,18])ctx.fillRect(x,y,8,16)
  ctx.beginPath();ctx.moveTo(-12,-45);ctx.quadraticCurveTo(0,-50,12,-45);ctx.quadraticCurveTo(22,-42,22,-29);ctx.lineTo(22,30);ctx.quadraticCurveTo(20,45,0,45);ctx.quadraticCurveTo(-20,45,-22,30);ctx.lineTo(-22,-29);ctx.quadraticCurveTo(-22,-42,-12,-45);ctx.closePath()
  ctx.fillStyle=known?'#4ca7df':'#8c9da6';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#294758';ctx.lineWidth=1.5;ctx.stroke()
  ctx.fillStyle='#24465b';ctx.beginPath();ctx.moveTo(-17,-25);ctx.lineTo(17,-25);ctx.lineTo(13,-7);ctx.lineTo(-13,-7);ctx.closePath();ctx.fill()
  ctx.fillRect(-13,3,26,15);ctx.fillStyle='#e5f4fc';ctx.fillRect(-17,-39,9,5);ctx.fillRect(8,-39,9,5);ctx.fillStyle='#c64142';ctx.fillRect(-17,33,8,4);ctx.fillRect(9,33,8,4);ctx.restore()
 }
 class View{
  constructor({canvas,credits,status,north,active,headingUp=true,source='osm',zoom=16,onWidth=()=>{},onInteract=()=>{},onLongPress=null,canLongPress=()=>true}){
   Object.assign(this,{canvas,credits,status,north,active,headingUp,source,zoom,onWidth,onInteract,onLongPress,canLongPress,center:null,point:null,course:null,route:[],routeParts:[],routeDirty:false,plan:[],planPins:[],planProgress:0,brakePoint:null,vehicle:'bike',markerLean:0,markerIndex:0,markerSign:0,follow:true,scheduled:false,lastWidth:null,angle:0,visibleCount:0})
   views.add(this);this.ctx=canvas.getContext('2d')
   this.updateNorth();this.bind()
   canvas.addEventListener?.('contextrestored',()=>this.schedule())
   if(typeof root.ResizeObserver==='function'){this.observer=new root.ResizeObserver(()=>this.schedule());this.observer.observe(canvas)}
  }
  setSource(source){if(!['osm','gsi_std','gsi_photo'].includes(source))return;this.source=source;this.schedule()}
  setRoute(points){this.route=points||[];this.routeDirty=true;this.schedule()}
  setBrakePoint(p){this.brakePoint=valid(p)?p:null;this.schedule()}
  setPlan(points=[],pins=[],progress=0){this.plan=points;this.planPins=pins;this.planProgress=Math.max(0,progress);this.schedule()}
  fit(points){
   const validPoints=points.filter(valid);if(!validPoints.length)return
   const rect=bounds(this.canvas),w=Math.max(100,rect.width-50),h=Math.max(100,rect.height-50),ref=project(validPoints[0],0)
   let x0=ref.x,x1=ref.x,y0=ref.y,y1=ref.y
   for(const p of validPoints){const q=project(p,0),x=nearX(q.x,ref.x,TILE);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y)}
   this.center=unproject((x0+x1)/2,(y0+y1)/2,0);this.zoom=clamp(Math.floor(Math.log2(Math.min(w/Math.max(.00001,x1-x0),h/Math.max(.00001,y1-y0)))),4,17)
   this.follow=false;this.schedule()
  }
  setVehicle(mode){if(this.vehicle!==mode){this.vehicle=mode;this.schedule()}}
  setLean(angle){const i=poseIndex(angle,this.vehicle),sign=i?Math.sign(angle):0;if(i!==this.markerIndex||sign!==this.markerSign){this.markerLean=angle;this.markerIndex=i;this.markerSign=sign;this.schedule()}}
  setPoint(p,course,force=false){
   if(!valid(p))return
   this.point=p;this.course=finite(course)?course:null
   if(force||!this.center)this.center={lat:p.lat,lon:p.lon}
   else if(this.follow){
    const c=project(this.center,this.zoom),q=project(p,this.zoom),rect=bounds(this.canvas)
    if(Math.abs(nearX(q.x,c.x,world(this.zoom))-c.x)>rect.width*.1||Math.abs(q.y-c.y)>rect.height*.1)this.center={lat:p.lat,lon:p.lon}
   }
   this.updateNorth();this.schedule()
  }
  reset(){this.cancelLongPress?.();this.center=null;this.point=null;this.course=null;this.route=[];this.routeParts=[];this.routeDirty=false;this.brakePoint=null;this.follow=true;this.schedule()}
  recenter(){this.follow=true;if(this.point)this.center={lat:this.point.lat,lon:this.point.lon};this.schedule()}
  setZoom(z){const next=clamp(Math.round(z),4,19);if(next===this.zoom)return;this.zoom=next;this.schedule()}
  updateNorth(){if(!this.north)return;this.north.classList.toggle('round',this.headingUp);this.north.classList.toggle('square',!this.headingUp);this.north.setAttribute('aria-label',this.headingUp?'進行方向を上に表示（北固定に切替）':'北を上に表示（進行方向に切替）');this.north.setAttribute('aria-pressed',String(this.headingUp))}
  toggleNorth(){this.headingUp=!this.headingUp;this.updateNorth();this.schedule()}
  schedule(){if(this.scheduled||!this.active())return;this.scheduled=true;root.requestAnimationFrame(()=>{this.scheduled=false;if(this.active())this.draw()})}
  // Convert CSS viewport coordinates back through the map rotation (and the
  // optional GoldWing 180-degree whole-screen rotation) into geographic space.
  // Android recenterOnGps: the rider stays 20% of the viewport left
  // of center even as course, orientation, dimensions or zoom change.
  viewportCenter(width,angle){
   const c=project(this.center,this.zoom)
   if(!this.guidance||!this.follow)return c
   const d=rot(width*.20,0,angle*R)
   return {x:c.x+d.x,y:c.y+d.y}
  }
  pointAt(clientX,clientY){
   if(!valid(this.center))return null
   const r=this.canvas.getBoundingClientRect()
   if(!r.width||!r.height)return null
   const inverted=typeof document!=='undefined'&&document.body.classList.contains('inverted')?-1:1
   const d=rot((clientX-r.left-r.width/2)*inverted,(clientY-r.top-r.height/2)*inverted,this.angle*R-tilt(this.canvas))
   const q=this.viewportCenter(bounds(this.canvas).width,this.angle)
   return unproject(q.x+d.x,q.y+d.y,this.zoom)
  }
  bind(){
   const fingers=new Map();let swipe=null,lastPinch=0,accumulated=0,press=null,held=null
   const c=this.canvas
   const cancel=()=>{if(press){clearTimeout(press.timer);press=null}}
   this.cancelLongPress=cancel
   c.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.button!==undefined)return
    c.setPointerCapture?.(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(fingers.size!==1){cancel();if(fingers.size===2){const [a,b]=fingers.values();lastPinch=Math.hypot(a.x-b.x,a.y-b.y);accumulated=0;swipe={x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:lastPinch}}return}
    if(!this.onLongPress||!this.canLongPress()||!this.active()||!this.center)return
    const p=this.pointAt(e.clientX,e.clientY);if(!p)return
    const q=press={id:e.pointerId,x:e.clientX,y:e.clientY,p,timer:null}
    q.timer=setTimeout(()=>{
     if(press!==q||fingers.size!==1||!this.active()||!this.canLongPress()){cancel();return}
     // GPS, a zoom button or a layout change must not silently move the
     // selected point away from the point initially touched.
     const current=this.pointAt(q.x,q.y)
     if(!current||distance(current,q.p)>mpp(q.p.lat,this.zoom)*2){cancel();return}
     press=null;held=q.id;this.onLongPress(q.p)
    },550)
   })
   c.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId)||!this.center)return
    let previous=fingers.get(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(held===e.pointerId)return
    if(press?.id===e.pointerId){
     if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<=10)return
     previous={x:press.x,y:press.y};cancel()
    }
    if(fingers.size===2){const [a,b]=fingers.values(),d=Math.hypot(a.x-b.x,a.y-b.y)
     if(swipe&&this.rainSwipe){
      const dx=(a.x+b.x)/2-swipe.x,dy=(a.y+b.y)/2-swipe.y
      const [along,cross]=tilt(c)?[dy,dx]:[dx,dy]
      if(Math.abs(along)>=85&&Math.abs(cross)<=48&&Math.abs(d-swipe.d)<=30){swipe=null;this.rainSwipe();lastPinch=d;return}
     }
     if(lastPinch>0&&d>0){accumulated+=Math.log2(d/lastPinch);if(Math.abs(accumulated)>=.55){swipe=null;this.onInteract();this.setZoom(this.zoom+Math.sign(accumulated));accumulated=0}}lastPinch=d
    }else if(fingers.size===1){
     const dx=e.clientX-previous.x,dy=e.clientY-previous.y;if(!dx&&!dy)return
     this.onInteract();const inverted=typeof document!=='undefined'&&document.body.classList.contains('inverted')?-1:1
     const p=rot(dx*inverted,dy*inverted,this.angle*R-tilt(this.canvas)),q=this.viewportCenter(bounds(c).width,this.angle)
     this.center=unproject(q.x-p.x,q.y-p.y,this.zoom);this.follow=false;this.schedule()
    }
   })
   const up=e=>{if(press?.id===e.pointerId)cancel();if(held===e.pointerId)held=null;fingers.delete(e.pointerId);swipe=null;lastPinch=0;accumulated=0}
   c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);c.addEventListener('lostpointercapture',up)
   if(this.onLongPress)c.addEventListener('contextmenu',e=>e.preventDefault())
   c.addEventListener('wheel',e=>{e.preventDefault();cancel();this.onInteract();this.setZoom(this.zoom+(e.deltaY<0?1:-1))},{passive:false})
  }
  draw(){return paintTiles(this,()=>this.drawFrame())}
  drawFrame(){
   const rect=bounds(this.canvas),w=rect.width,h=rect.height;if(w<1||h<1||!this.center)return
   const ratio=Math.min(root.devicePixelRatio||1,2),ctx=this.ctx
   if(this.canvas.width!==Math.round(w*ratio)||this.canvas.height!==Math.round(h*ratio)){this.canvas.width=Math.round(w*ratio);this.canvas.height=Math.round(h*ratio)}
   const a=this.angle=this.headingUp&&finite(this.course)?this.course:0
   const c=this.viewportCenter(w,a),n=world(this.zoom)
   const requested=effective(this.source,this.center,this.zoom),tiles=visibleTiles(c.x,c.y,w,h,this.zoom,a)
   const night=typeof document!=='undefined'&&document.body.classList.contains('dark')
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=night?'#131b1d':'#e9f0ed';ctx.fillRect(0,0,w,h)
   ctx.save();ctx.translate(w/2,h/2);ctx.rotate(-a*R)
   let loaded=0,errors=0
   for(const v of tiles){
    const x=v.x*TILE-c.x,y=v.y*TILE-c.y
    let item=tile(url(requested,this.zoom,v.x,v.y))
    if(item?.state==='error'&&requested!=='osm')item=tile(url('osm',this.zoom,v.x,v.y))
    if(item?.state==='ready'){
     if(night)ctx.filter='brightness(.48) saturate(.65)'
     ctx.drawImage(item.image,x,y,TILE,TILE);ctx.filter='none';loaded++
    }else{
     if(item?.state==='error')errors++
     ctx.strokeStyle=night?'#293539':'#d8e5e0';ctx.lineWidth=.6;ctx.strokeRect(x,y,TILE,TILE)
    }
   }
   this.rain?.(ctx,tiles,c)
   // Native map's unified blue ridden track; draw at most 1200 visible strokes.
   const xy=p=>{const q=project(p,this.zoom);return {x:nearX(q.x,c.x,n)-c.x,y:q.y-c.y}}
   const segments=[],margin=Math.hypot(w,h)/2+40
   if(this.routeDirty){this.routeParts=components(this.route);this.routeDirty=false}
   for(const part of this.routeParts)for(let i=1;i<part.length;i++){
    const p=xy(part[i-1]),q=xy(part[i]);if(Math.abs(p.x-q.x)>n/2)continue
    if((Math.abs(p.x)>margin&&Math.abs(q.x)>margin&&Math.sign(p.x)===Math.sign(q.x))||(Math.abs(p.y)>margin&&Math.abs(q.y)>margin&&Math.sign(p.y)===Math.sign(q.y)))continue
    segments.push([p,q])
   }
   ctx.strokeStyle=this.plan.length?'#949ca6':'#1c6ae5';ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';ctx.globalAlpha=this.plan.length?.37:.89;ctx.beginPath()
   const step=Math.max(1,Math.ceil(segments.length/1200))
   for(let i=0;i<segments.length;i+=step){const [p,q]=segments[i];ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y)}
   ctx.stroke();ctx.globalAlpha=1
   if(this.plan.length>=2){
    ctx.strokeStyle='#1c6ae5';ctx.lineWidth=5;ctx.beginPath()
    for(let i=Math.min(this.planProgress,this.plan.length-1)+1;i<this.plan.length;i++){
     const p=xy(this.plan[i-1]),q=xy(this.plan[i])
     if(Math.abs(p.x-q.x)>n/2)continue
     if((Math.abs(p.x)>margin&&Math.abs(q.x)>margin&&Math.sign(p.x)===Math.sign(q.x))||(Math.abs(p.y)>margin&&Math.abs(q.y)>margin&&Math.sign(p.y)===Math.sign(q.y)))continue
     ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y)
    }ctx.stroke()
   }
   for(const pin of this.brakePoint?[...this.planPins,{...this.brakePoint,label:"B",color:"#946416"}]:this.planPins){
    if(!valid(pin))continue;const q=xy(pin);if(Math.hypot(q.x,q.y)>margin)continue
    ctx.save();ctx.translate(q.x,q.y);ctx.rotate(a*R);ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.fillStyle=pin.color||'#6850a4';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();ctx.fillStyle='white';ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(pin.label||'',0,1);ctx.restore()
   }
   if(valid(this.point)){
    const q=xy(this.point);ctx.save();ctx.translate(q.x,q.y);ctx.rotate((finite(this.course)?this.course:0)*R)
    const sprite=markerSprite(this.vehicle,this.markerIndex),factor=(this.zoom<=11?.72:this.zoom<=14?.88:1)*.82
    if(sprite?.complete&&sprite.naturalWidth){
     ctx.scale(factor,factor);ctx.fillStyle='#f4fafc77';ctx.beginPath();ctx.arc(0,0,30,0,2*Math.PI);ctx.fill()
     // Android BANK is left positive; mirror on Web's negative (left) side.
     if(this.markerIndex&&mirrorPose(this.vehicle,this.markerSign))ctx.scale(-1,1)
     ctx.drawImage(sprite,-41,-41,82,82)
    }else if(this.vehicle==='car')drawCarMarker(ctx,64*factor,finite(this.course))
    else{
     ctx.fillStyle=finite(this.course)?'#146be3':'#83939c';ctx.strokeStyle='white';ctx.lineWidth=2.3;ctx.beginPath()
     if(finite(this.course)){ctx.moveTo(0,-15);ctx.lineTo(10,10);ctx.lineTo(0,6);ctx.lineTo(-10,10);ctx.closePath()}
     else ctx.arc(0,0,7,0,2*Math.PI)
     ctx.fill();ctx.stroke()
    }
    ctx.restore()
   }
   ctx.restore()
   this.visibleCount=loaded
   const credit=requested==='osm'?'osm':'gsi'
   if(this.credits.dataset.source!==credit){this.credits.dataset.source=credit;this.credits.innerHTML=(credit==='gsi'?'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">© 国土地理院</a> / ':'')+'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'}
   this.status.textContent=loaded?(requested!==this.source?'OSMに切替':''):errors?'地図タイル通信不可':'道路地図取得中'
   const width=w*mpp(this.center.lat,this.zoom);if(this.lastWidth==null||Math.abs(this.lastWidth-width)>1){this.lastWidth=width;this.onWidth(width)}
  }
 }
 const api={valid,world,project,unproject,nearX,delta,bearing,distance,japan,effective,url,mpp,visibleTiles,components,csvPoints,kml,poseIndex,markerSprite,mirrorPose,drawCarMarker,View,tile,onTiles,paintTiles}
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BikeMap=api
})(typeof globalThis!=='undefined'?globalThis:this)
