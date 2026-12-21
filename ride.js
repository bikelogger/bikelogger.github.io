'use strict'
const $=id=>document.getElementById(id),put=(id,value)=>$(id).textContent=value
const finite=Number.isFinite,rad=Math.PI/180,now=()=>performance.now()
const APP_VERSION='0.1.9',FILTER_VERSION='android-t04-t05-1'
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
let r=null,cal,last=0,bias=0,base=0,gyro=false,bank=null,watch=null,prev=null,fix=0,speed=null,rate=null,events=[],trace=[],timer,wake,gpsText='',saved=true,phase='',rest=0
let preview=false,forward=null,standPose=null,stable=[],departed=false,movingSince=0,attitude=null,bankFix=null,gpsFixId=0,platformSample=null
const detailHeader='utc,elapsed_s,dt_s,phase,raw_ax,raw_ay,raw_az,raw_gyro_alpha,raw_gyro_beta,raw_gyro_gamma,frame_deg,polarity,ax,ay,az,gyro_alpha,gyro_beta,gyro_gamma,base_deg,pitch_rad,bias_deg_s,gravity_bank_deg,integrated_bank_deg,display_bank_deg,rest_s,correction_deg,speed_kmh,gps_lat,gps_lon,gps_accuracy_m,filter_version,gyro_x,gyro_y,gyro_z,bias_x,bias_y,bias_z,estimated_gravity_x,estimated_gravity_y,estimated_gravity_z,correction_mode,correction_gain,app_version,gps_fix_id,gps_heading_deg,gps_heading_source,gps_fix_age_s,gps_fix_accuracy_m,gps_fix_speed_kmh,platform_up_x,platform_up_y,platform_up_z,platform_up_age_s,bank_source,axis_mode,axis_confidence,axis_verified,axis_x,axis_y,axis_z,axis_sign_votes,t05_status,t05_window_s,t05_votes,t05_verified,t05_concentration,straight_status,straight_seconds,heading_span_deg,straight_offset_left_deg,forward_sign,gravity_bins,gravity_rms_mps2,gravity_halves_deg,record_event,event_reason'
let devEnabled=false,devTaps=0,devLast=0
try{devEnabled=localStorage.getItem('bikelogger-dev')==='1'}catch{}
function refreshDev(){if($('developerOptions'))$('developerOptions').hidden=!devEnabled;if($('detailEnabled'))$('detailEnabled').disabled=!!phase;if($('devNotice'))put('devNotice',devEnabled?'開発者モード有効':'')}
if($('versionTap'))$('versionTap').onclick=()=>{const t=now();devTaps=t-devLast<2500?devTaps+1:1;devLast=t;if(devTaps>=7){devEnabled=true;try{localStorage.setItem('bikelogger-dev','1')}catch{};devTaps=0;refreshDev()}else put('devNotice','あと'+(7-devTaps)+'回で開発者モード')}
if($('developerOff'))$('developerOff').onclick=()=>{devEnabled=false;devTaps=0;if($('detailEnabled'))$('detailEnabled').checked=false;try{localStorage.removeItem('bikelogger-dev')}catch{};refreshDev()}
refreshDev()
function captureDetail(t,dt,raw,rot,g,w,angle,integrated,correction){
 if(!r?.detail)return
 const p=prev
 const f=x=>finite(x)?Number(x).toFixed(6):''
 const out=attitude?.lastOutput,q=attitude?.model?.quality,axis=attitude?.axis?.axis,ride=out?.ride,up=attitude?.platform
 r.detail.append([new Date().toISOString(),f((t-r.idTime)/1000),f(dt),phase,f(raw.x),f(raw.y),f(raw.z),f(rot?.alpha),f(rot?.beta),f(rot?.gamma),r.frame,r.polarity,f(g.x),f(g.y),f(g.z),f(w?.z),f(w?.x),f(w?.y),f(base),f(r.pitch),f(bias),f(finite(base)?angle-base:null),f(integrated),f(bank),f(rest),f(correction),f(speed),f(p?.lat),f(p?.lon),f(p?.acc),FILTER_VERSION,f(w?.x),f(w?.y),f(w?.z),f(attitude?.bias.x),f(attitude?.bias.y),f(attitude?.bias.z),f(attitude?.g.x),f(attitude?.g.y),f(attitude?.g.z),attitude?.mode||phase,f(attitude?.gain),APP_VERSION,bankFix?.id??'',f(bankFix?.heading),bankFix?.headingSource??'',f(bankFix?t/1000-bankFix.t:null),f(bankFix?.accuracy),f(bankFix?.speed),
  f(up?.v[0]),f(up?.v[1]),f(up?.v[2]),f(up?t/1000-up.t:null),out?.source??'',out?.primary.mode??'',f(out?.primary.confidence),out?Number(out.verified):'',f(axis?.[0]),f(axis?.[1]),f(axis?.[2]),attitude?.axis?.votes??'',ride?.mode??'',f(ride?.window),f(ride?.votes),ride?Number(ride.verified):'',f(ride?.concentration),out?.status??'',f(out?.straightSec),f(out?.headingSpan),f(out?.offset),out?.forwardSign??'',f(q?.bins),f(q?.rms),f(q?.halves),'',''].join(','))
}
const detailRecorders=new Map()
function newDetail(id,enabled){
 if(!enabled)return null
 const recorder=new DetailStore.Recorder(id);detailRecorders.set(id,recorder);return recorder
}
function detailEvent(event,reason,t=now(),dt=null){
 if(!r?.detail)return
 const fields=detailHeader.split(','),row=fields.map(()=>''),set=(key,value)=>row[fields.indexOf(key)]=value
 set('utc',new Date().toISOString());set('elapsed_s',((t-r.idTime)/1000).toFixed(6));set('phase',phase)
 if(finite(dt))set('dt_s',dt.toFixed(6))
 set('app_version',APP_VERSION);set('filter_version',FILTER_VERSION)
 set('record_event',event);set('event_reason',String(reason).replace(/[\r\n,]/g,' '))
 r.detail.append(row.join(','))
}
function detailStatus(d){
 if(!d)return ''
 return '\n詳細ログ '+d.count.toLocaleString('ja-JP')+' 件（保存済 '+d.persisted.toLocaleString('ja-JP')+' 件）'+(d.error?'\n⚠ '+d.error+'。終了後にCSVを取得してください。':'')+(d.dropped?'\n⚠ 詳細ログ欠落 '+d.dropped.toLocaleString('ja-JP')+' 件（保存バッファ上限）':'')
}
async function downloadDetail(x){
 try{
  const d=detailRecorders.get(x.id)
  const data=d?await d.parts():await DetailStore.driver.read(x.id).then(chunks=>({parts:chunks.map(c=>c.text),count:chunks.reduce((n,c)=>n+c.count,0)}))
  if(!data.count){alert('保存済みの詳細データがありません。');return}
  if(data.count<(d?.count??x.detailCount??0)||(d?.dropped??x.detailDropped??0))alert('この詳細ログには未保存または欠落したデータがあります。取得可能な部分をダウンロードします。')
  const url=URL.createObjectURL(new Blob(['\ufeff'+(x.detailHeader||detailHeader)+'\r\n',...data.parts],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='BikeLoggerWeb_Detail_'+x.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch{alert('詳細ログを読み出せませんでした。ブラウザの保存領域を確認してください。')}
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
  const b=$('gauge').getBoundingClientRect?.()
  if(!b)return
  const scale=Math.min(b.width/360,b.height/285)
  pin.style.top=(b.height/2+(-10.5+Math.max(-1,Math.min(1,forward/.35))*70)*scale)+'px'
  pin.style.background=Math.abs(forward)<.02?'#52758b':forward>0?'#189dd8':'#ee9144'
 }
}
// Screen-aligned mount facing the rider. Project specific force onto the forward
// axis, orthogonal to gravity at calibration. Pitch changes introduce error.
function vehicleMotion(t,g,w,ok,dt,angle,gravityAngle){
 const fw=attitude?.axis?.axis,sign=attitude?.forwardSign
 const rawG=gyro&&fw&&sign&&attitude.axis.signLocked?
  sign*((g.x-9.80665*attitude.g.x)*fw[0]+(g.y-9.80665*attitude.g.y)*fw[1]+(g.z-9.80665*attitude.g.z)*fw[2])/9.80665:
  (g.y*Math.sin(r.pitch)-g.z*Math.cos(r.pitch))/9.80665
 setForward((forward??0)+(rawG-(forward??0))*(1-Math.exp(-dt/.22)))
 if(Math.abs(forward)>.09)movingSince||=t
 else movingSince=0
 if(movingSince && t-movingSince>500){departed=true;standPose=null;stable=[]}
 if(!standPose || departed)return
 const change=angle-standPose.angle
 const eligible=fix && t-fix<3000 && speed!=null && speed<3 && ok &&
  change>=5 && change<=32 && Math.abs(angle)<4 && Math.abs(bank-change)<5 &&
  Math.abs(gravityAngle-r.pitch)<.12 && Math.abs(Math.hypot(g.x,g.y,g.z)-9.81)<.7 &&
  Math.hypot(w.x,w.y,w.z)<4
 if(!eligible){stable=[];return}
 stable.push({t,angle,x:g.x,y:g.y,z:g.z,wx:w.x,wy:w.y,wz:w.z})
 if(t-stable[0].t<1000||stable.length<8)return
 cal=stable
 calibrate(true)
}
function calibrate(lifted){
 const mean=k=>cal.reduce((s,v)=>s+v[k],0)/cal.length
 const gravity={x:mean('x'),y:mean('y'),z:mean('z')}
 r.pitch=Math.atan2(gravity.z,gravity.y)
 gyro=cal.every(v=>v.wx!=null)
 attitude=AndroidBank.create(gravity,gyro?{x:mean('wx'),y:mean('wy'),z:mean('wz')}:{x:0,y:0,z:0},last/1000)
 if(gyro&&bankFix&&last/1000-bankFix.t<=2.5)AndroidBank.gps(attitude,bankFix)
 if(gyro&&platformSample&&last/1000-platformSample.t<=.3)AndroidBank.orientation(attitude,platformSample.t,platformSample.up)
 base=attitude.base
 bias=attitude.bias.y*Math.sin(r.pitch)-attitude.bias.z*Math.cos(r.pitch)
 bank=0;rest=0;phase='live';$('zero').disabled=false
 standPose=!lifted && !departed && gyro && $('stand')?.checked && base<=-6 ? {angle:base}:null
 stable=[];cal=[];forward=0
 if(lifted){
  r.left=r.right=r.accel=r.brake=0
  r.liftSeconds=(now()-r.idTime)/1000
  trace=[]
 }
 put('note',lifted?'車体を起こした姿勢で 0° に補正しました':standPose?'仮の0° ／ GPS停車確認後に起こして1秒静止':gyro?(preview?'準備完了 ／ 保存は START から':'バンク角を推定中 ／ 操作は停車中に'):'加速度のみ ／ 傾きは静止確認専用')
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
 const rect=gauge.getBoundingClientRect()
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
}
function reset(){
 r.polarity=0
 forward=null;standPose=null;stable=[];movingSince=0
 cal=[];last=0;bank=null;gyro=false;rest=0;rate=null;events=[];attitude=null;platformSample=null;base=bias=null;r.pitch=null;phase='cal'
 put('note','直立のまま約1秒静止してください');$('zero').disabled=true
}
// DeviceMotion axes follow the device, even when CSS is in landscape.
// Screen angle is counter-clockwise. Tilt.rates maps raw XYZ to screen axes.
function systemAngle(){
 const a=window.screen?.orientation?.angle
 const deg=finite(a)?a:finite(window.orientation)?window.orientation:0
 return (Math.round(deg/90)%4+4)%4
}
// When a portrait phone refuses reverse portrait, rotate both the
// instrument and the calibration frame once. Native 180° needs no override.
const invertBox=$('inverted')
let forceReverse=false
function frameAngle(){
 const q=systemAngle()
 return forceReverse && q===0?2:q
}
function refreshMount(){
 document.body.classList.toggle('inverted',forceReverse && systemAngle()===0)
}
if(invertBox && document.body){
 try{forceReverse=localStorage.getItem('bikeWebReverse')==='yes'}catch{}
 invertBox.checked=forceReverse
 invertBox.onchange=()=>{
  forceReverse=invertBox.checked
  try{localStorage.setItem('bikeWebReverse',forceReverse?'yes':'no')}catch{}
  refreshMount()
 }
 window.screen?.orientation?.addEventListener?.('change',refreshMount)
 window.addEventListener('orientationchange',refreshMount)
 window.addEventListener('resize',refreshMount)
 refreshMount()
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
 if(!r||r.demo||!phase||r.frame==null||![e.beta,e.gamma].every(finite))return
 const b=e.beta*rad,h=e.gamma*rad
 const [x,y]=screenAxes(-Math.sin(h)*Math.cos(b),Math.sin(b),r.frame)
 const up={x,y,z:Math.cos(h)*Math.cos(b)},t=now()/1000
 platformSample={t,up}
 if(gyro&&attitude&&phase==='live')AndroidBank.orientation(attitude,t,up)
}
function motion(e){
 if(!r||r.demo||!phase)return
 const t=now(),raw=e.accelerationIncludingGravity,rot=e.rotationRate
 if(!raw||![raw.x,raw.y,raw.z].every(finite))return
 const q=frameAngle()
 if(r.frame!==q && !(r.frame!=null && departed && phase==='live')){
  // Never change the mount reference during a ride just because the OS rotated.
  if(r.frame!=null && phase!=='lost')reset()
  r.frame=q;r.polarity=0
 }
 const [x,y]=screenAxes(raw.x,raw.y,r.frame)
 const sign=r.polarity||Math.sign(y)||1
 const g={x:x*sign,y:y*sign,z:raw.z*sign}
 if(Math.hypot(g.x,g.y,g.z)<2)return
 const ok=rot&&[rot.alpha,rot.beta,rot.gamma].every(finite)
 const w=ok?Tilt.rates(rot,r.frame):null
 const dt=last?(t-last)/1000:0;last=t
 events.push(t);r.samples++;r.first??=t;r.latest=t
 if(dt>.1)r.gaps++
 r.gap=Math.max(r.gap,dt*1000)
 const angle=Tilt.angle(g)
 if(phase==='cal'||phase==='waiting'){
  phase='cal'
  captureDetail(t,dt,raw,rot,g,w,angle,null,null)
  if(g.y<4||Math.abs(angle)>20||Math.abs(Math.hypot(g.x,g.y,g.z)-9.81)>1||(ok&&Math.hypot(w.x,w.y,w.z)>5)){
   cal=[];put('note','画面を手前に向け、端末を立てて1秒静止');return
  }
  r.polarity=sign
  if(dt>.25)cal=[];cal.push({t,angle,x:g.x,y:g.y,z:g.z,wx:w?.x,wy:w?.y,wz:w?.z})
  const elapsed=t-cal[0].t
  put('note','基準姿勢を測定中　'+Math.max(0,Math.ceil((1000-elapsed)/1000))+' 秒')
  if(elapsed<1000||cal.length<8)return
  calibrate(false)
 }else if(phase==='live'){
  if(dt>.25||(gyro&&!ok)){phase='lost';bank=forward=null;detailEvent('lost',dt>.25?'sensor_gap':'gyro_missing',t,dt);captureDetail(t,dt,raw,rot,g,w,angle,null,null);put('note','計測が途切れました。停車して 0° 補正してください');return}
  const acc=angle-base
  if(gyro){
   const estimate=AndroidBank.step(attitude,g,w,t/1000,dt,!departed)
   bank=estimate.bank;rest=attitude.rest
   bias=attitude.bias.y*Math.sin(r.pitch)-attitude.bias.z*Math.cos(r.pitch)
   captureDetail(t,dt,raw,rot,g,w,angle,estimate.integrated,estimate.correction)
  }else{bank+=(acc-bank)*(1-Math.exp(-dt/.12));captureDetail(t,dt,raw,rot,g,w,angle,bank,0)}
  vehicleMotion(t,g,w,ok,dt,angle,Math.atan2(g.z,g.y))
  if(Math.abs(bank)>90){phase='lost';detailEvent('lost','bank_out_of_range',t,dt);bank=forward=null;put('note','推定範囲外です。停車して 0° 補正してください')}
 }else if(phase==='lost')captureDetail(t,dt,raw,rot,g,w,angle,null,null)
 peaks()
}
function peaks(){
 if(bank==null)return
 r.valid=true;r.left=Math.max(r.left,-bank);r.right=Math.max(r.right,bank)
}
function position(p){
 const {latitude:lat,longitude:lon,accuracy:acc,speed:v,heading:course}=p.coords
 if(bankFix&&finite(p.timestamp)&&finite(bankFix.timestamp)&&p.timestamp<=bankFix.timestamp)return
 const received=now(),previousFix=bankFix
 speed=finite(v)&&v>=0?v*3.6:null
 const gps={id:++gpsFixId,t:received/1000,timestamp:p.timestamp,lat,lon,accuracy:acc,speed,heading:course}
 const h=AndroidBank.heading(gps,previousFix)
 gps.heading=h.value;gps.headingSource=h.source
 bankFix=gps
 if(gyro&&attitude)AndroidBank.gps(attitude,gps)
 if(!finite(acc)||acc>50){gpsText='GPS 精度不足';speed=null;return}
 const point={lat,lon,acc,t:p.timestamp}
 if(speed>=3){if(standPose)put('note','発進を検出。停車時に直立させタイヤで補正');departed=true;standPose=null;stable=[]}
 if(prev&&!preview){
  const dt=(point.t-prev.t)/1000
  const d=6371000*rad*Math.hypot(lat-prev.lat,(lon-prev.lon)*Math.cos(lat*rad))
  if(dt>0&&dt<=15&&d/dt<100&&d>Math.max(2,acc*.4)&&(speed==null||speed>2))r.m+=d
  else if(dt<=15&&d<=Math.max(2,acc*.4)&&speed==null){fix=now();return}
 }
 prev=point;fix=received;r.points++;gpsText='GPS ±'+Math.round(acc)+' m'
}
const prefix='blweb1:'
function save(x=r){
 if(x.deleted||x.detail?.deleted)return
 try{
  const {detail,...summary}=x
  if(detail){summary.detailCount=detail.count;summary.detailPersisted=detail.persisted;summary.detailDropped=detail.dropped;summary.detailHeader=detailHeader}
  localStorage.setItem(prefix+x.id,JSON.stringify(summary));if(x===r)saved=true
 }catch{if(x===r)saved=false}
}
function tick(force=false){
 if(!phase)return
 const t=now(),s=(t-r.idTime)/1000
 r.seconds=s;put('time',clock(s))
 if(r.demo){
  bank=33*Math.sin(s*1.02)*Math.cos(s*.29);speed=48+12*Math.sin(.8*s);r.m+=speed*(t-r.tick)/3600;r.points=1;setForward(.22*Math.sin(s*1.7));peaks()
 }else{
  if(s>5&&!last&&phase==='cal'){phase='waiting';put('note','モーション未取得。ブラウザのセンサー権限を確認してください')}
  if(last&&t-last>1000&&phase==='live'){phase='lost';bank=forward=null;detailEvent('lost','sensor_timeout',t,(t-last)/1000);put('note','モーション停止。停車して 0° 補正してください')}
  while(events.length&&events[0]<t-2000)events.shift()
  rate=events.length>1?Math.round((events.length-1)*1000/(events.at(-1)-events[0])):null
  if(fix&&t-fix>6000){speed=null;gpsText='GPS 更新待ち'}
 }
 r.tick=t
 const mode=r.demo?'デモ':phase==='live'?(gyro?'加速度＋ジャイロ':'加速度のみ'):phase==='lost'?'要補正':last?'補正中':'未取得'
 put('imu','IMU　'+mode+(r.frame==null?'':' ／ '+(r.frame%2?'横':r.frame===2?'縦180°':'縦'))+(!r.demo&&gyro&&phase==='live'?(attitude?.lastOutput?.verified?' ／ 軸確定 '+attitude.lastOutput.source:' ／ 軸学習中（仮）'):''))
 r.avg=r.latest>r.first?((r.samples-1)*1000/(r.latest-r.first)).toFixed(1):null
 put('stats',r.demo?'デモ用の模擬データです。保存されません。':gpsText+'　／　'+(wake?'画面維持中':'画面維持なし')+'\n平均 '+(r.avg??'—')+' Hz　最大間隔 '+Math.round(r.gap)+' ms　100 ms超 '+r.gaps+' 回'+(saved?'':'\n保存不可。停止後に CSV をダウンロードしてください。')+detailStatus(r.detail))
 trace.push([t,bank]);while(trace.length&&trace[0][0]<t-30000)trace.shift()
 render()
 if(!preview&&!r.demo&&(force||s>=r.next)){
  const p=fix&&t-fix<6000?prev:null
  r.rows.push([new Date().toISOString(),s.toFixed(2),mode,bank?.toFixed(2),speed?.toFixed(1),r.m.toFixed(1),p?.lat,p?.lon,p?.acc,rate,r.samples,Math.round(r.gap),r.gaps,r.valid?r.left.toFixed(2):null,r.valid?r.right.toFixed(2):null,forward?.toFixed(3)].join(','))
  r.next=Math.floor(s)+1
  if(s>=r.flush){r.flush=s+5;r.detail?.flush();save()}
 }
}
async function begin(demo,checking=false){
 if(phase)return
 preview=checking;departed=false
 if($('prepare')){$('prepare').disabled=!checking;put('prepare',checking?'準備終了':'計測準備')}
 refreshDev()
 if(invertBox)invertBox.disabled=true
 if($('stand'))$('stand').disabled=true
 const id=Date.now()
 r={id,idTime:now(),tick:now(),demo,detail:newDetail(id,!checking&&!demo&&devEnabled&&$('detailEnabled')?.checked),rows:[],m:0,left:0,right:0,points:0,samples:0,gaps:0,gap:0,next:0,flush:5}
 const current=r
 trace=[];speed=prev=null;fix=0;bankFix=null;gpsFixId=0;reset()
 $('gps').disabled=true;$('demo').disabled=!demo;$('demo').classList.toggle('on',demo)
 put('demo',demo?'デモ終了':'▷ デモ');put('state',demo?'● DEMO':preview?'準備中':'● REC')
 if(!preview){put('start','STOP');$('start').classList.add('stop')}
 gpsText=$('gps').checked?'GPS 待機中':'GPS オフ'
 if(demo){phase='demo';put('note','デモ走行　／　実測するにはデモを終了してください')}
 timer=setInterval(()=>tick(),100);tick()
 if(demo)return
 const active=()=>r===current&&phase
 navigator.wakeLock?.request('screen').then(lock=>{if(active()){wake=lock;lock.onrelease=()=>{if(wake===lock)wake=null}}else lock.release()}).catch(()=>{})
 try{
  // Both permission requests start from the same user gesture on iOS.
  const motionAccess=window.DeviceMotionEvent?.requestPermission?window.DeviceMotionEvent.requestPermission():null
  let orientationAccess=null
  try{orientationAccess=window.DeviceOrientationEvent?.requestPermission?Promise.resolve(window.DeviceOrientationEvent.requestPermission()).catch(()=>null):null}catch{}
  if(motionAccess&&await motionAccess!=='granted')throw Error()
  if(!active())return
  window.addEventListener('devicemotion',motion)
  if(orientationAccess)orientationAccess.then(result=>{if(active()&&result==='granted')window.addEventListener('deviceorientation',orientationSample)})
  else window.addEventListener('deviceorientation',orientationSample)
 }catch{if(!active())return;phase='waiting';put('note','モーション権限なし。GPS のみ利用できます')}
 if($('gps').checked){
  if(navigator.geolocation)watch=navigator.geolocation.watchPosition(p=>{if(active())position(p)},e=>{if(active())gpsText=e.code===1?'GPS 権限なし':'GPS 未取得'},{enableHighAccuracy:true,maximumAge:0,timeout:15000})
  else gpsText='GPS 非対応'
 }
}
function stop(reason){
 if(!phase)return
 clearInterval(timer);tick(true);detailEvent('stop',reason);phase=''
 window.removeEventListener('devicemotion',motion)
 window.removeEventListener('deviceorientation',orientationSample)
 if(watch!=null)navigator.geolocation.clearWatch(watch)
 watch=null;wake?.release();wake=null
 $('gps').disabled=$('demo').disabled=false;$('zero').disabled=true;$('demo').classList.remove('on')
 put('demo','▷ デモ');put('start','START');$('start').classList.remove('stop')
 if($('prepare')){$('prepare').disabled=false;put('prepare','計測準備')}
 refreshDev()
 if(invertBox)invertBox.disabled=false
 if($('stand'))$('stand').disabled=false
 if(r.demo||preview){preview=false;forward=null;r=null;put('note','停車して縦または横で固定し START');bank=speed=rate=null;trace=[];render();put('time','00:00:00');put('imu','IMU　未測定');put('stats','直近30秒の傾き　／　上が右、下が左');put('state','● 待機中');put('note','計測準備でセンサー確認 ／ START で記録');return}
 r.reason=reason
 const ended=r
 if(!r.samples&&!r.points){put('state','● データなし');put('note','センサー・GPS とも未取得のため保存しませんでした');try{localStorage.removeItem(prefix+r.id)}catch{};ended.deleted=true;detailRecorders.delete(ended.id);ended.detail?.remove().catch(()=>{});return}
 save();put('state','● 記録終了');put('note',reason+(saved?'　／　走行ログに保存しました':'　／　保存できません。今すぐ CSV を取得してください')+(ended.detail?.error?'　／　詳細CSVを今すぐ取得してください':''))
 if(ended.detail)ended.detail.flush().then(()=>{
  if(ended.deleted||ended.detail.deleted)return
  save(ended)
  if(!ended.detail.error&&!ended.detail.rows.length)detailRecorders.delete(ended.id)
  if(r===ended&&!phase){put('stats',detailStatus(ended.detail).trim());historyList()}
 })
 historyList();if($('viewer')?.showModal){
  if(!document.hidden && !document.querySelector('dialog[open]'))$('viewer').showModal()
 }else if($('history'))$('history').open=true
}
function historyList(){
 const list=$('logs');list.replaceChildren()
 let all=[]
 try{for(const k of Object.keys(localStorage))if(k.startsWith(prefix))all.push(JSON.parse(localStorage.getItem(k)))}catch{}
 if(r&&!r.demo&&!r.deleted&&(!saved||r.detail?.count)){all=all.filter(x=>x.id!==r.id);all.push(r)}
 put('count',all.length+' 件')
 for(const x of all.sort((a,b)=>b.id-a.id)){
  const el=document.createElement('div');el.className='log'
  const row=document.createElement('div');row.className='row'
  row.textContent=new Date(x.id).toLocaleString('ja-JP')+'　'+clock(x.seconds)
  if($('playback')&&x.rows?.length){
   const replay=document.createElement('button')
   replay.textContent='再生';replay.onclick=()=>openReplay(x)
   row.append(replay)
  }
  const detailCount=x.detail?.count??x.detailCount??0
  if(detailCount){const b=document.createElement('button');b.textContent='詳細CSV ('+detailCount+')';b.onclick=()=>downloadDetail(x);row.append(b)}
  for(const name of ['CSV','削除']){
   const b=document.createElement('button');b.textContent=name
   b.onclick=()=>{
    if(name==='削除'){
     if(r?.id===x.id&&phase){alert('記録終了後に削除してください。');return}
     if(!confirm('このログを削除しますか？'))return
     if($('playback'))closeReplay()
     try{localStorage.removeItem(prefix+x.id)}catch{}
     if(r?.id===x.id){r.deleted=true;saved=true}
     const d=detailRecorders.get(x.id);if(d)d.deleted=true;detailRecorders.delete(x.id)
     if(detailCount)(d?d.remove():DetailStore.driver.remove(x.id)).catch(()=>alert('一部の詳細データを削除できませんでした。'))
     historyList();return
    }
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob(['\ufeffutc,elapsed_s,mode,bank_right_deg,speed_kmh,distance_m,latitude,longitude,accuracy_m,event_hz,samples,max_gap_ms,gaps_over_100ms,left_max_deg,right_max_deg,forward_g\r\n'+x.rows.map(row=>row.split(',').length===15?row+',':row).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    link.download='BikeLoggerWeb_'+x.id+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
   };row.append(b)
  }
  el.append(row,document.createTextNode((x.reason||'中断')+'　'+(x.valid?'左 '+Math.round(x.left)+'°　右 '+Math.round(x.right)+'°':'角度なし')+'　'+(x.avg??'—')+' Hz　'+(x.m/1000).toFixed(2)+' km'));list.append(el)
 }
}
function startLogging(){
 if(!preview)return phase?stop('停止'):begin(false)
 preview=false
 const t=now(),id=Date.now()
 Object.assign(r,{id,idTime:t,tick:t,detail:newDetail(id,devEnabled&&$('detailEnabled')?.checked),rows:[],m:0,seconds:0,left:0,right:0,accel:0,brake:0,points:0,samples:0,gaps:0,gap:0,next:0,flush:5,first:null,latest:null,valid:false})
 delete r.liftSeconds
 prev=null;trace=[];events=[];rate=null
 if(!fix||t-fix>3000){speed=null;fix=0}
 if(phase==='live'&&(!last||t-last>250))reset()
 else if(phase==='live'&&!standPose)put('note',gyro?'バンク角を推定中 ／ 操作は停車中に':'加速度のみ ／ 傾きは静止確認専用')
 refreshDev()
 $('prepare').disabled=true;put('prepare','計測準備')
 put('state','● REC');put('start','STOP');$('start').classList.add('stop')
 tick()
}
if($('prepare'))$('prepare').onclick=()=>preview?stop('準備終了'):begin(false,true)
$('start').onclick=startLogging
$('demo').onclick=()=>phase?stop('終了'):begin(true)
$('zero').onclick=()=>{
 if(speed>=3){put('note','0° 補正は停車してから行ってください');return}
 detailEvent('reset','manual_zero');reset()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('画面非表示で終了')})
window.addEventListener('pagehide',()=>stop('ページ終了'))
let replay=null,playTimer=null,factor=1
function closeReplay(){
 clearInterval(playTimer);playTimer=null;replay=null
 $('playback').hidden=true
}
function pauseReplay(){
 clearInterval(playTimer);playTimer=null
 put('play','▶ 再生')
}
function openReplay(log){
 pauseReplay()
 const points=log.rows.map(line=>{
  const col=line.split(',')
  const number=i=>col[i]?.trim()&&finite(+col[i])?+col[i]:null
  return {t:number(1),bank:number(3),speed:number(4),g:number(15)}
 }).filter(p=>p.t!=null)
 if(!points.length)return
 replay={points,t:0,end:points.at(-1).t}
 $('seek').max=replay.end;$('seek').step=.1
 $('playback').hidden=false;$('viewer').scrollTop=0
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
 const i=Math.max(lo-1,0),p=points[i]
 put('elapsed',clock(t))
 const fmt=(v,d)=>!finite(v)?'—':v.toFixed(d)
 put('values',(p.bank==null?'':p.bank<0?'左 ':'右 ')+fmt(p.bank==null?null:Math.abs(p.bank),1)+'°　'+fmt(p.g,2)+' G　'+fmt(p.speed,0)+' km/h')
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
 $('seek').oninput=e=>{pauseReplay();drawReplay(+e.target.value)}
 $('pace').onclick=()=>{factor=factor===1?5:factor===5?10:1;put('pace',factor+'×')}
 $('play').onclick=()=>{
  if(!replay||playTimer)return pauseReplay()
  if(replay.t>=replay.end)drawReplay(0)
  put('play','Ⅱ 停止')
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
  pauseReplay();chart.setPointerCapture(e.pointerId)
  drag={x:e.clientX,time:replay.t,sign:document.body.classList.contains('inverted')?-1:1}
 }
 chart.onpointermove=e=>{
  if(drag)drawReplay(drag.time+drag.sign*(drag.x-e.clientX)*920/(15*chart.clientWidth))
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
