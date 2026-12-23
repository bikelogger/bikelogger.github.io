'use strict'
const assert=require('node:assert/strict'),A=require('./android-session')
const G=9.80665,zero={x:0,y:0,z:0},pose=deg=>({x:-G*Math.sin(deg*Math.PI/180),y:G*Math.cos(deg*Math.PI/180),z:0})
const gps=(t,speed,heading=0,accuracy=4)=>({t,speed,heading,headingSource:'gps_heading',accuracy})
for(const hz of [20,60,200]){
 const z=new A.PreRideZero()
 let p=null;let t=1
 for(let j=0;j<Math.ceil(1.5*hz);j++,t+=1/hz){z.add(t,pose(-12),zero);p=z.poll(t)||p}
 assert.equal(!!p,hz>=35)
 if(p)assert.ok(Math.abs(p.x-pose(-12).x)<1e-8)
 console.log('Static ZERO at',hz,'Hz',p?'accepted':'provisional (native minimum sample count)')
}
{
 const s=new A.RideSession()
 let t=1,staticCount=0
 const feed=(seconds,a=pose(0),w=zero)=>{for(let i=0;i<Math.round(seconds*60);i++,t+=1/60){const p=s.add(t,a,w);if(p)staticCount++}}
 feed(1.5,pose(-12));assert.ok(s.zeroCount>0)
 const initial=s.zeroCount
 feed(.5,pose(-6),{x:0,y:0,z:-24});feed(1.5)
 assert.ok(s.zeroCount>initial)
 s.fix(gps(t,4));assert.equal(s.frozen,false)
 s.fix(gps(t+.01,0));assert.equal(s.frozen,false)
 s.fix(gps(t+.02,4));s.fix(gps(t+.03,4));assert.equal(s.frozen,true)
 t+=.04
 const count=s.zeroCount;feed(2,pose(15));assert.equal(s.zeroCount,count)
 assert.equal(s.arm(t),false)
 s.fix(gps(t,0));assert.equal(s.arm(t),true)
 feed(1.5);assert.equal(s.status,'TAP_STILL_ZERO')
 console.log('Pre-ride repeat ZERO, two-fix departure, freeze, stationary tap OK')
}
{
 const s=new A.RideSession()
 s.fix(gps(1,40))
 assert.ok(s.frozen);assert.equal(s.zeroCount,0)
 let c=null
 for(let j=1;j<=360;j++){
  const t=1+j/60;s.add(t,pose(5),zero)
  if(j%60===0)c=s.fix(gps(t,40))||c
 }
 assert.ok(c);assert.equal(c.origin,'T07_STRAIGHT_PROVISIONAL_ZERO')
 assert.ok(s.straightAccepted)
 console.log('T07 ride-first: straight GPS provisional ZERO without parked ZERO OK')
}
{
 const s=new A.RideSession()
 s.fix(gps(1,40))
 let c=null
 for(let j=1;j<=360;j++){
  const t=1+j/60;s.add(t,pose(10),{x:0,y:12,z:0})
  if(j%60===0)c=s.fix(gps(t,40,j/15))||c
 }
 assert.equal(c,null);assert.equal(s.zeroCount,0)
 s.fix(gps(8,0));let p=null
 for(let j=0;j<90;j++)p=s.add(8+j/60,pose(0),zero)||p
 assert.equal(p.origin,'T07_LATE_STOPPED_ZERO')
 console.log('T07 turn rejection and late stationary ZERO OK')
}
{
 const s=new A.RideSession()
 for(const t of [1,2,3])s.fix(gps(t,0))
 assert.equal(s.stopConfirmed,true)
 s.fix(gps(4,3));assert.equal(s.stopConfirmed,true)
 s.fix(gps(5,3));assert.equal(s.stopConfirmed,false)
 console.log('Native three-fix stop thinning and two-fix resume OK')
}
{
 const z=new A.PreRideZero()
 let p=null
 for(let j=0;j<100;j++){const t=1+j/60+(j>40?.3:0);z.add(t,pose(0),null);p=z.poll(t)||p}
 assert.equal(p,null)
 console.log('Missing gyro rejected, no fabricated static ZERO')
}
{
 const s=new A.RideSession()
 let t=1
 const feed=(seconds,a,up,w=zero)=>{for(let i=0;i<Math.round(seconds*60);i++,t+=1/60)s.add(t,a,w,up)}
 feed(1.5,pose(0),[0,1,0]);assert.ok(s.zeroCount>0)
 const count=s.zeroCount
 // A quiet gyro + stale GPS stop + 0.17G sustained acceleration: the
 // previous pose must not be replaced solely by a quiet acceleration mean.
 s.fix(gps(t,0));feed(1.5,pose(10),[0,1,0])
 assert.equal(s.zeroCount,count)
 // Real stand lift: the propagated gyro orientation agrees with new pose.
 const newPose=pose(-20);feed(2,newPose,[newPose.x/G,newPose.y/G,0])
 assert.ok(s.zeroCount>count)
 console.log('Startup ZERO rejects false stationary linear acceleration and accepts real stand lift')
}
for(const speed of [null,0,5]){
 const s=new A.RideSession(),origins=[]
 for(let i=0;i<=360;i++){
  const t=1+i/60,a=pose(Math.max(0,Math.min(15,(t-3)*15)))
  if(i%60===0&&speed!=null)s.fix(gps(t,speed))
  const p=s.add(t,a,t>=3&&t<4?{x:0,y:0,z:15}:zero,[a.x/G,a.y/G,0])
  if(p)origins.push(p.origin)
 }
 assert.equal(origins.filter(x=>x==='AUTO_STAND_ZERO').length,speed===0?1:0)
}

function liftTrial(hz,hold,{speed=0,missing=false,driving=false,tilt=15,gap=false,manual=false}={}){
 const s=new A.RideSession(),events=[]
 let t=1
 function send(d,w,up=d){
  const p=s.add(t,pose(d),{x:0,y:0,z:w},missing?null:[pose(up).x/G,pose(up).y/G,0])
  if(p)events.push(p.origin)
  t+=1/hz
 }
 for(let i=0;i<2*hz;i++)send(0,0)
 assert.ok(s.zeroCount)
 s.fix(gps(t,speed))
 if(manual)s.arm(t)
 for(let i=0;i<hz;i++)send(tilt*i/hz,tilt)
 for(let i=0;i<hold*hz;i++){
  if(gap&&i===Math.round(.18*hz))t+=.12
  send(tilt,0,driving?0:tilt)
 }
 const count=s.zeroCount
 s.fix(gps(t,14))
 for(let i=0;i<hz;i++)send(tilt+8,0,tilt)
 assert.equal(s.zeroCount,count)
 return events.filter(x=>x==='SHORT_STAND_ZERO').length
}
for(const hz of [60,200]){
 assert.equal(liftTrial(hz,.4),1)
 assert.equal(liftTrial(hz,.2),0)
 for(const opts of [{speed:2},{missing:true},{driving:true},{tilt:4},{gap:true},{manual:true}]){
  assert.equal(liftTrial(hz,.4,opts),0,JSON.stringify(opts))
 }
}
