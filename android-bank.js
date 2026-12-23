'use strict'
// Port of the Android BikeLogger 0.5.3 internal build's T04/T05 BANK core.
// Upstream: motomak/BikeLogger @ c2751403f1c39af4eac620d4791946ced5046268
// BikeLoggerMotionGravity, BikeLoggerAdaptiveGravity (axis and C fallback),
// BikeLoggerRideAxisLearner, BikeLoggerT04Fusion (T04/C/RIDE paths).
// Internal angles are LEFT-positive as in Android; the Web adapter exposes
// RIGHT-positive at the boundary. Time is monotonic seconds, gyro rad/s.
// Platform adaptation: no Android GAME_ROTATION_VECTOR API in browsers.
// Separate baseline C fallback and T02 display-G observer. Browser GPS gates remain conservative.
const AndroidBank = (() => {
 const R=Math.PI/180,G=9.80665,finite=Number.isFinite,clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
 const zero=()=>[0,0,0],add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k)
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>Math.hypot(...a)
 const unit=a=>{const n=norm(a);return finite(n)&&n>1e-9?mul(a,1/n):zero()}
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 const mean=a=>a.length?mul(a.reduce(add,zero()),1/a.length):zero()
 const vec=o=>[o.x,o.y,o.z],obj=a=>({x:a[0],y:a[1],z:a[2]})
 const inRange=(x,a,b)=>x>=a&&x<=b,age=(t,then,max)=>then!=null&&inRange(t-then,0,max)
 const wrap=x=>((x+540)%360+360)%360-180
 const unsignedAngle=(a,b)=>Math.acos(clamp(Math.abs(dot(a,b)),0,1))/R
 const angle=(a,b)=>Math.acos(clamp(dot(unit(a),unit(b)),-1,1))/R
 const bank=(u,lateral,g)=>clamp(Math.atan2(dot(g,lateral),dot(g,u))/R,-90,90)
 const horizontal=(a,u)=>unit(sub(a,mul(u,dot(a,u))))
 const trim=(a,t,span)=>{while(a.length&&t-a[0].t>span+1e-9)a.shift()}
 const qmul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],
   a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],
   a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],
   a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]]
 const qrot=(q,v)=>{const a=q.slice(1),t=mul(cross(a,v),2);return add(add(v,mul(t,q[0])),cross(a,t))}
 const qinv=q=>[q[0],-q[1],-q[2],-q[3]]
 const qdelta=(w,dt)=>{const n=norm(w),a=n*dt;return Math.abs(a)<1e-10?[1,0,0,0]:[Math.cos(a/2),...mul(w,Math.sin(a/2)/n)]}

 // BikeLoggerMotionGravity.kt, gyroStabilizedAveraging=true.
 class MotionGravity {
  constructor(initial,t=null,stabilized=true) {
   this.stabilized=stabilized
   this.up=unit(initial);this.lastGyro=t;this.lastAcc=null;this.latestGyro=zero()
   this.q=[1,0,0,0];this.bins=[];this.binSince=null;this.binSum=zero();this.binN=0
   this.gps=null;this.firstStop=null;this.quality={bins:0,rms:NaN,halves:NaN,window:0,norm:NaN}
   this.accepted=0;this.rejected=0;this.correctedTurn=0;this.gain=0;this.mode='gyro'
  }
  clearBins(){this.bins=[];this.binSince=null;this.binSum=zero();this.binN=0;this.lastAcc=null}
  onGyro(t,w){
   const dt=this.lastGyro==null?0:t-this.lastGyro
   if(inRange(dt,.00001,.1)){
    const dq=qdelta(w,dt);this.q=unit(qmul(this.q,dq))
    this.up=unit(qrot(qinv(dq),this.up))
   }else if(dt>.1)this.clearBins()
   this.latestGyro=w;this.lastGyro=t;this.mode='gyro';this.gain=0
  }
  filteredAcc(t,a) {
   if(!age(t,this.lastGyro,.1)||norm(a)>40||!finite(norm(a)))return null
   if(this.binSince==null||t<this.binSince||t-this.binSince>.2){
    this.binSince=t;this.binSum=zero();this.binN=0
    if(this.bins.length&&t-this.bins.at(-1).t>.2)this.bins=[]
   }
   this.binSum=add(this.binSum,qrot(this.q,a));this.binN++
   if(t-this.binSince<.05-1e-9)return null
   this.bins.push({t,v:mul(this.binSum,1/this.binN)})
   this.binSince=t;this.binSum=zero();this.binN=0
   trim(this.bins,t,.95)
   if(this.bins.length<7||t-this.bins[0].t<.35-1e-9)return null
   const values=this.bins.map(x=>x.v),m=mean(values),rms=Math.sqrt(values.reduce((s,v)=>s+norm(sub(v,m))**2,0)/values.length)
   const k=Math.floor(values.length/2),halves=angle(mean(values.slice(0,k)),mean(values.slice(k)))
   this.quality={window:t-this.bins[0].t,rms,halves,bins:values.length,norm:norm(m)}
   if(!inRange(norm(m),7.5,13)||halves>5||rms>8)return null
   return qrot(qinv(this.q),m)
  }
  onGps(f){
   if(this.gps&&f.t<=this.gps.t)return
   this.gps=f
   if(finite(f.speed)&&f.speed<2.5){if(this.firstStop==null)this.firstStop=f.t}
   else this.firstStop=null
  }
  onAccelerometer(t,raw,forward=null,protectStart=false){
   const a=this.stabilized?this.filteredAcc(t,raw):raw
   if(!a)return
   const dt=this.lastAcc==null?0:t-this.lastAcc;this.lastAcc=t
   const f=this.gps
   if(!inRange(dt,.00001,.1)||!age(t,this.lastGyro,.1)||!f||!age(t,f.t,2.5)||!finite(f.accuracy)||f.accuracy>15||!finite(f.speed)){this.rejected++;return}
   const current=this.up
   let observed,tau,gainFactor,mode
   if(f.speed<2.5){
    if(this.firstStop==null||t-this.firstStop<1||norm(this.latestGyro)>.30||Math.abs(norm(a)-G)>1.4){this.rejected++;return}
    // The browser GPS may still report 0 km/h during actual launch.
    // After a full stationary ZERO, the pre-ride session continues
    // checking complete one-second poses. Between those poses use only
    // gyro continuity; stale stop fixes must not tilt the gravity estimate
    // toward launch acceleration. Resume the native observer at departure.
    if(protectStart){this.rejected++;this.mode='t04_start_guard';return}
    observed=unit(a);tau=.7;gainFactor=1;mode='t04_stop' 
   }else{
    const yaw=dot(this.latestGyro,current),speed=f.speed/3.6
    let corrected=a
    if(forward&&norm(forward)>.9){
     const fw=unit(forward),fh=horizontal(fw,current)
     if(norm(fh)>.9){
      const right=unit(cross(fh,current))
      corrected=add(corrected,mul(right,speed*yaw))
      if(finite(f.acceleration)&&Math.abs(f.acceleration)<2.5)corrected=sub(corrected,mul(fw,f.acceleration))
     }
    }else if(Math.abs(yaw)>.03||!finite(f.acceleration)||Math.abs(f.acceleration)>.35){this.rejected++;return}
    const n=norm(corrected)
    if(!inRange(n,7.8,12)||dot(corrected,current)/n<.80||speed<2){this.rejected++;return}
    observed=unit(corrected);tau=Math.abs(yaw)<.03?1.5:2.5
    gainFactor=Math.max(.05,1-Math.abs(n-G)/2.2);mode=Math.abs(yaw)<.03?'t04_coast':'t04_turn'
    if(forward&&Math.abs(yaw)>=.03)this.correctedTurn++
   }
   const q=this.quality
   const blend=(1-Math.exp(-dt/tau))*gainFactor*(this.stabilized?clamp(1-q.rms/10,.1,1)*clamp(1-q.halves/6,.1,1):1)
   this.up=unit(add(mul(current,1-blend),mul(observed,blend)));this.accepted++;this.gain=blend;this.mode=mode
  }
 }

 // Shared covariance/PCA primitive; T04 uses its original seed and
 // projected eigenvalue; T05 tests three independent seeds.
 function covariance(samples){
  const m=[[0,0,0],[0,0,0],[0,0,0]];let trace=0
  for(const {v} of samples){trace+=dot(v,v);for(let i=0;i<3;i++)for(let j=0;j<3;j++)m[i][j]+=v[i]*v[j]}
  return {m,trace}
 }
 const mv=(m,v)=>m.map(row=>dot(row,v))
 function eigen(m,seed,n){let v=unit(seed);for(let i=0;i<n;i++){v=unit(mv(m,v));if(norm(v)<.9)return null}return v}

 // BikeLoggerAdaptiveGravity.kt: robust GPS turn-sign axis path only.
 // No legacy gravityCorrection / straight-axis diagnostic; the MotionGravity
 // observer supplies up. Axes are not frozen until verified at >=0.80.
 class AdaptiveAxis {
  constructor(u){
   this.u=u;this.lateral=horizontal([1,0,0],u);if(norm(this.lateral)<.9)this.lateral=unit(cross(Math.abs(u[2])<.9?[0,0,1]:[1,0,0],u));this.axis=null;this.confidence=0
   this.status='AXIS_LEARNING';this.signLocked=false;this.frozen=false;this.pendingFlip=false
   this.candidates=[];this.signSamples=[];this.lastSample=null;this.lastSignSample=null
   this.lastVote=null;this.firstVote=null;this.votes=0;this.left=0;this.right=0;this.evidence=0
   this.gps=null;this.yaw=NaN;this.yawT=null;this.intervalStart=null;this.changeT=null;this.direction=0
   this.uprightSince=null;this.slow=zero();this.lastGyro=null;this.moving=false
  }
  onGps(f){
   const old=this.gps
   if(old&&f.t<=old.t)return
   this.gps=f
   if(!finite(f.speed)||!finite(f.accuracy)||f.accuracy>25){this.moving=false;this.course=null;this.courseQuiet=false;this.yawT=null;this.yaw=NaN;return}
   if(!this.moving&&f.speed>=15)this.moving=true
   if(this.moving&&f.speed<=10)this.moving=false
   const previous=this.course
   this.courseQuiet=false
   if(f.speed>=15&&finite(f.heading)){
    if(previous&&inRange(f.t-previous.t,.4,3)){
     this.yaw=wrap(f.heading-previous.heading)*R/(f.t-previous.t);this.yawT=f.t;this.intervalStart=previous.t
     this.courseQuiet=Math.abs(this.yaw)<4*R
     const dir=this.yaw>R?1:this.yaw< -R?-1:0
     if(dir&&dir!==this.direction){this.direction=dir;this.changeT=f.t}
    }
    this.course=f
   }
  }
  // Same unsigned-axis recovery as Android. A pending flip must still
  // wait for upright, and a signed or frozen axis cannot be replaced.
  canReplaceCandidate(t,e,coherence,trace){
   if(this.signLocked||this.pendingFlip||this.votes>=3||coherence<.80||trace<.4){
    this.replacement=null
    return false
   }
   const r=this.replacement
   if(!r||t-r.last>.25+1e-9||Math.abs(dot(r.anchor,e))<Math.cos(8*R)){
    this.replacement={anchor:e,since:t,count:0}
   }
   this.replacement.last=t
   this.replacement.count++
   return this.replacement.count>=6&&t-this.replacement.since>=.5-1e-9
  }
  vote(f){
   if(this.axis&&!this.signLocked&&!this.pendingFlip&&this.yawT!==this.lastVote){
    const matched=this.signSamples.filter(s=>s.t>=this.intervalStart&&s.t<=this.yawT)
    const l=unit(cross(this.u,this.axis)),banks=matched.map(s=>bank(this.u,l,s.v))
    const mb=banks.length?banks.reduce((s,x)=>s+x,0)/banks.length:0
    const stable=banks.length?banks.filter(x=>Math.abs(x)>=3&&x*mb>0).length/banks.length:0
    const duration=matched.length>1?matched.at(-1).t-matched[0].t:0
    // Android evaluates a GPS interval once, only after an accepted axis fit.
    this.lastVote=this.yawT
    if(f.speed>=30&&f.accuracy<=6&&inRange(Math.abs(this.yaw)/R,2,18)&&inRange(Math.abs(mb),5,40)&&duration>=.65&&matched.length>=10&&stable>=.80&&this.changeT!=null&&this.yawT-this.changeT>=2){
     if(this.firstVote==null)this.firstVote=this.yawT
     if(this.yaw>0)this.right++;else this.left++
     this.evidence+=mb*this.yaw<0?1:-1;this.votes++
     if(this.votes>=6&&this.left>=2&&this.right>=2&&this.yawT-this.firstVote>=8){
      if(this.evidence<=-4){this.pendingFlip=true;this.status='AXIS_SIGN_WAIT_UPRIGHT'}
      else if(this.evidence>=4){this.signLocked=true;this.status='AXIS_AUTO';this.freezeIfReady()}
      else if(this.votes>=30){this.votes=this.evidence=this.left=this.right=0;this.firstVote=null}
     }
    }
   }
  }
  estimate(g,t){
   const l=this.axis?unit(cross(this.u,this.axis)):this.lateral
   return {axis:this.axis,bank:bank(this.u,l,g),mode:this.status,confidence:this.confidence,verified:!!this.axis&&this.signLocked&&this.status==='AXIS_AUTO'&&this.confidence>=.60,fresh:!!this.gps&&age(t,this.gps.t,2.5)}
  }
  onGyro(t,w,g){
   const dt=this.lastGyro==null?0:t-this.lastGyro;this.lastGyro=t
   if(inRange(dt,.00001,.1)){const k=1-Math.exp(-dt/.30);this.slow=add(mul(this.slow,1-k),mul(w,k))}
   if(!this.frozen&&(this.lastSignSample==null||t-this.lastSignSample>=.05-1e-9)){
    this.lastSignSample=t;this.signSamples.push({t,v:g});trim(this.signSamples,t,5)
   }
   if(this.pendingFlip&&this.axis){
    const quiet=age(t,this.yawT,2.5)&&Math.abs(this.yaw)<2*R
    if(Math.abs(this.estimate(g,t).bank)<2&&quiet&&norm(this.slow)<.08){
     if(this.uprightSince==null)this.uprightSince=t
     if(t-this.uprightSince>=.75){this.axis=mul(this.axis,-1);this.signLocked=true;this.pendingFlip=false;this.status='AXIS_AUTO'}
    }else this.uprightSince=null
   }
   if(this.frozen)return
   const f=this.gps
   if(!this.moving||!f||!age(t,f.t,2.5)||!age(t,this.yawT,2.5)||f.speed<15||Math.abs(this.yaw)<R)return
   if(this.lastSample!=null&&t-this.lastSample<.05-1e-9)return
   this.lastSample=t
   const h=sub(this.slow,mul(g,dot(this.slow,g))),rate=norm(h)
   if(!inRange(rate,.035,.8))return
   this.candidates.push({t,v:h});trim(this.candidates,t,45)
   if(this.candidates.length<15)return
   const {m,trace}=covariance(this.candidates)
   if(trace<.09)return
   let e=eigen(m,this.axis||h,18);if(!e)return
   e=horizontal(e,this.u);if(norm(e)<.9)return
   const coherence=clamp(dot(e,mv(m,e))/trace,0,1)
   if(coherence<.77){this.replacement=null;this.status='AXIS_UNCERTAIN';return}
   if(dot(cross(this.u,e),this.lateral)<0)e=mul(e,-1)
   if(this.axis&&Math.abs(dot(this.axis,e))<Math.cos(18*R)){
    if(!this.canReplaceCandidate(t,e,coherence,trace)){
     this.status='AXIS_CHANGE?';this.confidence*=.95;return
    }
    this.axis=null
    this.firstVote=this.lastVote=this.voted=null
    this.left=this.right=this.evidence=this.votes=0
    this.signSamples=[]
   }
   this.replacement=null
   if(this.axis){if(dot(this.axis,e)<0)e=mul(e,-1);this.axis=unit(add(mul(this.axis,.90),mul(e,.10)))}
   else this.axis=e
   this.confidence=clamp(coherence*Math.min(1,trace/.4),0,1)
   this.status=this.signLocked?'AXIS_AUTO':this.pendingFlip?'AXIS_SIGN_WAIT_UPRIGHT':'AXIS_SIGN_PENDING'
   this.lastFit=t
   this.vote(f,t,g)
   this.freezeIfReady()
  }
  freezeIfReady(){
   if(this.signLocked&&this.confidence>=.80){this.frozen=true;this.candidates=[];this.status='AXIS_AUTO'}
  }
 }

 // BikeLoggerRideAxisLearner.kt: T05 disjoint-window PCA, GPS sign votes,
 // independent turn-only PCA, shift/instability withdrawal. Browser passes
 // recent deviceorientation up (not an absolute bank reference).
 class RideAxis {
  constructor(u){
   this.u=u;this.samples=[];this.turnSamples=[];this.votes=[]
   this.phoneUp=null;this.lastUp=null;this.lastGyro=null;this.binSince=null;this.binSum=zero();this.binN=0
   this.gps=null;this.bearing=NaN;this.bearingT=null;this.turnT=null;this.turnRate=NaN
   this.lastFit=null;this.lastStable=null;this.axis=null;this.sign=0;this.candidateSince=null
   this.concentration=0;this.deviation=NaN;this.status='WAIT_RIDING';this.quality=0;this.window=0;this.agreement=NaN
   this.unstable=0;this.shifts=0;this.suspected=false;this.mountShifts=0
  }
  onUp(t,u){if(norm(u)>.9){this.phoneUp=unit(u);this.lastUp=t}}
  onGps(f,g){
   if(this.gps&&f.t<=this.gps.t)return
   this.gps=f
   if(!finite(f.heading)||!finite(f.speed)||!finite(f.accuracy)||f.accuracy>8||f.speed<30){
    this.bearing=NaN;this.bearingT=null;this.turnT=null;this.turnRate=NaN;return
   }
   if(this.bearingT!=null&&finite(this.bearing)){
    const dt=f.t-this.bearingT,rate=dt>0?wrap(f.heading-this.bearing)/dt:NaN
    const good=inRange(dt,.65,2.2)&&inRange(Math.abs(rate),1.5,17)
    this.turnT=good?f.t:null;this.turnRate=good?rate:NaN
    if(good&&this.axis&&this.candidateSince!=null&&f.t-this.candidateSince>=3&&g){
     const b=bank(this.u,unit(cross(this.u,this.axis)),unit(g)),expected=Math.atan((f.speed/3.6)*Math.abs(rate)*R/G)/R
     if(inRange(Math.abs(b),4,45)&&inRange(Math.abs(b)/Math.max(1,expected),.25,3.5)){
      this.votes.push({t:f.t,sign:b*rate<0?1:-1,dir:rate>0?1:-1});trim(this.votes,f.t,90)
      const plus=this.votes.filter(v=>v.sign===1).length,minus=this.votes.length-plus
      const left=this.votes.filter(v=>v.dir<0).length,right=this.votes.length-left
      const span=this.votes.at(-1).t-this.votes[0].t
      if(!this.sign&&this.votes.length>=6&&left>=2&&right>=2&&span>=8&&Math.abs(plus-minus)>=4){this.sign=plus>minus?1:-1;this.status='RIDE_VERIFIED'}
      if(this.sign&&this.votes.length>=12&&left>=2&&right>=2&&span>=12){
       const support=this.sign>0?plus:minus,dissent=this.sign>0?minus:plus
       if(dissent>=support+5){this.sign=0;this.votes=[];this.axis=null;this.candidateSince=null;this.suspected=true;this.mountShifts++;this.status='GPS_SIGN_CONFLICT_RELEARN'}
      }
     }
    }
   }
   this.bearing=f.heading;this.bearingT=f.t
  }
  onGyro(t,w){
   if(this.lastGyro!=null&&t<=this.lastGyro)return
   const dt=this.lastGyro==null?Infinity:t-this.lastGyro;this.lastGyro=t
   const clear=()=>{this.binSince=null;this.binSum=zero();this.binN=0}
   if(dt>.20||dt<=0)clear()
   const f=this.gps
   if(!f||!age(t,f.t,2.5)||f.speed<20||!finite(f.speed)||!finite(f.accuracy)||f.accuracy>12||!age(t,this.lastUp,.30)||!this.phoneUp){clear();return}
   if(w.some(x=>!finite(x))||norm(w)>4)return
   const rollPitch=sub(w,mul(this.phoneUp,dot(w,this.phoneUp)))
   if(this.binSince==null)this.binSince=t
   this.binSum=add(this.binSum,rollPitch);this.binN++
   if(t-this.binSince<.190-1e-9)return
   const v=mul(this.binSum,1/this.binN);clear()
   if(inRange(norm(v),.025,.85)){
    this.samples.push({t,v});trim(this.samples,t,75)
    if(age(t,this.turnT,2.2)&&inRange(Math.abs(this.turnRate),1.5,17)&&f.speed>=30&&f.accuracy<=8)this.turnSamples.push({t,v})
    trim(this.turnSamples,t,75)
   }
   if(this.lastFit==null||t-this.lastFit>=1-1e-9){this.lastFit=t;this.evaluate(t)}
  }
  fit(obs){
   if(obs.length<8)return null
   const {m,trace}=covariance(obs);if(trace<.06)return null
   let best=null,lambda=-1
   for(const seed of [[1,0,0],[0,1,0],[0,0,1]]){
    const v=eigen(m,seed,26)||zero(),l=dot(v,mv(m,v))
    if(l>lambda){best=v;lambda=l}
   }
   const h=horizontal(best,this.u)
   if(norm(h)<.9)return null
   return {axis:h,share:clamp(lambda/trace,0,1),count:obs.length}
  }
  horizon(t,seconds,part,share,partial,maxDev,scoreMin,minSamples,minSpan){
   const obs=this.samples.filter(s=>t-s.t<=seconds)
   if(obs.length<minSamples||obs.at(-1).t-obs[0].t<minSpan)return null
   const full=this.fit(obs);if(!full)return null
   const windows=[0,1,2].map(k=>{const start=t-(3-k)*part;return this.fit(obs.filter(s=>s.t>=start&&s.t<start+part))})
   if(windows.some(x=>!x))return null
   const worst=Math.max(...windows.map(x=>unsignedAngle(x.axis,full.axis))),score=full.share*(1-worst/60)
   if(full.share<share||windows.some(x=>x.share<partial)||worst>maxDev||score<scoreMin)return null
   return {fit:full,seconds,deviation:worst,score}
  }
  evaluate(t){
   const candidates=[
    this.horizon(t,30,10,.69,.62,17,.60,60,24),
    this.horizon(t,45,15,.69,.62,17,.60,90,39),
    this.horizon(t,20,6,.62,.60,20,.60,42,18)].filter(Boolean)
   const selected=candidates[0];let conflict=!!selected&&candidates.some(x=>unsignedAngle(x.fit.axis,selected.fit.axis)>19)
   const turning=this.turnSamples.filter(s=>t-s.t<=60),turnFit=turning.length>=24?this.fit(turning):null
   this.agreement=turnFit&&selected?unsignedAngle(turnFit.axis,selected.fit.axis):NaN
   if(turnFit&&selected&&turnFit.share>=.62&&this.agreement>23)conflict=true
   this.window=selected?.seconds??0;this.concentration=selected?.fit.share??0;this.deviation=selected?.deviation??NaN
   if(!selected||conflict){
    this.quality=0;this.status=conflict?'AXIS_METHOD_CONFLICT':'AXIS_WINDOW_INSUFFICIENT';this.unstable++
    if(this.unstable>=8&&this.sign){this.sign=0;this.votes=[];this.suspected=true;this.mountShifts++;this.status='AXIS_UNSTABLE_RELEARN'}
    return
   }
   this.unstable=0;this.lastStable=t;this.quality=selected.score*(selected.seconds===20?.98:1)
   const turnSupports=turnFit&&turnFit.share>=.62&&finite(this.agreement)&&this.agreement<=15
   if(selected.seconds===20&&!turnSupports)this.quality=Math.min(this.quality,.55)
   if(turnSupports&&this.agreement<=12)this.quality=Math.min(this.quality*1.03,.99)
   let fresh=selected.fit.axis
   if(this.axis){
    if(dot(fresh,this.axis)<0)fresh=mul(fresh,-1)
    if(unsignedAngle(fresh,this.axis)>23){
     this.shifts++;this.suspected=true;this.status='AXIS_SHIFT_SUSPECT'
     if(this.shifts>=4){this.sign=0;this.votes=[];this.axis=null;this.candidateSince=null;this.shifts=0;this.mountShifts++;this.samples=[];this.status='AXIS_SHIFT_RELEARN'}
     return
    }
   }
   this.shifts=0;this.suspected=false
   if(!this.axis){this.axis=fresh;this.candidateSince=t;this.votes=[];this.sign=0}
   else this.axis=unit(add(mul(this.axis,.92),mul(fresh,.08)))
   this.status=this.sign?'RIDE_VERIFIED':'WAIT_GPS_SIGN'
  }
  snapshot(g,t=this.lastGyro){
   const a=this.axis?mul(this.axis,this.sign<0?-1:1):null
   const b=a&&g?bank(this.u,unit(cross(this.u,a)),unit(g)):NaN
   const verified=!!a&&!!this.sign&&!this.suspected&&this.quality>=.60&&age(t,this.lastStable,15)&&finite(b)
   return {bank:b,axis:a,verified,confidence:verified?clamp(this.quality,0,.98):0,
    mode:this.status,window:this.window,concentration:this.concentration,deviation:this.deviation,sign:this.sign,votes:this.votes.length,
    left:this.votes.filter(v=>v.dir<0).length,right:this.votes.filter(v=>v.dir>0).length,turnBins:this.turnSamples.length,agreement:this.agreement,samples:this.samples.length}
  }
 }

 // Android 1.004c sign voting is per 250 ms, independent of the T04 GPS interval vote.
 class LegacyAxis extends AdaptiveAxis{
  vote(f,t,g){
   if(this.signLocked||t-(this.voted??-Infinity)<.25-1e-9)return
   this.voted=t
   const b=this.estimate(g,t).bank
   if(Math.abs(b)<5||!finite(this.yaw)||Math.abs(this.yaw)<=1.5*R)return
   this.evidence+=b*this.yaw<0?1:-1;this.votes++
   if(this.votes>=6&&Math.abs(this.evidence)>=4){
    if(this.evidence<0)this.axis=mul(this.axis,-1)
    this.signLocked=true;this.status='AXIS_AUTO';this.freezeIfReady()
   }else if(this.votes>=20)this.evidence=this.votes=0
  }
 }
 // C branch. Store gravity in phone axes, with candidate accelerations in
 // the raw gyro frame. A correction rotates up, never the calibrated ZERO.
 class LegacyGravity extends MotionGravity{
  constructor(u,t){
   super(u,t,false);this.history=[];this.still=[];this.checked=-Infinity;this.sampled=-Infinity
   this.lastPlatform=-Infinity;this.moving=false;this.intervals=[];this.forwardVotes=[];this.forwardSign=0
  }
  platform(t,v,a){
   const f=this.gps
   if(!f||!a.axis||a.status!=='AXIS_AUTO'||a.confidence<.70||!a.moving||f.speed<20||
      !a.courseQuiet||norm(a.slow)>.10||!age(t,f.t,2.5)||
      !finite(f.acceleration)||Math.abs(f.acceleration)>.9||!age(t,this.lastGyro,.1)||t-this.lastPlatform<.1-1e-9)return
   const lateral=unit(cross(a.u,a.axis))
   const error=wrap(bank(a.u,lateral,v)-bank(a.u,lateral,this.up))
   if(!finite(error)||Math.abs(error)>45)return
   this.lastPlatform=t
   if(Math.abs(error)>=.002)this.up=unit(qrot(qinv(qdelta(a.axis,clamp(error,-.08,.08)*R)),this.up))
  }
  onGps(f){
   const old=this.gps
   this.gps=f
   if(!finite(f.speed)||!finite(f.accuracy)||f.accuracy>25){
    this.history=[];this.intervals=[];this.forwardVotes=[];this.forwardSign=0;this.moving=false;this.firstStop=null;return
   }
   if(f.speed>=15)this.moving=true
   if(f.speed>2.5){this.still=[];this.firstStop=null}
   else if(this.firstStop==null)this.firstStop=f.t
   if(this.moving&&f.speed<=10){this.moving=false;this.still=[];this.history=[];this.firstStop=null;this.intervals=[]}
   if(!old||!finite(f.acceleration)){this.intervals=[];return}
   const good=inRange(f.t-old.t,.65,1.8)&&f.accuracy<=12&&Math.abs(f.acceleration)<=3.2&&f.speed>=15&&old.speed>=15
   this.intervals.push({start:old.t,t:f.t,good,a:f.acceleration});trim(this.intervals,f.t,8)
   if(!good||this.forwardSign||Math.abs(f.acceleration)>3||!this.axis||norm(this.axis.slow)>.10)return
   const rows=this.history.filter(p=>p.fw&&p.t>=old.t&&p.t<=f.t)
   if(rows.length<10||!this.axis.signLocked||this.axis.confidence<.7)return
   const force=sub(mean(rows.map(p=>p.v)),mul(qrot(this.q,this.up),G))
   const measured=dot(force,unit(mean(rows.map(p=>p.fw))))
   addForwardVote(this,f,measured)
  }
  onAccelerometer(t,a,axis,protect){
   this.axis=axis
   if(t-this.sampled<.05-1e-9)return
   this.sampled=t
   if(!inRange(norm(a),4,17))return
   const f=this.gps,stop=f&&f.speed<=2.5&&this.firstStop!=null
   if(stop&&age(t,f.t,8)&&t-this.firstStop>=1){this.still.push({t,q:this.q,v:a});trim(this.still,t,2.6)}
   else this.still=[]
   const fw=axis.status==='AXIS_AUTO'&&axis.confidence>=.70?qrot(this.q,axis.axis):null
   this.history.push({t,v:qrot(this.q,a),fw});trim(this.history,t,5)
   if(t-this.checked<.25-1e-9)return
   this.checked=t
   if(!f||protect||!age(t,f.t,2.5)||!finite(f.speed)||!finite(f.accuracy)||f.accuracy>25)return
   if(stop){
    const w=this.still
    if(w.length<36||t-w[0].t<2.3||w.some(p=>2*unsignedAngle(p.q,w[0].q)>1.5))return
    const mid=(w[0].t+t)/2,k=w.filter(p=>p.t<=mid).length
    if(Math.min(k,w.length-k)<16)return
    const values=w.map(p=>p.v),a=mean(values.slice(0,k)),b=mean(values.slice(k))
    if(!inRange(norm(a),9,10.6)||!inRange(norm(b),9,10.6)||angle(a,b)>1)return
    this.correct(w,values,true,false);return
   }
   if(!axis.moving||norm(axis.slow)>.1||!axis.courseQuiet||!finite(f.acceleration))return
   const dynamic=Math.abs(f.acceleration)>=.35,end=dynamic?f.t:t
   if(dynamic&&(!this.forwardSign||t-f.t>1.3))return
   for(const sec of [5,4,3,2]){
    const w=this.history.filter(p=>p.t<=end&&end-p.t<=sec)
    if(w.length<26||w.at(-1).t-w[0].t<sec-.20)continue
    const values=[]
    for(const p of w){
     if(!dynamic){values.push(p.v);continue}
     const seg=this.intervals.find(x=>x.start<=p.t&&p.t<=x.t)
     if(!p.fw||!seg?.good)break
     values.push(sub(p.v,mul(p.fw,this.forwardSign*seg.a)))
    }
    if(values.length===w.length&&this.correct(w,values,false,dynamic))return
   }
  }
  correct(w,values,stop,dynamic){
   const m=mean(values),bins=[]
   if(!inRange(norm(m),9,10.6))return false
   w.forEach((p,i)=>(bins[Math.floor((p.t-w[0].t)*2+1e-9)]??=[]).push(values[i]))
   if(bins.length<(stop?5:4)||bins.some(bin=>angle(m,mean(bin))>=(stop?8:dynamic?2.5:1.7)))return false
   const target=unit(stop?m:qrot(qinv(this.q),m)),delta=angle(this.up,target)
   if(delta<1e-6||delta>(stop?35:dynamic?6:25))return true
   this.up=unit(qrot(qdelta(unit(cross(this.up,target)),Math.min(stop ? .5 : .0875,delta)*R),this.up))
   return true
  }
  clearBins(){super.clearBins();this.history=[];this.still=[]}
 }
 function extraPaths(u,t){
  return {legacy:{model:new LegacyGravity(u,t),axis:new LegacyAxis(u)},
   t02:{model:new MotionGravity(u,t,false),axis:new AdaptiveAxis(u),gps:null,forwardVotes:[],forwardSign:0,forwardSamples:[],lastForwardSample:null}}
 }
 class Fusion {
  constructor(){
   this.fixes=[];this.lastGps=null;this.lastGyro=null;this.lastUp=null;this.up=null;this.yaw=NaN
   this.bias={T04:0,RIDE:0,C:0};this.applied={T04:0,RIDE:0,C:0};this.count={T04:0,RIDE:0,C:0};this.lastOutput=null
   this.source='T04';this.transition=null;this.lastBank=0;this.rideSince=null;this.lostSince=null
   this.status='WAIT_GPS';this.straightSec=0;this.headingSpan=NaN;this.updates=0
  }
  resetBias(){
   this.fixes=[];this.bias={T04:0,RIDE:0,C:0};this.applied={T04:0,RIDE:0,C:0};this.count={T04:0,RIDE:0,C:0}
   this.source='T04';this.rideSince=this.lostSince=this.cSince=this.tSince=null;this.lastOutput=null;this.transition=null;this.lastBank=0;this.status='ZERO_CHANGED';this.updates=0
  }
  onUp(t,u){if(norm(u)>.9){this.up=unit(u);this.lastUp=t}}
  onGyro(t,w){
   if(this.lastGyro!=null&&t<=this.lastGyro)return
   const dt=this.lastGyro==null?Infinity:t-this.lastGyro
   if(this.up&&age(t,this.lastUp,.30)){
    const y=dot(w,this.up),k=inRange(dt,0,.3)?1-Math.exp(-dt/.50):1
    this.yaw=finite(this.yaw)?this.yaw*(1-k)+y*k:y
   }else if(dt>1)this.yaw=NaN
   this.lastGyro=t
  }
  onGps(f,a,b,c=null){
   if(this.lastGps!=null&&f.t<=this.lastGps)return
   this.lastGps=f.t
   if(!finite(f.speed)||f.speed<25||!finite(f.accuracy)||f.accuracy>12||!finite(f.heading)){
    this.fixes=[];this.status='GPS_REJECT';this.straightSec=0;this.headingSpan=NaN
   }else{
    this.fixes.push({t:f.t,heading:f.heading});trim(this.fixes,f.t,3.1)
    this.straightSec=f.t-this.fixes[0].t
    const diffs=this.fixes.map(x=>wrap(x.heading-this.fixes[0].heading))
    this.headingSpan=Math.max(0,...diffs)-Math.min(0,...diffs)
    const gyroTrusted=age(f.t,this.lastGyro,.35)&&age(f.t,this.lastUp,.35)&&finite(this.yaw)
    const headingQuiet=this.headingSpan<=4,gyroQuiet=gyroTrusted&&Math.abs(this.yaw)<=.035
    const fallback=!gyroTrusted&&this.headingSpan<=2.5&&this.straightSec>=2.7
    const straight=this.fixes.length>=3&&this.straightSec>=1.75&&headingQuiet&&(gyroQuiet||fallback)
    this.status=this.fixes.length<3||this.straightSec<1.75?'WAIT_2S':!headingQuiet?'TURN_GPS':gyroTrusted&&!gyroQuiet?'TURN_GYRO':!gyroTrusted&&!fallback?'WAIT_GYRO':straight?'STRAIGHT_CORRECTING':'NO_CORRECTION'
    if(straight){
     for(const [key,e] of [['T04',a],['RIDE',b],['C',c]])if(e?.verified&&finite(e.bank)&&Math.abs(e.bank)<=20){
      this.bias[key]=clamp(this.bias[key]+clamp(.42*(e.bank-this.bias[key]),-1,1),-12,12);this.count[key]++
     }
     this.updates++
    }
   }
   if(b?.verified){if(this.rideSince==null)this.rideSince=f.t;this.lostSince=null}
   else{this.rideSince=null;if(this.source==='RIDE'&&this.lostSince==null)this.lostSince=f.t}
   this.cSince=c?.verified&&!a.verified?(this.cSince??f.t):null
   this.tSince=a.verified?(this.tSince??f.t):null
   if(this.source!=='RIDE'&&b?.verified&&f.t-this.rideSince>=3)this.switchTo('RIDE',f.t,a,b,c)
   else if(this.source==='RIDE'&&!b?.verified&&this.lostSince!=null&&f.t-this.lostSince>=.95)this.switchTo(a.verified?'T04':'C',f.t,a,b,c)
   else if(this.source==='T04'&&this.cSince!=null&&f.t-this.cSince>=.9)this.switchTo('C',f.t,a,b,c)
   else if(this.source==='C'&&this.tSince!=null&&f.t-this.tSince>=1.8)this.switchTo('T04',f.t,a,b,c)
  }
  switchTo(target,t,a,b,c){
   if(target===this.source)return
   const engines={T04:a,C:c,RIDE:b},before=engines[this.source],after=engines[target]
   if(!after?.verified)return
   if(before?.verified&&Math.abs(after.bank-before.bank)>9)return
   if(before?.verified&&this.count[this.source]>=4&&Math.abs(after.bank-before.bank)<=6){
    const mapped=clamp(this.bias[this.source]+after.bank-before.bank,-12,12)
    if(Math.abs(mapped-this.bias[target])>1){this.bias[target]=this.applied[target]=mapped;this.count[target]=Math.max(this.count[target],4)}
   }
   this.transition={t,from:this.lastBank};this.source=target
  }
  estimate(t,a,b,c=null){
   const dt=this.lastOutput==null?null:clamp(t-this.lastOutput,0,.2)
   for(const key of ['T04','RIDE','C'])this.applied[key]=dt==null?this.bias[key]:this.applied[key]+clamp(this.bias[key]-this.applied[key],-2*dt,2*dt)
   if(this.lastOutput==null||t>this.lastOutput)this.lastOutput=t
   const x=(finite(a.bank)?a.bank:0)-this.applied.T04
   const y=(b&&finite(b.bank)?b.bank:x)-this.applied.RIDE
   const blending=this.transition&&t>=this.transition.t&&t-this.transition.t<1.5
   const k=blending?clamp((t-this.transition.t)/1.5,0,1):1
   const target=this.source==='RIDE'?y:this.source==='C'&&c?c.bank-this.applied.C:x
   const value=blending?this.transition.from*(1-k)+target*k:target
   this.lastBank=clamp(value,-90,90)
   const chosen=this.source==='RIDE'?(b||a):this.source==='C'&&c?c:a
   return {bank:this.lastBank,source:this.source,verified:!!chosen.verified&&!blending,confidence:chosen.confidence,
    offset:this.applied[this.source],status:this.status,straightSec:this.straightSec,headingSpan:this.headingSpan}
  }
 }

 // Browser adapter: all raw motion values are screen-aligned already.
 // Platform up removes yaw in T05/Fusion and limits C drift on straights.
 // T04 3-D gyro gravity is the input to the native adaptive roll-axis path.
 function create(gravity,bias,t){
  const u=unit(vec(gravity))
  return {g:obj(u),base:Math.atan2(-u[0],Math.hypot(u[1],u[2]))/R,bias:{...bias},
    ...extraPaths(u,t),model:new MotionGravity(vec(gravity),t),axis:new AdaptiveAxis(u),ride:new RideAxis(u),fusion:new Fusion(),
    rest:0,gain:0,mode:'cal',gps:null,platform:null,lastOutput:null,
    correctionTotal:0,forwardVotes:[],forwardSign:0,forwardAxis:null,forwardSamples:[],lastForwardSample:null}
 }
 // Native forward-polarity covariance test, using the completed GPS bracket.
 // The display G polarity is independent of the signed axis used in the BANK model.
 function observeForward(s,f){
  const p=s.gps,a=s.axis
  if(!p||!a.axis||!s.axis.signLocked||a.confidence<.70||s.forwardSign||!inRange(f.t-p.t,.65,1.8)||f.accuracy>12||f.speed<15||p.speed<15||!finite(f.acceleration)||Math.abs(f.acceleration)>3||norm(a.slow)>.10)return
  if(s.forwardAxis&&dot(s.forwardAxis,a.axis)<.70){s.forwardVotes=[]}
  s.forwardAxis=a.axis
  const samples=s.forwardSamples.filter(x=>x.t>=p.t&&x.t<=f.t)
  if(samples.length<10)return
  addForwardVote(s,f,samples.reduce((sum,x)=>sum+dot(x.force,a.axis),0)/samples.length)
 }
 function addForwardVote(s,f,b){
  s.forwardVotes.push({t:f.t,a:f.acceleration,b})
  trim(s.forwardVotes,f.t,90)
  if(s.forwardVotes.length<6||s.forwardVotes.at(-1).t-s.forwardVotes[0].t<6)return
  const aa=s.forwardVotes.map(v=>v.a),bb=s.forwardVotes.map(v=>v.b)
  if(Math.max(...aa)<.7||Math.min(...aa)>-.7)return
  const ma=aa.reduce((z,v)=>z+v,0)/aa.length,mb=bb.reduce((z,v)=>z+v,0)/bb.length
  let xx=0,yy=0,xy=0
  for(let i=0;i<aa.length;i++){const x=aa[i]-ma,y=bb[i]-mb;xx+=x*x;yy+=y*y;xy+=x*y}
  if(xx<3||yy<1)return
  const corr=xy/Math.sqrt(xx*yy),slope=xy/xx
  if(Math.abs(corr)>=.58&&inRange(Math.abs(slope),.35,2))s.forwardSign=corr>0?1:-1
 }
 function rezero(s,gravity,t){
  const u=unit(vec(gravity));if(norm(u)<.99)return false
  s.base=Math.atan2(-u[0],Math.hypot(u[1],u[2]))/R
  s.g=obj(u);s.model.up=u
  s.axis=new AdaptiveAxis(u);s.ride=new RideAxis(u);s.fusion.resetBias()
  Object.assign(s,extraPaths(u,t))
  if(s.gps){
   s.axis.onGps(s.gps);s.t02.gps=s.gps
   for(const path of [s.t02,s.legacy]){path.axis.onGps(s.gps);path.model.onGps(s.gps)}
  }
  s.lastOutput=null;s.rest=0
  return true
 }
 function gps(s,fix){
  if(s.gps&&fix.t<=s.gps.t)return
  const old=s.gps,dt=old?fix.t-old.t:NaN
  const a=old&&finite(old.speed)&&finite(fix.speed)&&inRange(dt,.4,3)?(fix.speed-old.speed)/3.6/dt:NaN
  const f={...fix,acceleration:a}
  observeForward(s,f);s.axis.onGps(f);s.model.onGps(f);s.ride.onGps(f,s.model.up)
  const p=s.axis.estimate(s.model.up,f.t),q=s.ride.snapshot(s.model.up)
  observeForward(s.t02,f);s.t02.gps=f
  for(const path of [s.t02,s.legacy]){path.axis.onGps(f);path.model.onGps(f)}
  s.fusion.onGps(f,p,q,s.legacy.axis.estimate(s.legacy.model.up,f.t));s.gps=f
 }
 function orientation(s,t,u){
  if(s.platform&&t<=s.platform.t)return
  let v=unit(vec(u));if(norm(v)<.9)return
  if(s.platform==null)s.orientationSign=dot(v,s.model.up)<0?-1:1
  v=mul(v,s.orientationSign||1)
  s.legacy.model.platform(t,v,s.legacy.axis)
  s.platform={t,v};s.ride.onUp(t,v);s.fusion.onUp(t,v)
 }
 function step(s,a,w,t,dt,allowUnknownRest=false,protectStart=false){
  const raw=vec(a),rate=vec(w).map((v,i)=>(v-vec(s.bias)[i])*R)
  s.model.onGyro(t,rate)
  const predicted=s.axis.estimate(s.model.up,t)
  // Use a real platform up for the independent T05 test when available.
  // For T04 Fusion, estimated gyro-up is a yaw-only fallback; T05 still
  // requires the platform source as in the original Android test.
  if(!s.platform||!age(t,s.platform.t,.30))s.fusion.onUp(t,s.model.up)
  s.fusion.onGyro(t,rate)
  s.axis.onGyro(t,rate,s.model.up);s.ride.onGyro(t,rate)
  const f=s.gps,known=f&&age(t,f.t,2.5)&&finite(f.speed)&&finite(f.accuracy)&&f.accuracy<=15
  const speed=known?f.speed:null
  const stopped=known?speed<2.5:allowUnknownRest
  const stable=stopped&&norm(rate)<2.5*R&&Math.abs(norm(raw)-G)<.45
  s.rest=stable?s.rest+dt:0
  const fw=s.axis.signLocked&&s.axis.status==='AXIS_AUTO'&&s.axis.confidence>=.70?s.axis.axis:null
  s.model.onAccelerometer(t,raw,fw,protectStart)
  for(const path of [s.legacy,s.t02]){
   path.model.onGyro(t,rate);path.axis.onGyro(t,rate,path.model.up)
   if(path===s.legacy)path.model.onAccelerometer(t,raw,path.axis,protectStart)
   else{
    const fw2=path.axis.signLocked&&path.axis.status==='AXIS_AUTO'&&path.axis.confidence>=.70?path.axis.axis:null
    path.model.onAccelerometer(t,raw,fw2,protectStart)
    if(path.lastForwardSample==null||t-path.lastForwardSample>=.05-1e-9){
     path.lastForwardSample=t;path.forwardSamples.push({t,force:sub(raw,mul(path.model.up,G))});trim(path.forwardSamples,t,5)
    }
   }
  }
  // Browser-only no-GPS stationary fallback: retain 0.1.6's rest recovery
  // before departure if GPS is absent; no moving gravity update from it.
  if(!known&&allowUnknownRest&&s.rest>=.35){
   const k=1-Math.exp(-dt/.30)
   s.model.up=unit(add(mul(s.model.up,1-k),mul(unit(raw),k)))
   s.model.gain=k;s.model.mode='web_rest'
  }
  // Web angular-rate offset from one-second calibration; conservative
  // stationary trimming is retained for browser raw sensor variance.
  if(allowUnknownRest&&known&&speed<1&&s.rest>1){
   const k=1-Math.exp(-dt/8)
   for(const axis of ['x','y','z'])s.bias[axis]+=(w[axis]-s.bias[axis])*k
  }
  if(s.lastForwardSample==null||t-s.lastForwardSample>=.05-1e-9){
   s.lastForwardSample=t;s.forwardSamples.push({t,force:sub(raw,mul(s.model.up,G))});trim(s.forwardSamples,t,5)
  }
  const primary=s.axis.estimate(s.model.up,t),learned=s.ride.snapshot(s.model.up,t),legacy=s.legacy.axis.estimate(s.legacy.model.up,t),out=s.fusion.estimate(t,primary,learned.verified?learned:null,legacy)
  s.g=obj(s.model.up);s.gain=s.model.gain;s.mode=s.model.mode
  s.lastOutput={...out,primary,legacy,ride:learned,forwardSign:s.forwardSign}
  const result=-out.bank,integrated=-predicted.bank
  return {bank:result,integrated,correction:result-integrated}
 }
 // Browser heading when reported; otherwise a conservative causal GPS
 // segment, never smoothed with future fixes. Accuracy/speed gates prevent
 // a stopped receiver's noisy position from creating a turn.
 function heading(current,previous){
  if(finite(current.heading))return {value:(current.heading%360+360)%360,source:'gps_heading'}
  if(!previous||!finite(current.speed)||current.speed<15||!finite(previous.speed)||previous.speed<15)return {value:null,source:'none'}
  if(![current.lat,current.lon,previous.lat,previous.lon].every(finite))return {value:null,source:'none'}
  const dt=current.t-previous.t,dy=(current.lat-previous.lat)*111195,dx=(current.lon-previous.lon)*111195*Math.cos((current.lat+previous.lat)*R/2)
  if(!inRange(dt,.4,3)||!finite(current.accuracy)||!finite(previous.accuracy)||Math.hypot(dx,dy)<Math.max(5,1.5*Math.max(current.accuracy,previous.accuracy)))return {value:null,source:'none'}
  return {value:(Math.atan2(dx,dy)/R+360)%360,source:'gps_segment'}
 }
 return {create,rezero,step,gps,orientation,heading,MotionGravity,AdaptiveAxis,RideAxis,Fusion}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=AndroidBank
