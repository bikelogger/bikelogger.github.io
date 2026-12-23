// Offline paired replay. Uses the logged ZERO events to isolate the estimator.
// The optional event file omits coordinates but contains motion and heading.
// Keep both outputs private. Only Web detail.csv with per-fix timing is supported.
'use strict'
const fs=require('node:fs'),B=require('../android-bank.js')
const [file,mode,path]=process.argv.slice(2)
const exportEvents=mode==='--session'?path:mode
const [header,...rows]=fs.readFileSync(file,'utf8').trimEnd().split(/\r?\n/)
const fields=header.split(',')
if(fields[31]!=='gyro_x'||fields[74]!=='record_event')throw Error('Requires a timed Web detail.csv with ZERO events')
if(!rows.length)throw Error('No sensor rows')
const session=mode==='--session'?new (require('../android-session.js').RideSession)():null
let prediction=true
let s,fix,up=-Infinity,last,dist=0
const out=[],events=[],obj=([x,y,z])=>({x,y,z})
function event(...e){if(exportEvents)events.push(e.join(','))}
function applyPose(p){
 event('Z',p.t,p.x,p.y,p.z)
 B.rezero(s,p,p.t)
 prediction=true
}
for(const line of rows){
 const c=line.split(','),num=i=>c[i]?Number(c[i]):NaN
 const t=num(1),a=[12,13,14].map(num),w=[31,32,33].map(num)
 if(!Number.isFinite(t)||!a.every(Number.isFinite))continue
 if(!s){
  s=B.create(obj(a),obj([0,0,0]),t)
  event('I',t,...a)
 }
 if(!session&&c[74]==='zero'&&c[75]!=='T07_INITIAL_IMU_PROVISIONAL'){
  B.rezero(s,obj(a),t);event('Z',t,...a)
 }
 if(c[74]||!w.every(Number.isFinite))continue
 const o=t-num(52),u=[49,50,51].map(num)
 if(o>up+.00001&&u.every(Number.isFinite)){
  up=o;B.orientation(s,o,obj(u));event('O',o,...s.platform.v)
 }
 if(c[43]&&fix!==c[43]&&Number.isFinite(num(46))){
  fix=c[43]
  const g={t:t-num(46),speed:num(48),accuracy:num(47),heading:num(44),headingSource:c[45]}
  event('G',g.t,g.speed,g.accuracy,g.heading)
  B.gps(s,g)
  const pose=session&&t-g.t<4?session.fix(g):null
  if(pose)applyPose(pose)
 }
 const dt=last==null?0:t-last;last=t
 const speed=s.gps&&t-s.gps.t<=2.5?s.gps.speed:NaN
 if(dt<.1&&Number.isFinite(speed))dist+=dt*speed/3.6
 event('M',t,...a,...w)
 if(session&&dt>.1){prediction=false;session.still.reset()}
 const guard=session?!session.frozen&&session.zeroCount>0:c[78]==='0'&&num(77)>0
 const result=B.step(s,obj(a),obj(w),t,dt>.1?0:dt,false,guard)
 const p=s.lastOutput
 const pose=session?.add(t,obj(a),obj(w),prediction?s.model.up:null)
 if(pose)applyPose(pose)
 out.push([t,result.bank,p.source,+p.verified,-p.primary.bank,p.confidence,speed,dist,c[23],c[56],s.axis.votes,s.legacy.axis.votes,Math.hypot(...w),s.gps?.heading,s.gps?.accuracy,-p.legacy.bank,p.legacy.confidence,...s.legacy.model.up,p.legacy.mode].join(','))
}
if(!out.length)throw Error("No usable motion samples")
if(exportEvents)fs.writeFileSync(exportEvents,events.join('\n')+'\n',{flag:'wx',mode:0o600})
console.log(out.join('\n'))
