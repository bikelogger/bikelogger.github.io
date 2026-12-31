'use strict'
// UI structure translated from BikeLogger Android 0.5.0:
// BankAngleDisplay, BikeLoggerCarDisplay, RideControls, DrivingScreen,
// PreparationPanel, ModeStrip and GpsReplayActivity. Recording and display
// state remain separate. CAR falls back to GPS when motion is unavailable.
// Display only. Do not seed ZERO, axis learning, peaks, GPS or a recorder.
const idleTilt={value:null,frame:null,last:-Infinity,drawn:-Infinity,g:null,listening:false,denied:false}
function idleMotion(event){
 if(phase||document.hidden||uiGet('viewer').open)return
 const raw=event.accelerationIncludingGravity,rot=event.rotationRate
 if(!raw||![raw.x,raw.y,raw.z].every(finite))return
 const t=finite(event.timeStamp)&&event.timeStamp>0?event.timeStamp:now()
 observeMount(raw,now())
 if(vehicle!=='bike')return
 if(!updateStandTilt(raw,rot,t,frameAngle()))return
 uiShow('tiltAccess',false)
 drawAndroidBike()
}
// Keep the same screen reference while parked, independent of automatic ZERO.
function showStandTilt(){
 return !phase||!!(r&&!r.demo&&r.vehicle==='bike'&&!departed&&!r.manualDisplayZero&&
  (now()-r.idTime<15000||session?.parked(now()/1000)))
}
function updateStandTilt(raw,rot,t,q){
 const [x,y]=screenAxes(raw.x,raw.y,q),z=raw.z
 const n=Math.hypot(x,y,z),dt=t-idleTilt.last
 if(n<2||!finite(n))return
 const reset=!idleTilt.g||idleTilt.frame!==q||dt>300||dt<0
 if(!reset&&dt===0)return
 const gyro=rot&&[rot.alpha,rot.beta,rot.gamma].every(finite)
 let g={x:x/n,y:y/n,z:z/n}
 if(!reset){
  const useGyro=gyro&&dt<=100
  const predicted=useGyro?Tilt.predict(idleTilt.g,Tilt.rates(rot,q),dt/1000):idleTilt.g
  const k=1-Math.exp(-dt/(useGyro?700:220))
  for(const axis of ['x','y','z'])g[axis]=predicted[axis]+k*(g[axis]-predicted[axis])
  const length=Math.hypot(g.x,g.y,g.z)
  if(length<1e-6){idleTilt.g=null;return}
  for(const axis of ['x','y','z'])g[axis]/=length
 }
 idleTilt.g=g;idleTilt.frame=q;idleTilt.last=t
 if(!reset&&t-idleTilt.drawn<100)return
 if(Math.hypot(g.x,g.y)<.15||Math.abs(g.y)<.025){if(phase)idleTilt.value=null;return}
 const target=Math.atan2(-g.x*Math.sign(g.y),Math.abs(g.y))/rad
 idleTilt.drawn=t
 if(!reset&&idleTilt.value!=null&&Math.abs(target-idleTilt.value)<.12)return
 idleTilt.value=target;return true
}
function syncIdleTilt(){
 const on=!phase&&!document.hidden&&!uiGet('viewer').open
 uiShow('tiltAccess',on&&vehicle==='bike'&&!idleTilt.denied&&idleTilt.value==null&&!!window.DeviceMotionEvent?.requestPermission)
 if(on===idleTilt.listening)return
 idleTilt.listening=on
 if(on){
  idleTilt.value=null;idleTilt.g=null;idleTilt.last=idleTilt.drawn=-Infinity
  window.addEventListener('devicemotion',idleMotion)
 }
 else{
  window.removeEventListener('devicemotion',idleMotion)
  if(phase&&showStandTilt())return
  idleTilt.value=null;idleTilt.g=null;idleTilt.last=idleTilt.drawn=-Infinity
 }
}
let vehicle='bike',gRange=.5,eco=false,night=false,carTrace=[],carMaxF=0,carMaxR=0,carDemoT=-1
const uiGet=id=>document.getElementById(id)
const uiStore=(k,v)=>{try{localStorage.setItem('blui:'+k,String(v))}catch{}}
const uiLoad=(k,def)=>{try{return localStorage.getItem('blui:'+k)??def}catch{return def}}
function uiShow(id,show){const e=uiGet(id);if(e)e.hidden=!show}
function uiText(id,value){const e=uiGet(id);if(e)e.textContent=value}
function uiDisable(id,disabled){const e=uiGet(id);if(e)e.disabled=disabled}
function uiFlag(id,good,message){const e=uiGet(id);if(e){e.textContent=(good?'✓ ':'… ')+message;e.classList.toggle('good',good)}}
function chooseVehicle(mode){
 if(phase||!['bike','car'].includes(mode))return false
 vehicle=mode;uiStore('vehicle',mode);carTrace=[];carMaxF=carMaxR=0;carDemoT=-1
 uiShow('bikeInstrument',mode==='bike');uiShow('carInstrument',mode==='car');uiShow('carSettings',mode==='car')
 uiShow('carUnavailable',mode==='car')
 document.querySelectorAll('[data-vehicle]').forEach(b=>{const selected=b.dataset.vehicle===mode;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))})
 uiSync();render();if(typeof RideMap!=='undefined'){RideMap.resumeIdle()}return true
}
function liveSpeed(){
 if(phase)return speed
 const point=typeof RideMap!=='undefined'?RideMap.live.point:null
 return point&&point.acc<=50&&point.speed>=0&&now()/1000-point.t<=6?point.speed:null
}
let historyMeter,historyRevision,historyRange
function drawCarHistory(m,p){
 if(m===historyMeter&&m?.revision===historyRevision&&historyRange===gRange)return
 historyMeter=m;historyRevision=m?.revision;historyRange=gRange
 // Numeric coordinates only. Batch density cells by opacity to bound SVG nodes.
 const levels=Array(9).fill('')
 m?.density.forEach((count,cell)=>{
  const a=(Math.floor(cell/49)-24)/40,b=(24-cell%49)/40
  if(Math.hypot(a,b)>gRange)return
  const [x,y]=p(a,b),i=Math.round(8*Math.log1p(Math.min(count,200))/Math.log(201))
  levels[i]+='M'+x.toFixed(1)+' '+y.toFixed(1)+'h.1'
 })
 const dots=levels.map((d,i)=>d?'<path stroke="#2095cf" stroke-width="4" stroke-linecap="round" opacity="'+(.07+i/16)+'" d="'+d+'"/>':'')
 m?.peaks.forEach(q=>{
  const [x,y]=p(q.f,q.right)
  dots.push('<circle cx="'+x+'" cy="'+y+'" r="2.1" fill="'+(q.radius>gRange?'#ce4a23':'#da9622')+'"/>')
 })
 uiGet('carHistory').innerHTML=dots.join('')
}
function carPreview(){
 const rect=driveRect(uiGet('gauge')),w=rect.width,h=rect.height
 if(w>0&&h>0){
  const r=Math.min(w*.44,h*.46),scale=r/92
  uiGet('carDial').setAttribute('viewBox','0 0 '+w+' '+h)
  uiGet('carScale').setAttribute('transform','translate('+w/2+' '+(r+3)+') scale('+scale+') translate(-180 -95)')
 }
 const demo=phase==='demo'&&r?.demo
 const sample=phase&&r?.carSample,ready=demo||!!sample
 const t=demo?r.seconds??0:sample?sample.t/1000:0
 const f=demo?(forward??0):sample?.f??0,right=demo ? .31*Math.sin(t*.76) : sample?.right??0
 if(demo&&t!==carDemoT){
  if(t<carDemoT){carTrace=[];carMaxF=carMaxR=0}
  carDemoT=t;carTrace.push({t,f,right});while(carTrace.length&&t-carTrace[0].t>10)carTrace.shift()
  if(Math.abs(f)>Math.abs(carMaxF))carMaxF=f
  if(Math.abs(right)>Math.abs(carMaxR))carMaxR=right
 }else if(!ready){carTrace=[];if(!phase)carMaxF=carMaxR=0;carDemoT=-1}
 const p=(a,b)=>[180-b*92/Math.max(gRange,Math.hypot(a,b)),95+a*92/Math.max(gRange,Math.hypot(a,b))]
 const [x,y]=p(f,right)
 uiGet('carBall').setAttribute('transform','translate('+(x-180)+' '+(y-95)+')')
 uiGet('carBallFill').setAttribute('fill',ready?(Math.hypot(f,right)>gRange?'#d45131':'#26a767'):'#8496a0')
 const meter=phase&&!demo?r?.meter:null
 drawCarHistory(meter,p)
 let path='',last=null
 for(const q of demo?carTrace:meter?.trace||[]){
  const ms=demo?q.t*1000:q.t
  if((!demo&&now()-ms>10000)||Math.hypot(q.f,q.right)<.035){last=null;continue}
  path+=(last!=null&&ms-last<=500?'L':'M')+p(q.f,q.right).join(',')
  last=ms
 }
 uiGet('carTrail').setAttribute('d',path)
 for(const id of ['carZero','compactCarZero'])uiDisable(id,!meter?.stationary(now())||meter.manual)
 const signed=x=>(x>=0?'+':'')+x.toFixed(2)+'G'
 uiText('carForward',ready?signed(f):'--')
 uiText('carRight',ready?signed(right):'--')
 if(sample){carMaxF=r.meter.maxF;carMaxR=r.meter.maxRight}
 uiText('carMaxForward',ready&&finite(carMaxF)?'↕ '+signed(carMaxF):'↕ --')
 uiText('carMaxRight',ready&&finite(carMaxR)?'↔ '+signed(carMaxR):'↔ --')
 const carSpeed=liveSpeed()
 uiText('carSpeed',finite(carSpeed)?Math.round(carSpeed):'—');uiShow('carGpsOnly',!ready||!!meter?.manual)
 const status=meter?.manual?'基準合わせ中':!phase?'停車中にSTART':r?.noMotion||r?.noGyro?'GPSのみ':r?.meter?.last===-Infinity?'GPS ／ センサー待ち':'GPS ／ 静止待ち'
 uiText('carGpsOnly',status);uiText('compactCarG',ready&&!meter?.manual?'↕ '+signed(f)+' ↔ '+signed(right):status)
 uiText('carRangeLabel','±'+gRange.toFixed(2)+'G')
}
function uiSync(){
 syncIdleTilt()
 if(typeof LogFolder!=='undefined')LogFolder.sync()
 const active=!!phase,recording=active&&!preview&&!r?.demo,car=vehicle==='car',demo=phase==='demo'
 checkBatteryEco(recording)
 uiGet('app').classList.toggle('before-start',!recording);uiShow('prestartActions',!recording);uiShow('mapSearch',!recording)
 uiShow('carUnavailable',false);uiDisable('carReverse',active)
 uiText('prepTitle',recording?'記録中':demo?'デモ':'記録準備')
 const isReady=!!(session?.zeroCount),axisReady=!!attitude?.lastOutput?.verified
 uiText('referenceLabel',car?'重力方向':'基準姿勢');uiText('axisLabel',car?'G基準':'ロール軸');uiDisable('detailEnabled',active||car)
 uiFlag('referenceState',car?!!r?.carSample:isReady,car?(r?.carSample?'取得済':'静止待ち'):isReady?(session.frozen?'固定済':r?.liftSeconds!=null?'起こし補正済':session.stand.pending!=null?'静止待ち':'取得済'):active?'自動学習中':'待機')
 uiFlag('axisState',car?!!r?.carSample:axisReady,car?(r?.carSample?'取得済':'静止待ち'):axisReady?'確定済':recording?axisProgress():active?'学習中':'待機')
 const fresh=active&&!!fix&&now()-fix<=6000&&finite(speed)
 uiFlag('gpsState',fresh&&!demo,demo?'デモ':fresh?'受信中':'待機')
 uiFlag('recordState',recording,demo?'デモ':recording?'記録中':preview?'準備中':'待機')
 const status=demo?'● DEMO':recording?'● REC':preview?'● PREP':'●'
 for(const id of ['state','settingsRec']){
  const e=uiGet(id);e.textContent=status;e.classList.toggle('rec',recording||demo);e.classList.toggle('prep',preview)
 }
 for(const id of ['start','settingsStart']){
  const e=uiGet(id);e.disabled=false;e.textContent=recording||demo?'STOP':'START';e.classList.toggle('stop',recording||demo)
 }
 uiDisable('weatherEnabled',recording)
 document.querySelectorAll('[data-vehicle]').forEach(e=>e.disabled=active)
 if(car)carPreview();else drawAndroidBike()
 if(typeof RideMap!=='undefined')try{RideMap.sync()}catch(e){console.warn('map display:',e)}
 if(typeof NavUI!=='undefined')try{NavUI.sync()}catch(e){console.warn('nav display:',e)}
}
let batteryInfo=null,automaticEco=false,ecoOverride=null
function checkBatteryEco(recording=!!phase&&!preview&&!r?.demo){
 if(!batteryInfo)return
 const low=recording&&uiGet('autoEco').checked&&!batteryInfo.charging&&batteryInfo.level<=.30
 if(!low)ecoOverride=null
 if(low&&!eco&&ecoOverride!==r){automaticEco=true;eco=true;syncEco()}
 else if(!low&&automaticEco){automaticEco=false;eco=false;syncEco()}
}
async function setupBatteryEco(){
 if(!navigator.getBattery)return
 try{
  const battery=await navigator.getBattery()
  const box=uiGet('autoEco')
  if(!box||!Number.isFinite(battery.level))return
  batteryInfo=battery
  box.checked=uiLoad('autoEco','true')==='true'
  box.onchange=()=>{uiStore('autoEco',box.checked);checkBatteryEco()}
  for(const event of ['levelchange','chargingchange'])battery.addEventListener(event,()=>checkBatteryEco())
  uiShow('batteryRow',true)
  uiText('batteryHint','消灯時は記録が中断する場合があります。')
  checkBatteryEco()
 }catch{/* Battery access can be blocked by the browser. */}
}
async function syncEco(){
 document.body.classList.toggle('eco',eco)
 for(const id of ['displayButton','settingsMap']){uiText(id,eco?'ECO':'MAP');uiGet(id).classList.toggle('active',eco)}
 uiText('ecoToggle',eco?'ECO：ON（画面消灯可）':'ECO：OFF（画面維持）')
 if(!automaticEco)uiStore('eco',eco)
 if(eco||!uiGet('keepScreen').checked){const lock=wake;wake=null;try{await lock?.release()}catch{}}
 else requestWake()
 if(typeof RideMap!=='undefined')RideMap.redraw()
 if(typeof NavUI!=='undefined')NavUI.sync()
}
function syncNight(){document.body.classList.toggle('dark',night);uiText('nightToggle',night?'表示：夜':'表示：昼');document.querySelector('meta[name="theme-color"]').setAttribute('content',night?'#10202a':'#ffffff');uiStore('night',night);if(typeof RideMap!=='undefined')RideMap.redraw()}
function uiViewer(active){
 uiShow('viewerEmpty',!active);uiShow('viewerMapLabel',active);uiShow('viewerFile',active);uiShow('viewerTirePanel',active&&replay?.vehicle!=='car');uiShow('viewerCarPanel',active&&replay?.vehicle==='car')
 uiDisable('play',!active);uiDisable('replayStop',!active)
 if(!active){uiShow('logListPanel',false);uiDisable('viewerMapSource',true)}
 if(typeof LogImport!=='undefined')LogImport.sync()
}
function uiOpenReplay(log){uiShow('logImportStatus',false);uiViewer(true);uiShow('logListPanel',false);uiText('viewerFile',log.name||('BikeLoggerWeb_'+log.id+'.zip'))}
// Native replay renderer: Android log angle is left-positive; Web is right-positive.
function replayTireGeometry(w,h,bankRight){
 const ready=finite(bankRight),angle=ready?Math.max(-55,Math.min(55,bankRight)):0
 const rx=Math.min(w*.60,85)/2,ry=h*.68/2,rad=angle*Math.PI/180
 const sin=Math.sin(rad),cos=Math.cos(rad),projection=Math.max(.001,Math.hypot(rx*sin,ry*cos))
 const contactX=(rx*rx-ry*ry)*sin*cos/projection
 return {left:w/2-contactX-rx,top:h*.84-projection-ry,width:rx*2,height:ry*2,angle,label:ready?(-angle).toFixed(1)+'°':'ZERO待'}
}
let replayBankSample=null
function uiReplay(p){
 if(replay?.vehicle==='car'){
  if(!('speed' in p))return
  uiText('viewerCarSpeed',finite(p.speed)?Math.round(p.speed)+' km/h':'— km/h')
  const ball=uiGet('viewerCarBall'),ok=finite(p.g)&&finite(p.right)
  ball.setAttribute('visibility',ok?'visible':'hidden')
  if(ok){
   const k=92/Math.max(gRange,Math.hypot(p.g,p.right))
   ball.setAttribute('cx',180-p.right*k);ball.setAttribute('cy',95+p.g*k)
  }
  return
 }
 replayBankSample=p.bank
 const {width:w,height:h}=driveRect(uiGet('viewerTirePanel'))
 const geom=replayTireGeometry(w,h,p.bank)
 const img=uiGet('viewerTire')
 for(const k of ['left','top','width','height'])img.style[k]=geom[k]+'px'
 img.style.transform='rotate('+geom.angle+'deg)'
 uiText('viewerBank',geom.label)
}
if(typeof ResizeObserver==='function')new ResizeObserver(()=>uiReplay({bank:replayBankSample})).observe(uiGet('viewerTirePanel'))
function uiOpenViewer(){
 if(typeof LogImport!=='undefined')LogImport.sync()
 if(!uiGet('viewer').open)uiGet('viewer').showModal()
 const latest=historyList().find(x=>x.rows?.length||x.normal?.count||(x.normalLog&&x.rowCount!==0))
 uiShow('logListPanel',false)
 if(latest&&!replay&&!phase)loadStoredRide(latest,true)
}
// With a portrait OS and a sideways device, visual vertical is physical X.
function setupSettingsScroll(){
 const panel=uiGet('settingsScroll')
 for(const [id,sign] of [['settingsUp',-1],['settingsDown',1]])
  uiGet(id).onclick=()=>{panel.scrollTop+=sign*Math.max(44,panel.clientHeight-42)}
 let drag=null
 panel.addEventListener('touchstart',e=>{
  drag=null
  if(!displayTurnQ||e.touches.length!==1||e.target.closest('input[type=range]'))return
  const t=e.touches[0]
  drag={turn:displayTurnQ,x:t.clientX,y:t.clientY,top:panel.scrollTop,active:false}
 },{passive:true})
 panel.addEventListener('touchmove',e=>{
  if(!drag||displayTurnQ!==drag.turn||e.touches.length!==1){drag=null;return}
  const dx=e.touches[0].clientX-drag.x,dy=e.touches[0].clientY-drag.y
  if(!drag.active){
   if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(dy))return
   drag.active=true
  }
  if(e.cancelable)e.preventDefault()
  panel.scrollTop=drag.top+(drag.turn===1?dx:-dx)
 },{passive:false})
 for(const type of ['touchend','touchcancel'])panel.addEventListener(type,()=>{drag=null},{passive:true})
}
function initializeUI(){
 setupSettingsScroll()
 uiGet('viewerTire').src=document.querySelector('#bikeInstrument image').getAttribute('href')
 const remembered=uiLoad('vehicle','bike');gRange=+[.25,.5,1].find(x=>x===+uiLoad('gRange',.5))||.5
 document.querySelectorAll('[name=gRange]').forEach(el=>{el.checked=+el.value===gRange;el.onchange=()=>{gRange=+el.value;uiStore('gRange',gRange);carPreview()}})
 document.querySelectorAll('[data-vehicle]').forEach(b=>b.onclick=()=>chooseVehicle(b.dataset.vehicle))
 for(const id of ['carZero','compactCarZero'])uiGet(id).onclick=()=>{
  if(phase&&r?.meter?.requestReference(now()))carPreview()
 }
 const gauge=uiGet('gauge');let x=null,y=null,suppressClick=false
 gauge.addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY})
 gauge.addEventListener('pointercancel',()=>{x=y=null})
 gauge.addEventListener('pointerup',e=>{
  if(x==null||y==null)return
  let dx=e.clientX-x,dy=e.clientY-y;x=y=null
  if(displayTurnQ)[dx,dy]=[dy,-dx]
  if(Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.4){
   const changed=!phase?chooseVehicle(vehicle==='bike'?'car':'bike'):typeof NavUI!=='undefined'&&NavUI.toggleRoadbookPage()
   if(changed){suppressClick=true;setTimeout(()=>suppressClick=false,400)}
  }
 })
 gauge.addEventListener('click',e=>{if(suppressClick){e.stopImmediatePropagation();e.preventDefault();suppressClick=false}},true)
 uiGet('settingsStart').onclick=()=>{uiGet('preferences').close();startLogging()}
 uiGet('viewerOpen').onclick=uiOpenViewer
 uiGet('selectLog').onclick=()=>{
  if(phase)return
  pauseReplay();uiShow('logListPanel',false)
  LogImport.sync();uiGet('openLogFile').onclick()
 }
 uiGet('manageLog').onclick=()=>{++logRequest;pauseReplay();if(typeof LogImport!=='undefined')LogImport.sync();historyList();uiShow('logListPanel',true)}
 uiGet('hideLogList').onclick=()=>uiShow('logListPanel',false)
 uiGet('replayStop').onclick=()=>{if(!replay)return;pauseReplay();if(typeof ReplayNav!=='undefined')ReplayNav.reset();drawReplay(0)}
 document.querySelectorAll('[data-rate]').forEach(b=>{b.onclick=()=>{
  factor=+b.dataset.rate
  document.querySelectorAll('[data-rate]').forEach(c=>{let on=c===b;c.classList.toggle('selected',on);c.setAttribute('aria-pressed',String(on))})
  uiText('pace',factor+'×')
 }})
 uiGet('viewer').addEventListener('close',()=>uiViewer(false))
 uiGet('mapExpand').onclick=()=>{
  const expanded=uiGet('app').classList.toggle('map-expanded')
  // Fullscreen hides the REC row. Keep the very same button and handler.
  uiGet(expanded?'mapPanel':'recGroup').append(uiGet('navActions'))
  uiGet('mapExpand').textContent=expanded?'×':'⛶';uiGet('mapExpand').setAttribute('aria-label',expanded?'地図パネルを縮小':'地図パネルを拡大');requestAnimationFrame(render)
 }
 uiGet('keepScreen').checked=uiLoad('keepScreen','true')==='true'
 uiGet('keepScreen').onchange=()=>{uiStore('keepScreen',uiGet('keepScreen').checked);syncEco()}
 uiGet('ecoToggle').onclick=()=>{if(automaticEco)ecoOverride=r;automaticEco=false;eco=!eco;syncEco();uiGet('displayMenu').close()}
 uiGet('nightToggle').onclick=()=>{night=!night;syncNight();uiGet('displayMenu').close()}
 eco=uiLoad('eco','false')==='true';night=uiLoad('night','false')==='true';syncNight();syncEco();setupBatteryEco()
 const reverse=uiGet('carReverse')
 if(reverse){reverse.checked=uiLoad('carReverse','1')==='1';reverse.onchange=()=>uiStore('carReverse',reverse.checked?'1':'0')}
 chooseVehicle(remembered==='car'?'car':'bike');uiViewer(false)
}
initializeUI()
// Mirrors native BankAngleDisplay Canvas geometry. The bike stays fixed,
// the ground is rotated around the outer opaque tyre contact point.
// Android angle is left-positive, Web bank is right-positive.
function drawAndroidBike(){
 if(vehicle!=='bike'||!uiGet('bikeSky'))return
 const rect=driveRect(uiGet('gauge')),w=rect.width,h=rect.height
 if(w<=0||h<=0)return
 const c=w/2,baseY=h*.78,th=Math.min(h*(h<225?.59:.72),224*.72,w*.54/.75),tw=th*.75,x0=c-tw/2,y0=baseY-th
 const shown=showStandTilt()&&idleTilt.value!=null?idleTilt.value:bank
 uiText('angle',finite(shown)?Math.abs(shown).toFixed(1)+'°':'—')
 const angle=-Math.max(-90,Math.min(90,shown??0)),radians=angle*Math.PI/180,ca=Math.cos(radians),sa=Math.sin(radians)
 let touchX=c,touchY=baseY,best=-Infinity
 for(const [x,y] of TireOutline){
  const px=x0+x*tw,py=y0+y*th,support=py*ca-(px-c)*sa
  if(support>best){best=support;touchX=px;touchY=py}
 }
 const attrs=(id,o)=>{const el=uiGet(id);for(const [k,v] of Object.entries(o))el.setAttribute(k,v)}
 const viewBox='0 0 '+w+' '+h
 attrs('bikeSky',{viewBox});attrs('bikeFace',{viewBox})
 const extent=Math.max(w,h)*4,surface=touchY-(3+2*Math.min(1,Math.abs(angle)/50))
 attrs('ground',{transform:'rotate('+angle+' '+touchX+' '+touchY+')'})
 BikeScenery.advance(phase?r?.id:null,now(),phase?liveSpeed():null,!document.hidden&&!eco)
 if(!uiGet('bikeInstrument').hidden)BikeScenery.draw('bike',w,h,touchX,surface,0)
 attrs('groundFill',{x:touchX-extent,y:surface,width:extent*2,height:extent*2})
 attrs('horizon',{d:'M'+(touchX-extent)+' '+surface+'H'+(touchX+extent)})
 attrs('groundColorTop',{'stop-color':night?'#0a1119':'#526878'})
 attrs('groundColorBottom',{'stop-color':night?'#010306':'#344956'})
 attrs('bikeTire',{x:x0,y:y0,width:tw,height:th})
 const r0=Math.min(w*.43,h*.73),point=(a,r=r0)=>[c+r*Math.cos(a*Math.PI/180),baseY+r*Math.sin(a*Math.PI/180)]
 const arc=(start,end)=>'M'+point(start).join(' ')+' A'+r0+' '+r0+' 0 0 1 '+point(end).join(' ')
 attrs('bikeTrack',{d:arc(180,255)+' '+arc(285,360)})
 const left=Math.max(0,Math.min(75,r?.left??0)),right=Math.max(0,Math.min(75,r?.right??0))
 attrs('lp',{d:left>.1?arc(180,180+left):''});attrs('rp',{d:right>.1?arc(360-right,360):''})
 let marks='',dots=''
 for(let deg=0;deg<=75;deg+=15){for(const a of [180+deg,360-deg]){
  const major=deg%30===0
  marks+='<path d="M'+point(a,r0-(major?10:6)).join(' ')+' L'+point(a,r0-2).join(' ')+'" stroke="#edf6f9" stroke-opacity="'+(major?.7:.4)+'" stroke-width="'+(major?1.6:1)+'"/>'
 }}
 for(const [v,a,color] of [[left,180+left,'#ffbf57'],[right,360-right,'#57e1d1']])if(v>.1){const [x,y]=point(a);dots+='<circle cx="'+x+'" cy="'+y+'" r="6.5" fill="white"/><circle cx="'+x+'" cy="'+y+'" r="4.5" fill="'+color+'"/>'}
 uiGet('marks').innerHTML=marks;uiGet('bikePeakDots').innerHTML=dots
 const top=y0+th*.10,bottom=y0+th*.92,mid=(top+bottom)/2,half=(bottom-top)/2
 const gY=g=>mid+Math.max(-.35,Math.min(.35,g))/.35*half
 const line=(x1,y1,x2,y2)=>'M'+x1+' '+y1+' L'+x2+' '+y2
 attrs('gTrack',{d:line(c,top,c,bottom)});attrs('gMid',{d:line(c-8,mid,c+8,mid)})
 attrs('gAccelPeak',{d:(r?.accel??0)>.001?line(c-10,gY(r.accel),c+10,gY(r.accel)):''})
 attrs('gBrakePeak',{d:(r?.brake??0)>.001?line(c-10,gY(-r.brake),c+10,gY(-r.brake)):''})
 const pin=uiGet('gpin');pin.hidden=false;pin.style.top=gY(forward??0)+'px';pin.style.left=c+'px'
 // Source native labels default to 0; on missing IMU keep current BANK
 // explicitly unavailable rather than displaying a fabricated measurement.
 const currentSpeed=liveSpeed()
 uiText('speed',finite(currentSpeed)?Math.max(0,Math.round(currentSpeed)):phase?'—':0)
 uiText('brake','B '+(r?.brake??0).toFixed(2)+'G');uiText('accel','A '+(r?.accel??0).toFixed(2)+'G')
 uiText('left',(r?.left??0).toFixed(1)+'°');uiText('right',(r?.right??0).toFixed(1)+'°')
}
drawAndroidBike()

uiGet('tiltAccess').onclick=async()=>{
 try{
  if(await window.DeviceMotionEvent.requestPermission()!=='granted')throw Error()
  uiShow('tiltAccess',false)
 }catch{idleTilt.denied=true;uiShow('tiltAccess',false)}
}
document.addEventListener('visibilitychange',syncIdleTilt)
uiGet('viewer').addEventListener('close',syncIdleTilt)
if(typeof MutationObserver==='function')new MutationObserver(syncIdleTilt).observe(uiGet('viewer'),{attributes:true,attributeFilter:['open']})
syncIdleTilt()
