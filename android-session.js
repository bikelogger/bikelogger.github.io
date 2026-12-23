'use strict'
// Direct port of BikeLoggerPreRideZero.kt, BikeLoggerRideFirstZero.kt and the
// associated MainActivity BIKE session gates, Android 0.5.4 79338a53.
// Web timestamps are monotonic seconds and gyro input is degrees/s; convert
// to rad/s at the boundary. Fixed 20 ms buckets prevent 60 Hz browser events
// from aliasing to 30 Hz with the native minimum-interval decimator.
const AndroidSession=(()=>{
 const R=Math.PI/180,finite=Number.isFinite,clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
 const norm=a=>Math.hypot(...a),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const avg=vs=>[0,1,2].map(i=>vs.reduce((s,v)=>s+v[i],0)/vs.length)
 const span=vs=>Math.max(...vs)-Math.min(...vs),wrap=d=>((d+540)%360+360)%360-180
 const variation=(vs,m)=>Math.sqrt(vs.reduce((s,v)=>s+v.reduce((n,x,i)=>n+(x-m[i])**2,0),0)/vs.length)
 const trim=(a,t,n)=>{while(a.length&&t-a[0].t>n)a.shift()}
 const arr=o=>[o.x,o.y,o.z],obj=v=>({x:v[0],y:v[1],z:v[2]})
 // A second still ZERO must agree with the already gyroscope-tracked
 // gravity. Continuous linear acceleration can otherwise look "still"
 // (quiet gyro and an acceleration norm near 1 G) before GPS departure.
 // A genuine stand lift or mount adjustment is tracked by gyro and allowed.
 const zeroAgreement=(p,up)=>{
  if(!up)return 0
  const a=arr(p),n=norm(a)*norm(up)
  return n>0?Math.acos(clamp(dot(a,up)/n,-1,1))/R:Infinity
 }
 class PreRideZero {
  constructor(){this.reset()}
  reset(){this.rawA=[];this.rawG=[];this.checked=-Infinity;this.drift=0;this.acc=[];this.gyro=[];this.lastCheck=null;this.lastPose=null}
  add(t,a,w){
   this.retain(this.rawA,t,arr(a))
   if(w)this.retain(this.rawG,t,arr(w).map(x=>x*R))
   else this.rawG.length=0
   const bucket=Math.floor(t/.020+1e-8)
   if(this.acc.at(-1)?.bucket!==bucket)this.acc.push({t,bucket,v:arr(a)})
   if(w&&this.gyro.at(-1)?.bucket!==bucket)this.gyro.push({t,bucket,v:arr(w).map(x=>x*R)})
   trim(this.acc,t,1.3);trim(this.gyro,t,1.3)
  }
  // Keep full rate for the brief stop, independently of the 1 s decimator.
  retain(q,t,v){
   if(q.length&&(t<=q.at(-1).t||t-q.at(-1).t>.06+1e-8))q.length=0
   q.push({t,v})
   while(q.length>1&&q[1].t<=t-.3+1e-8)q.shift()
  }
  shortLift(t,prior,up){
   if(!prior||!up||t-prior.t<.3-1e-8||t-this.checked<.02-1e-8)return null
   this.checked=t
   const a=this.rawA,g=this.rawG
   if([a,g].some(q=>q.length<12||q.at(-1).t-q[0].t<.3-1e-8||
      t-q.at(-1).t>.04||q[0].t<prior.t))return null
   const change=zeroAgreement(prior,up)
   if(!(change>=6&&change<=56))return null
   const vs=a.map(s=>s.v),m=avg(vs),n=norm(m),mid=Math.floor(vs.length/2)
   const delta=zeroAgreement(prior,m)
   if(!(n>=9.1&&n<=10.5&&delta>=7&&delta<=55&&zeroAgreement(obj(m),up)<=2&&
     zeroAgreement(obj(avg(vs.slice(0,mid))),avg(vs.slice(mid)))<=2))return null
   const [max,net]=this.rotation(g)
   if(!(max<.75&&net<.5))return null
   return {t,...obj(m),accelStd:variation(vs,m),gyroRms:Math.sqrt(g.reduce((s,v)=>s+norm(v.v)**2,0)/g.length)}
  }
  rotation(g){
   let qw=1,qx=0,qy=0,qz=0,max=0
   for(let i=1;i<g.length;i++){
    const p=g[i-1],s=g[i],dt=clamp(s.t-p.t,0,.06),v=avg([p.v,s.v]),omega=norm(v),theta=omega*dt
    if(theta<1e-12)continue
    const k=Math.sin(theta/2)/omega,dw=Math.cos(theta/2),[dx,dy,dz]=v.map(x=>x*k)
    ;[qw,qx,qy,qz]=[qw*dw-qx*dx-qy*dy-qz*dz,qw*dx+qx*dw+qy*dz-qz*dy,qw*dy-qx*dz+qy*dw+qz*dx,qw*dz+qx*dy-qy*dx+qz*dw]
    max=Math.max(max,2*Math.acos(clamp(Math.abs(qw),0,1)))
   }
   return [max/R,2*Math.acos(clamp(Math.abs(qw),0,1))/R]
  }
  poll(t){
   if(this.lastCheck!=null&&t-this.lastCheck<.2-1e-8)return null
   this.lastCheck=t
   if(this.lastPose!=null&&t-this.lastPose<1-1e-8)return null
   const a=this.acc.filter(x=>t-x.t<=1+1e-8),g=this.gyro.filter(x=>t-x.t<=1+1e-8)
   if(a.length<35||g.length<35||a.at(-1).t-a[0].t<.9||g.at(-1).t-g[0].t<.9)return null
   // Do not manufacture a still pose over missing browser callbacks.
   if([a,g].some(v=>v.some((s,i)=>i&&s.t-v[i-1].t>.1)))return null
   const m=avg(a.map(x=>x.v)),n=norm(m)
   const [max,net]=this.rotation(g)
   this.drift=max
   if(n<8||n>11.5||max>=1.2||net>=.85)return null
   this.lastPose=t
   return {t,...obj(m),accelStd:variation(a.map(x=>x.v),m),gyroRms:Math.sqrt(g.reduce((s,v)=>s+norm(v.v)**2,0)/g.length)}
  }
 }
 class RideFirstZero {
  constructor(){this.reset()}
  reset(){this.gps=[];this.bins=[];this.binStart=null;this.samples=[];this.smooth=[0,0,0];this.lastGyro=null;this.lastAcc=null;this.lastGps=null;this.delivered=false}
  add(t,a,w){
   if(this.delivered)return
   if(w&&(this.lastGyro==null||t>this.lastGyro)){
    const dt=this.lastGyro==null?0:t-this.lastGyro,k=dt<=0||dt>.25?1:1-Math.exp(-dt/.2)
    this.smooth=this.smooth.map((x,i)=>x+k*(arr(w)[i]*R-x));this.lastGyro=t
   }
   if(this.lastAcc!=null&&t<=this.lastAcc)return
   if(this.lastAcc!=null&&t-this.lastAcc>.25){this.binStart=null;this.samples=[];this.bins=[]}
   this.lastAcc=t
   this.binStart??=t;this.samples.push(arr(a))
   if(t-this.binStart<.190-1e-8)return
   if(this.samples.length>=3&&this.lastGyro!=null&&t-this.lastGyro<=.25){
    this.bins.push({t,v:avg(this.samples),gyroRate:norm(this.smooth)});trim(this.bins,t,5)
   }
   this.binStart=null;this.samples=[]
  }
  fix(f){
   const t=f.t
   if(this.delivered||this.lastGps!=null&&t<=this.lastGps)return null
   this.lastGps=t
   if(!finite(f.speed)||!finite(f.accuracy)||f.accuracy>8||f.speed<25||!finite(f.heading)||f.headingSource!=='gps_heading'){this.gps=[];return null}
   this.gps.push(f);trim(this.gps,t,4.5)
   if(this.gps.length<4||t-this.gps[0].t<2.8)return null
   const headingSpan=span(this.gps.map(x=>wrap(x.heading-this.gps[0].heading))),speedSpan=span(this.gps.map(x=>x.speed))
   if(headingSpan>2.5||speedSpan>4.5)return null
   const b=this.bins.filter(x=>t-x.t>=0&&t-x.t<=3.6)
   if(b.length<10||b.at(-1).t-b[0].t<2.3)return null
   const m=avg(b.map(x=>x.v)),n=norm(m),std=variation(b.map(x=>x.v),m),gyro=b.reduce((s,x)=>s+x.gyroRate,0)/b.length
   if(n<9.1||n>10.5||std>.85||gyro>.16||b.some(x=>norm(x.v)<8.8||norm(x.v)>10.8||Math.acos(clamp(dot(x.v,m)/(norm(x.v)*n),-1,1))>5*R))return null
   this.delivered=true
   return {t,...obj(m),headingSpan,speedSpan,accelVariationMps2:std,meanGyroRateRadSec:gyro}
  }
 }
 // Detect a posture transition independently of the ordinary repeating ZERO.
 // Never use the stand rotation as a learned roll axis.
 class StandTransition {
  constructor(){this.reset()}
  reset(){this.start=null;this.pending=null;this.motion=0;this.last=-Infinity;this.done=false}
  observe(t,window,firstZero){
   if(this.done||!firstZero||t-this.last<.25-1e-8)return
   this.last=t
   if(this.pending!=null&&t-this.pending>8){this.reset();return}
   const a=window.acc.filter(p=>t-p.t<=1)
   if(!this.start||a.length<30||t-a[0].t<.85)return
   const delta=zeroAgreement(obj(avg(a.map(p=>p.v))),this.start)
   this.motion=delta>4||window.drift>2.5?this.motion+1:0
   if(this.pending==null&&this.motion>=2)this.pending=t
  }
  accept(p,parked){
   if(this.done)return false
   if(!this.start){this.start=arr(p);return false}
   if(this.pending==null||p.t-this.pending<=.45)return false
   const delta=zeroAgreement(p,this.start)
   if(delta<7)return false
   this.done=true;this.pending=null
   if(!parked||delta>55)return false
   this.delta=delta;return true
  }
 }
 class RideSession {
  constructor(){this.prior=null;this.shortActive=false;this.stand=new StandTransition();this.still=new PreRideZero();this.straight=new RideFirstZero();this.frozen=false;this.movingFixes=0;this.zeroCount=0;this.straightAccepted=false;this.lastFix=null;this.tap=null;this.status='PROVISIONAL';this.stopConfirmed=false;this.stopFixes=0;this.resumeFixes=0;this.rejectedZero=null}
  fix(f){
   if(this.lastFix&&f.t<=this.lastFix.t)return null
   this.lastFix=f
   // Browser Geolocation does not expose speed accuracy; require a valid
   // speed plus usable horizontal accuracy instead of inventing a value.
   const credible=finite(f.speed)&&finite(f.accuracy)&&f.accuracy<=35
   if(!this.stopConfirmed){
    this.stopFixes=credible&&f.speed<=1.5?this.stopFixes+1:0
    if(this.stopFixes>=3){this.stopConfirmed=true;this.resumeFixes=0}
   }else if(credible&&f.speed>=3){
    this.resumeFixes++
    if(f.speed>=10||this.resumeFixes>=2){this.stopConfirmed=false;this.stopFixes=0;this.resumeFixes=0}
   }else this.resumeFixes=0
   if(!this.frozen){
    this.movingFixes=credible&&f.speed>=3?this.movingFixes+1:0
    if(credible&&(f.speed>=10||this.movingFixes>=2)){this.frozen=true;this.status=this.zeroCount?'FROZEN':'RIDE_FIRST'}
   }
   if(this.frozen&&!this.zeroCount&&!this.straightAccepted){
    const p=this.straight.fix(f)
    if(p){this.zeroCount++;this.straightAccepted=true;this.status='GPS_STRAIGHT_PROVISIONAL';return {...p,origin:'T07_STRAIGHT_PROVISIONAL_ZERO'}}
   }
   return null
  }
  parked(t){const f=this.lastFix;return !!f&&t-f.t>=0&&t-f.t<=4&&finite(f.speed)&&f.speed<2&&finite(f.accuracy)&&f.accuracy<=35}
  arm(t){
   if((this.lastFix&&finite(this.lastFix.speed)&&this.lastFix.speed>=2)||(this.frozen&&!this.parked(t)))return false
   this.tap=t;this.still.reset();return true
  }
  add(t,a,w,predictedUp=null){
   this.rejectedZero=null
   this.straight.add(t,a,w)
   if(this.tap!=null&&t-this.tap>10)this.tap=null
   if(this.frozen&&this.zeroCount&&this.tap==null)return null
   this.still.add(t,a,w)
   const p=this.still.poll(t)
   if(!this.frozen)this.stand.observe(t,this.still,this.zeroCount)
   if(!p){
    if(!this.frozen&&this.tap==null&&this.zeroCount>0&&this.parked(t)&&
       this.lastFix.speed>=0&&this.lastFix.speed<1&&t-this.lastFix.t<=2){
     const brief=this.still.shortLift(t,this.prior,predictedUp)
     if(brief){
      this.zeroCount++;this.prior=brief;this.shortActive=true;this.status='SHORT_STAND_ZERO'
      return {...brief,origin:this.status}
     }
    }
    return null
   }
   const fresh=this.lastFix&&t-this.lastFix.t>=0&&t-this.lastFix.t<4
   const moving=fresh&&finite(this.lastFix.speed)&&this.lastFix.speed>=1
   if(!this.frozen&&!moving){
    const discrepancy=zeroAgreement(p,predictedUp)
    if(this.zeroCount>0&&this.tap==null&&(this.shortActive?(!predictedUp||discrepancy>2):discrepancy>3)){this.rejectedZero={...p,discrepancy};return null}
    this.prior=p;this.shortActive=false
    const lift=this.tap==null&&this.stand.accept(p,this.parked(t)&&this.lastFix.speed<1)
    this.zeroCount++;this.tap=null;this.status=lift?'AUTO_STAND_ZERO':'PRE_RIDE_1S'
    return {...p,origin:this.status}
   }
   if(this.frozen&&!this.zeroCount&&!this.straightAccepted&&this.parked(t)&&this.lastFix.speed<1){
    this.zeroCount++;this.tap=null;this.status='LATE_STOPPED_ZERO'
    return {...p,origin:'T07_LATE_STOPPED_ZERO'}
   }
   if(this.frozen&&this.tap!=null&&t-this.tap>=.9&&this.parked(t)){
    this.tap=null;this.status='TAP_STILL_ZERO';return {...p,origin:'MANUAL_TAP_ZERO'}
   }
   return null
  }
 }
 return {PreRideZero,RideFirstZero,RideSession,zeroAgreement}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=AndroidSession
