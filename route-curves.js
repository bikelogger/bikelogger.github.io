// Port of BikeLoggerRouteCurves, InlineNavigator.mountainBrakeCue,
// BikeLoggerNavVoicePolicy and BikeLoggerBrakeCountdown (Android 790b8e82).
// Road-centreline geometry only. No friction, visibility or safe-speed estimate.
(function(root){
 'use strict'
 const geo=typeof module!=='undefined'&&module.exports?require('./map.js'):root.BikeMap
 const finite=Number.isFinite,rad=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),G=9.80665
 const lower=(a,v)=>{let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m]<v)lo=m+1;else hi=m}return lo}
 function at(route,m){
  const p=route.points,d=route.distances,j=Math.min(p.length-1,lower(d,clamp(m,0,d.at(-1))))
  if(!j)return p[0]
  const a=p[j-1],b=p[j],f=d[j]-d[j-1]>.001?clamp((m-d[j-1])/(d[j]-d[j-1]),0,1):1
  return {lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+geo.delta(b.lon,a.lon)*f}
 }
 function detect(route){
  const p=route.points,d=route.distances,total=d.at(-1)
  if(p.length<5||d.length!==p.length||!finite(total)||total<160)return []
  const maneuvers=route.turns.filter(t=>!(t.type>=0&&t.type<=6)&&!(t.type>=26&&t.type<=29)&&finite(d[t.beginIndex])).map(t=>d[t.beginIndex]).sort((a,b)=>a-b)
  const bends=[]
  for(let s=30;s<total-30&&s<3200000&&bends.length<12000;s+=16){
   for(const half of [30,50,75]){
    if(s-half<0||s+half>total)continue
    const k=lower(maneuvers,s);if((k<maneuvers.length&&maneuvers[k]-s<half+40)||(k&&s-maneuvers[k-1]<half+40))continue
    const a=at(route,s-half),mid=at(route,s),c=at(route,s+half),lm=111195*Math.cos(mid.lat*rad)
    const ux=geo.delta(mid.lon,a.lon)*lm,uy=(mid.lat-a.lat)*111195,vx=geo.delta(c.lon,mid.lon)*lm,vy=(c.lat-mid.lat)*111195
    const cross=ux*vy-uy*vx,ab=Math.hypot(ux,uy),bc=Math.hypot(vx,vy),ac=Math.hypot(ux+vx,uy+vy)
    if(ab<10||bc<10||Math.abs(cross)<.1)continue
    const angle=Math.atan2(cross,ux*vx+uy*vy)/rad,radius=ab*bc*ac/(2*Math.abs(cross))
    if(Math.abs(angle)>=(half<=30?9:11)&&Math.abs(angle)<150&&finite(radius)&&radius>=12&&radius<=700){bends.push({s,radius,angle,half});break}
   }
  }
  const result=[]
  for(let i=0;i<bends.length&&result.length<900;){
   const first=bends[i];let last=i,best=first
   while(last+1<bends.length&&bends[last+1].s-bends[last].s<=36&&bends[last+1].angle*first.angle>0){last++;if(bends[last].radius<best.radius)best=bends[last]}
   if(last>i&&(best.radius<=250||last-i>=2)){
    const entry=Math.max(0,first.s-first.half),exit=Math.min(total,bends[last].s+bends[last].half)
    if(!result.some(c=>Math.abs(c.entry-entry)<35&&c.angle*best.angle>0))result.push({id:result.length,entry,exit,apex:best.s,radius:best.radius,angle:best.angle,samples:bends.slice(i,last+1)})
   }
   i=last+1
  }
  return result
 }
 function straight(route,bend,curves){
  const prior=curves[bend.id-1]
  if(bend.entry<145||(prior&&bend.entry-prior.apex<125))return false
  let before=null,total=0,lm=111195*Math.cos(at(route,bend.entry).lat*rad)
  for(let s=bend.entry-130;s+20<=bend.entry-10;s+=20){
   const a=at(route,s),b=at(route,s+20),angle=Math.atan2((b.lat-a.lat)*111195,geo.delta(b.lon,a.lon)*lm)
   if(before!=null)total+=Math.abs(Math.atan2(Math.sin(angle-before),Math.cos(angle-before))/rad)
   before=angle
  }
  return total<=17
 }
 function diagram(route,bend,m){
  const inside=m>=bend.entry,start=Math.max(0,inside?m-85:bend.entry-50),end=Math.min(route.distances.at(-1),inside?m+155:Math.max(bend.apex+85,bend.entry+95))
  if(end-start<45)return []
  const origin=at(route,start),inbound=at(route,Math.min(start+35,end)),lm=111195*Math.cos(origin.lat*rad)
  const e=geo.delta(inbound.lon,origin.lon)*lm,n=(inbound.lat-origin.lat)*111195,len=Math.hypot(e,n)
  if(len<8)return []
  const xy=m=>{const p=at(route,m),dx=geo.delta(p.lon,origin.lon)*lm,dy=(p.lat-origin.lat)*111195;return [(dx*n-dy*e)/len,(dx*e+dy*n)/len]}
  const positions=[];for(let n=start;n<end&&positions.length<80;n+=12)positions.push(xy(n));positions.push(xy(end))
  const xs=positions.map(p=>p[0]),ys=positions.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys)
  const span=Math.max((maxX-minX)/.78,(maxY-minY)/.78,35),cx=(maxX+minX)/2,cy=(maxY+minY)/2
  return positions.map(p=>[clamp(.5+(p[0]-cx)/span,.04,.96),clamp(.5-(p[1]-cy)/span,.04,.96)])
 }
 const roundRadius=r=>{const step=r>=100?10:r>=20?5:1;return Math.max(1,Math.round(r/step)*step)}
 const shouldR=(long,allow,d,v,precise)=>long&&allow&&precise&&finite(d)&&finite(v)&&d>0&&v>=3&&d<=v*2.5
 const config=x=>({display:x?.display!==false,voice:!!x?.voice,speedVoice:!!x?.speedVoice,brake:!!x?.brake,bank:clamp(finite(x?.bank)?x.bank:20,5,40),decelG:clamp(finite(x?.decelG)?x.decelG:.20,.05,.40),reaction:clamp(finite(x?.reaction)?x.reaction:1.5,.5,3),reserve:clamp(finite(x?.reserve)?x.reserve:0,0,30)})
 class Countdown{
  constructor(){this.last=Infinity}
  sample(d,acc,off){if(![d,acc,off].every(finite)||d<=0||off>25||acc>15)return null
   for(const s of [50,100])if(s<this.last&&d>=(s===50?30:70)&&d<=s){this.last=s;return s}return null}
 }
 const cache=new WeakMap()
 class Guide{
  constructor(route){this.route=route;this.curves=cache.get(route)||detect(route);cache.set(route,this.curves);this.id=-1;this.anchor=null;this.lastSpeed=NaN;this.lastTime=-Infinity;this.countdown=new Countdown();this.announced=new Set();this.armed=false;this.cfgKey=''}
  update(m,gps,clock,off,allow,raw){
   const cfg=config(raw),key=[cfg.display,cfg.voice,cfg.speedVoice,cfg.brake,cfg.bank,cfg.decelG,cfg.reaction,cfg.reserve].join()
   if(key!==this.cfgKey){this.anchor=null;this.countdown=new Countdown();this.armed=false;this.cfgKey=key}
   if((!cfg.display&&!cfg.voice&&!cfg.speedVoice&&!cfg.brake)||!finite(gps.acc)||gps.acc<0||gps.acc>35||!finite(off)||off<0||off>50){this.armed=false;return null}
   const precise=gps.acc<=18&&off<=25,v=finite(gps.speed)?gps.speed/3.6:NaN
   const braking=finite(this.lastSpeed)&&clock-this.lastTime>=450&&clock-this.lastTime<=2500&&this.lastSpeed-v>.8
   this.lastSpeed=v;this.lastTime=clock
   const upcoming=this.curves.find(c=>c.entry-m>=0&&c.entry-m<=550),current=this.curves.find(c=>c.entry<=m&&m<=c.exit+15)
   const c=!current?upcoming:upcoming&&upcoming.id!==current.id&&m>=current.exit-5&&upcoming.entry-m<75?upcoming:current
   if(!c){this.armed=false;this.id=-1;this.anchor=null;return null}
   if(this.id!==c.id){this.id=c.id;this.anchor=null;this.countdown=new Countdown();this.armed=false}
   const d=c.entry-m,rs=c.samples.filter(s=>Math.abs(s.s-m)<=32).map(s=>s.radius).sort((a,b)=>a-b)
   const radius=roundRadius(m>=c.entry&&m<=c.exit&&rs.length?rs[Math.floor(rs.length/2)]:c.radius)
   const long=straight(this.route,c,this.curves),ref=Math.sqrt(G*c.radius*Math.tan(cfg.bank*rad))
   // Only arm the preview within five seconds, hold through the bend.
   if(v>=3/3.6&&Math.max(0,d)<=v*5)this.armed=true
   const out={id:c.id,radius,distance:Math.max(0,Math.round(d)),shape:cfg.display&&this.armed?diagram(this.route,c,m):[],visible:cfg.display&&this.armed,allowAnnouncement:allow,events:[]}
   if(!allow){return out} // intersection priority suppresses all B markers/cues and R speech
   // Developer-only bank-equivalent calculation, independent of R voice.
   const speedKey='speed:'+c.id
   if(cfg.speedVoice&&long&&precise&&this.anchor==null&&d>=80&&d<=130&&v>=2.5&&finite(ref)&&ref>0&&!this.announced.has(speedKey)){
    this.announced.add(speedKey)
    out.events.push({text:'次のカーブ、'+Math.round(ref*3.6)+'キロ',curveId:c.id,kind:'curveSpeed'})
   }
   if(cfg.brake&&precise&&this.anchor==null&&!braking&&long&&finite(v)&&v>ref+.8&&d>135){
    const need=Math.max(0,(v*v-ref*ref)/(2*G*cfg.decelG))+v*cfg.reaction+cfg.reserve,anchor=c.entry-need
    if(anchor-m>=60&&anchor-m<=750&&anchor<c.entry-15)this.anchor=anchor
   }
   if(this.anchor==null){
    if(cfg.voice&&shouldR(long,allow,d,v,precise)&&!this.announced.has(c.id)){this.announced.add(c.id);out.events.push({text:(c.angle<0?'右カーブ':'左カーブ')+'、'+roundRadius(c.radius)+'アール',curveId:c.id,kind:'radius'})}
   }else if(cfg.brake&&precise&&this.anchor-m>0){
    const remain=this.anchor-m,stage=!braking?this.countdown.sample(remain,gps.acc,off):null
    out.brakeDistance=Math.round(remain);out.brakePoint=at(this.route,this.anchor)
    if(stage!=null&&finite(v)&&v>ref+.3)out.events.push({text:'ビー、'+stage+'メートル',curveId:c.id,kind:'brake',urgent:true})
   }
   return out
  }
 }
 const api={at,detect,straight,diagram,roundRadius,shouldR,config,Countdown,Guide}
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RouteCurves=api
})(typeof globalThis!=='undefined'?globalThis:this)
