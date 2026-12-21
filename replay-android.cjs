// Offline comparison of Android algorithm port with historical Web detail CSV.
// Use only causal GPS positions and recorded sample timestamps. A historical
// CSV does not record all GPS fix arrivals or deviceorientation, so old replays
// are approximate; T05 is not independently verified without platform up.
'use strict'
const fs=require('node:fs'),B=require('./android-bank.js'),S=require('./android-session.js')
const file=process.argv[2];if(!file)throw Error('Usage: node replay-android.cjs <detail.csv> [--series]')
const [header,...lines]=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/),keys=header.split(',')
const num=(v)=>v===''||v==null?null:Number.isFinite(+v)?+v:v
const rows=lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[keys[i],num(v)])))
const R=Math.PI/180,finite=Number.isFinite
let s=null,lastBase,lastPitch,lastFrame,lastGps=null,previousFix=null,departed=false
const series=[],modes={},status={},axisMode={}
let pendingZero=null
for(const r of rows){
 if(r.record_event){
  if(r.record_event==='zero'&&[r.ax,r.ay,r.az].every(finite))pendingZero=r
  continue
 }
 if(r.phase!=='live'||!finite(r.base_deg)||!finite(r.pitch_rad)||![r.raw_gyro_alpha,r.raw_gyro_beta,r.raw_gyro_gamma].every(finite))continue
 const t=r.elapsed_s
 const nativeSession=typeof r.filter_version==='string'&&r.filter_version.startsWith('android-t04-t05-t07-')
 if(!s||r.frame_deg!==lastFrame||(!nativeSession&&(r.base_deg!==lastBase||r.pitch_rad!==lastPitch))){
  const b=r.base_deg*R,p=r.pitch_rad,legacy=r.bias_deg_s??0
  const bias=finite(r.bias_x)?{x:r.bias_x,y:r.bias_y,z:r.bias_z}:{x:-legacy*Math.cos(p),y:0,z:legacy*Math.sin(p)}
  s=B.create(nativeSession&&pendingZero?{x:pendingZero.ax,y:pendingZero.ay,z:pendingZero.az}:{x:-Math.sin(b)*9.80665,y:Math.cos(b)*Math.cos(p)*9.80665,z:Math.cos(b)*Math.sin(p)*9.80665},bias,t-(r.dt_s??0))
  lastBase=r.base_deg;lastPitch=r.pitch_rad;lastFrame=r.frame_deg;lastGps=null;previousFix=null
 }
 const fix={t:finite(r.gps_fix_age_s)?t-r.gps_fix_age_s:t,lat:r.gps_lat,lon:r.gps_lon,speed:r.gps_fix_speed_kmh??r.speed_kmh,accuracy:r.gps_fix_accuracy_m??r.gps_accuracy_m,heading:r.gps_heading_deg}
 const key=r.gps_fix_id!=null?String(r.gps_fix_id):[fix.lat,fix.lon,fix.speed,fix.accuracy].join(',')
 if(finite(fix.lat)&&finite(fix.lon)&&finite(fix.accuracy)&&key!==lastGps){
  lastGps=key;const h=B.heading(fix,previousFix);fix.heading=h.value;previousFix=fix;B.gps(s,fix)
 }
 if(finite(r.speed_kmh)&&r.speed_kmh>=3)departed=true
 let x=r.raw_gyro_alpha,y=r.raw_gyro_beta
 if(r.frame_deg===1)[x,y]=[-y,x];else if(r.frame_deg===2)[x,y]=[-x,-y];else if(r.frame_deg===3)[x,y]=[y,-x]
 if([r.platform_up_x,r.platform_up_y,r.platform_up_z].every(finite)&&finite(r.platform_up_age_s)&&r.platform_up_age_s<=.3)
  B.orientation(s,t-r.platform_up_age_s,{x:r.platform_up_x,y:r.platform_up_y,z:r.platform_up_z})
 const dt=r.dt_s??0
 const est=B.step(s,{x:r.ax,y:r.ay,z:r.az},{x,y,z:r.raw_gyro_gamma},t,nativeSession&&dt>.1?0:dt,!nativeSession&&!departed,nativeSession&&r.zero_frozen===0&&r.zero_updates>0&&!process.argv.includes('--baseline-start'))
 if(nativeSession&&pendingZero&&pendingZero.elapsed_s<=t+1e-5){
  const p={x:pendingZero.ax,y:pendingZero.ay,z:pendingZero.az}
  // Historical ZERO event times are replayed; do not replace a prior
  // valid reference if the new startup gate would have rejected the pose.
  const reject=!process.argv.includes('--baseline-start')&&pendingZero.event_reason==='PRE_RIDE_1S'&&pendingZero.zero_updates>1&&S.zeroAgreement(p,s.model.up)>3
  if(!reject){B.rezero(s,p,t);est.bank=0}
  pendingZero=null
 }
 if(!finite(est.bank))throw Error('Non-finite tilt at '+t)
 const o=s.lastOutput||{status:'ZERO_CHANGED',primary:{mode:'AXIS_LEARNING'},verified:false,source:'T04',offset:0}
 modes[s.mode]=(modes[s.mode]??0)+1;status[o.status]=(status[o.status]??0)+1;axisMode[o.primary.mode]=(axisMode[o.primary.mode]??0)+1
 series.push({t,old:r.display_bank_deg,new:est.bank,gravity:r.gravity_bank_deg,speed:r.speed_kmh,mode:s.mode,axis:o.primary.mode,verified:o.verified,offset:o.offset,source:o.source})
}
const stats=k=>{const v=series.map(x=>x[k]).filter(finite);return {min:v.reduce((a,b)=>Math.min(a,b),Infinity),max:v.reduce((a,b)=>Math.max(a,b),-Infinity),end:v.at(-1),mean:v.reduce((a,b)=>a+b,0)/v.length}}
if(process.argv.includes('--series'))for(const r of series)console.log(JSON.stringify(r))
else console.log(JSON.stringify({samples:series.length,old:stats('old'),new:stats('new'),gravity:stats('gravity'),modes,status,axisMode,verified:series.filter(r=>r.verified).length,straightUpdates:s?.fusion.updates,accepted:s?.model.accepted,forwardSign:s?.forwardSign},null,2))
