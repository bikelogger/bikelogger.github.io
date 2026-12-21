// Offline re-run of a private BikeLogger detailed CSV. It prints only summary
// statistics; there is no network access or location output.
'use strict'
const fs=require('node:fs'),Tilt=require('./attitude.js')
const path=process.argv[2]
if(!path)throw Error('Usage: node replay-detail.cjs <detail.csv>')
const [header,...lines]=fs.readFileSync(path,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/)
const keys=header.split(',')
const rows=lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v===''?null:Number.isFinite(+v)?+v:v])))
const live=rows.filter(r=>r.phase==='live'&&Number.isFinite(r.base_deg)&&Number.isFinite(r.pitch_rad)&&Number.isFinite(r.raw_gyro_alpha)&&Number.isFinite(r.raw_gyro_beta)&&Number.isFinite(r.raw_gyro_gamma))
if(!live.length)throw Error('No live gyro samples')
const rad=Math.PI/180
let state,lastBase,lastPitch,lastFrame,departed=false
const vals=[],old=[],ref=[],tail=[],modes={}
for(const r of live){
 if(!state||r.base_deg!==lastBase||r.pitch_rad!==lastPitch||r.frame_deg!==lastFrame){
  const b=r.base_deg*rad,p=r.pitch_rad
  // 0.1.5 stored only a scalar bias in the old, incorrect axis convention.
  // Project it onto the measured old roll axis as a minimal-norm estimate.
  // 0.1.6 supplies the true three-axis calibration bias.
  const legacy=r.bias_deg_s??0
  const bias=Number.isFinite(r.bias_x)?{x:r.bias_x,y:r.bias_y,z:r.bias_z}:{x:-legacy*Math.cos(p),y:0,z:legacy*Math.sin(p)}
  state=Tilt.create({x:-Math.sin(b),y:Math.cos(b)*Math.cos(p),z:Math.cos(b)*Math.sin(p)},bias)
  lastBase=r.base_deg;lastPitch=r.pitch_rad;lastFrame=r.frame_deg
 }
 const w=Tilt.rates({alpha:r.raw_gyro_alpha,beta:r.raw_gyro_beta,gamma:r.raw_gyro_gamma},r.frame_deg)
 const g={x:r.ax,y:r.ay,z:r.az}
 const v=Number.isFinite(r.speed_kmh)?r.speed_kmh:null
 if(v>=3)departed=true
 const result=Tilt.step(state,g,w,r.dt_s,v,!departed)
 if(!Number.isFinite(result.bank))throw Error('Non-finite bank')
 vals.push(result.bank);old.push(r.display_bank_deg);ref.push(r.gravity_bank_deg)
 modes[state.mode]=(modes[state.mode]??0)+1
 if(r.elapsed_s>=live.at(-1).elapsed_s-5)tail.push({before:r.display_bank_deg,after:result.bank,gravity:r.gravity_bank_deg})
}
const stats=v=>({min:+v.reduce((a,b)=>Math.min(a,b),Infinity).toFixed(2),max:+v.reduce((a,b)=>Math.max(a,b),-Infinity).toFixed(2),end:+v.at(-1).toFixed(2),mean:+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(2)})
const diffs=(a,b)=>+(Math.sqrt(a.reduce((s,x,i)=>s+(x-b[i])**2,0)/a.length)).toFixed(2)
console.log(JSON.stringify({samples:live.length,seconds:live.at(-1).elapsed_s-live[0].elapsed_s,previous:stats(old),estimate:stats(vals),gravity:stats(ref),last5:{previous:stats(tail.map(x=>x.before)),estimate:stats(tail.map(x=>x.after)),gravity:stats(tail.map(x=>x.gravity))},rmsDifferenceFromInstantaneousGravity:{before:diffs(old,ref),after:diffs(vals,ref)},modes,approximateLegacyCalibration:!Number.isFinite(live[0].bias_x)},null,2))
