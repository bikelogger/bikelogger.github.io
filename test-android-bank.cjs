'use strict'
const assert=require('node:assert/strict'),B=require('./android-bank.js')
const G=9.80665,R=Math.PI/180,near=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b} within ${tol}`)
const fix=(t,speed=45,accuracy=3,heading=90,acceleration=0)=>({t,speed,accuracy,heading,acceleration})
// Ported BikeLoggerT04GravityTest: gyro-stabilized average rejects frame
// smearing; evaluate actual rates at Android and Web frequencies.
for(const hz of [20,50,60,200]){
 const f=new B.MotionGravity([0,0,G])
 f.onGps(fix(1,0))
 for(let i=0;i<=Math.ceil(1.25*hz);i++){const t=2+i/hz;f.onGyro(t,[0,0,0]);f.onAccelerometer(t,[i%2?.6:-.6,0,G])}
 const q=f.quality
 assert.ok(q.bins>=7&&q.window>=.35&&q.norm>=9.2&&q.norm<=10.5&&q.rms<1&&q.halves<2)
 assert.ok(f.accepted>0)
 const moving=new B.MotionGravity([0,0,G]);moving.onGps(fix(1,0))
 for(let i=0;i<=hz;i++){const t=2+i/hz,a=i/hz*Math.PI/2;moving.onGyro(t,[0,Math.PI/2,0]);moving.onAccelerometer(t,[-G*Math.sin(a),0,G*Math.cos(a)])}
 assert.ok(moving.quality.bins>=7&&moving.quality.norm>9.3&&moving.quality.norm<10.3&&moving.quality.halves<2)
 console.log('Android T04 gravity @ '+hz+' Hz OK')
}
// Normal-speed corner without a signed forward axis must not correct.
{
 const f=new B.MotionGravity([0,0,G]);let n=0
 for(let i=0;i<600;i++){const t=10+i/60;if(i%60===0)f.onGps(fix(t,50,3,90,0));f.onGyro(t,[0,0,.15]);f.onAccelerometer(t,[0,0,G]);n+=f.gain}
 assert.equal(f.accepted,0);assert.equal(n,0)
 // Straight coasting corrects a deliberately seeded roll error, without
 // modifying ZERO or requiring known longitudinal direction.
 const g=new B.MotionGravity([G*Math.sin(12*R),0,G*Math.cos(12*R)])
 for(let i=0;i<600;i++){const t=10+i/60;if(i%60===0)g.onGps(fix(t,50,3,90,0));g.onGyro(t,[0,0,0]);g.onAccelerometer(t,[0,0,G])}
 assert.ok(g.accepted>100);assert.ok(Math.abs(g.up[0])<.01)
}
console.log('Android T04 coast gating and corner rejection OK')
// Ported BikeLoggerRideAxisLearnerTest, same windows, turn rates, GPS sign votes.
function ride(e,end,{independent=true,turns=true,start=0,rollAxis=0,hz=50}={}){
 let course=90
 for(let sec=start;sec<=end;sec++){
  const yaw=turns&&sec>=43?((Math.floor(sec/17)%2===0)?1:-1):0
  if(sec>start&&yaw)course+=3*yaw
  const b=-10*yaw*R,t=10+sec
  e.onGps(fix(t,50,3,course),[0,Math.sin(b),Math.cos(b)])
  for(let j=1;j<=hz;j++){
   const tt=t+j/hz
   if(independent&&j%Math.max(1,Math.round(hz/10))===0)e.onUp(tt-.001,[0,0,1])
   const roll=.21*Math.sin(2*Math.PI*.4*(sec+j/hz))
   e.onGyro(tt,rollAxis===0?[roll,0,.052*yaw]:[0,roll,.052*yaw])
  }
 }
}
for(const hz of [50,60]){
 const a=new B.RideAxis([0,0,1]);ride(a,38,{turns:false,hz})
 let s=a.snapshot([0,0,1]);assert.ok(s.samples>60&&s.concentration>.70&&s.deviation<17&&Math.abs(s.axis[0])>.9&&!s.verified&&!s.sign)
 const b=new B.RideAxis([0,0,1]);ride(b,102,{hz});s=b.snapshot([0,-.17,.985])
 assert.ok(s.votes>=6&&s.left>=2&&s.right>=2&&s.verified,JSON.stringify(s))
 assert.ok(s.turnBins>=24&&s.agreement<23)
 const c=new B.RideAxis([0,0,1]);ride(c,22,{turns:false,hz});s=c.snapshot([0,0,1]);assert.equal(s.window,20);assert.equal(s.sign,0);assert.equal(s.verified,false)
 const d=new B.RideAxis([0,0,1]);ride(d,45,{independent:false,hz});s=d.snapshot([0,0,1]);assert.equal(s.samples,0);assert.equal(s.verified,false)
 console.log('Android T05 PCA, both GPS turn directions, independent up @ '+hz+' Hz OK')
}
// Adapted T04FusionTest.
function tick(f,sec,heading,bank=6,verified=true,yaw=0,accuracy=3){
 const t=10+sec,e={bank,verified,confidence:verified?.9:.3}
 f.onUp(t-.10,[0,0,1]);for(let j=0;j<10;j++)f.onGyro(t-.09+j*.01,[0,0,yaw])
 f.onGps(fix(t,45,accuracy,heading),e,null)
 return f.estimate(t,e,null)
}
{
 const f=new B.Fusion()
 assert.equal(tick(f,0,90).offset,0);assert.equal(tick(f,1,90.4).offset,0)
 assert.ok(tick(f,2,90.8).offset>0);assert.equal(f.status,'STRAIGHT_CORRECTING')
 for(let i=3;i<=5;i++)tick(f,i,90)
 const old=f.bias.T04;tick(f,6,110,16,true,.3);tick(f,7,135,18,true,.3)
 near(f.bias.T04,old,1e-9);assert.ok(f.status.startsWith('TURN'))
 for(let i=8;i<=60;i++)tick(f,i,135,18)
 assert.ok(Math.abs(f.bias.T04)<=12)
 const bad=new B.Fusion();for(let sec=0;sec<=9;sec++)tick(bad,sec,45,8,true,0,22)
 assert.equal(bad.bias.T04,0);assert.equal(bad.status,'GPS_REJECT')
 const pending=new B.Fusion();for(let sec=0;sec<=9;sec++)tick(pending,sec,45,8,false)
 assert.equal(pending.bias.T04,0)
}
console.log('Android straight offset gating, bounded bias, no unverified learning OK')
// No browser heading: direction is derived only from a past accurate fix.
{
 assert.equal(B.heading({heading:270},null).value,270)
 const a={t:1,speed:40,accuracy:3,lat:0,lon:0},b={t:2,speed:40,accuracy:3,lat:.0001,lon:0}
 assert.equal(B.heading(b,a).value,0)
 assert.equal(B.heading({...b,accuracy:50},a).value,null)
 assert.equal(B.heading({...b,speed:0},a).value,null)
}
console.log('Browser heading adapter OK')
{
 // GPS reports stopped through a sudden launch. After a valid ZERO, the
 // estimator must preserve gyro-tracked gravity, not follow specific force.
 const old=new B.MotionGravity([0,0,G]),guard=new B.MotionGravity([0,0,G])
 for(let i=0;i<240;i++){
  const t=1+i/60
  if(i%60===0){old.onGps(fix(t,0));guard.onGps(fix(t,0))}
  const a=i>=120?[1.6,0,G]:[0,0,G]
  old.onGyro(t,[0,0,0]);guard.onGyro(t,[0,0,0])
  old.onAccelerometer(t,a);guard.onAccelerometer(t,a,null,true)
 }
 assert.ok(old.up[0]>.08)
 near(guard.up[0],0,1e-9)
 // Restore the original stop observer after departure; do not disable
 // genuine lean, post-departure drift correction or later stopped recovery.
 for(let i=0;i<180;i++){
  const t=5+i/60
  if(i%60===0)guard.onGps(fix(t,0))
  guard.onGyro(t,[0,0,0]);guard.onAccelerometer(t,[1.6,0,G])
 }
 assert.ok(guard.up[0]>.08)
 console.log('Startup protection: stale GPS zero, actual acceleration, normal observer restored after departure')
}

// No additional GPS sign votes without a new accepted roll fit.
{
 const trial=(gyroScale=1,accuracy=4,mirror=1)=>{
  const a=new B.AdaptiveAxis([0,0,1])
  a.axis=[0,-1,0];a.confidence=.84;a.lastFit=0;a.status='AXIS_SIGN_PENDING'
  let heading=100
  a.onGps(fix(0,28,accuracy,heading))
  for(let t=1;t<=11;t++){
   const dir=t<=8?1:-1,lean=-dir*mirror*12*R,g=[Math.sin(lean),0,Math.cos(lean)]
   for(let i=0;i<20;i++)a.onGyro(t-1+i/20,g.map(x=>-x*dir*15*R*gyroScale),g)
   heading+=dir*15
   const f=fix(t,28,accuracy,heading)
   a.onGps(f);a.onGps(f)
   assert.ok(a.votes<=t)
   if(t<=9)assert.ok(!a.signLocked)
  }
  return a
 }
 const axis=trial()
 assert.ok(!axis.signLocked&&axis.votes===0)
 assert.equal(trial(-1).votes,0)
 assert.equal(trial(1,12).votes,0)
 const mirrored=trial(1,4,-1)
 assert.ok(!mirrored.pendingFlip&&!mirrored.signLocked)
}

// One short turn in a single GPS interval. A gap, a sign reversal or
// a large disagreement with GPS must not produce a first-interval vote.
{
 const bend=(rate=15,skip=()=>false)=>{
  const a=new B.AdaptiveAxis([0,0,1])
  a.axis=[0,-1,0];a.confidence=.9;a.lastFit=0;a.status='AXIS_SIGN_PENDING'
  a.onGps(fix(0,40,4,50))
  const g=[Math.sin(14*R),0,Math.cos(14*R)]
  for(let i=0;i<20;i++)if(!skip(i))a.onGyro(i/20,g.map(x=>x*rate*R),g)
  a.onGps(fix(1,40,4,42))
  return a.left
 }
 assert.equal(bend(),0)
 assert.equal(bend(-15),0)
 assert.equal(bend(21),0)
 assert.equal(bend(15,i=>i>=9&&i<=11),0)
}
{
 const f=new B.Fusion(),a={bank:1,verified:false,confidence:0},c={bank:3,verified:true,confidence:.9}
 for(const t of [0,1])f.onGps(fix(t,0),a,null,c)
 assert.equal(f.source,'C')
 assert.equal(f.estimate(1.1,a,null,c).verified,false)
 assert.equal(f.estimate(2.6,a,null,c).bank,3)
 a.verified=true
 for(const t of [3,4,5])f.onGps(fix(t,0),a,null,c)
 assert.equal(f.source,'T04')
}
// A brief fall below 15 km/h should not erase the preceding valid bearing.
{
 const a=new B.AdaptiveAxis([0,0,1])
 a.onGps(fix(1,25,4,355));a.onGps(fix(2,13,4,120));a.onGps(fix(3,25,4,5))
 near(a.yaw/R,5,1e-8)
 a.onGps(fix(7,25,4,20));assert.equal(a.courseQuiet,false)
}
// C must not count 250 ms ticks when the roll-axis fit did not run.
{
 const s=B.create({x:0,y:0,z:G},{x:0,y:0,z:0},0),a=s.legacy.axis
 a.axis=[0,-1,0];a.confidence=.9;a.status='AXIS_SIGN_PENDING'
 const g=[-Math.sin(12*R),0,Math.cos(12*R)]
 for(let i=0;i<200;i++){
  if(i%50===0)a.onGps(fix(i/50,45,4,90+i/5))
  a.onGyro(i/50,[0,0,0],g)
 }
 assert.equal(a.votes,0)
 for(let i=0;i<6;i++)a.vote(a.gps,4+i*.25,g)
 assert.ok(a.signLocked&&a.frozen)
}
// Platform updates work in both directions and reject a turning vehicle.
for(const sign of [-1,1]){
 const s=B.create({x:0,y:0,z:G},{x:0,y:0,z:0},0)
 const {model,axis}=s.legacy
 axis.axis=[0,-1,0];axis.confidence=.9;axis.status='AXIS_AUTO'
 B.gps(s,fix(1));B.gps(s,fix(2))
 model.onGyro(2,[0,0,0])
 const up=[Math.sin(sign*8*R),0,Math.cos(8*R)]
 model.platform(2,up,axis)
 near(axis.estimate(model.up,2).bank,sign*.08,1e-6)
 B.gps(s,fix(3,45,4,105));model.onGyro(3,[0,0,0]);model.platform(3,up,axis)
 near(axis.estimate(model.up,3).bank,sign*.08,1e-6)
}
// An unsigned first fit must not block a better fit indefinitely.
{
 const axis=new B.AdaptiveAxis([0,0,1])
 const x=[1,0,0],y=[0,1,0]
 const feed=(t,v=x,coherence=.9,trace=.5)=>axis.canReplaceCandidate(t,v,coherence,trace)
 axis.votes=3
 for(let i=0;i<12;i++)assert.equal(feed(i*.1),false)
 axis.votes=0
 for(let i=0;i<6;i++)assert.equal(feed(i*.05),false)
 assert.equal(feed(.5),true)
 assert.equal(feed(.6,y),false)
 assert.equal(feed(.7,y,.79),false)
 assert.equal(feed(.8,y,.9,.39),false)
 for(let i=0;i<5;i++)assert.equal(feed(1+i*.1),false)
 assert.equal(feed(1.8),false) // interrupted observation
 for(const field of ['pendingFlip','signLocked']){
  axis[field]=true
  for(let i=0;i<12;i++)assert.equal(feed(2+i*.1),false)
  axis[field]=false
 }
}
{
 for(const axis of [new B.AdaptiveAxis([0,0,1]),B.create({x:0,y:0,z:G},{x:0,y:0,z:0},0).legacy.axis]){
  function turn(t,w,n){
   for(let i=0;i<n;i++){
    if(i%100===0)axis.onGps(fix(t+i/100,43.2,4,i/100*1.25))
    axis.onGyro(t+i/100,w,[0,0,1])
    if(t===60&&i===190)assert.equal(axis.status,'AXIS_CHANGE?')
   }
  }
  turn(1,[0,.2,0],230)
  assert.ok(Math.abs(axis.axis[1])>.98)
  turn(60,[.3,0,0],270)
  assert.equal(axis.status,'AXIS_SIGN_PENDING')
  assert.ok(Math.abs(axis.axis[0])>.98&&!axis.signLocked&&!axis.frozen)
 }
}
