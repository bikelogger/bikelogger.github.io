const assert=require('node:assert'),vm=require('node:vm')
let t=1
const noop=()=>{},el={style:{},getContext:()=>new Proxy({},{get:()=>noop}),classList:{add:noop,toggle:noop,remove:noop},setAttribute:noop,append:noop,replaceChildren:noop}
const scope={performance:{now:()=>t},document:{getElementById:()=>el,createElement:()=>({...el}),createTextNode:noop,addEventListener:noop},window:{addEventListener:noop,removeEventListener:noop},navigator:{},localStorage:{setItem:noop},setInterval:noop,clearInterval:noop}
const run=s=>vm.runInNewContext(s,scope)
run(require('fs').readFileSync('ride.js','utf8'))
for(const polarity of [-1,1])for(const hz of [20,60,200]){
 run('begin(false)')
 function send(a,n){for(let i=0;i<n;i++){t+=1000/hz;scope.event={rotationRate:{alpha:a,beta:0,gamma:0},accelerationIncludingGravity:{x:0,y:polarity*9.81,z:0}};run('motion(event)')}}
 send(0,Math.floor(.8*hz));assert.equal(run('phase'),'cal')
 send(0,Math.ceil(.4*hz));assert.equal(run('phase'),'live')
 send(-30,hz);send(50,hz);run('tick()')
 assert.equal(run('rate'),hz);assert.equal(run('Math.round(r.right)'),30);assert.equal(run('Math.round(r.left)'),20)
 t+=400;send(0,1);assert.equal(run('phase'),'lost');run('stop("test")')
 assert.equal(run("r.rows.at(-1).split(',').length"),16)
 console.log(polarity,hz,'Hz OK')
}
el.checked=true
function lean(deg,n,rotation=0,acc=0){
 const a=deg*Math.PI/180
 scope.event={rotationRate:{alpha:rotation,beta:0,gamma:0},accelerationIncludingGravity:{x:-9.81*Math.sin(a),y:9.81*Math.cos(a),z:-9.81*acc}}
 for(let i=0;i<n;i++){t+=1000/60;run('motion(event)')}
}
function gps(v){
 scope.v=v
 run('position({coords:{accuracy:4,latitude:35,longitude:137,speed:v},timestamp:now()})')
}
run('begin(false,true)')
lean(-12,320);run('tick()')
assert.equal(run('r.rows.length'),0)
run('startLogging()')
gps(0)
lean(-6,30,-24);lean(0,70)
assert.equal(run('base'),0)
assert.equal(run('bank'),0)
assert.ok(run('r.liftSeconds>0'))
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
for(const degrees of [0,90,180,270,-90])for(const sign of [1,-1]){
 const rad=degrees*Math.PI/180, tilt=.4
 scope.window.screen={orientation:{angle:degrees}}
 function motionAt(a,n){
  const vertical=sign*9.81*Math.cos(tilt)
  scope.event={rotationRate:{alpha:-a*Math.cos(tilt),beta:a*Math.sin(tilt)*Math.sin(rad),gamma:a*Math.sin(tilt)*Math.cos(rad)},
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
run('forceReverse=true')
for(const angle of [0,180]){
 scope.window.screen.orientation.angle=angle
 run('begin(false)')
 lean(180,70)
 assert.equal(run('r.frame'),2)
 assert.equal(run('phase'),'live')
 lean(180,60,0,.18)
 assert.ok(run('r.accel>.16'))
 lean(180,60,-15)
 assert.equal(run('Math.round(bank)'),15)
 run('stop("reverse")')
}
console.log('Reverse mount with 0 and 180 degree OS orientations OK')
