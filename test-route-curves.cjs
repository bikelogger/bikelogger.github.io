const assert=require('node:assert/strict'),C=require('./route-curves'),B=require('./map'),N=require('./nav-core')
const p=(x,y)=>({lat:35+y/111195,lon:139+x/(111195*Math.cos(35*Math.PI/180))})
function route(sign=1){
 const points=[]
 for(let y=0;y<=500;y+=10)points.push(p(0,y))
 const r=100
 for(let a=.05;a<=Math.PI/2;a+=.05)points.push(p(sign*r*(1-Math.cos(a)),500+r*Math.sin(a)))
 points.push(p(sign*r,600));for(let x=r+10;x<=r+500;x+=10)points.push(p(sign*x,600))
 const distances=[0];for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+B.distance(points[i-1],points[i]))
 return {points,distances,turns:[],seconds:150,km:distances.at(-1)/1000,roadStops:[{shapeIndex:points.length-1,point:points.at(-1)}]}
}
const fix=(speed=36,acc=5)=>({speed,acc}),cfg={display:true,voice:true,brake:false}
for(const sign of [-1,1]){
 const r=route(sign),cs=C.detect(r);assert.equal(cs.length,1);const c=cs[0]
 assert.ok(Math.abs(c.radius-100)<3);assert.equal(Math.sign(c.angle),-sign)
 assert.ok(C.straight(r,c,cs));assert.ok(C.diagram(r,c,c.entry-20).length>=5)
 const g=new C.Guide(r)
 assert.equal(g.update(c.entry-80,fix(),0,1,true,cfg).visible,false)
 assert.equal(g.update(c.entry-45,fix(),1000,1,true,cfg).visible,true)
 assert.equal(g.update(c.entry-25.1,fix(),2000,1,true,cfg).events.length,0)
 const speech=g.update(c.entry-20,fix(),3000,1,true,cfg).events
 assert.equal(speech[0].text,(sign===1?'右':'左')+'カーブ、100アール')
 assert.equal(g.update(c.entry-10,fix(0),4000,1,true,cfg).events.length,0)
 assert.equal(g.update(c.entry+30,fix(0),5000,1,true,cfg).visible,true)
 assert.equal(g.update(c.exit+16,fix(),6000,1,true,cfg),null)
 const j=new C.Guide(r);assert.equal(j.update(c.entry-20,fix(),0,1,false,cfg).events.length,0);assert.equal(j.update(c.entry-20,fix(36,40),1000,1,true,cfg),null)
 // Route intersection excluded from curvature detector.
 const idx=r.distances.findIndex(m=>m>=c.apex),intersection={...r,turns:[{type:10,beginIndex:idx}]}
 assert.ok(C.detect(intersection).every(x=>Math.abs(x.apex-c.apex)>70))
 // Integration through route projection with goal roadbook still available.
 const tracker=new N.Tracker(r,r.points.at(-1),0)
 const data=tracker.fix({...C.at(r,c.entry-20),...fix()},3000,cfg)
 assert.ok(data.finalApproach&&data.curve.visible&&data.events.some(e=>e.kind==='radius'))
}
const r=route(),c=C.detect(r)[0],guide=new C.Guide(r),bCfg={display:true,voice:true,brake:true}
const prime=guide.update(0,fix(100),0,1,true,bCfg);assert.ok(prime.brakePoint&&prime.brakeDistance>100)
const anchor=guide.anchor
assert.equal(guide.update(anchor-90,fix(100),1000,1,true,bCfg).events[0].text,'ビー、100メートル')
assert.equal(guide.update(anchor-85,fix(100),2000,1,true,bCfg).events.length,0)
assert.equal(guide.update(anchor-45,fix(100),3000,1,true,bCfg).events[0].text,'ビー、50メートル')
assert.equal(guide.update(anchor-40,fix(100),4000,1,true,bCfg).events.length,0)
assert.equal(guide.update(anchor-30,fix(100),5000,1,false,bCfg).brakePoint,undefined)
assert.equal(guide.update(anchor+1,fix(100),6000,1,true,bCfg).brakePoint,undefined)
assert.equal(guide.update(c.entry-20,fix(),7000,1,true,bCfg).events.length,0,'B-scheduled curve suppresses R cue')
const countdown=new C.Countdown();assert.equal(countdown.sample(98,20,1),null);assert.equal(countdown.sample(49,5,30),null);assert.equal(countdown.sample(15,5,1),null)
const chaining=new C.Guide(r);chaining.curves=[{...c,id:0,entry:c.entry-180,apex:c.entry-80,exit:c.entry-5},{...c,id:1}]
assert.equal(C.straight(r,chaining.curves[1],chaining.curves),false)
assert.equal(chaining.update(c.entry-15,fix(),0,1,true,cfg).events.length,0,'chained bend not spoken')
assert.equal(C.config({bank:100,decelG:0,reaction:20,reserve:-5}).bank,40)
console.log('Native route R detection, both sides, exclusion, 5s card/2.5s cue, chained bends, B countdown, junction and GPS gates passed')

{
 const options={display:false,voice:false,speedVoice:true,bank:20}
 const test=(d,acc=5,off=0,allow=true,speed=36)=>new C.Guide(r).update(c.entry-d,fix(speed,acc),1000,off,allow,options)?.events||[]
 for(const d of [80,99,130])assert.equal(test(d)[0]?.kind,'curveSpeed')
 for(const d of [-5,0,79,131])assert.deepEqual(test(d),[])
 for(const values of [[100,19],[100,5,26],[100,5,0,false],[100,5,0,true,8]])assert.deepEqual(test(...values),[])
 const once=new C.Guide(r)
 const cue=once.update(c.entry-120,fix(),0,0,true,options).events[0]
 assert.equal(cue.text,'次のカーブ、'+Math.round(3.6*Math.sqrt(9.80665*c.radius*Math.tan(Math.PI/9)))+'キロ')
 assert.equal(once.update(c.entry-90,fix(),1000,0,true,options).events.length,0)
 const withBrake=new C.Guide(r),br={...bCfg,speedVoice:true}
 assert.ok(withBrake.update(0,fix(100),0,0,true,br).brakePoint)
 assert.ok(!withBrake.update(c.entry-100,fix(100),1000,0,true,br).events.some(e=>e.kind==='curveSpeed'))
}
