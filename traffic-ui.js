'use strict'
// Native trial's TrafficIndex + MainActivity updateTraffic. It is independent
// of measurement and recording. Japan data is device-local, never uploaded.
const TrafficUI=(()=>{
 const $t=id=>document.getElementById(id),key='bltraffic:',core=TrafficCore
 const read=(k,d)=>{try{return localStorage.getItem(key+k)??d}catch{return d}}
 const write=(k,v)=>{try{localStorage.setItem(key+k,String(v))}catch{}}
 const monitor=new core.Monitor()
 let jp=null,raw=null,approachRaw=null,foreign=null,foreignCenter=null,foreignAt=-Infinity,requestedAt=-Infinity,pending=null,epoch=0,activeIndex=null,source='',lastStatus='',busy=false,restoreAgain=false,restoring=false
 let settings={auto:read('auto','true')==='true',supplement:read('supplement','false')==='true',learn:read('learn','true')==='true',speedVoice:read('speedVoice','true')==='true',stopVoice:read('stopVoice','true')==='true',speed:read('speed','true')==='true',diagrams:read('diagrams','true')==='true',overseas:read('overseas','true')==='true'}
 const status=s=>{if(s!==lastStatus){lastStatus=s;$t('trafficDataStatus').textContent=s}}
 const autoStatus=s=>{$t('trafficAutoStatus').textContent=s}
 const domestic=new TrafficJapan.Loader(autoStatus)
 function edition(){
  const m=TrafficJapan.edition
  $t('trafficEdition').textContent=m.slice(0,4)+'年'+Number(m.slice(4))+'月分'
 }
 async function refreshData(force=false){
  const allowed=()=>settings.auto&&!phase&&!document.hidden&&navigator.onLine!==false
  const ok=await TrafficJapan.refresh(allowed,force)
  if(!allowed())return
  edition()
  if(ok===false)autoStatus('日本：更新を確認できません。保存済みのデータを利用します')
  if(ok===true)autoStatus('日本：更新確認済み・STARTで周辺を取得')
 }
 edition()
 const enabled=()=>settings.speed||settings.diagrams||settings.stopVoice||settings.speedVoice
 function prepare(p,nav){
  if(!phase||phase==='demo'||!$t('gps').checked||!core.valid(p)||!core.inJapan(p)||!enabled()||!settings.auto)return jp
  return domestic.update(p,nav,jp)
 }
 const speedLabel=()=>{
  const alert=$t('stopAlert'),q=monitor.notice
  alert.hidden=!q||q.rail||!settings.diagrams||!fresh()||eco||!$t('gps').checked
  alert.textContent=alert.hidden?'':'一時停止 '+q.meters+'m'
  const v=monitor.speed,el=$t('trafficSpeed')
  el.hidden=v==null||eco||!$t('gps').checked||!phase||phase==='demo'||performance.now()/1000-monitor.last>3.5
  el.classList.toggle('conditional',monitor.reference);el.textContent=v==null?'':String(v);el.title=source+' 参考値・現地標識優先'
 }
 function reset(){if(domestic.abort||domestic.near.length||domestic.route||domestic.index.parts.length)domestic.reset();monitor.reset();activeIndex=null;source='';speedLabel()}
 function clearNotice(){monitor.notice=null;monitor.passive=null;monitor.upcoming=[];speedLabel()}
 function db(){return new Promise((resolve,reject)=>{if(typeof indexedDB==='undefined'){reject(Error('端末保存を利用できません'));return}const r=indexedDB.open('BikeLoggerTraffic',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
 async function persisted(value,put=false){
  const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('data',put?'readwrite':'readonly'),s=t.objectStore('data'),q=put?s.put(value,'japan'):s.get('japan');t.oncomplete=()=>resolve(q.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}finally{d.close()}
 }
 async function unpack(buf){
  if(buf.byteLength>32*1024*1024)throw Error('ファイルが32MBを超えています')
  const p=new Uint8Array(buf,0,Math.min(2,buf.byteLength))
  if(p[0]!==31||p[1]!==139)return buf
  if(typeof DecompressionStream==='undefined')throw Error('このブラウザではgzipを解凍できません。展開済みファイルを選択してください')
  const reader=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>64*1024*1024){await reader.cancel();throw Error('展開後のデータが64MBを超えています')}chunks.push(value)}}finally{reader.releaseLock()}
  const out=new Uint8Array(size);let i=0;for(const c of chunks){out.set(c,i);i+=c.byteLength}return out.buffer
 }
 async function load(primary,approaches=null){
  const primaryData=await unpack(primary);if(phase)throw Error('STOPしてから読み込んでください');const idx=core.decode(primaryData);if(!idx.count)throw Error('規制データが空です')
  if(approaches){const data=await unpack(approaches);if(phase)throw Error('STOPしてから読み込んでください');core.decode(data,idx,true)}
  return idx
 }
 async function restore(){
  if(restoring||busy||jp)return;restoring=true;restoreAgain=false
  try{const a=await persisted(null);if(a?.primary&&!busy&&!jp){const idx=await load(a.primary,a.approaches);if(!busy&&!jp&&!phase){jp=idx;raw=a.primary;approachRaw=a.approaches;status(approachRaw?'日本データ：端末保存済み':'日本データ：端末保存済み（非ナビ接近データなし）')}else if(phase&&!jp)restoreAgain=true}}catch{if(phase)restoreAgain=true}finally{restoring=false}
 }
 async function importFile(e,isApproach){
  const file=e.target.files?.[0];e.target.value='';if(!file||busy||phase)return
  if(isApproach&&!raw){status('先に規制データを選んでください');return}
  busy=true;sync();status('交通規制データを読み込み中')
  try{
   if(file.size>32*1024*1024)throw Error('ファイルが32MBを超えています')
   const buf=await file.arrayBuffer(),bundle=!isApproach?core.splitBundle(buf):null,a=isApproach?raw:bundle?.primary??buf,b=isApproach?buf:bundle?.approaches??null,idx=await load(a,b)
   // Never mix approaches from different index versions; reload both after
   // replacing the primary dataset.
   if(phase)throw Error('STOPしてから読み込んでください')
   jp=idx;raw=a;approachRaw=b;reset()
   try{await persisted({primary:a,approaches:b},true);status(b?'日本データ：端末保存済み':'日本データ：端末保存済み（非ナビ接近データなし）')}catch{status('日本データ：今回のみ利用（端末保存不可）')}
  }catch(err){status('読込失敗：'+err.message)}finally{busy=false;sync()}
 }
 function cancel(){epoch++;pending?.abort();pending=null}
 function request(p,japan=false){
  const t=performance.now()/1000
  if(pending||t-requestedAt<60||foreignCenter&&core.distance(p,foreignCenter)<1000&&t-foreignAt<900)return
  requestedAt=t;const generation=++epoch,controller=new AbortController();pending=controller
  const timer=setTimeout(()=>controller.abort(),20000)
  // Explicit in settings; current location only, no recorded history.
  fetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(TrafficOSM.query(p)),{signal:controller.signal,cache:'no-store'})
   .then(r=>{if(!r.ok)throw Error('OSM '+r.status);return r.json()})
   .then(data=>{if(generation!==epoch||controller.signal.aborted)return;foreign=TrafficOSM.index(data.elements,p);foreignCenter={lat:p.lat,lon:p.lon};foreignAt=performance.now()/1000;if(japan)autoStatus('日本：OSM補完データ取得済み');else status('海外OSM規制：取得済み（参考）')})
   .catch(()=>{if(generation===epoch){if(japan)autoStatus('日本：OSM補完データ取得失敗');else status('海外OSM規制：取得できません')}})
   .finally(()=>{clearTimeout(timer);if(generation===epoch)pending=null})
 }
 // Only aggregate counts, retained until the next trip. No coordinates stored.
 let review=null
 function reviewFix(idx,p){
  const label=$t('trafficReview')
  if(!label||typeof r==='undefined'||!r||!core.valid(p))return
  if(review?.id!==r.id)review={id:r.id,near:0,match:0,voice:0}
  if(idx){
   let count=0
   for(const s of idx.near(idx.stops,p,2))if(!s.rail&&core.distance(p,s.point)<=250)count++
   review.near=Math.max(review.near,count)
  }
  if(monitor.notice&&!monitor.notice.rail)review.match++
  showReview(label)
 }
 function showReview(label){
  label.hidden=false
  label.textContent='直近の走行・一時停止　半径250mの収録方向数（最大）'+review.near+' ／ 進路一致 '+review.match+'回（GPS更新単位） ／ 発声開始 '+review.voice+'回'
 }
 function update(p,h,nav,record){
  if(!record||!phase||phase==='demo'||!$t('gps').checked){reset();return null}
  let idx=null
  if(core.inJapan(p)){
   const t=performance.now()/1000
   idx=prepare(p,nav);source=settings.auto&&domestic.usingOsm?'JARTIC / OSM':'JARTIC'
   if(settings.auto&&settings.supplement&&enabled()&&p.acc<=12&&t>=p.t&&t-p.t<=3.5){
    const local=domestic.index
    const needSpeed=(settings.speed||settings.speedVoice)&&!local.zones.some(z=>core.inside(p,z.ring))&&local.near(local.speeds,p,10).next().done
    const needStops=(settings.stopVoice||settings.diagrams)&&local.near(local.stops,p,10).next().done
    if((needSpeed||needStops)&&(!domestic.abort||domestic.prefetch)){
     request({lat:+p.lat.toFixed(2),lon:+p.lon.toFixed(2)},true)
     if(foreign&&foreignCenter&&core.distance(p,foreignCenter)<1700&&t-foreignAt<900){
      local.supplement(foreign,needSpeed,needStops);idx=local;source='JARTIC / OSM'
     }
    }
   }
  }
  else if(settings.overseas&&(settings.speed||settings.diagrams||settings.speedVoice||settings.stopVoice)){
   const t=performance.now()/1000
   if(p.acc<=12&&t-p.t>=0&&t-p.t<=3.5)request(p)
   if(foreign&&foreignCenter&&core.distance(p,foreignCenter)<=1700&&t-foreignAt<=900)idx=foreign
   source='OSM'
  }
  if(idx!==activeIndex){monitor.reset();activeIndex=idx}
  settings.decelG=CurveUI.settings().decelG
  const hit=monitor.update(idx,p,h,nav,settings,performance.now()/1000)
  reviewFix(idx,p);speedLabel();return hit
 }
 function fresh(){return !!phase&&phase!=='demo'&&performance.now()/1000-monitor.last<=3.5}
 function speak(hit){
  if(!Voice.enabled)return
  if(hit){
   const key=core.signKey(hit)
   Voice.restriction(hit.rail?'この先、踏切です':'とまれ',key,
    ()=>fresh()&&settings.stopVoice&&monitor.upcoming.some(q=>core.signKey(q)===key&&q.meters>0),
    ()=>{monitor.mark(hit);if(!hit.rail&&review){review.voice++;showReview($t('trafficReview'))}},hit.rail?'この先、踏切です':'一時停止に注意')
  }
  const limit=monitor.change
  if(limit!=null)Voice.navigation(monitor.reference?'参考、規制情報は'+limit+'キロです':'制限速度が'+limit+'キロに変わりました',
    ()=>fresh()&&settings.speedVoice&&monitor.stable===limit&&monitor.misses<2)
 }
 function symbols(diagram){
  const {center,heading,line}=diagram
  const out=activeIndex.symbols(center,heading,line)
  for(const q of monitor.upcoming){
   const [x,y]=core.screen(center,heading,q.point)
   if(x>=0&&x<=1&&y>=0&&y<=1&&!out.some(s=>Math.hypot(s.x-x,s.y-y)<.001))out.push({x,y,rail:q.rail})
  }
  return out
 }
 function decorate(data,navActive){
  if(!activeIndex||performance.now()/1000-monitor.last>3.5)return data
  const hit=monitor.notice,atTurn=navActive&&hit&&data?.turnMeters>=0&&Math.abs(hit.meters-data.turnMeters)<=22&&!data.finalApproach
  const mid=hit&&settings.diagrams&&!atTurn&&(!navActive||data?.turnMeters==null||data.turnMeters<0||hit.meters<data.turnMeters)
  if(mid)return {...data,turnMeters:hit.meters,turnAngle:null,turnDirection:hit.rail?'踏切':'止まれ（推定）',finalApproach:false,traffic:true,diagram:{center:hit.point,heading:hit.heading,line:hit.shape,marker:hit.vehicle,markerHeading:0},trafficSigns:symbols({center:hit.point,heading:hit.heading,line:hit.shape})}
  if(data?.diagram&&navActive&&settings.diagrams)return {...data,trafficSigns:symbols(data.diagram)}
  return data
 }
 function sync(){
  const running=!!phase;if(!running&&restoreAgain&&!restoring&&!busy)restore();for(const id of ['trafficJapanAuto','trafficJapanOsm','trafficLearn','trafficSpeedVoice','trafficStopVoice','trafficSpeedEnabled','trafficDiagramEnabled','trafficOverseasEnabled','trafficImport','trafficApproachImport','trafficRemove'])$t(id).disabled=running||busy
  if(!phase||phase==='demo'||!$t('gps').checked){if(pending)cancel();reset()}
  else if(performance.now()/1000-monitor.last>3.5){monitor.clear();speedLabel()}
  else speedLabel()
 }
 for(const [prop,id] of [['auto','trafficJapanAuto'],['supplement','trafficJapanOsm'],['learn','trafficLearn'],['speedVoice','trafficSpeedVoice'],['stopVoice','trafficStopVoice'],['speed','trafficSpeedEnabled'],['diagrams','trafficDiagramEnabled'],['overseas','trafficOverseasEnabled']]){
  const el=$t(id);el.checked=settings[prop];el.onchange=()=>{settings[prop]=el.checked;write(prop,el.checked);if(prop==='auto')autoStatus(el.checked?'日本：STARTで自動取得':'日本：自動取得OFF');if(!el.checked)cancel();reset()}
 }
 $t('trafficImport').onchange=e=>importFile(e,false);$t('trafficApproachImport').onchange=e=>importFile(e,true)
 $t('trafficRemove').onclick=async()=>{if(phase||busy)return;jp=null;raw=null;approachRaw=null;restoreAgain=false;reset();await domestic.remove();foreign=null;foreignCenter=null;requestedAt=-Infinity;try{await persisted(null,true)}catch{}status('日本データ：未読込')}
 status('手動データ：未読込');if(!settings.auto)autoStatus('日本：自動取得OFF');restore()
 return {refreshData,prepare,get learn(){return settings.learn},update,speak,decorate,sync,reset,clearNotice,get validData(){return !!activeIndex&&performance.now()/1000-monitor.last<=3.5},get notice(){return monitor.notice},get speed(){return monitor.speed}}
})()
