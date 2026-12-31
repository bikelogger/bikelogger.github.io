'use strict'
const $=id=>document.getElementById(id),put=(id,value)=>$(id).textContent=value
const finite=Number.isFinite,rad=Math.PI/180,now=()=>performance.now()
const APP_VERSION='0.2.76',FILTER_VERSION='android-t04-t05-t07-c-t02-9'
if($('dial')) {
for(let a=-60;a<=60;a+=5){
 const c=a<0?'#61dcd1':a>0?'#ff845b':'white'
 $('dial').innerHTML+='<g transform="rotate('+a+' 170 185)"><path d="M170 24v'+(a%15?7:14)+'" stroke="'+c+'" stroke-width="'+(a%15?2:4)+'"/>'+(a%15?'':'<text x="170" y="56" fill="'+c+'" text-anchor="middle" font-size="13" transform="rotate('+(-a)+' 170 51)">'+Math.abs(a)+'°</text>')+'</g>'
}
for(let y=131;y<179;y+=10)$('tread').innerHTML+='<path d="M154 '+y+'l11 7m10 0 11 -7"/>'
} else for(let a=0;a<=180;a+=10){
 $('marks').innerHTML+='<path transform="rotate('+a+' 180 222)" d="M25 222h'+(a%30?6:12)+'" stroke="#f5fcff" stroke-width="2"/>'
}
function peakArc(id,side,amount){
 const theta=Math.min(75,amount)*rad
 $(id).setAttribute('d',amount?'M'+(180+155*side)+' 222 A155 155 0 0 '+(side===1?0:1)+' '+(180+155*side*Math.cos(theta))+' '+(222-155*Math.sin(theta)):'')
}
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':')
let r=null,last=0,bias=0,base=0,gyro=false,bank=null,watch=null,prev=null,fix=0,speed=null,rate=null,events=[],trace=[],timer,wake,gpsText='',saved=true,phase='',rest=0
let previousId=0
function rideId(){return previousId=Math.max(Date.now(),previousId+1)}
let preview=false,forward=null,departed=false,attitude=null,bankFix=null,gpsFixId=0,platformSample=null,session=null,imuGap=false,lastGyroT=0,wakePending=false,normalMode='',lastLogTime=-Infinity,lastLogBank=null,lastLogAxis='',lastGTime=0,lastGUi=0,gFilter=0,gProvisional=true
const baseNormalHeader='utc,elapsed_s,mode,bank_right_deg,speed_kmh,distance_m,latitude,longitude,accuracy_m,event_hz,samples,max_gap_ms,gaps_over_100ms,left_max_deg,right_max_deg,forward_g,zero_status,zero_updates,zero_frozen,visible,record_event,event_reason',normalHeader=baseNormalHeader+',gps_fix_id,gps_elapsed_s,gps_heading_deg,gps_speed_kmh,bank_confidence'
const detailHeader='utc,elapsed_s,dt_s,phase,raw_ax,raw_ay,raw_az,raw_gyro_alpha,raw_gyro_beta,raw_gyro_gamma,frame_deg,polarity,ax,ay,az,gyro_alpha,gyro_beta,gyro_gamma,base_deg,pitch_rad,bias_deg_s,gravity_bank_deg,integrated_bank_deg,display_bank_deg,rest_s,correction_deg,speed_kmh,gps_lat,gps_lon,gps_accuracy_m,filter_version,gyro_x,gyro_y,gyro_z,bias_x,bias_y,bias_z,estimated_gravity_x,estimated_gravity_y,estimated_gravity_z,correction_mode,correction_gain,app_version,gps_fix_id,gps_heading_deg,gps_heading_source,gps_fix_age_s,gps_fix_accuracy_m,gps_fix_speed_kmh,platform_up_x,platform_up_y,platform_up_z,platform_up_age_s,bank_source,axis_mode,axis_confidence,axis_verified,axis_x,axis_y,axis_z,axis_sign_votes,t05_status,t05_window_s,t05_votes,t05_verified,t05_concentration,straight_status,straight_seconds,heading_span_deg,straight_offset_left_deg,forward_sign,gravity_bins,gravity_rms_mps2,gravity_halves_deg,record_event,event_reason,zero_status,zero_updates,zero_frozen,bank_max_trusted,t04_right_deg,c_right_deg,ride_right_deg,c_verified,c_confidence,c_votes,output_confidence'
let devEnabled=false,devTaps=0,devNoticeTimer
try{devEnabled=localStorage.getItem('bikelogger-dev')==='1';if($('detailEnabled'))$('detailEnabled').checked=localStorage.getItem('bikelogger-detail')==='1'}catch{}
function refreshDev(){if($('developerOptions'))$('developerOptions').hidden=!devEnabled;if($('detailEnabled'))$('detailEnabled').disabled=!!phase||(typeof vehicle!=='undefined'&&vehicle==='car')}
function devNotice(text){put('devNotice',text);if(typeof clearTimeout!=='undefined')clearTimeout(devNoticeTimer);if(typeof setTimeout!=='undefined')devNoticeTimer=setTimeout(()=>put('devNotice',''),1800)}
if($('versionTap'))$('versionTap').onclick=()=>{
 if(phase){devNotice('開発者モードの切替はSTOP後に行ってください');return}
 if(++devTaps<7)return
 devTaps=0;devEnabled=!devEnabled
 try{localStorage.setItem('bikelogger-dev',devEnabled?'1':'0')}catch{}
 refreshDev();devNotice(devEnabled?'開発者モード ON':'開発者モード OFF')
}
if($('detailEnabled'))$('detailEnabled').onchange=()=>{try{localStorage.setItem('bikelogger-detail',$('detailEnabled').checked?'1':'0')}catch{}}
refreshDev()
const isCarRide=()=>r?.vehicle==='car'&&!r.demo
const rideVoice=()=>typeof Voice!=='undefined'&&!preview&&!r?.demo?Voice:null

function captureDetail(t,dt,raw,rot,g,w,angle,integrated,correction){
 if(!r?.detail)return
 const p=prev
 const f=x=>finite(x)?Number(x).toFixed(6):''
 const out=attitude?.lastOutput,q=attitude?.model?.quality,axis=attitude?.axis?.axis,ride=out?.ride,up=attitude?.platform
 r.detail.append([new Date().toISOString(),f((t-r.idTime)/1000),f(dt),phase,f(raw.x),f(raw.y),f(raw.z),f(rot?.alpha),f(rot?.beta),f(rot?.gamma),r.frame,r.polarity,f(g.x),f(g.y),f(g.z),f(w?.z),f(w?.x),f(w?.y),f(base),f(r.pitch),f(bias),f(finite(base)?angle-base:null),f(integrated),f(bank),f(rest),f(correction),f(speed),f(p?.lat),f(p?.lon),f(p?.acc),FILTER_VERSION,f(w?.x),f(w?.y),f(w?.z),f(attitude?.bias.x),f(attitude?.bias.y),f(attitude?.bias.z),f(attitude?.g.x),f(attitude?.g.y),f(attitude?.g.z),attitude?.mode||phase,f(attitude?.gain),APP_VERSION,bankFix?.id??'',f(bankFix?.heading),bankFix?.headingSource??'',f(bankFix?t/1000-bankFix.t:null),f(bankFix?.accuracy),f(bankFix?.speed),
  f(up?.v[0]),f(up?.v[1]),f(up?.v[2]),f(up?t/1000-up.t:null),out?.source??'',out?.primary.mode??'',f(out?.primary.confidence),out?Number(out.verified):'',f(axis?.[0]),f(axis?.[1]),f(axis?.[2]),attitude?.axis?.votes??'',ride?.mode??'',f(ride?.window),f(ride?.votes),ride?Number(ride.verified):'',f(ride?.concentration),out?.status??'',f(out?.straightSec),f(out?.headingSpan),f(out?.offset),out?.forwardSign??'',f(q?.bins),f(q?.rms),f(q?.halves),'','',session?.status??'',session?.zeroCount??'',session?Number(session.frozen):'',trustedBank(t)?1:0,
  f(-out?.primary.bank),f(-out?.legacy?.bank),f(-ride?.bank),out?.legacy?Number(out.legacy.verified):'',f(out?.legacy?.confidence),attitude?.legacy?.axis.votes??'',f(out?.confidence)].join(','))
}
const detailRecorders=new Map(),normalRecorders=new Map()
const eventRecorders=new Map()
function newEvents(id,enabled){
 if(!enabled)return null
 const d=new DetailStore.Recorder('events:'+id);eventRecorders.set(id,d);return d
}
async function eventData(x){
 const d=eventRecorders.get(x.id)
 if(d)return d.parts()
 if(!x.extraCount)return {parts:[],count:0}
 const chunks=await DetailStore.driver.read('events:'+x.id)
 return {parts:chunks.map(c=>c.text),count:chunks.reduce((n,c)=>n+c.count,0)}
}
function newNormal(id,enabled){if(!enabled)return null;const d=new DetailStore.Recorder(-id);normalRecorders.set(id,d);return d}
function normalData(x){
 const d=normalRecorders.get(x.id)
 if(d)return d.parts()
 if(x.normalLog||x.normal)return DetailStore.driver.read(-x.id).then(chunks=>({parts:chunks.map(c=>c.text),count:chunks.reduce((n,c)=>n+c.count,0)}))
 const rows=x.rows||[];return Promise.resolve({parts:rows.map(row=>row+','.repeat(Math.max(0,22-row.split(',').length))+'\r\n'),count:rows.length})
}
function newDetail(id,enabled){
 if(!enabled)return null
 const recorder=new DetailStore.Recorder(id);detailRecorders.set(id,recorder);return recorder
}
function detailEvent(event,reason,t=now(),dt=null,zeroPose=null){
 if(!r?.detail)return
 const fields=detailHeader.split(','),row=fields.map(()=>''),set=(key,value)=>row[fields.indexOf(key)]=value
 set('utc',new Date().toISOString());set('elapsed_s',((t-r.idTime)/1000).toFixed(6));set('phase',phase)
 if(finite(dt))set('dt_s',dt.toFixed(6))
 if(zeroPose){set('ax',zeroPose.x.toFixed(8));set('ay',zeroPose.y.toFixed(8));set('az',zeroPose.z.toFixed(8));set('base_deg',base);set('pitch_rad',r.pitch);set('frame_deg',r.frame)}
 set('app_version',APP_VERSION);set('filter_version',FILTER_VERSION);set('zero_status',session?.status??'');set('zero_updates',session?.zeroCount??'');set('zero_frozen',session?Number(session.frozen):'')
 set('record_event',event);set('event_reason',String(reason).replace(/[\r\n,]/g,' '))
 r.detail.append(row.join(','))
}
function normalStatus(d){return d?.error||d?.dropped?'\n⚠ 通常ログの保存異常 '+(d.error||'')+(d.dropped?'／欠落 '+d.dropped+' 件':''):''}
function detailStatus(d){
 if(!d)return ''
 return '\n詳細ログ '+d.count.toLocaleString('ja-JP')+' 件（保存済 '+d.persisted.toLocaleString('ja-JP')+' 件）'+(d.error?'\n⚠ '+d.error+'。終了後にZIPを取得してください。':'')+(d.dropped?'\n⚠ 詳細ログ欠落 '+d.dropped.toLocaleString('ja-JP')+' 件（保存バッファ上限）':'')
}
function detailData(x){
 const d=detailRecorders.get(x.id)
 if(d)return d.parts()
 if(x.detailEnabled||x.detailCount||x.detail)return DetailStore.driver.read(x.id).then(chunks=>({parts:chunks.map(c=>c.text),count:chunks.reduce((n,c)=>n+c.count,0)}))
 return Promise.resolve({parts:[],count:0})
}
const logFolder=()=>typeof LogFolder==='undefined'?null:LogFolder
async function makeRideArchive(x,manual=false){
  const n=normalRecorders.get(x.id),d=detailRecorders.get(x.id)
  const normalMeta={expected:n?.count??x.normal?.count??x.rowCount??x.rows?.length??0,dropped:n?.dropped??x.normal?.dropped??x.rowDropped??0}
  const detailMeta={expected:d?.count??x.detail?.count??x.detailCount??0,dropped:d?.dropped??x.detail?.dropped??x.detailDropped??0}
  const e=eventRecorders.get(x.id),eventMeta={expected:e?.count??x.extraCount??0,dropped:e?.dropped??x.extraDropped??0}
  const results=await Promise.allSettled([normalData(x),detailData(x),eventData(x)])
  const data=results.map((r,i)=>({...(r.status==='fulfilled'?r.value:{parts:[],count:0}),...[normalMeta,detailMeta,eventMeta][i]}))
  if(!data.some(r=>r.count))throw Error('保存された走行データがありません。')
  if(results.some(r=>r.status==='rejected')||data.some(r=>r.count<r.expected||r.dropped)){
   if(!manual)throw Error('ログの一部が欠落しています')
   if(!confirm('一部のログが未保存・欠落、または読み出せません。取得できたデータでZIPを保存しますか？'))return
  }
  return RideZip.archiveWeb({id:x.id,version:APP_VERSION,filter:FILTER_VERSION,vehicle:x.vehicle||'bike',normal:data[0],detail:data[1],events:data[2],normalHeader:x.normalHeader||baseNormalHeader,detailHeader:x.detailHeader||detailHeader})
}
async function downloadRideZip(x,button){
 if(phase){alert('記録終了後にZIPを保存してください。');return}
 if(button.disabled)return
 const label=button.textContent;button.disabled=true;button.textContent='ZIP作成中…'
 try{
  const result=await makeRideArchive(x,true)
  if(!result)return
  const url=URL.createObjectURL(result.blob),a=document.createElement('a');a.href=url;a.download='BikeLoggerWeb_'+x.id+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch(e){alert('ZIPを作成できませんでした。ログは削除していません。 '+(e?.message||''))}
 finally{button.textContent=label;button.disabled=false}
}
function setForward(value){
 forward=value
 if(value!=null){
  r.accel=Math.max(r.accel||0,value)
  r.brake=Math.max(r.brake||0,-value)
 }
}
function updateG(){
 if(!$('gpin'))return
 const pin=$('gpin')
 pin.hidden=forward==null
 for(const key of ['accel','brake'])put(key,(key==='accel'?'A ':'B ')+(forward==null?'—':(r[key]||0).toFixed(2))+' G')
 if(!pin.hidden){
  const b=$('gauge').getBoundingClientRect?driveRect($('gauge')):null
  if(!b)return
  const scale=Math.min(b.width/360,b.height/285)
  pin.style.top=(b.height/2+(-10.5+Math.max(-1,Math.min(1,forward/.35))*70)*scale)+'px'
  pin.style.background=Math.abs(forward)<.02?'#52758b':forward>0?'#189dd8':'#ee9144'
 }
}
// Android MainActivity: 100 Hz longitudinal estimate, 30 Hz display,
// filter=0.8 previous + 0.2 current, clamp ±4 m/s² and deadband 0.08.
function vehicleMotion(t,g){
 if(!gyro||!attitude||t-lastGTime<10-1e-6)return
 lastGTime=t
 const [gx,gy,gz]=attitude.t02.model.up
 const u={x:gx,y:gy,z:gz},a=attitude.t02.axis,trust=a.axis&&a.confidence>=.55&&a.status!=='AXIS_UNCERTAIN'
 let f=trust?a.axis:null
 if(!f){
  const l=a.lateral,d=l[0]*u.x+l[1]*u.y+l[2]*u.z
  const [x,y,z]=[l[0]-d*u.x,l[1]-d*u.y,l[2]-d*u.z]
  f=[u.y*z-u.z*y,u.z*x-u.x*z,u.x*y-u.y*x]
 }
 const n=Math.hypot(...f);if(n<.8)return
 const sign=attitude.t02.forwardSign<0?-1:1
 const raw=sign*((g.x-9.80665*u.x)*f[0]+(g.y-9.80665*u.y)*f[1]+(g.z-9.80665*u.z)*f[2])/n
 gFilter=.8*gFilter+.2*Math.max(-4,Math.min(4,raw))
 if(t-lastGUi<33-1e-6)return
 lastGUi=t
 if(trust&&gProvisional){r.accel=r.brake=0;gFilter=0}
 gProvisional=!trust
 if(styleLearner&&trust&&speed>=15&&fix&&t-fix<=3500)styleLearner.observe(t-r.idTime,-gFilter/9.80665)
 setForward((Math.abs(gFilter)<.08?0:gFilter)/9.80665)
}
function seed(g,t){
 r.pitch=Math.atan2(g.z,g.y)
 attitude=AndroidBank.create(g,{x:0,y:0,z:0},t/1000)
 if(bankFix)AndroidBank.gps(attitude,bankFix)
 if(platformSample&&t/1000-platformSample.t<=.3)AndroidBank.orientation(attitude,platformSample.t,platformSample.up)
 base=attitude.base;bias=0;bank=0
}
function applyZero(p){
 if(!attitude)return
 AndroidBank.rezero(attitude,p,p.t)
 attitude.startPredictionValid=true
 r.pitch=Math.atan2(p.z,p.y);base=attitude.base
 bank=0;rest=0
 if(p.origin==='T07_STRAIGHT_PROVISIONAL_ZERO'){r.left=r.right=0;r.valid=false}
 detailEvent('zero',p.origin,p.t*1000,null,p)
 if(p.origin==='SHORT_STAND_ZERO'){
  r.liftSeconds=p.t-r.idTime/1000
  put('note','車体を起こした姿勢を仮設定済')
  return
 }
 if(p.origin==='AUTO_STAND_ZERO'){
  r.liftSeconds=p.t-r.idTime/1000
  put('note','車体を起こした姿勢を自動設定済')
  rideVoice()?.show('基準姿勢を更新しました。');return
 }
 put('note',p.origin==='T07_STRAIGHT_PROVISIONAL_ZERO'?'直線から仮ZEROを更新':p.origin==='MANUAL_TAP_ZERO'?'基準姿勢を再設定しました':'静止姿勢でZEROを更新しました（発進前は自動更新）')
}
function trustedBank(t){
 const f=bankFix,out=attitude?.lastOutput
 return !!(out?.verified&&out.primary.fresh&&f&&t/1000-f.t>=0&&t/1000-f.t<=2.5&&finite(f.speed)&&f.speed>=15&&finite(f.accuracy)&&f.accuracy<=25&&!imuGap)
}
const ctx=$('plot').getContext('2d')
function groundTransform(bankAngle,rect){
 const ratio=Math.min(rect.width/360,rect.height/285)
 const y=142.5+(222-142.5)*ratio*285/rect.height
 // Positive bank means the phone/tire leans right. The road is viewed
 // in the phone's rotating frame, so the horizon must rise to the right
 // (negative SVG rotation, since screen Y increases downward).
 const tilt=-Math.max(-75,Math.min(75,bankAngle))*rad
 // Approximate the rounded contact patch on the fixed tire.
 const drop=25*(1-Math.cos(tilt))/Math.cos(tilt)*ratio*285/rect.height
 const scale=(rect.width/360)/(rect.height/285)
 const v=Math.sin(tilt),u=Math.cos(tilt)
 return 'translate(180 '+(y+drop)+') matrix('+[u,v*scale,-v/scale,u,0,0].join(' ')+') translate(-180 -222)'
}
function render(){
 updateG()
 const a=bank??0
 const gauge=$('gauge')
 if(gauge?.getBoundingClientRect){
 const rect=driveRect(gauge)
 if(rect.width>0&&rect.height>0)$('ground').setAttribute('transform',groundTransform(a,rect))
 peakArc('lp',-1,r?.left||0);peakArc('rp',1,r?.right||0)
 }else if($('bike')){
  $('bike').setAttribute('transform','rotate('+Math.max(-65,Math.min(65,a))+' 170 185)')
 }
 put('angle',bank==null?'—':Math.abs(a).toFixed(1)+'°')
 put('hz',rate??'—');put('speed',speed==null?'—':Math.round(speed))
 put('distance',r?.points?(r.m/1000).toFixed(2):'—')
 for(const k of ['left','right'])put(k,r?.valid?r[k].toFixed(1)+'°':'—')
 ctx.clearRect(0,0,900,128);ctx.strokeStyle='#33424e';ctx.lineWidth=2
 ctx.beginPath();for(let y of [14,64,114]){ctx.moveTo(0,y);ctx.lineTo(900,y)}ctx.stroke()
 for(let i=1;i<trace.length;i++){
  const [t,b]=trace[i],[p,d]=trace[i-1]
  if(b==null||d==null||t-p>500)continue
  ctx.strokeStyle=b>=0?'#ff845b':'#61dcd1';ctx.lineWidth=4;ctx.beginPath()
  ctx.moveTo(900-(trace.at(-1)[0]-p)*.03,64-d);ctx.lineTo(900-(trace.at(-1)[0]-t)*.03,64-b);ctx.stroke()
 }
 if(typeof uiSync==='function')uiSync()
}
function reset(){
 r.polarity=0;r.frame=null;r.rollAxisAnnounced=false
 forward=null;departed=false;session=new AndroidSession.RideSession()
 last=0;lastGyroT=0;bank=null;gyro=false;rest=0;rate=null;events=[];attitude=null;platformSample=null;base=bias=null;r.pitch=null;phase='waiting';imuGap=false
 lastGTime=lastGUi=0;gFilter=0;gProvisional=true
 lastLogTime=-Infinity;lastLogBank=null;lastLogAxis=''
 put('note','記録開始／基準姿勢を自動学習');$('zero').disabled=false
}
// DeviceMotion axes follow the device, even when CSS is in landscape.
// Screen angle is counter-clockwise. Tilt.rates maps raw XYZ to screen axes.
function systemAngle(){
 const a=window.screen?.orientation?.angle
 const deg=finite(a)?a:finite(window.orientation)?window.orientation:0
 return (Math.round(deg/90)%4+4)%4
}
// Sensor frame is absolute. CSS compensates only for rotation the OS did not apply.
let displayTurnQ=0
const mount={accepted:null,locked:null,moving:0,last:null,g:null,candidate:null,since:0}
const gravitySign=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?-1:1
function frameAngle(){
 return mount.locked??mount.accepted??systemAngle()
}
function refreshMount(){
 if(!document.body)return
 const turn=(frameAngle()-systemAngle()+4)%4
 displayTurnQ=turn%2?turn:0
 document.body.classList.toggle('inverted',turn===2)
 document.body.classList.toggle('turnRight',turn===1)
 document.body.classList.toggle('turnLeft',turn===3)
}
function observeMount(a,t){
 if(!document.body||mount.locked!=null)return
 const dt=mount.last==null?Infinity:t-mount.last
 if(dt<=0)return
 if(dt>1000){mount.g=null;mount.candidate=null}
 mount.last=t
 const n=Math.hypot(a.x,a.y,a.z)
 if(n<7.5||n>12.5){mount.candidate=null;return}
 const k=Math.min(.45,Math.max(.02,1-Math.exp(-dt/240)))
 if(!mount.g)mount.g={x:a.x,y:a.y,z:a.z}
 else for(const key of ['x','y','z'])mount.g[key]+=k*(a[key]-mount.g[key])
 const {x,y,z}=mount.g,length=Math.hypot(x,y,z)
 const degrees=Math.atan2(x*gravitySign,y*gravitySign)/rad,nearest=Math.round(degrees/90)
 if(length<7.5||length>12.5||Math.hypot(x,y)<6||Math.abs(degrees-90*nearest)>29){
  mount.candidate=null;return
 }
 const q=(nearest+4)%4
 if(mount.candidate!==q){mount.candidate=q;mount.since=t}
 else if(t-mount.since>=900&&mount.accepted!==q){mount.accepted=q;refreshMount()}
}
function mountFix(gps,ageMs){
 if(mount.locked!=null||preview||!r||r.demo)return
 const good=ageMs<=4000&&finite(gps.accuracy)&&gps.accuracy<=20&&finite(gps.speed)
 mount.moving=good&&gps.speed>=4?mount.moving+1:0
 if(good&&(gps.speed>=10||mount.moving>=2)){
  mount.locked=frameAngle()
  refreshMount()
 }
}
function releaseMount(){
 mount.locked=null;mount.moving=0;mount.last=null;mount.candidate=null;mount.g=null
 refreshMount()
}
if(document.body){
 window.screen?.orientation?.addEventListener?.('change',refreshMount)
 window.addEventListener('orientationchange',refreshMount)
 window.addEventListener('resize',refreshMount)
 refreshMount()
}
// Canvas and gauge coordinates use the untransformed dimensions.
function driveRect(el){
 const r=el.getBoundingClientRect()
 return displayTurnQ?{width:r.height,height:r.width}:r
}
function screenAxes(x,y,q){
 switch(q){
  case 1:return [-y,x]
  case 2:return [-x,-y]
  case 3:return [y,-x]
  default:return [x,y]
 }
}
// DeviceOrientation Z-X-Y Euler angles => physical up in phone coordinates.
// Used only for independent yaw removal in T05, never as a bank measurement.
function orientationSample(e){
 if(!r||r.demo||isCarRide()||!phase||r.frame==null||![e.beta,e.gamma].every(finite))return
 const b=e.beta*rad,h=e.gamma*rad
 const [x,y]=screenAxes(-Math.sin(h)*Math.cos(b),Math.sin(b),r.frame)
 const up={x,y,z:Math.cos(h)*Math.cos(b)},t=now()/1000
 platformSample={t,up}
 if(gyro&&attitude&&phase==='live')AndroidBank.orientation(attitude,t,up)
}
function axisProgress(){
 const a=attitude?.axis
 if(!a?.axis)return '軸候補を学習中'
 if(a.pendingFlip)return '直立待ち'
 if(a.signLocked)return '軸の安定待ち'
 return '左'+a.left+' 右'+a.right+'（計'+a.votes+'）'
}
// Android CarG and CarStartReferencePolicy. Units: ms, m/s², degrees/s.
class CarMeter {
 constructor(start,reversed){
  this.start=start;this.reversed=reversed;this.arm=start
  this.last=-Infinity;this.output=-Infinity;this.window=[];this.filter=[]
  this.stops=0;this.previousStop=-Infinity;this.sample=null
  this.trace=[];this.peaks=Array(48);this.density=new Map();this.revision=0
 }
 recordG(point){
  const {t,f,right}=point
  while(this.trace.length&&t-this.trace[0].t>10000){
   const a=this.trace.shift()
   if(Math.hypot(a.f,a.right)<.035||Math.max(Math.abs(a.f),Math.abs(a.right))>.60)continue
   const cell=Math.round(24+a.f*40)*49+Math.round(24-a.right*40)
   this.density.set(cell,(this.density.get(cell)||0)+1);this.revision++
  }
  this.trace.push(point)
  const radius=Math.hypot(f,right)
  if(radius<=.025)return
  const bin=Math.min(47,Math.floor((Math.atan2(f,right)+Math.PI)*24/Math.PI))
  if(radius>(this.peaks[bin]?.radius||0)){this.peaks[bin]={f,right,radius};this.revision++}
 }
 stationary(t){
  return this.gps&&t>=this.gps.t*1000&&t-this.gps.t*1000<=3000&&this.gps.speed>=0&&this.gps.speed<=2.16
 }
 requestReference(t){
  if(!this.stationary(t))return false
  this.manual=true;this.arm=t;this.window=[]
  return true
 }
 fix(p){
  const valid=finite(p.speed)&&finite(p.accuracy)&&p.accuracy>=0&&p.accuracy<=15
  this.gps=valid?p:null
  if(!valid||p.speed>1.62){this.stops=0;return}
  const gap=p.t-this.previousStop
  this.stops=gap>=.65&&gap<=2.5?this.stops+1:1
  this.previousStop=p.t
  if(!this.ref&&this.stops>=2&&p.t*1000-this.arm>10000)this.arm=p.t*1000
 }
 capture(q){
  const a=this.window,n=a.length
  const mean=[0,1,2].map(i=>a.reduce((sum,v)=>sum+v[i],0)/n)
  const mag=Math.hypot(...mean)
  if(mag<8||mag>11.5||a.reduce((s,v)=>s+Math.hypot(...v)**2,0)/n-mag*mag>.81)return
  const up=mean.map(v=>v/mag)
  const project=v=>{const d=v.reduce((s,x,i)=>s+x*up[i],0);return v.map((x,i)=>x-d*up[i])}
  let axis=project([[0,1,0],[-1,0,0],[0,-1,0],[1,0,0]][q])
  if(Math.hypot(...axis)<.35)axis=project([0,0,1])
  const length=Math.hypot(...axis)
  if(length<.35)return
  const sign=this.reversed!==(q%2===0)?-1:1
  const front=axis.map(x=>x*sign/length),[x,y,z]=front,[u,v,w]=up
  this.ref={mean,front,right:[y*w-z*v,z*u-x*w,x*v-y*u]}
  this.filter=[];this.sample=null;this.manual=false;this.trace=[]
  return true
 }
 add(t,q,a,rot){
  const gap=t-this.last
  if(this.frame!==q||gap>500||gap<0){
   if(this.frame!=null&&this.frame!==q){this.ref=null;this.arm=t;this.stops=0}
   this.frame=q;this.window=[];this.filter=[];this.sample=null;this.output=-Infinity
  }else if(gap<20)return
  this.last=t
  if(this.manual&&(!this.stationary(t)||t-this.arm>10000)){this.manual=false;this.window=[]}
  if(!this.ref||this.manual){
   const mag=Math.hypot(...a)
   const spin=rot&&[rot.alpha,rot.beta,rot.gamma].every(finite)?Math.hypot(rot.alpha,rot.beta,rot.gamma)*rad:Infinity
   const v=this.gps&&t-this.gps.t*1000<=3000?this.gps.speed/3.6:null
   const stopped=(v!=null&&v<=.60)||(t-this.start<=4000&&(v==null||v<2))
   if(!stopped||t-this.arm>10000||mag<8||mag>11.5||spin>=.12){this.window=[];return}
   if(!this.window.length)this.since=t
   this.window.push(a)
   if(t-this.since<1000||this.window.length<35)return
   const ok=this.capture(q);this.window=[]
   if(!ok)return
  }
  if(t-this.output<100)return
  this.output=t
  const project=axis=>Math.max(-2.5,Math.min(2.5,axis.reduce((s,x,i)=>s+x*(a[i]-this.ref.mean[i]),0)/9.80665))
  this.filter.push([project(this.ref.front),project(this.ref.right)])
  if(this.filter.length>3)this.filter.shift()
  const avg=i=>this.filter.reduce((s,v)=>s+v[i],0)/this.filter.length
  const [rawF,rawRight]=this.filter.at(-1)
  const f=avg(0),right=avg(1)
  if(this.filter.length===3){
   if(this.maxF==null||Math.abs(f)>Math.abs(this.maxF))this.maxF=f
   if(this.maxRight==null||Math.abs(right)>Math.abs(this.maxRight))this.maxRight=right
  }
  this.sample={t,f,right,rawF,rawRight}
  this.recordG(this.sample)
 }
 current(t){return this.sample&&t-this.sample.t<500?this.sample:null}
}
function carMotion(e){
 const a=e.accelerationIncludingGravity,t=now()
 if(!a||![a.x,a.y,a.z].every(finite))return
 observeMount(a,t)
 if(!e.rotationRate||![e.rotationRate.alpha,e.rotationRate.beta,e.rotationRate.gamma].every(finite))r.noGyro=true
 else r.noGyro=false
 const q=frameAngle()
 r.frame=q;r.first??=t;r.latest=t;r.samples++;events.push(t)
 r.meter.add(t,q,[a.x,a.y,a.z],e.rotationRate)
}
function motion(e){
 if(!r||r.demo||!phase)return
 if(isCarRide())return carMotion(e)
 const t=now(),raw=e.accelerationIncludingGravity,rot=e.rotationRate
 if(!raw||![raw.x,raw.y,raw.z].every(finite))return
 observeMount(raw,t)
 const q=frameAngle()
 if(r.frame!==q&&!(r.frame!=null&&departed)){
  if(r.frame!=null){detailEvent('orientation','pre_departure_rotation',t);attitude=null;session.still.reset();session.stand.reset();session.straight.reset();session.zeroCount=0;session.prior=null;session.shortActive=false;session.status='PROVISIONAL';platformSample=null}
  r.frame=q;r.polarity=0
 }
 if(typeof showStandTilt==='function'&&showStandTilt())updateStandTilt(raw,rot,finite(e.timeStamp)&&e.timeStamp>0?e.timeStamp:t,r.frame)
 const [x,y]=screenAxes(raw.x,raw.y,r.frame)
 const sign=r.polarity||Math.sign(y)||1
 const g={x:x*sign,y:y*sign,z:raw.z*sign}
 if(Math.hypot(g.x,g.y,g.z)<2)return
 const ok=!!(rot&&[rot.alpha,rot.beta,rot.gamma].every(finite)),w=ok?Tilt.rates(rot,r.frame):null
 const dt=last?(t-last)/1000:0;last=t
 events.push(t);r.samples++;r.first??=t;r.latest=t
 if(dt>.1)r.gaps++
 r.gap=Math.max(r.gap,dt*1000)
 const angle=Tilt.angle(g)
 r.polarity=sign
 if(!attitude&&Math.hypot(g.x,g.y,g.z)>=4){seed(g,t);detailEvent('zero','T07_INITIAL_IMU_PROVISIONAL',t,null,g)}
 if(!attitude)return
 // Native sensor fusion skips gyro intervals >100 ms, rather than ending
 // recording or resetting ZERO. Web logs the gap and resumes on fresh data.
 if(dt>.1){detailEvent('gap','sensor_gap',t,dt);session.still.reset();attitude.startPredictionValid=false}
 if(!ok){
  if(gyro&&!imuGap)detailEvent('gap','gyro_missing',t,dt)
  gyro=false;imuGap=true;attitude.startPredictionValid=false;bank=null;forward=null;phase='live'
  captureDetail(t,dt,raw,rot,g,w,angle,null,null)
  return
 }
 if(imuGap){detailEvent('resume','motion_available',t);session.still.reset();imuGap=false}
 gyro=true;phase='live'
 const gyroDt=lastGyroT?(t-lastGyroT)/1000:0;lastGyroT=t
 const estimate=AndroidBank.step(attitude,g,w,t/1000,gyroDt<=.1?gyroDt:0,false,!session.frozen&&session.zeroCount>0)
 bank=estimate.bank;rest=attitude.rest
 const manual=session.tap!=null,p=session.add(t/1000,g,w,attitude.startPredictionValid?attitude.model.up:null)
 if(p){if(manual)r.manualDisplayZero=true;applyZero(p)}
 if(session.rejectedZero)detailEvent('zero_rejected','PRE_RIDE_GYRO_MISMATCH_'+session.rejectedZero.discrepancy.toFixed(2)+'deg',t,null,session.rejectedZero)
 bias=attitude.bias.y*Math.sin(r.pitch)-attitude.bias.z*Math.cos(r.pitch)
 captureDetail(t,dt,raw,rot,g,w,angle,estimate.integrated,estimate.correction)
 vehicleMotion(t,g);peaks(t)
 const voice=rideVoice()
 if(voice){
  const out=attitude.lastOutput
  if(!r.rollAxisAnnounced&&out?.verified&&out.confidence>=.60){r.rollAxisAnnounced=true;voice.show('ロール軸を設定しました。')}
  voice.bankResult(voice.detector.onBank(t,bank,!!(out?.verified&&out.confidence>=.70&&speed>=15)))
 }
}
function peaks(t=now()){
 if(bank==null||(!r.demo&&!trustedBank(t)))return
 styleLearner?.observeBank(t-r.idTime,bank)
 if(r.extra&&(-bank>r.left||bank>r.right)){
  const out=attitude.lastOutput
  r.extra.append(['B',Math.round((t-r.idTime)*1000),-bank,out.source,out.confidence,bank<0?'MAX_LEFT':'MAX_RIGHT'].join(','))
 }
 r.valid=true;r.left=Math.max(r.left,-bank);r.right=Math.max(r.right,bank)
}
const forecast=typeof DepartureWeather==='undefined'?null:DepartureWeather.controller({
 request:(url,options)=>fetch(url,options),
 report:text=>{put('weatherStatus',text);$('weatherStatus').hidden=!text},
 speak:text=>Voice.weather(text)
})
if(forecast){
 const box=$('weatherEnabled')
 try{box.checked=localStorage.getItem('blvoice:weather')!=='false'}catch{}
 box.onchange=()=>{
  try{localStorage.setItem('blvoice:weather',String(box.checked))}catch{}
  if(!box.checked){forecast.stop();$('weatherStatus').hidden=true}
 }
}
function position(p){
 const {latitude:lat,longitude:lon,accuracy:acc,speed:v,heading:course}=p.coords
 if(bankFix&&finite(p.timestamp)&&finite(bankFix.timestamp)&&p.timestamp<=bankFix.timestamp)return
 const received=now(),previousFix=bankFix
 speed=finite(v)&&v>=0?v*3.6:null
 const ageMs=finite(p.timestamp)&&p.timestamp>1e12?Math.max(0,Date.now()-p.timestamp):0
 const gps={id:++gpsFixId,t:(received-ageMs)/1000,timestamp:p.timestamp,lat,lon,accuracy:acc,speed,heading:course}
 const h=AndroidBank.heading(gps,previousFix)
 gps.heading=h.value;gps.headingSource=h.source
 bankFix=gps
 mountFix(gps,ageMs)
 if(isCarRide())r.meter.fix(gps)
 if(attitude)AndroidBank.gps(attitude,gps)
 const voice=rideVoice()
 if(voice&&!isCarRide()){
  const spoken=voice.detector.onGps(gps.t*1000,v,course,finite(v)&&finite(course)&&finite(acc)&&acc<=25&&received-gps.t*1000<=2000)
  const out=attitude?.lastOutput
  try{voice.radiusFix(gps,bank,!!(out?.verified&&out.confidence>=.70&&out.primary?.fresh&&speed>=15&&received-gps.t*1000<=2000))}catch(e){console.warn("radius display:",e)}
  voice.bankResult(spoken)
 }
 if(typeof RideMap!=='undefined')try{RideMap.fix(gps,h.value,!preview)}catch(e){console.warn('map display:',e)}
 const stoppedBefore=session?.stopConfirmed
 if(session&&received/1000-gps.t<=4){const was=departed,p=session.fix(gps);departed=session.frozen;if(!was&&departed){detailEvent('departure',session.status);if(session.zeroCount)rideVoice()?.show('基準姿勢を設定しました。');put('note',session.zeroCount?'発進検出：基準姿勢固定':'発進検出：記録継続／自動学習')}if(p)applyZero(p)}
 if(forecast&&!preview&&!r.demo)forecast.fix(gps,received/1000)
 if(!finite(acc)||acc>50){gpsText='GPS 精度不足';speed=null;return}
 const point={lat,lon,acc,t:p.timestamp,gpsId:gps.id,gpsElapsed:gps.t-r.idTime/1000,gpsHeading:finite(course)?course:null,gpsSpeed:gps.speed}
 const ms=Math.round(point.gpsElapsed*1000)
 if(r.extra&&ms>=0&&ms>(r.lastEventMs??-1)&&finite(lat)&&finite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&!(stoppedBefore&&session?.stopConfirmed)){
  r.extra.append(['G',ms,lat,lon,speed??'NaN',acc,point.gpsHeading??'NaN','NaN',Math.round(point.gpsElapsed*1e6)].join(','))
  r.lastEventMs=ms
 }
 if(prev&&!preview){
  const dt=(point.t-prev.t)/1000
  const d=6371000*rad*Math.hypot(lat-prev.lat,(lon-prev.lon)*Math.cos(lat*rad))
  if(dt>0&&dt<=15&&d/dt<100&&d>Math.max(2,acc*.4)&&(speed==null||speed>2))r.m+=d
  else if(dt<=15&&d<=Math.max(2,acc*.4)&&speed==null){fix=now();return}
 }
 prev=point;fix=received;r.points++;gpsText='GPS ±'+Math.round(acc)+' m'
 if(isCarRide()&&phase==='waiting'){phase='live';put('note','GPS記録中')}
 if(!preview&&session&&stoppedBefore!==session.stopConfirmed){detailEvent('gps_stop',session.stopConfirmed?'STOP_START':'STOP_END');tick(true,'gps_stop',session.stopConfirmed?'STOP_START':'STOP_END')}
}
const prefix='blweb1:',saveIntervalSec=5
// A single local interruption marker, without coordinates, route or ride ID.
const interruptionKey='bl-last-interruption'
try{
 const prior=localStorage.getItem(interruptionKey),line=$('rideDiagnostic')
 if(line&&prior&&/^BL-[A-Z_]+-[0-9]+$/.test(prior)){
  line.textContent=prior+(document.wasDiscarded?'-DISCARD':'')
  line.hidden=false
  localStorage.removeItem(interruptionKey)
 }
}catch{}
function interruption(code){
 try{
  if(code)localStorage.setItem(interruptionKey,'BL-'+code+'-'+Math.floor(r.seconds||0))
  else localStorage.removeItem(interruptionKey)
 }catch{}
}
// Only a successfully flushed normal ride can replace the previous rolling ride.
// Legacy, imported, interrupted and explicitly archived rides are never selected.
async function rotateRide(x){
 if(!x.overwrite||!x.normal?.persisted||x.demo||x.deleted)return
 const key='blLatestComplete'
 try{
  const id=Number(localStorage.getItem(key))
  const prior=JSON.parse(localStorage.getItem(prefix+id)||'null')
  localStorage.setItem(key,String(x.id))
  if(!Number.isSafeInteger(id)||id<=0||id===x.id||prior?.id!==id||prior.overwrite!==true||!prior.normalLog)return
  localStorage.removeItem(prefix+id)
  await Promise.all([id,-id,'events:'+id].map(part=>DetailStore.driver.remove(part)))
 }catch{/* A storage failure must not undo the newly saved ride. */}
}
function save(x=r){
 if(x.deleted||x.extra?.deleted||x.detail?.deleted||x.normal?.deleted)return
 try{
  const {detail,normal,extra,rows,meter,carSample,loggedCarTime,...summary}=x
  if(extra){summary.extraCount=extra.count;summary.extraDropped=extra.dropped}
  if(normal){summary.normalLog=true;summary.rowCount=normal.count;summary.rowPersisted=normal.persisted;summary.rowDropped=normal.dropped}else summary.rows=rows||[]
  if(detail){summary.detailEnabled=true;summary.detailCount=detail.count;summary.detailPersisted=detail.persisted;summary.detailDropped=detail.dropped;summary.detailHeader=detailHeader}
  localStorage.setItem(prefix+x.id,JSON.stringify(summary));if(x===r)saved=true;return true
 }catch{if(x===r)saved=false;return false}
}
function tick(force=false,event='',reason=''){
 if(!phase)return
 const t=now(),s=(t-r.idTime)/1000
 r.seconds=s;put('time',clock(s))
 forecast?.expire(t/1000)
 if(forecast&&!preview&&!r.demo&&bankFix&&!document.hidden&&t/1000-bankFix.t<=4){
  const ready=isCarRide()?bankFix.speed>=10&&bankFix.accuracy<=25:departed&&session?.zeroCount>0
  forecast.deliver(ready&&!NavUI.weatherBlocked)
 }
 if(r.demo){
  bank=33*Math.sin(s*1.02)*Math.cos(s*.29);speed=48+12*Math.sin(.8*s);r.m+=speed*(t-r.tick)/3600;r.points=1;setForward(.22*Math.sin(s*1.7));peaks()
 }else{
  if(!isCarRide()&&s>5&&!last){put('note','モーション未取得。ブラウザのセンサー権限を確認してください')}
  if(!isCarRide()&&last&&t-last>1000&&!imuGap){imuGap=true;bank=forward=null;detailEvent('gap','sensor_timeout',t,(t-last)/1000);put('note','センサー更新待ち／記録継続・自動再開')}
  while(events.length&&events[0]<t-2000)events.shift()
  rate=events.length>1?Math.round((events.length-1)*1000/(events.at(-1)-events[0])):null
  if(fix&&t-fix>6000){speed=null;gpsText='GPS 更新待ち';if(session)session.stopConfirmed=false}
 }
 if(isCarRide()){
  r.carSample=r.meter.current(t)
  forward=r.carSample?.f??null
 }
 r.tick=t
 const mode=r.demo?'デモ':isCarRide()?'CAR GPS':imuGap?'センサー更新待ち':phase==='live'?(gyro?'加速度＋ジャイロ':'ジャイロ未取得'):'未取得'
 put('imu',(isCarRide()?(r.carSample?'GPS＋前後・左右G':'GPS／G基準待ち'):'IMU　'+mode)+(session?' ／ ZERO '+(session.frozen?(session.zeroCount?'固定':'仮'):'自動更新'):'')+(r.frame==null?'':' ／ '+(r.frame%2?'横':r.frame===2?'縦180°':'縦'))+(!r.demo&&gyro&&phase==='live'?(attitude?.lastOutput?.verified?' ／ 軸確定 '+attitude.lastOutput.source:' ／ '+axisProgress()+'（仮）'):''))
 r.avg=r.latest>r.first?((r.samples-1)*1000/(r.latest-r.first)).toFixed(1):null
 put('stats',r.demo?'デモ用の模擬データです。保存されません。':gpsText+'　／　'+(wake?'画面維持中':'画面維持なし')+(isCarRide()?'\nGPS記録 '+r.points+' 件':'\n平均 '+(r.avg??'—')+' Hz　最大間隔 '+Math.round(r.gap)+' ms　100 ms超 '+r.gaps+' 回')+(saved?'':'\n保存不可。停止後に ZIP をダウンロードしてください。')+normalStatus(r.normal)+detailStatus(r.detail))
 trace.push([t,bank]);while(trace.length&&trace[0][0]<t-30000)trace.shift()
 if(!document.hidden&&event!=='lifecycle')render()
 const logAxis=attitude?.lastOutput?.source+':'+attitude?.lastOutput?.primary.mode
 if(!preview&&!r.demo&&(force||(!session?.stopConfirmed||r.detail)&&(s>=r.next||r.carSample&&r.carSample.t!==r.loggedCarTime||(t-lastLogTime>=100-1e-6&&(finite(bank)&&(!finite(lastLogBank)||Math.abs(bank-lastLogBank)>=.5)||logAxis!==lastLogAxis||mode!==normalMode||!!r.detail))))){
  const p=fix&&t-fix<6000?prev:null
  r.normal.append([new Date().toISOString(),s.toFixed(2),mode,bank?.toFixed(2),speed?.toFixed(1),r.m.toFixed(1),p?.lat,p?.lon,p?.acc,rate,r.samples,Math.round(r.gap),r.gaps,r.valid?r.left.toFixed(2):null,r.valid?r.right.toFixed(2):null,(isCarRide()?r.carSample?.rawF:forward)?.toFixed(isCarRide()?5:3),session?.status??'',session?.zeroCount??'',session?.frozen?1:0,document.hidden?0:1,event,String(reason).replace(/[\r\n,]/g,' '),p?.gpsId,p?.gpsElapsed>=0?p.gpsElapsed.toFixed(6):'',p?.gpsHeading,p?.gpsSpeed,finite(bank)&&finite(attitude?.lastOutput?.confidence)?attitude.lastOutput.confidence.toFixed(4):'',...(isCarRide()?[r.carSample?.rawRight.toFixed(5)]:[])].join(','))
  r.loggedCarTime=r.carSample?.t;r.next=s+1;lastLogTime=t;lastLogBank=bank;lastLogAxis=logAxis;normalMode=mode
 }
 if(!preview&&!r.demo&&(s>=r.flush||event==='lifecycle')){if(event!=='stop')interruption(event==='lifecycle'?reason:'LIVE')
  r.flush=s+saveIntervalSec;r.detail?.flush();r.normal?.flush();r.extra?.flush();save()}
}
async function begin(demo,checking=false){
 if(phase)return
 const carMode=typeof vehicle!=='undefined'&&vehicle==='car'
 if(!demo&&carMode&&checking)return
 $('rideSaved').hidden=true
 preview=checking;departed=false
 if(typeof RideMap!=='undefined')try{RideMap.start(!demo&&!checking)}catch(e){console.warn('map display:',e)}
 mount.moving=0
 const id=rideId(),overwrite=logFolder()?.overwrite!==false
 r={id,overwrite,vehicle:carMode?'car':'bike',normalHeader:carMode?normalHeader+',right_g':normalHeader,idTime:now(),tick:now(),demo,seconds:0,extra:newEvents(id,!demo&&!checking),normal:newNormal(id,!demo&&!checking),detail:newDetail(id,!carMode&&!checking&&!demo&&devEnabled&&$('detailEnabled')?.checked),rows:[],m:0,left:0,right:0,points:0,samples:0,gaps:0,gap:0,next:0,flush:saveIntervalSec}
 const current=r
 for(const d of [r.detail,r.normal,r.extra])if(d)d.onCommitted=()=>save(current)
 trace=[];speed=prev=null;fix=0;bankFix=null;gpsFixId=0;reset();if(isCarRide()){r.meter=new CarMeter(r.idTime,!!$('carReverse')?.checked);session=null;$('zero').disabled=true;put('note','GPS記録・ナビ開始／測位待ち')}refreshDev();if(!demo&&!checking){detailEvent('start','USER_BUTTON');interruption('LIVE');save();rideVoice()?.start();forecast?.start(r.idTime/1000,$('weatherEnabled').checked);if(typeof NavUI!=='undefined')try{if(!isCarRide()&&typeof TrafficCore!=='undefined'&&typeof CurveUI!=='undefined'&&CurveUI.learn)styleLearner=new TrafficCore.RidingStyleLearner();NavUI.start()}catch(e){console.warn('nav start:',e)}}
 put('state',demo?'● DEMO':preview?'準備中':'● REC')
 if(!preview){put('start','STOP');$('start').classList.add('stop')}
 gpsText='GPS 待機中'
 if(demo){phase='demo';put('note','デモ走行　／　実測するにはデモを終了してください')}
 timer=setInterval(()=>tick(),100);tick(!demo&&!checking,!demo&&!checking?'start':'',!demo&&!checking?'USER_BUTTON':'')
 if(demo)return
 const active=()=>r===current&&phase
 requestWake()
 try{
  // Both permission requests start from the same user gesture on iOS.
  const motionAccess=window.DeviceMotionEvent?.requestPermission?window.DeviceMotionEvent.requestPermission():null
  let orientationAccess=null
  try{if(!carMode)orientationAccess=window.DeviceOrientationEvent?.requestPermission?Promise.resolve(window.DeviceOrientationEvent.requestPermission()).catch(()=>null):null}catch{}
  if(motionAccess&&await motionAccess!=='granted')throw Error()
  if(!active())return
  window.addEventListener('devicemotion',motion)
  if(orientationAccess)orientationAccess.then(result=>{if(active()&&result==='granted')window.addEventListener('deviceorientation',orientationSample)})
  else if(!carMode)window.addEventListener('deviceorientation',orientationSample)
 }catch{if(!active())return;phase='waiting';if(carMode)r.noMotion=true;put('note','モーション権限なし。GPS のみ利用できます')}
 if(navigator.geolocation)watch=navigator.geolocation.watchPosition(p=>{if(active())position(p)},e=>{if(active())gpsText=e.code===1?'GPS 権限なし':'GPS 未取得'},{enableHighAccuracy:true,maximumAge:0,timeout:15000})
 else gpsText='GPS 非対応'
}
let styleLearner=null
// A browser copy is complete. Offer explicit exports without prompting on STOP.
function showSavedRide(ride){
 const card=$('rideSaved'),retry=$('savedRetry'),download=$('savedDownload')
 const info=text=>put('savedInfo',text)
 info('ブラウザ内に保存済みです。指定フォルダにも保存するには「保存先にZIP保存」を押してください。')
 retry.hidden=false;retry.disabled=false;download.disabled=false;card.hidden=false
 $('savedClose').onclick=()=>{card.hidden=true}
 const current=()=>!phase&&r===ride&&!ride.deleted&&!card.hidden
 download.onclick=async()=>{
  if(!current()||download.disabled)return
  retry.disabled=true
  try{await downloadRideZip(ride,download)}
  finally{if(current())retry.disabled=false}
 }
 retry.onclick=async()=>{
  if(!current()||retry.disabled)return
  const send=logFolder()?.reserve(ride)
  retry.disabled=download.disabled=true
  info('ZIP保存中…')
  const ok=send&&await send(()=>makeRideArchive(ride))
  if(!current())return
  retry.disabled=download.disabled=false
  if(ok){
   retry.hidden=download.hidden=true
   info('保存完了')
  }else info('フォルダに保存できませんでした。ZIPをダウンロードするか、設定で保存先を選び直してください。')
 }
 download.hidden=false
}
function stop(reason){
 if(!phase)return
 if(styleLearner){
  if(reason==='USER_BUTTON')CurveUI.learnedStyle(styleLearner.result(now()-r.idTime,CurveUI.settings()))
  styleLearner=null
 }
 forecast?.stop()
 clearInterval(timer);tick(true,'stop',reason);detailEvent('stop',reason);phase=''
 if(!r.demo&&!preview&&typeof NavUI!=='undefined')try{NavUI.stop()}catch(e){console.warn('nav stop:',e)}
 window.removeEventListener('devicemotion',motion)
 window.removeEventListener('deviceorientation',orientationSample)
 if(watch!=null)navigator.geolocation.clearWatch(watch)
 watch=null;wake?.release();wake=null
 if(typeof RideMap!=='undefined')try{RideMap.finish()}catch(e){console.warn('map display:',e)}
 $('zero').disabled=true
 put('start','START');$('start').classList.remove('stop')
 refreshDev()
 releaseMount()
 if(r.demo||preview){preview=false;forward=null;r=null;put('note','端末を固定し START');bank=speed=rate=null;trace=[];render();put('time','00:00:00');put('imu','IMU　未測定');put('stats','直近30秒の傾き　／　上が右、下が左');put('state','● 待機中');put('note','計測準備でセンサー確認 ／ START で記録');if(typeof uiSync==='function')uiSync();return}
 r.reason=reason==='USER_BUTTON'?'停止':reason
 const ended=r
 interruption(null)
 if(!r.samples&&!r.points){put('state','● データなし');put('note','センサー・GPS とも未取得のため保存しませんでした');try{localStorage.removeItem(prefix+r.id)}catch{};ended.deleted=true;rideVoice()?.clear();rideVoice()?.show('保存に失敗しました。');detailRecorders.delete(ended.id);ended.detail?.remove().catch(()=>{});eventRecorders.delete(ended.id);ended.extra?.remove().catch(()=>{});normalRecorders.delete(ended.id);ended.normal?.remove().catch(()=>{});if(typeof uiSync==='function')uiSync();return}
 rideVoice()?.stop();save();put('state','● 記録終了');put('note',(reason==='USER_BUTTON'?'停止':reason)+(saved?'　／　記録を保存しています':'　／　保存できません。今すぐ ZIP を取得してください')+(ended.detail?.error?'　／　詳細を含むZIPを今すぐ取得してください':''))
 const exportZip=reason==='USER_BUTTON'?logFolder()?.reserve(ended,true):null
 Promise.all([ended.normal?.flush(),ended.detail?.flush(),ended.extra?.flush()]).then(async()=>{
  const external=exportZip?await exportZip(()=>makeRideArchive(ended)):null
  if(ended.deleted||ended.extra?.deleted||ended.detail?.deleted||ended.normal?.deleted)return
  const metadataSaved=save(ended)
  if(ended.detail&&!ended.detail.error&&!ended.detail.rows.length)detailRecorders.delete(ended.id)
  if(ended.extra&&!ended.extra.error&&!ended.extra.rows.length)eventRecorders.delete(ended.id)
  if(ended.normal&&!ended.normal.error&&!ended.normal.rows.length)normalRecorders.delete(ended.id)
  const ok=metadataSaved&&[ended.normal,ended.detail,ended.extra].filter(Boolean).every(d=>!d.error&&!d.dropped&&!d.rows.length&&d.persisted===d.count)
  if(ok&&external!==false)await rotateRide(ended)
  if(r===ended&&!phase){
   if(external===false&&ok)showSavedRide(ended)
   const message=external===false?(ok?'走行ログはLogViewerで確認できます。':'保存に失敗しました。'):
    external&&!ok?'ZIPを保存しました。ブラウザ内の保存に失敗しました。':ok?'記録を保存しました。':'保存に失敗しました。'
   rideVoice()?.show(message);put('note',message)
   put('stats',(normalStatus(ended.normal)+detailStatus(ended.detail)).trim());historyList()
  }
 })
 if(typeof uiSync==='function')uiSync()
 historyList()
}
let logRequest=0
async function loadStoredRide(x,automatic=false){
 const ticket=++logRequest
 try{
  const data=await normalData(x)
  if(ticket!==logRequest||!$('viewer').open)return
  if(!data.count)throw Error()
  openReplay({...x,rows:data.parts.join('').trimEnd().split(/\r?\n/)})
 }catch{
  if(ticket!==logRequest||!$('viewer').open)return
  if(automatic)$('logListPanel').hidden=false
  else alert('走行ログを読み出せませんでした。')
 }
}
function historyList(){
 const list=$('logs');list.replaceChildren()
 let all=[]
 try{for(const k of Object.keys(localStorage))if(k.startsWith(prefix))all.push(JSON.parse(localStorage.getItem(k)))}catch{}
 if(r&&!r.demo&&!r.deleted&&(!saved||r.normal?.count||r.detail?.count)){all=all.filter(x=>x.id!==r.id);all.push(r)}
 put('count',all.length+' 件')
 for(const x of all.sort((a,b)=>b.id-a.id)){
  const el=document.createElement('div');el.className='log'
  const row=document.createElement('div');row.className='row'
  row.textContent=new Date(x.id).toLocaleString('ja-JP')+'　'+clock(x.seconds)+(x.vehicle==='car'?'　CAR GPS':'')
  if($('playback')&&(x.rows?.length||x.normal||x.normalLog)){
   const replay=document.createElement('button')
   replay.textContent='再生';replay.onclick=()=>loadStoredRide(x)
   row.append(replay)
  }
  const detailCount=x.detail?.count??x.detailCount??0
  if(typeof RideZip!=='undefined'&&(x.rows?.length||x.normal||x.normalLog||detailCount||x.detail||x.detailEnabled)){
   if(logFolder()?.chosen){
    const retry=document.createElement('button');retry.textContent='保存先にZIP保存'
    retry.onclick=async()=>{
     if(phase||logFolder().busy)return
     const send=logFolder().reserve(x)
     if(!send)return
     retry.disabled=true
     const ok=await send(()=>makeRideArchive(x))
     retry.disabled=false;retry.textContent=ok?'ZIP保存完了':'保存失敗・再試行'
    }
    row.append(retry)
   }
   const b=document.createElement('button');b.textContent=detailCount||x.detail||x.detailEnabled?'ZIP（詳細）':'ZIP';b.onclick=()=>downloadRideZip(x,b);row.append(b)
  }
  for(const name of [...(typeof BikeMap!=='undefined'?['KML']:[]),'削除']){
   const b=document.createElement('button');b.textContent=name
   b.onclick=async()=>{
    if(name==='削除'){
     if(logFolder()?.writing(x.id)){alert('ZIP保存中です。');return}
     if(r?.id===x.id&&phase){alert('記録終了後に削除してください。');return}
     if(!confirm('このログを削除しますか？'))return
     if($('playback')){closeReplay();$('logListPanel').hidden=false}
     try{localStorage.removeItem(prefix+x.id)}catch{}
     if(r?.id===x.id){$('rideSaved').hidden=true;r.deleted=true;saved=true}
     const d=detailRecorders.get(x.id);if(d)d.deleted=true;detailRecorders.delete(x.id)
     if(detailCount||x.detailEnabled||x.detail)(d?d.remove():DetailStore.driver.remove(x.id)).catch(()=>alert('一部の詳細データを削除できませんでした。'))
     const e=eventRecorders.get(x.id);if(e)e.deleted=true;eventRecorders.delete(x.id)
     if(e||x.extraCount!=null)(e?e.remove():DetailStore.driver.remove('events:'+x.id)).catch(()=>alert('GPS・最大角ログを削除できませんでした。'))
     const n=normalRecorders.get(x.id);if(n)n.deleted=true;normalRecorders.delete(x.id)
     if(x.normal||x.normalLog)(n?n.remove():DetailStore.driver.remove(-x.id)).catch(()=>alert('一部の通常ログを削除できませんでした。'))
     historyList();return
    }
    try{
     const data=await normalData(x)
     if(!data.count){alert('保存された走行ログがありません。');return}
     if(data.count<(x.normal?.count??x.rowCount??0)||(x.normal?.dropped??x.rowDropped??0))alert('一部の走行データが欠落しています。取得可能な部分を保存します。')
     if(name==='KML'){
      const points=BikeMap.csvPoints(data.parts.join('').trimEnd().split(/\r?\n/))
      if(!points.some(BikeMap.valid)){alert('GPS位置が記録されていません。');return}
      const link=document.createElement('a'),filename='BikeLoggerWeb_'+x.id
      link.href=URL.createObjectURL(new Blob([BikeMap.kml(points,filename)],{type:'application/vnd.google-earth.kml+xml'}))
      link.download=filename+'.kml';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);return
     }

    }catch{alert('走行ログを読み出せませんでした。')}
   };row.append(b)
  }
  el.append(row,document.createTextNode((x.reason||'中断')+'　'+(x.vehicle==='car'?'GPS記録':x.valid?'左 '+Math.round(x.left)+'°　右 '+Math.round(x.right)+'°':'最大角未確定')+'　'+(x.avg??'—')+' Hz　'+(x.m/1000).toFixed(2)+' km'));list.append(el)
 }
 return all
}
function startLogging(){
 if(!preview)return phase?stop('USER_BUTTON'):begin(false)
 preview=false
 if(typeof RideMap!=='undefined')try{RideMap.start(true)}catch(e){console.warn('map display:',e)}
 const t=now(),id=rideId(),overwrite=logFolder()?.overwrite!==false
 Object.assign(r,{id,overwrite,normalHeader,idTime:t,tick:t,extra:newEvents(id,true),normal:newNormal(id,true),detail:newDetail(id,devEnabled&&$('detailEnabled')?.checked),rows:[],m:0,seconds:0,left:0,right:0,accel:0,brake:0,points:0,samples:0,gaps:0,gap:0,next:0,flush:saveIntervalSec,first:null,latest:null,valid:false})
 delete r.liftSeconds
 prev=null;trace=[];events=[];rate=null
 if(!fix||t-fix>3000){speed=null;fix=0}
 for(const d of [r.detail,r.normal,r.extra])if(d){const current=r;d.onCommitted=()=>save(current)}
 reset();bankFix=null;detailEvent('start','USER_BUTTON');interruption('LIVE');save();rideVoice()?.start();forecast?.start(r.idTime/1000,$('weatherEnabled').checked);if(typeof NavUI!=='undefined')try{if(!isCarRide()&&typeof TrafficCore!=='undefined'&&typeof CurveUI!=='undefined'&&CurveUI.learn)styleLearner=new TrafficCore.RidingStyleLearner();NavUI.start()}catch(e){console.warn('nav start:',e)}
 refreshDev()
 put('state','● REC');put('start','STOP');$('start').classList.add('stop')
 tick(true,'start','USER_BUTTON')
}
$('start').onclick=startLogging
$('zero').onclick=()=>{
 if(!phase||!session)return
 if(!session.arm(now()/1000)){put('note','走行中は基準姿勢を変更できません');return}
 detailEvent('zero_request','manual_zero');put('note','1秒間静止してください')
}
async function requestWake(){
 if(!phase||r?.demo||document.hidden||(wake&&!wake.released)||wakePending||!navigator.wakeLock||(typeof eco!=='undefined'&&eco)||($('keepScreen')&&!$('keepScreen').checked))return
 const current=r;wakePending=true
 try{
  const lock=await navigator.wakeLock.request('screen')
  if(r===current&&phase&&!document.hidden){wake=lock;lock.onrelease=()=>{if(wake===lock)wake=null}}
  else lock.release()
 }catch{}finally{wakePending=false}
}
// An overlay or a page transition must never behave like the user's STOP.
function checkpoint(reason){
 if(!phase||r.demo||preview)return
 detailEvent('lifecycle',reason)
 tick(true,'lifecycle',reason)
}
function visibility(){
 if(!phase||r.demo)return
 checkpoint(document.hidden?'ACTIVITY_STOP':'ACTIVITY_START')
 if(!document.hidden){requestWake();render();put('note','記録継続／センサー更新待ち')}
}
document.addEventListener('visibilitychange',visibility)
document.addEventListener('freeze',()=>checkpoint('FREEZE'))
document.addEventListener('resume',()=>{if(!document.hidden)visibility()})
window.addEventListener('blur',()=>{if(!document.hidden)checkpoint('BLUR')})
window.addEventListener('focus',()=>{if(!document.hidden)requestWake()})
window.addEventListener('pagehide',e=>checkpoint(e.persisted?'PAGE_CACHE':'PAGE_HIDE'))
window.addEventListener('pageshow',e=>{if(e.persisted)visibility()})
let replay=null,playTimer=null,factor=1
function closeReplay(){
 ++logRequest
 clearInterval(playTimer);playTimer=null;replay=null
 if(typeof ReplayNav!=='undefined')ReplayNav.close()
 $('playback').hidden=true
 if(typeof uiViewer==='function')uiViewer(false)
 if(typeof RideMap!=='undefined')RideMap.closeReplayMap()
}
function pauseReplay(){
 clearInterval(playTimer);playTimer=null
 put('play','▶ 再生')
 if(typeof ReplayNav!=='undefined')ReplayNav.pause()
}
function openReplay(log){
 ++logRequest
 // Saved Web ride summaries use points for the GPS fix COUNT (including 0).
 // Only imported native ZIPs supply an array of actual replay points.
 const rows=Array.isArray(log.rows)?log.rows:[]
 const points=Array.isArray(log.points)?log.points:(typeof BikeMap!=='undefined'?BikeMap.csvPoints(rows):rows.map(line=>{
  const col=line.split(',')
  const number=i=>col[i]?.trim()&&finite(+col[i])?+col[i]:null
  return {t:number(1),bank:number(3),speed:number(4),g:number(15)}
 }).filter(p=>p.t!=null))
 if(!points.length)throw Error('有効な走行データがありません')
 pauseReplay()
 const carPoints=log.carPoints??(points[0].vehicle==='car'?points.filter(p=>finite(p.g)&&finite(p.right)):[])
 replay={points,carPoints,vehicle:log.vehicle==='car'||points.some(p=>p.vehicle==='car')?'car':'bike',bankPoints:log.bankPoints??null,external:!!log.external,name:log.name??null,t:0,end:points.at(-1).t,timeline:typeof ReplayGraph!=='undefined'?new ReplayGraph.Timeline(points,BikeMap):null}
 $('seek').max=replay.end;$('seek').step=.1;$('seek').hidden=!!replay.timeline?.usable
 $('playback').hidden=false;$('viewer').scrollTop=0
 if(typeof uiOpenReplay==='function')uiOpenReplay(log)
 if(typeof RideMap!=='undefined')RideMap.onReplay(points)
 if(typeof ReplayNav!=='undefined')ReplayNav.load(points)
 drawReplay(points.find(p=>p.bank!=null||p.speed!=null||p.g!=null)?.t??0)
}
function drawReplay(time){
 if(!replay)return
 const {points,end}=replay
 const t=replay.t=Math.min(end,Math.max(0,time))
 $('seek').value=t
 let lo=0,hi=points.length
 while(lo<hi){
  const mid=(hi+lo)>>1
  if(points[mid].t<=t)lo=mid+1
  else hi=mid
 }
 const i=Math.max(lo-1,0);let p=replay.bankPoints?{...points[i],bank:RideZip.bankAt(replay.bankPoints,t)}:points[i]
 if(replay.vehicle==='car'){
  const values=replay.carPoints
  let a=0,b=values.length
  while(a<b){const mid=(a+b)>>1;if(values[mid].t<=t)a=mid+1;else b=mid}
  const v=values[a-1],fresh=v&&t-v.t<.5
  p={...p,g:fresh?v.g:null,right:fresh?v.right:null}
 }
 if(typeof uiReplay==='function')uiReplay(p)
 if(typeof RideMap!=='undefined')RideMap.replayFrame(p,points,i)
 if(typeof ReplayNav!=='undefined')ReplayNav.frame(t,replay.vehicle==='car'?p.right:p.bank)
 put('elapsed',clock(t))
 const fmt=(v,d)=>!finite(v)?'—':v.toFixed(d)
 put('values',replay.vehicle==='car'?'CAR GPS　'+fmt(p.speed,0)+' km/h　前後 '+fmt(p.g,2)+' G　左右 '+fmt(p.right,2)+' G':(p.bank==null?'':p.bank<0?'左 ':'右 ')+fmt(p.bank==null?null:Math.abs(p.bank),1)+'°　'+fmt(p.g,2)+' G　'+fmt(p.speed,0)+' km/h')
 if(typeof ReplayGraph!=='undefined'){
  const width=typeof RideMap!=='undefined'?RideMap.graphWidth:500
  if($('graphAxis'))put('graphAxis',replay.timeline?.usable?'表示幅 '+Math.round(width)+' m':'時間軸（GPS移動なし）')
  ReplayGraph.render($('chart'),points,t,replay.timeline,width,p,replay.bankPoints,replay.vehicle,replay.carPoints);return
 }
 const c=$('chart').getContext('2d')
 c.clearRect(0,0,920,350)
 const x=v=>460+(v-t)*15
 let from=i
 while(from>0&&points[from].t>t-31)from--
 c.font='24px sans-serif'
 for(const [k,y,scale,color,title] of [['bank',65,1,'#6ce6d8','±60°'],['g',185,100,'#ff965e','±0.5G'],['speed',340,.6,'white','km/h']]){
  c.strokeStyle='#385166';c.lineWidth=2;c.beginPath();c.moveTo(0,y);c.lineTo(920,y);c.stroke()
  c.strokeStyle=c.fillStyle=color;c.lineWidth=5;c.beginPath()
  let prevT=null
  for(let j=from;j<points.length&&points[j].t<=t+31;j++){
   const q=points[j]
   if(q[k]==null){prevT=null;continue}
   const max=k==='bank'?60:k==='g'?50:95
   const h=y-Math.max(-max,Math.min(max,scale*q[k]))
   if(prevT==null||q.t-prevT>2){c.moveTo(x(q.t),h);c.fillRect(x(q.t)-3,h-3,6,6)}
   else c.lineTo(x(q.t),h)
   prevT=q.t
  }
  c.stroke();c.fillText(title,5,y-(k==='speed'?68:30))
 }
 c.fillStyle='#ffdc74';c.fillRect(458,0,4,350)
}
if($('playback')&&$('viewer')?.addEventListener){
 $('viewer').addEventListener('close',closeReplay)
 $('seek').oninput=e=>{pauseReplay();if(typeof ReplayNav!=='undefined')ReplayNav.reset();drawReplay(+e.target.value)}
 $('pace').onclick=()=>{factor=factor===1?5:factor===5?10:1;put('pace',factor+'×')}
 $('play').onclick=()=>{
  if(!replay||playTimer)return pauseReplay()
  if(replay.t>=replay.end){if(typeof ReplayNav!=='undefined')ReplayNav.reset();drawReplay(0)}
  put('play','一時停止')
  if(typeof ReplayNav!=='undefined')ReplayNav.prepare()
  let then=now()
  playTimer=setInterval(()=>{
   const t=now()
   drawReplay(replay.t+(t-then)*factor/1000);then=t
   if(replay.t>=replay.end)pauseReplay()
  },80)
 }
 const chart=$('chart')
 let drag=null
 chart.onpointerdown=e=>{
  if(!replay)return
  pauseReplay();if(typeof ReplayNav!=='undefined')ReplayNav.reset();chart.setPointerCapture(e.pointerId)
  drag={x:displayTurnQ?e.clientY:e.clientX,time:replay.t,distance:replay.timeline?.distanceAt(replay.t),sign:displayTurnQ===3||document.body.classList.contains('inverted')?-1:1}
 }
 chart.onpointermove=e=>{
  if(drag&&replay){
   const fraction=drag.sign*(drag.x-(displayTurnQ?e.clientY:e.clientX))/Math.max(1,chart.clientWidth-60)
   const width=typeof RideMap!=='undefined'?RideMap.graphWidth:500
   drawReplay(replay.timeline?.usable?replay.timeline.timeAt(drag.distance+fraction*width):drag.time+fraction*60)
  }
 }
 chart.onlostpointercapture=()=>{drag=null}
}

historyList();render();window.addEventListener('resize',render)

// Fullscreen must be requested directly from a button gesture.
const fullButton=$('fullScreen')
if(fullButton && document.documentElement){
 const root=document.documentElement
 const active=()=>!!(document.fullscreenElement||document.webkitFullscreenElement)
 const refresh=()=>{
  const on=active()
  fullButton.textContent=on?'元に戻す':'全画面'
  fullButton.setAttribute('aria-pressed',String(on))
  requestAnimationFrame(render)
 }
 const hint=()=>{ $('fullHint').hidden=false }
 fullButton.onclick=async()=>{
  $('fullHint').hidden=true
  try{
   if(active())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
   else if(root.requestFullscreen && document.fullscreenEnabled!==false)
    await root.requestFullscreen({navigationUI:'hide'})
   else if(root.webkitRequestFullscreen)await root.webkitRequestFullscreen()
   else hint()
  }catch{hint()}
 }
 for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,refresh)
 for(const name of ['fullscreenerror','webkitfullscreenerror'])document.addEventListener(name,hint)
 if(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone)fullButton.hidden=true
}

