'use strict';
// Display-only map controller. The pre-START GPS watch never writes a log;
// it stops before the existing ride GPS watch begins.
const RideMap=(()=>{
 const $m=id=>document.getElementById(id),shown=(id,on)=>{$m(id).hidden=!on}
 const get=(k,d)=>{try{return localStorage.getItem('blmap:'+k)??d}catch{return d}}
 const store=(k,v)=>{try{localStorage.setItem('blmap:'+k,String(v))}catch{}}
 const state={liveCourse:null,track:[],idle:null,token:0,viewerPoint:null,graphWidth:500}
 const live=new BikeMap.View({canvas:$m('liveCanvas'),credits:$m('liveCredits'),status:$m('liveMapStatus'),north:$m('mapNorth'),
  active:()=>!document.hidden&&!$m('liveMap').hidden&&!document.body.classList.contains('eco')&&!$m('viewer').open&&!$m('navSearchDialog')?.open,
  onLongPress:p=>{if(typeof NavUI!=='undefined')NavUI.selectFromMainMap(p)},canLongPress:()=>!phase,
  headingUp:get('headingUp','true')==='true',source:get('base','osm'),zoom:Math.max(4,Math.min(19,+get('zoom',16)||16))})
 RainLayer.attach(live,get('rain','false')==='true',on=>store('rain',on))
 const replayView=new BikeMap.View({canvas:$m('replayCanvas'),credits:$m('replayCredits'),status:$m('replayMapStatus'),north:$m('replayNorth'),
  active:()=>!document.hidden&&$m('viewer').open&&!$m('replayMap').hidden,headingUp:false,source:get('replay','osm'),zoom:16,
  onWidth:w=>{state.graphWidth=Math.max(40,Math.min(4000,w));if(replay)drawReplay(replay.t)},onInteract:()=>{if(replay)pauseReplay()}})
 const controls=(view,prefix)=>{
  $m(prefix+'Minus').onclick=()=>{view.setZoom(view.zoom-1);if(view===live)store('zoom',view.zoom)}
  $m(prefix+'Plus').onclick=()=>{view.setZoom(view.zoom+1);if(view===live)store('zoom',view.zoom)}
  $m(prefix+'Follow').onclick=()=>{view.recenter();if(view===live&&!phase&&$m('gps').checked)resumeIdle(true)}
  $m(prefix+'North').onclick=()=>{view.toggleNorth();if(view===live)store('headingUp',view.headingUp)}
 }
 controls(live,'map');controls(replayView,'replay')
 const radio=(name,val,set)=>{document.querySelectorAll('input[name="'+name+'"]').forEach(e=>{e.checked=e.value===val;e.onchange=()=>{if(e.checked)set(e.value)}})}
 function chooseLive(source){if(!['osm','gsi_std'].includes(source))return;live.setSource(source);store('base',source);radio('baseMap',source,chooseLive)}
 function chooseReplay(source){if(!['osm','gsi_std','gsi_photo'].includes(source))return;replayView.setSource(source);store('replay',source);radio('replayMapSource',source,chooseReplay);$m('viewerMapSource').textContent='地図 '+({osm:'OSM',gsi_std:'地理院',gsi_photo:'写真'}[source])}
 chooseLive(live.source);chooseReplay(replayView.source)
 const layers=$m('replayLayers')
 const choices={layerOsm:'osm',layerStd:'gsi_std',layerPhoto:'gsi_photo'}
 $m('viewerMapSource').onclick=()=>{
  for(const [id,key] of Object.entries(choices)){
   const b=$m(id);b.disabled=key!=='osm'&&!state.japanese
   b.setAttribute('aria-pressed',String(key===replayView.source))
  }
  layers.showModal()
 }
 $m('closeLayers').onclick=()=>layers.close()
 for(const [id,key] of Object.entries(choices))$m(id).onclick=()=>{chooseReplay(key);layers.close()}
 $m('replayCanvas').addEventListener('dblclick',()=>replayView.recenter())
 function compass(){
  $m('northMode').textContent=replayView.headingUp?'進行方向':'北固定'
  $m('northNeedle').style.transform='rotate('+(replayView.headingUp?-(replayView.course||0):0)+'deg)'
 }
 $m('replayNorth').onclick=()=>{replayView.toggleNorth();compass()}
 function sync(){
  const active=$m('gps').checked&&BikeMap.valid(live.point)&&phase!=='demo'
  shown('liveMap',active);shown('mapUnavailable',!active)
  $m('mapSurface').classList.toggle('has-map',active)
  if(!active)$m('mapUnavailable').textContent=!$m('gps').checked?'GPS OFF':phase==='demo'?'デモ走行':phase?'GPS位置を取得中':'GPS位置未取得'
  $m('mapFollow').disabled=!$m('gps').checked
  $m('mapMinus').disabled=$m('mapPlus').disabled=!active
  for(const id of ['radiusDisplayEnabled','radiusVoiceEnabled'])$m(id).disabled=!!phase
  $m('bankVoiceEnabled').disabled=!!phase||vehicle==='car'
  shown('bankVoiceRow',vehicle==='bike')
  live.setVehicle(vehicle);if(active)live.setLean(vehicle==='bike'&&phase?bank:0)
  if(active!==sync.previous){sync.previous=active;live.schedule()}
 }
 function accept(p,course,record){
  if(!BikeMap.valid(p)||!Number.isFinite(p.acc)||p.acc>50||p.acc<0)return
  if(Number.isFinite(course)&&p.speed>=7.2&&p.acc<=25)state.liveCourse=(course%360+360)%360
  if(record){
   const last=state.track.at(-1)
   if(!last||last.lat!==p.lat||last.lon!==p.lon){
    // Track compaction must not mutate the last fix used by NavUI.
    state.track.push({...p});live.setRoute(state.track)
   }else last.t=p.t
  }
  live.setPoint(p,state.liveCourse,live.follow&&live.guidance);sync()
  if(!phase&&typeof uiSync==='function'){
   uiSync()
   clearTimeout(state.expiry)
   state.expiry=setTimeout(()=>{if(!phase&&live.point===p)uiSync()},Math.max(1,p.t*1000+6001-now()))
  }
  if(typeof NavUI!=='undefined')try{NavUI.fix(p,course,record)}catch(e){console.warn("nav display:",e)}
 }
 function fix(gps,course,record){
  if(phase==='demo'||now()/1000-gps.t>6)return
  accept({lat:gps.lat,lon:gps.lon,acc:gps.accuracy,speed:gps.speed,t:gps.t},course,record)
 }
 function stopIdle(){state.token++;if(state.idle!=null){navigator.geolocation?.clearWatch(state.idle);state.idle=null}}
 async function resumeIdle(explicit=false){
  if(phase||document.hidden||!$m('gps').checked||state.idle!=null||!navigator.geolocation)return
  const token=++state.token
  // Do not interrupt opening with an unexpected browser permission dialog.
  // If already granted, mirror the native pre-START GPS map.
  if(!explicit){try{if((await navigator.permissions?.query({name:'geolocation'}))?.state!=='granted')return}catch{return}}
  if(token!==state.token||phase||document.hidden||!$m('gps').checked)return
  try{state.idle=navigator.geolocation.watchPosition(p=>{
   if(token!==state.token||phase)return
   const q=p.coords
   if(Date.now()-p.timestamp>6000)return
   accept({lat:q.latitude,lon:q.longitude,acc:q.accuracy,speed:Number.isFinite(q.speed)?q.speed*3.6:null,t:now()/1000},q.heading,false)
  },e=>{if(token===state.token){stopIdle();if(!live.point)$m('mapUnavailable').textContent=e.code===1?'GPS権限なし':'GPS位置を取得できません'}},{enableHighAccuracy:true,maximumAge:0,timeout:15000})}catch{}
 }
 function start(record){stopIdle();if(record){state.track=[];live.setRoute(state.track);live.follow=true;live.recenter()}sync()}
 function finish(){sync();resumeIdle()}
 function onReplay(points){
  replayView.reset();replayView.setVehicle(replay?.vehicle??'bike');replayView.headingUp=false;replayView.updateNorth()
  state.viewerPoint=null
  const first=points.find(BikeMap.valid);shown('replayMap',!!first);shown('viewerMapLabel',!first)
  $m('viewerMapSource').disabled=!first
  state.japanese=!!first&&BikeMap.japan(first)
  const preferred=get('replay','osm')
  if(state.japanese)chooseReplay(preferred)
  else{replayView.setSource('osm');$m('viewerMapSource').textContent='地図 OSM'}
  if(first){replayView.setRoute(points);replayView.setPoint(first,first.heading,true)}
 }
 function replayFrame(p,points,index){
  // Keep the last recorded valid position through brief GPS gaps. No live GPS.
  let fix=p
  if(!BikeMap.valid(p))fix=p.lastGpsIndex>=0?points[p.lastGpsIndex]:null
  if(!BikeMap.valid(fix))return
  const changed=!state.viewerPoint||state.viewerPoint.lat!==fix.lat||state.viewerPoint.lon!==fix.lon||state.viewerPoint.heading!==fix.heading
  replayView.follow=!!playTimer||changed
  if(changed){replayView.setPoint(fix,fix.heading,true);state.viewerPoint=fix}
  compass();replayView.setLean(p.bank)
 }
 function closeReplayMap(){shown('replayMap',false);replayView.reset();state.viewerPoint=null;live.schedule()}
 $m('gps').onchange=()=>{if(!$m('gps').checked)stopIdle();else resumeIdle();sync()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopIdle();else{resumeIdle();live.schedule();replayView.schedule()}})
 window.addEventListener('pagehide',stopIdle)
 window.addEventListener('resize',()=>{live.schedule();replayView.schedule()})
 return {start,finish,fix,sync,resumeIdle,stopIdle,onReplay,live,replayView,replayFrame,closeReplayMap,get graphWidth(){return state.graphWidth},redraw:()=>{live.schedule();replayView.schedule()}}
})()
RideMap.sync()
