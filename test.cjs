const assert=require('node:assert'),vm=require('node:vm')
let t=1
const noop=()=>{},el={style:{},getContext:()=>new Proxy({},{get:()=>noop}),classList:{add:noop,toggle:noop,remove:noop},setAttribute:noop,append:noop,replaceChildren:noop}
const scope={performance:{now:()=>t},document:{getElementById:()=>el,createElement:()=>({...el}),createTextNode:noop,addEventListener:noop},window:{addEventListener:noop,removeEventListener:noop},navigator:{},localStorage:{setItem:noop},setInterval:noop,clearInterval:noop}
const lifecycle={}
for(const target of [scope.document,scope.window])target.addEventListener=(key,fn)=>{lifecycle[key]=fn}
const run=s=>vm.runInNewContext(s,scope)
run(require('fs').readFileSync('attitude.js','utf8'))
run(require('fs').readFileSync('android-bank.js','utf8'))
run(require('fs').readFileSync('detail-store.js','utf8'))
run(require('fs').readFileSync('android-session.js','utf8'))
run(require('fs').readFileSync('ride.js','utf8'))
for(const polarity of [-1,1])for(const hz of [20,60,200]){
 run('begin(false)')
 function send(a,n){for(let i=0;i<n;i++){t+=1000/hz;scope.event={rotationRate:{alpha:0,beta:0,gamma:a},accelerationIncludingGravity:{x:0,y:polarity*9.81,z:0}};run('motion(event)')}}
 send(0,Math.floor(.8*hz));assert.equal(run('phase'),'live')
 send(0,Math.ceil(.4*hz));assert.equal(run('phase'),'live')
 send(-30,hz);assert.equal(run('Math.round(bank)'),30);send(50,hz);run('tick()')
 assert.equal(run('rate'),hz);assert.equal(run('Math.round(bank)'),-20);assert.equal(run('r.valid'),undefined)
 t+=400;send(0,1);assert.equal(run('phase'),'live');run('stop("test")')
 assert.equal(run("r.normal.rows.at(-1).split(',').length"),27)
 console.log(polarity,hz,'Hz OK')
}
el.checked=true
function lean(deg,n,rotation=0,acc=0){
 const a=deg*Math.PI/180
 scope.event={rotationRate:{alpha:0,beta:0,gamma:rotation},accelerationIncludingGravity:{x:-9.81*Math.sin(a),y:9.81*Math.cos(a),z:-9.81*acc}}
 for(let i=0;i<n;i++){t+=1000/60;run('motion(event)')}
}
function gps(v){
 scope.v=v
 run('position({coords:{accuracy:4,latitude:35,longitude:137,speed:v},timestamp:now()})')
}
run('begin(false,true)')
lean(-12,320);run('tick()')
assert.equal(run('r.normal'),null)
run('startLogging()')
gps(0);lean(-12,85)
lean(-6,30,-24);lean(0,145)
assert.ok(Math.abs(run('base'))<.1)
assert.ok(Math.abs(run('bank'))<.1)
assert.ok(run('session.zeroCount>=2'));gps(8)
lean(0,60,0,.2)
assert.ok(run('r.accel>.19'))
lean(0,60,0,-.2)
assert.ok(run('r.brake>.19'))
run('stop("test");begin(false)')
lean(-12,70);gps(8);gps(0)
lean(-6,30,-24);lean(0,75)
assert.ok(run('base < -11'))
run('stop("test")')
console.log('Preview, stand lift, G peaks and departure lock OK')
for(const hold of [12,24]){
 run('begin(false)')
 gps(0);lean(-15,90);gps(0)
 for(let i=1;i<=60;i++)lean(-15+i/4,1,-15)
 gps(0);lean(0,hold)
 assert.equal(run("session.status==='SHORT_STAND_ZERO'"),hold===24)
 // GPS is still reporting a stop during the first second of acceleration.
 lean(0,66,0,.16)
 assert.ok(Math.abs(run('base')-(hold===24?0:-15))<.5)
 gps(5)
 assert.ok(run('session.frozen'))
 run('stop("test")')
}
console.log('Post-lift 400 ms ZERO, 200 ms rejection and delayed GPS launch OK')
for(const degrees of [0,90,180,270,-90])for(const sign of [1,-1]){
 const rad=degrees*Math.PI/180, tilt=.4
 scope.window.screen={orientation:{angle:degrees}}
 function motionAt(a,n){
  const vertical=sign*9.81*Math.cos(tilt)
  scope.event={rotationRate:{alpha:a*Math.sin(tilt)*Math.sin(rad),beta:a*Math.sin(tilt)*Math.cos(rad),gamma:-a*Math.cos(tilt)},
    accelerationIncludingGravity:{x:vertical*Math.sin(rad),y:vertical*Math.cos(rad),z:sign*9.81*Math.sin(tilt)}}
  for(let j=0;j<n;j++){t+=1000/60;run('motion(event)')}
 }
 run('begin(false)')
 motionAt(0,70)
 assert.equal(run('phase'),'live')
 assert.ok(Math.abs(run('r.pitch')-tilt)<1e-6)
 motionAt(25,60)
 assert.equal(run('Math.round(bank)'),25)
 motionAt(-40,60)
 assert.equal(run('Math.round(bank)'),-15)
 assert.ok(Math.abs(run('forward'))<.001)
 run('stop("test")')
}
console.log('Screen axis and gyro tests passed')
run('mount.accepted=2')
for(const angle of [0,180]){
 scope.window.screen.orientation.angle=angle
 run('begin(false)')
 lean(180,85);gps(8)
 assert.equal(run('r.frame'),2)
 assert.equal(run('phase'),'live')
 lean(180,60,0,.18)
 assert.ok(run('r.accel>.16'))
 lean(180,60,-15)
 assert.equal(run('Math.round(bank)'),15)
 run('stop("reverse")')
}
console.log('Reverse mount with 0 and 180 degree OS orientations OK')

// Physically consistent three-axis attitude, independent of the UI.
// Pitch about X, then rotate about the new gravity direction (yaw),
// then roll about the inclined forward axis. A fixed roll-axis integral
// cannot in general reproduce this sequence.
const Tilt=require('./attitude.js'), G=9.80665, deg=Math.PI/180
const vector=(x,y,z)=>({x,y,z})
const gravity=(roll,pitch)=>vector(-G*Math.sin(roll*deg),G*Math.cos(roll*deg)*Math.cos(pitch*deg),G*Math.cos(roll*deg)*Math.sin(pitch*deg))
const near=(actual,expected,tolerance,label)=>assert.ok(Math.abs(actual-expected)<tolerance,label+': '+actual+' expected '+expected)
for(const hz of [20,60,200]){
 const dt=1/hz,initial=40
 const g0=gravity(0,initial),state=Tilt.create(g0,vector(.3,-.2,.5))
 const advance=(a,w,speed)=>Tilt.step(state,a,vector(w.x+.3,w.y-.2,w.z+.5),dt,speed)
 let result
 for(let j=1;j<=hz;j++)result=advance(gravity(0,initial-25*j/hz),vector(25,0,0),40)
 near(result.bank,0,.0001,'pitch alone')
 // Gravity is now at pitch 15°. Rotation about the world vertical
 // must leave the bank unchanged.
 for(let j=0;j<hz;j++)result=advance(gravity(0,15),vector(0,60*Math.cos(15*deg),60*Math.sin(15*deg)),40)
 near(result.bank,0,.0001,'yaw alone')
 for(let j=1;j<=hz;j++)result=advance(gravity(30*j/hz,15),vector(0,30*Math.sin(15*deg),-30*Math.cos(15*deg)),40)
 near(result.bank,30,.0001,'bank at changed pitch')
 // At normal speed even apparently vertical accelerometer readings must
 // not pull an actual lean toward zero (coordinated motorcycle corner).
 for(let j=0;j<hz*15;j++)result=advance(gravity(0,15),vector(0,0,0),40)
 near(result.bank,30,.0001,'no moving gravity correction')
 assert.equal(state.mode,'gyro')
 for(let j=1;j<=hz;j++)result=advance(gravity(30-30*j/hz,15),vector(0,-30*Math.sin(15*deg),30*Math.cos(15*deg)),40)
 near(result.bank,0,.0001,'return to upright')
 // Inject a 12° error, then hold the device still with fresh GPS.
 for(let j=0;j<hz;j++)result=advance(gravity(0,15),vector(0,12*Math.sin(15*deg),-12*Math.cos(15*deg)),40)
 near(result.bank,12,.0001,'injected drift')
 for(let j=0;j<hz*2;j++)result=advance(gravity(0,15),vector(0,0,0),0)
 near(result.bank,0,.1,'rest recovery')
 assert.equal(state.mode,'rest')
}
console.log('3D pitch, yaw, roll, high-speed corner hold and rest recovery OK')

// Riding view: fixed tire, world horizon counter-rotates relative to the phone.
// Positive signed bank remains positive for the logged right peak. Exercise
// the actual SVG transform at different aspect ratios.
for(const [width,height] of [[360,285],[320,480],[820,350]]){
 const screenSlope=a=>{
  const transform=run('groundTransform('+a+',{width:'+width+',height:'+height+'})')
  const [m11,m21]=transform.match(/matrix\(([^)]+)\)/)[1].split(' ').map(Number)
  return m21*height/285/(m11*width/360)
 }
 near(screenSlope(30),-Math.tan(30*deg),1e-10,'right bank, right road edge rises')
 near(screenSlope(-30),Math.tan(30*deg),1e-10,'left bank, left road edge rises')
 near(screenSlope(0),0,1e-10,'upright road')
}
console.log('Ground display sign, portrait and landscape OK')

// New diagnostic column alignment, version markers, and GPS fix identity.
run('mount.accepted=null; devEnabled=true')
scope.window.screen.orientation.angle=0
run('begin(false)')
lean(0,75);gps(0);lean(0,10)
assert.ok(run('r.detail.count>0'))
assert.ok(run("r.detail.rows.every(row=>row.split(',').length===detailHeader.split(',').length)"))
assert.equal(run("r.detail.rows.at(-1).split(',')[detailHeader.split(',').indexOf('app_version')]"),'0.2.65')
assert.equal(run("r.detail.rows.at(-1).split(',')[detailHeader.split(',').indexOf('bank_source')]"),'T04')
assert.equal(run("r.detail.rows.at(-1).split(',')[detailHeader.split(',').indexOf('gps_fix_id')]"),'1')
t+=400;lean(0,1)
assert.equal(run('phase'),'live')
assert.ok(run("r.detail.rows.some(row=>row.includes(',gap,sensor_gap,'))"))
lean(0,2)
assert.equal(run("r.detail.rows.at(-1).split(',')[3]"),'live')
let lastCode
scope.localStorage.setItem=(key,val)=>{if(key==='bl-last-interruption')lastCode=val}
scope.localStorage.removeItem=key=>{if(key==='bl-last-interruption')lastCode=null}
const rideId=run('r.id')
for(const [event,persisted,reason] of [['blur',false,'BLUR'],['pagehide',true,'PAGE_CACHE'],['freeze',false,'FREEZE'],['pagehide',false,'PAGE_HIDE']]){
 lifecycle[event]({persisted})
 assert.ok(lastCode.startsWith("BL-"+reason+"-"))
 assert.equal(run('phase'),'live')
 assert.equal(run('r.id'),rideId)
 assert.ok(run('r.normal.rows.at(-1)').includes(',lifecycle,'+reason+','))
 assert.equal(run('r.flush-r.seconds').toFixed(1),'5.0')
}
lifecycle.pageshow({persisted:true})
assert.equal(run('r.id'),rideId)
scope.document.hidden=true;run('visibility()');assert.equal(run('phase'),'live');t+=1500;run('tick()');assert.equal(run('imuGap'),true);scope.document.hidden=false;run('visibility()');lean(0,3);assert.equal(run('imuGap'),false);run('stop("test")')
assert.ok(run("r.detail.rows.at(-1).includes(',stop,test,')"))
assert.strictEqual(lastCode,null)
console.log('Android BANK diagnostics and GPS fix identity OK')

// Android maximums are trusted only when GPS is fresh and speed >=15 km/h.
run('begin(false)');lean(0,80);run("bank=30; attitude.lastOutput={verified:true,primary:{fresh:true}};bankFix={t:now()/1000,speed:0,accuracy:4};peaks()")
assert.ok(!run('r.valid'))
run("bankFix.speed=20;bankFix.t=now()/1000-3;peaks()");assert.ok(!run('r.valid'))
run("bankFix.t=now()/1000;attitude.lastOutput.verified=false;peaks()");assert.ok(!run('r.valid'))
run("attitude.lastOutput.verified=true;peaks()");assert.equal(run('r.right'),30)
run("bank=-24;peaks()");assert.equal(run('r.left'),24)
run('stop("test")')
console.log('Native MAX verification, speed and freshness gates OK')
