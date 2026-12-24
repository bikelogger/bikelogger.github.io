// Native BikeLoggerIntersectionMiniMap + JunctionRasterTiles, Web renderer.
// Junctions use a 273 m frame. Goals follow the same frame. Both share
// one metres/pixel scale. No raster is used as a routing instruction.
(function(root){
 'use strict'
 const map=typeof module!=='undefined'&&module.exports?require('./map.js'):root.BikeMap
 const Z=16,R=Math.PI/180,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),finite=Number.isFinite
 function inkAlpha(r,g,b){
  const luma=(77*r+150*g+29*b)>>8,chroma=Math.max(r,g,b)-Math.min(r,g,b)
  const strength=clamp(Math.max(Math.floor(Math.max(224-luma,0)*255/115),Math.floor(Math.max(chroma-40,0)*255/75)),0,255)
  return clamp(Math.floor(Math.max(strength-18,0)*255/237),0,255)
 }
 function geometry(center,heading,w,h,zoom=Z){
  if(!map.valid(center)||!finite(heading)||w<1||h<1)return null
  const world=map.project(center,zoom),common=Math.min(w,h)
  const scale=common*.44/120*156543.03392804097*Math.cos(center.lat*R)/2**Z
  if(!finite(scale)||scale<=0)return null
  // Restrict requests to the visible viewport and a small bounded batch.
  const tiles=map.visibleTiles(world.x,world.y,w/scale,h/scale,zoom,heading).slice(0,12)
  return {world,scale,tiles,common,heading}
 }
 const screen=(q,w,h)=>[w/2+(q[0]-.5)*Math.min(w,h),h/2+(q[1]-.5)*Math.min(w,h)]
 const distanceLabel=m=>m>=1000?(m/1000).toFixed(1)+'km':Math.max(0,Math.round(m))+'m'
 const rasterEligible=d=>!!d?.diagram&&hasCard(d)&&(d.local||d.finalApproach||d.turnMeters<=2500)
 const hasCard=d=>d?.local===true?map.valid(d.diagram?.center):!!d&&finite(d.turnMeters)&&d.turnMeters>=0
 // Read pixels only from CORS-enabled GSI tiles; if unavailable, use the
 // aerial image as-is, not a fabricated standard-map overlay.
 function ink(item){
  if(!item||item.state!=='ready')return null
  if(item.ink!==undefined)return item.ink
  try{
   const image=item.image,c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);const imageData=ctx.getImageData(0,0,c.width,c.height),p=imageData.data
   for(let i=0;i<p.length;i+=4)p[i+3]=Math.floor(p[i+3]*inkAlpha(p[i],p[i+1],p[i+2])/255)
   ctx.putImageData(imageData,0,0);item.ink=c
  }catch{item.ink=null}
  return item.ink
 }
 class View{
  constructor({canvas,credits,status,active,onRedraw=()=>{}}){
   Object.assign(this,{canvas,credits,status,active,onRedraw,source:'osm',vehicle:'bike',data:null,bank:0,scheduled:false,markerPose:0})
   this.ctx=canvas.getContext('2d')
   map.onTiles(()=>this.schedule())
   canvas.addEventListener?.('contextrestored',()=>this.schedule())
   if(typeof root.ResizeObserver==='function'){this.observer=new root.ResizeObserver(()=>this.schedule());this.observer.observe(canvas)}
  }
  setVehicle(mode){if(this.vehicle!==mode){this.vehicle=mode;this.schedule()}}
  setSource(s){if(this.source!==s){this.source=s;this.schedule()}}
  set(data){
   // An incomplete final fix must not erase the last valid map.
   if(data?.finalApproach&&!data.diagram?.center)return
   const prev=this.data?.diagram,next=data?.diagram
   if(next!==prev){
    this.motion=null
    if(!data?.local&&!this.data?.local&&!data?.finalApproach&&!this.data?.finalApproach&&next?.marker&&prev?.marker&&prev.center&&next.center&&prev.center.lat===next.center.lat&&prev.center.lon===next.center.lon&&
       this.canvas.id==='junctionCanvas'&&typeof root.performance?.now==='function'){
     this.motion={from:this.lastMarker||prev.marker,t:root.performance.now()}
    }else this.lastMarker=null
   }
   this.data=data;this.schedule()
  }
  lean(bank){const next=map.poseIndex(bank,this.vehicle)*Math.sign(bank||0);if(this.markerPose!==next){this.markerPose=next;this.bank=bank;this.schedule()}}
  schedule(){if(this.scheduled||!this.active()||!hasCard(this.data))return;this.scheduled=true;root.requestAnimationFrame(()=>{this.scheduled=false;if(this.active()&&hasCard(this.data))this.draw()})}
  draw(){return map.paintTiles(this,()=>this.drawFrame())}
  drawFrame(){
   const d=this.data,r=(typeof driveRect==='function'&&this.canvas.closest?.('#app,#viewer')?driveRect(this.canvas):this.canvas.getBoundingClientRect()),w=r.width,h=r.height;if(w<1||h<1)return
   const ratio=Math.min(root.devicePixelRatio||1,2),ctx=this.ctx
   if(this.canvas.width!==Math.round(w*ratio)||this.canvas.height!==Math.round(h*ratio)){this.canvas.width=Math.round(w*ratio);this.canvas.height=Math.round(h*ratio)}
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#f0f3f6';ctx.fillRect(0,0,w,h)
   const diagram=d.diagram,goal=d.finalApproach
   const zoom=goal?(diagram?.zoom??Z):Z,divisor=2**(Z-zoom)
   const project=q=>screen([.5+(q[0]-.5)/divisor,.5+(q[1]-.5)/divisor],w,h)
   let ready=0,osm=false,gsi=false,photo=false,inkReady=0
   if(rasterEligible(d)){
    const geo=geometry(diagram.center,diagram.heading,w,h,zoom)
    if(geo){
     const source=map.effective(this.source,diagram.center,zoom)
     ctx.save();ctx.translate(w/2,h/2);ctx.scale(geo.scale,geo.scale);ctx.rotate(-geo.heading*R)
     for(const v of geo.tiles){
      let actual=source,item=map.tile(map.url(source,zoom,v.x,v.y))
      if(item?.state==='error'&&source!=='osm'){actual='osm';item=map.tile(map.url(actual,zoom,v.x,v.y))}
      if(item?.state!=='ready')continue
      const x=v.x*256-geo.world.x,y=v.y*256-geo.world.y
      ready++;osm||=actual==='osm';gsi||=actual!=='osm';photo||=actual==='gsi_photo'
      ctx.globalAlpha=220/255;ctx.drawImage(item.image,x,y,256,256);ctx.globalAlpha=1
      if(actual==='gsi_photo'){
       const overlay=ink(map.tile(map.url('gsi_std',zoom,v.x,v.y),true))
       if(overlay){inkReady++;ctx.globalAlpha=225/255;ctx.drawImage(overlay,x,y,256,256);ctx.globalAlpha=1}
      }
     }
     ctx.restore()
    }
   }
   if(!ready&&diagram?.roads?.length){
    const origin=diagram.center,a=diagram.heading*R,k=111195*.44/120
    ctx.save();ctx.strokeStyle='#adb8bd';ctx.lineWidth=Math.max(2,Math.min(w,h)*.019)
    for(const way of diagram.roads){
     ctx.beginPath()
     way.forEach((p,i)=>{
      const dx=map.delta(p.lon,origin.lon)*Math.cos(origin.lat*R)*k,dy=(p.lat-origin.lat)*k
      const xy=project([.5+dx*Math.cos(a)-dy*Math.sin(a),.5-dx*Math.sin(a)-dy*Math.cos(a)])
      if(i)ctx.lineTo(...xy);else ctx.moveTo(...xy)
     })
     ctx.stroke()
    }
    ctx.restore();osm=true
   }
   // The original roadbook draws the same blue path even without raster.
   if(diagram?.line?.length>=2){
    ctx.lineCap='round';ctx.lineJoin='round';const common=Math.min(w,h)
    const scale=clamp(common/200,.55,1.25)
    for(const [color,width] of [['#afbcc8',23],['#1c79d6',11]]){
     ctx.strokeStyle=color;ctx.lineWidth=width*scale;ctx.beginPath()
     diagram.line.forEach((q,i)=>{const [x,y]=project(q);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke()
    }
    if(!goal){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(w/2,h/2,7*scale,0,2*Math.PI);ctx.fill();ctx.fillStyle='#1c79d6';ctx.beginPath();ctx.arc(w/2,h/2,4*scale,0,2*Math.PI);ctx.fill()}
   }else if(!goal&&!d.local){
    const symbol=d.turnDirection==='左'?'↰':d.turnDirection==='右'?'↱':'↑'
    ctx.fillStyle='#1c79d6';ctx.font='900 '+Math.round(Math.min(w,h)*.48)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(symbol,w/2,h/2)
   }
   if(diagram?.marker){
     let marker=diagram.marker
     if(this.motion){
      const t=clamp((root.performance.now()-this.motion.t)/850,0,1),k=t*t*(3-2*t)
      marker=marker.map((v,i)=>this.motion.from[i]*(1-k)+v*k)
      if(t<1)this.schedule();else this.motion=null
     }
     this.lastMarker=marker
     const [x,y]=project(marker),size=clamp(Math.min(w,h)*.23,24,52)
     // Do not pin a distant vehicle to the edge or invent lateral position.
     if(x>=size*.35&&x<=w-size*.35&&y>=size*.35&&y<=h-size*.35){
      ctx.save();ctx.translate(x,y);ctx.rotate((diagram.markerHeading||0)*R)
      const sprite=map.markerSprite(this.vehicle,Math.abs(this.markerPose))
      if(sprite?.complete&&sprite.naturalWidth){if(map.mirrorPose(this.vehicle,this.markerPose))ctx.scale(-1,1);ctx.drawImage(sprite,-size/2,-size/2,size,size)}
      else if(this.vehicle==='car')map.drawCarMarker(ctx,size,true)
      else {ctx.fillStyle='#254a77';ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-size*.36);ctx.lineTo(size*.22,size*.24);ctx.lineTo(0,size*.12);ctx.lineTo(-size*.22,size*.24);ctx.closePath();ctx.fill();ctx.stroke()}
      ctx.restore()
     }
    }
   // Native sign placement uses the same normalized inbound-up road frame.
   for(const sign of d.trafficSigns||[]){
    const [x,y]=project([sign.x,sign.y]),r=clamp(Math.min(w,h)*.075,10,20)
    ctx.save();ctx.translate(x,y);ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.fillStyle=sign.rail?'#ffcf35':'#cc2230';ctx.beginPath()
    if(sign.rail){ctx.moveTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,0)}
    else{ctx.moveTo(-r,-r*.75);ctx.lineTo(r,-r*.75);ctx.lineTo(0,r)}
    ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=sign.rail?'#302d20':'#fff';ctx.font='900 '+Math.round(r*.7)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(sign.rail?'踏':'止',0,sign.rail?0:-r*.2);ctx.restore()
   }
   if(goal&&diagram?.pin){
    // Keep the tip fixed. Shift the badge away from a nearby vehicle.
    const [x,y]=project(diagram.pin),r=Math.min(19,Math.min(w,h)*.095)
    const m=diagram?.marker&&project(diagram.marker)
    const close=m&&Math.hypot(m[0]-x,m[1]-y)<3.4*r
    const cx=clamp(x+(close?(m[0]<x?1:-1)*1.85*r:0),r+2,w-r-2),cy=y<3*r?y+1.85*r:y-1.85*r
    ctx.save();ctx.fillStyle='#ca263e';ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.lineJoin='round'
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(cx-.85*r,cy-.15*r);ctx.lineTo(cx+.85*r,cy-.15*r);ctx.closePath();ctx.stroke();ctx.fill()
    ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.stroke();ctx.fill()
    ctx.fillStyle='#fff';ctx.font='900 '+Math.round(1.36*r)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('G',cx,cy);ctx.restore()
   }
   const credit=(osm?'osm':'')+(gsi?'gsi':'')
   if(this.credits.dataset.source!==credit){this.credits.dataset.source=credit;this.credits.innerHTML=[gsi?'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">© 国土地理院</a>':'',osm?'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>':''].filter(Boolean).join(' / ')}
   this.credits.hidden=!credit
   this.status.textContent=rasterEligible(d)?ready?(photo&&!inkReady?'航空写真（地図文字なし）':''):d.local?'…':'地図未取得・経路表示':'経路表示'
  }
 }
 const api={inkAlpha,geometry,screen,distanceLabel,rasterEligible,hasCard,View}
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.JunctionMap=api
})(typeof globalThis!=='undefined'?globalThis:this)
