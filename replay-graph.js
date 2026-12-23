// Distance-window and two-band replay graph translated from
// BikeLoggerReplayDistanceWindow.kt and BikeLoggerReplayGraph.kt (790b8e82).
(function(root){
 'use strict'
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite
 function lower(a,value,f=x=>x){let lo=0,hi=a.length;while(lo<hi){const mid=(lo+hi)>>1;if(f(a[mid])<value)lo=mid+1;else hi=mid}return lo}
 class Timeline{
  constructor(points,geo){
   this.fixes=[];this.meters=[]
   for(const p of points)if(geo.valid(p)){
    const last=this.fixes.at(-1)
    // Normal Web CSV repeats the most recent GPS fix between callbacks.
    // Collapse repeated coordinates but retain the last time for stopped runs.
    if(last&&p.lat===last.lat&&p.lon===last.lon){
     if(p.t-last.t>=1)this.fixes.push(p),this.meters.push(this.meters.at(-1))
     continue
    }
    const d=last?geo.distance(last,p):0
    this.fixes.push(p);this.meters.push((this.meters.at(-1)||0)+(finite(d)&&d<150?d:0))
   }
   this.total=this.meters.at(-1)||0
   this.usable=this.fixes.length>1&&this.total>1
  }
  distanceAt(t){
   const a=this.fixes,m=this.meters;if(!a.length||t<=a[0].t)return 0
   if(t>=a.at(-1).t)return this.total
   const i=Math.max(0,lower(a,t,p=>p.t)-1),j=Math.min(a.length-1,i+1),dt=a[j].t-a[i].t
   return m[i]+(m[j]-m[i])*(dt>0?clamp((t-a[i].t)/dt,0,1):0)
  }
  timeAt(d){
   const a=this.fixes,m=this.meters;if(!a.length)return 0
   if(d<=0)return a[0].t;if(d>=this.total)return a.at(-1).t
   const j=lower(m,d),i=Math.max(0,j-1),dd=m[j]-m[i]
   return a[i].t+(a[j].t-a[i].t)*(dd>0?clamp((d-m[i])/dd,0,1):0)
  }
 }
 function render(canvas,points,t,tl,mapWidth,selected,bankPoints=null,vehicle='bike',carPoints=[]){
  const gpsOnly=vehicle==='car'&&!carPoints.length
  const rect=typeof driveRect==='function'?driveRect(canvas):canvas.getBoundingClientRect(),w=rect.width,h=rect.height
  if(w<1||h<1)return
  const ratio=Math.min(root.devicePixelRatio||1,2),ctx=canvas.getContext('2d')
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#f5f8fa';ctx.fillRect(0,0,w,h)
  const left=54,right=6,top=13,gap=6,bottom=19,usable=Math.max(25,h-top-bottom-gap),upper=gpsOnly?0:usable*.51,lowerY=gpsOnly?top:top+upper+gap,lowerH=gpsOnly?usable+gap:usable-upper,plotW=Math.max(1,w-left-right)
  const distance=tl?.usable,width=distance?clamp(mapWidth,40,4000):60,position=distance?tl.distanceAt(t):t,d0=position-width/2,d1=position+width/2
  const at=p=>distance?tl.distanceAt(p.t):p.t,x=d=>left+(d-d0)/width*plotW,t0=distance?tl.timeAt(d0):d0,t1=distance?tl.timeAt(d1):d1,cursor=left+plotW/2
  const start=Math.max(0,lower(points,t0,p=>p.t)-1),end=Math.min(points.length,lower(points,t1,p=>p.t)+1)
  const text=(v,x,y,bold=false)=>{ctx.font=(bold?'bold ':'')+'12px system-ui';ctx.fillStyle=bold?'#19374e':'#3f4d59';ctx.fillText(v,x,y)}
  const line=(x1,y1,x2,y2,color='#dde5ea',lw=1)=>{ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  for(const [y,strong] of [[top,false],[top+upper/2,true],[top+upper,false],[lowerY,false],[lowerY+lowerH/2,false],[lowerY+lowerH,true]])line(left,y,w-right,y,strong?'#a2b4c2':'#dde5ea',strong?1:.6)
  for(let i=0;i<=4;i++){const px=left+plotW*i/4;line(px,top,px,lowerY+lowerH,'#e1e8ee',.6);text(Math.max(0,Math.round(distance?tl.timeAt(d0+width*i/4):d0+width*i/4))+'s',Math.min(px-13,w-26),h-3)}
  let maxSpeed=60;for(let i=start;i<end;i++)if(finite(points[i].speed))maxSpeed=Math.max(maxSpeed,points[i].speed)
  maxSpeed=clamp(Math.ceil(maxSpeed/20)*20,60,240)
  if(vehicle!=='car'){text('BANK',1,top-2,true);text('+45°',1,top+11);text('0°',13,top+upper/2+3);text('-45°',1,top+upper)}
  if(carPoints.length){
   text('G',1,top-2,true);text('+1',1,top+11);text('0',13,top+upper/2+3);text('−1',1,top+upper)
  }
  text(maxSpeed+' km/h',1,lowerY+11);text(String(maxSpeed/2),9,lowerY+lowerH/2+3);text('0',20,lowerY+lowerH)
  
  ctx.save();ctx.beginPath();ctx.rect(left,top,plotW,upper+gap+lowerH);ctx.clip()
  for(const [k,color,y,series] of [
   [bankPoints?'graphBank':'bank','#df8425',p=>top+upper/2-clamp(-(bankPoints?p.graphBank:p.bank)/45,-1,1)*upper*.47,bankPoints??points],
   ['g','#cf6415',p=>top+upper/2-clamp(p.g,-1,1)*upper*.47,carPoints],
   ['right','#3255bf',p=>top+upper/2-clamp(p.right,-1,1)*upper*.47,carPoints],
   ['speed','#10927d',p=>lowerY+lowerH-clamp(p.speed/maxSpeed,0,1)*lowerH,points]
  ]){
   if(!series.length||vehicle==='car'&&!['speed','g','right'].includes(k))continue
   const first=Math.max(0,lower(series,t0,p=>p.t)-1),last=Math.min(series.length,lower(series,t1,p=>p.t)+1),stride=Math.max(1,Math.floor((last-first)/3200))
   ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.beginPath();let prev=null
   for(let i=first;i<last;i+=stride){const p=series[i]
    if(!finite(p[k])||(k!=='speed'&&Math.abs(p[k])>55)){prev=null;continue}
    const px=x(at(p)),py=y(p)
    if(!prev||p.t-prev.t>(series===carPoints ? .5*stride:Math.max(2,stride*2)))ctx.moveTo(px,py);else ctx.lineTo(px,py)
    prev=p
   }
   ctx.stroke()
  }
  ctx.restore()
  line(cursor,top,cursor,lowerY+lowerH,'#17364f',2);ctx.fillStyle='#17364f';ctx.beginPath();ctx.arc(cursor,top,3.5,0,Math.PI*2);ctx.fill()
  if(vehicle!=='car')text(finite(selected?.bank)?(-selected.bank).toFixed(1)+'°':'—',cursor+5,top+11,true)
  if(carPoints.length){
   ctx.font='bold 12px system-ui'
   for(const [key,label,color,dy] of [['g','前後','#cf6415',11],['right','左右','#3255bf',25]]){
    ctx.fillStyle=color;ctx.fillText(label+' '+(finite(selected?.[key])?selected[key].toFixed(2)+'G':'—'),cursor+5,top+dy)
   }
  }
  text(finite(selected?.speed)?Math.round(selected.speed)+' km/h':'—',cursor+5,lowerY+11,true)
 }
 const api={Timeline,render,lower}
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ReplayGraph=api
})(typeof globalThis!=='undefined'?globalThis:this)
