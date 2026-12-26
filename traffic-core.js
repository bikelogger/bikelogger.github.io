// Android 0.5.2 traffic matching and speech windows (dae4bbf9). Input data stays separate
// from the app. All distances are metres; route coordinates are WGS84.
(function(root){
'use strict'
const rad=Math.PI/180,finite=Number.isFinite,valid=p=>p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180
const n=(a,b)=>(b.lat-a.lat)*111195,e=(a,b)=>((b.lon-a.lon+540)%360-180)*111195*Math.cos(a.lat*rad)
const distance=(a,b)=>Math.hypot(n(a,b),e(a,b)),diff=(a,b)=>Math.abs(((a-b)%360+540)%360-180)
const tile=v=>Math.floor(v*500),key=(x,y)=>x*1000000+y
const same=(a,b)=>a&&b&&a.lat===b.lat&&a.lon===b.lon
const inJapan=p=>p.lat>=20&&p.lat<=46&&p.lon>=122&&p.lon<=154 // native regional selection
const heading=(a,b)=>Math.atan2(e(a,b),n(a,b))/rad
const project=(a,b,p,clip=false)=>{
 const u=e(a,b),v=n(a,b),len=Math.hypot(u,v);if(len<.1)return null
 const s=e(a,p),t=n(a,p),raw=(s*u+t*v)/(len*len),f=clip?Math.max(0,Math.min(1,raw)):raw
 return {f,len,gap:Math.hypot(s-f*u,t-f*v),heading:Math.atan2(u,v)/rad}
}
const screen=(q,h,p)=>[.5+(e(q,p)*Math.cos(h*rad)-n(q,p)*Math.sin(h*rad))*.44/120,.5-(e(q,p)*Math.sin(h*rad)+n(q,p)*Math.cos(h*rad))*.44/120]
function inside(p,ring){let yes=false;let last=ring.at(-1);for(const q of ring){if((q.lat>p.lat)!==(last.lat>p.lat)&&p.lon<(last.lon-q.lon)*(p.lat-q.lat)/(last.lat-q.lat)+q.lon)yes=!yes;last=q}return yes}
class Index{
 constructor(){this.speeds=new Map();this.stops=new Map();this.approaches=new Map();this.zones=[];this.count=0}
 add(map,x,y,item){const k=key(x,y);if(!map.has(k))map.set(k,[]);map.get(k).push(item)}
 *near(map,p,r=1){for(let x=tile(p.lat)-r;x<=tile(p.lat)+r;x++)for(let y=tile(p.lon)-r;y<=tile(p.lon)+r;y++)yield*(map.get(key(x,y))||[])}
 line(a,b,value){if(!valid(a)||!valid(b)||!Number.isInteger(value)||value<5||value>199||Math.abs(a.lon-b.lon)>.25)return;const d=distance(a,b);if(d<.3||d>2000)return;const row={a,b,value};for(let x=tile(Math.min(a.lat,b.lat));x<=tile(Math.max(a.lat,b.lat));x++)for(let y=tile(Math.min(a.lon,b.lon));y<=tile(Math.max(a.lon,b.lon));y++)this.add(this.speeds,x,y,row);this.count++}
 stop(p,h,inbound=null){if(!valid(p)||!Number.isInteger(h)||h< -1||h>360)return;this.add(this.stops,tile(p.lat),tile(p.lon),{point:p,h,rail:h<0,inbound});this.count++}
 zone(ring,v){if(ring.length>=3&&ring.every(valid)&&Number.isInteger(v)&&v>=5&&v<200){this.zones.push({ring,v});this.count++}}
 approach(row){if(row.length>=2&&row.every(valid)&&row.slice(1).every(p=>distance(p,row[0])<=250))this.add(this.approaches,tile(row[0].lat),tile(row[0].lon),row)}
 speed(p,bearing){const values=this.limits(p,bearing);return values.size===1?[...values][0]:null}
 limits(p,bearing){if(!valid(p)||!finite(bearing))return new Set();const values=new Set();for(const l of this.near(this.speeds,p)){const a=project(l.a,l.b,p);if(!a)continue;const d=diff(a.heading,bearing);if(d>=24&&d<=156)continue;if(a.f>=0&&a.f<=1&&a.gap<7)values.add(l.value)}for(const z of this.zones)if(inside(p,z.ring))values.add(z.v);return values}
 symbols(center,h,line){
  if(!valid(center)||!finite(h)||line?.length<2)return []
  const out=[];for(const s of this.near(this.stops,center,2)){const [sx,sy]=screen(center,h,s.point);if(sx<0||sx>1||sy<0||sy>1)continue;for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<.1*.44/120)continue;const along=((sx-a[0])*dx+(sy-a[1])*dy)/len;if(along< -1e-6||along>len+1e-6)continue;if(Math.abs((sx-a[0])*dy-(sy-a[1])*dx)/len>(s.rail?6:4)*.44/120)continue;if(!s.rail&&diff(h+Math.atan2(dx,-dy)/rad,s.h)>25)continue;out.push({x:sx,y:sy,rail:s.rail});break}}
  return out
 }
 notice(p,route,progress){return this.notices(p,route,progress)[0]??null}
 notices(p,route,progress){
  if(!valid(p)||!Number.isInteger(progress)||progress<0||route.length<2||progress>=route.length)return []
  let start=progress,best=Infinity,fraction=0
  for(let i=Math.max(0,progress-2);i<=Math.min(progress+3,route.length-2);i++){const q=project(route[i],route[i+1],p,true);if(q&&q.gap<best){start=i;best=q.gap;fraction=q.f}}
  if(best>12)return []
  let walked=-fraction*distance(route[start],route[start+1]),found=new Map()
  for(let i=start;i<route.length-1&&walked<=250;i++){
   const a=route[i],b=route[i+1],len=distance(a,b);if(len<.1)continue
   // Query only the 250m look-ahead portion, not the entirety of a sparse leg.
   const loF=Math.max(0,Math.min(1,-walked/len)),hiF=Math.max(0,Math.min(1,(250-walked)/len))
   const pos=f=>({lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f})
   const startP=pos(loF),endP=pos(hiF),seen=new Set()
   for(const q of [startP,endP])for(const s of this.near(this.stops,q,2)){
    if(seen.has(s))continue;seen.add(s);const f=project(a,b,s.point);if(!f)continue;const rem=walked+f.f*len
    if(f.f< -1e-6/len||f.f>1+1e-6/len||rem<0||rem>250||(!s.rail&&diff(f.heading,s.h)>25))continue
    // Android: an offset roadside sign must also have an inbound point on this approach.
    if(f.gap>(s.rail?6:4)){
     if(s.rail||!s.inbound||f.gap>8)continue
     const approach=project(a,b,s.inbound)
     if(!approach||approach.gap>5||approach.f>=f.f||(f.f-approach.f)*len>35)continue
     let matched=false
     for(let k=Math.max(0,i-12);k<=i;k++){
      const entry=project(route[k],route[k+1],s.inbound,true)
      if(entry&&entry.gap<=5){matched=true;break}
     }
     if(!matched)continue
    }
    let lo=i,hi=i+1;while(lo>0&&distance(s.point,route[lo])<125)lo--;while(hi<route.length-1&&distance(s.point,route[hi])<125)hi++
    const id=signKey(s)
    if(found.has(id)&&found.get(id).meters<=Math.round(rem))continue
    found.set(id,{point:s.point,rail:s.rail,meters:Math.round(rem),heading:(f.heading+360)%360,shape:route.slice(lo,hi+1).map(r=>screen(s.point,f.heading,r)),vehicle:screen(s.point,f.heading,p)})
   }walked+=len
  }return [...found.values()].sort((a,b)=>a.meters-b.meters)
 }
 passive(p,h){let best=null,gap=6;for(const row of this.near(this.approaches,p)){if(distance(p,row[0])>126)continue;for(let k=1;k<row.length;k++){const a=project(row[k],row[k-1],p);if(!a||diff(a.heading,h)>25||a.f<0||a.f>1||a.gap>gap)continue;const hit=this.notice(p,row.slice(0,k+1).reverse(),0);if(!hit||!same(hit.point,row[0]))continue;if(a.gap<gap||hit.meters<(best?.meters??121)){gap=a.gap;best=hit}}}
  if(best)return best
  // Match only a narrow straight approach corroborated by official direction.
  for(const s of this.near(this.stops,p,3)){
   if(!s.inbound||diff(s.h,h)>15||diff(heading(p,s.point),h)>15)continue
   const a=s.h*rad,x=e(p,s.point),y=n(p,s.point)
   const along=x*Math.sin(a)+y*Math.cos(a)
   if(along<5||along>250||Math.abs(x*Math.cos(a)-y*Math.sin(a))>4||along>=(best?.meters??251))continue
   best={point:s.point,rail:false,heading:s.h,meters:Math.round(along),shape:[],vehicle:screen(s.point,s.h,p)}
  }
  return best
 }
}
// Native signed short code, unsigned short count, integer WGS84 microdegrees.
// Strict EOF/size checks reject malformed imports without replacing a good index.
function decode(buffer,index=new Index(),approaches=false,vehicles=false){
 const d=new DataView(buffer);let off=0,rows=0;const need=n=>{if(off+n>d.byteLength)throw Error('交通規制データが途中で切れています')}
 const u8=()=>{need(1);return d.getUint8(off++)},u16=()=>{need(2);const v=d.getUint16(off);off+=2;return v},i16=()=>{need(2);const v=d.getInt16(off);off+=2;return v}
 const point=()=>{need(8);const p={lat:d.getInt32(off)/1e6,lon:d.getInt32(off+4)/1e6};off+=8;if(!valid(p))throw Error('座標が不正です');return p}
 while(true){const code=approaches?u8():i16();if(!code)break;const size=approaches?code:u16();if(size<1||size>20000||++rows>2000000)throw Error('データ形式が不正です');const pts=Array.from({length:size},point)
  if(vehicles&&code>=1000){
   // Thousands digit mask: bike/car definite (1/2), unresolved (4/8).
   const mask=Math.floor(code/1000),v=code%1000
   if(![1,2,3,4,6,8,9,12].includes(mask)||!(v>=5&&v<=150||v>=205&&v<=350))throw Error('車両条件コードが不正です')
   index.scoped??=new Map()
   if(!index.scoped.has(mask))index.scoped.set(mask,new Index())
   const part=index.scoped.get(mask)
   if(v>=200)part.zone(pts,v-200)
   else for(let i=1;i<pts.length;i++)part.line(pts[i-1],pts[i],v)
   index.count++
  }
  else if(approaches||code===801)index.approach(pts)
  else if(code===-1||code>=400&&code<=760)index.stop(pts[0],code===-1?-1:code-400,pts[1])
  else if(code>=200&&code<400)index.zone(pts,code-200)
  else if(code>=5&&code<200)for(let i=1;i<pts.length;i++)index.line(pts[i-1],pts[i],code)
  else throw Error('未対応の交通規制コード')
 }if(off!==d.byteLength)throw Error('余分な交通規制データがあります');return index
}
// Private transfer bundle: BLTR1 + 2 big-endian lengths + the two original
// native (possibly gzip) files. No actual traffic data is served by Pages.
function splitBundle(b){
 const d=new DataView(b);if(d.byteLength<5||String.fromCharCode(...new Uint8Array(b,0,5))!=='BLTR1')return null
 if(d.byteLength<13)throw Error('交通規制パックのヘッダが不正です')
 const a=d.getUint32(5),c=d.getUint32(9);if(!a||!c||a+c+13!==d.byteLength)throw Error('交通規制パックのサイズが不正です')
 return {primary:b.slice(13,13+a),approaches:b.slice(13+a)}
}
const signKey=s=>s?JSON.stringify([s.point.lat,s.point.lon,s.rail]):''
function warningMeters(kmh,accuracy,decelG){
 const v=kmh/3.6,g=Math.min(.2,Math.max(.05,finite(decelG)?decelG:.2))
 return Math.max(30,Math.min(250,Math.floor(v*v/(2*9.80665*g)+v+accuracy+5)))
}
// One rolling sample per minute per channel, updated only after sustained load.
class MinutePeaks{
 constructor(low,high,cap){this.low=low;this.high=high;this.cap=cap;this.buckets=new Map();this.last=-Infinity;this.start=null}
 observe(ms,g){
  if(ms<this.last||ms-this.last>250)this.start=null
  this.last=ms
  if(!finite(g)||g<this.low||g>this.high||!finite(ms)||ms<0){this.start=null;return}
  this.start??=ms
  if(ms-this.start<300)return
  const minute=Math.floor(ms/60000)
  this.buckets.set(minute,Math.max(g,this.buckets.get(minute)||0))
  if(this.buckets.size>20)this.buckets.delete(this.buckets.keys().next().value)
 }
 finish(ms,current){
  if(ms<1200000)return null
  const last=Math.ceil(ms/60000)-1
  const samples=[...this.buckets].filter(([k])=>k>=last-19&&k<=last)
  if(samples.length<3)return null
  return Math.max(this.low,Math.min(this.cap,(current+samples.reduce((s,[,v])=>s+v,0)/samples.length)/2))
 }
}
class BrakeLearner extends MinutePeaks{constructor(){super(.05,1.5,.4)}}
class RidingStyleLearner extends BrakeLearner{
 constructor(){super();this.bank=new MinutePeaks(5,90,40)}
 observeBank(ms,degrees){this.bank.observe(ms,Math.abs(degrees))}
 result(ms,params){
  const bank=this.bank.finish(ms,params.bank),decelG=this.finish(ms,params.decelG)
  return bank===null&&decelG===null?null:{bank,decelG}
 }
}
class Monitor{
 constructor(){this.reset()}
 clear(){this.headingFix=this.limitFix=null;this.reference=this.wasRef=false;this.speed=this.candidate=this.notice=this.passive=this.change=null;this.upcoming=[];this.misses=0}
 reset(){this.clear();this.stable=null;this.heard=new Map();this.last=-Infinity}
 update(index,p,h,nav,settings,now){
  this.change=null
  if(!index||!valid(p)||!finite(p.acc)||p.acc<0||p.acc>12||now-p.t>3.5||now<p.t){this.clear();return null}
  if(!(p.t>this.last))return null
  if(p.t-this.last>3.5)this.clear()
  this.last=p.t
  const moving=finite(p.speed)&&p.speed>=7.2,bearingOk=finite(h)&&moving
  if(bearingOk&&p.acc<=9)this.headingFix={...p,h}
  const heading=this.headingFix&&distance(this.headingFix,p)<=20?this.headingFix.h:null
  const hold=finite(p.speed)&&p.speed<15&&this.limitFix&&distance(this.limitFix,p)<=20
  if(!bearingOk&&!hold)this.speed=null
  const candidate=(settings.speed||settings.speedVoice)&&finite(heading)&&p.acc<=9?index.speed(p,heading):null
  const ref=!!index.reference
  if(candidate!=null&&candidate===this.candidate&&this.wasRef===ref){
   this.reference=ref
   if(bearingOk||!this.limitFix)this.limitFix={...p}
   if(bearingOk&&this.stable!=null&&candidate!==this.stable&&settings.speedVoice)this.change=candidate
   this.stable=candidate;this.speed=settings.speed?candidate:null;this.misses=0
  }else if(bearingOk&&candidate==null&&++this.misses>=2&&!hold)this.speed=null
  this.candidate=candidate;this.wasRef=ref
  const before=this.passive
  this.passive=!nav.active&&!nav.arrived&&(settings.diagrams||settings.stopVoice)&&finite(heading)&&p.acc<=9?index.passive(p,heading):null
  if(this.passive?.rail)this.passive=null
  const confirmed=this.passive&&before&&same(this.passive.point,before.point)&&this.passive.meters<=before.meters+1
  this.upcoming=nav.arrived?[]:nav.active?(nav.route?index.notices(p,nav.route,nav.progress):[]):confirmed?[this.passive]:[]
  this.notice=this.upcoming[0]??null
  for(const [id,q] of this.heard)if(distance(p,q)>280)this.heard.delete(id)
  if(!bearingOk||settings.stopVoice===false)return null
  const hit=this.upcoming.find(q=>q.meters>0&&!(q.meters<=5&&this.heard.has(signKey(q))))
  if(!hit||this.heard.has(signKey(hit))||hit.meters>warningMeters(p.speed,p.acc,settings.decelG))return null
  return hit
 }
 mark(hit){this.heard.set(signKey(hit),hit.point)}
}
const api={Index,Monitor,warningMeters,BrakeLearner,RidingStyleLearner,inside,decode,splitBundle,distance,diff,valid,inJapan,screen,signKey}
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TrafficCore=api
})(typeof globalThis!=='undefined'?globalThis:this)
