// Android LogViewer: independent replay-only navigation. No live GPS, no
// reroute loop, no route request on graph scrub, no stopping playback at arrival.
'use strict'
const ReplayNav=(()=>{
 const el=id=>document.getElementById(id),show=(id,on)=>{el(id).hidden=!on},say=(id,t)=>{el(id).textContent=t}
 let fixes=[],enabled=false,savedGoal=false,route=null,tracker=null,arrived=false,abort=null,serial=0,last=-1,pending=false,failed=false,utterance=null
 const viewer=el('viewer'),nav=el('replayNav'),voice=el('replayVoice')
 const view=new JunctionMap.View({canvas:el('replayJunctionCanvas'),credits:el('replayJunctionCredits'),status:el('replayJunctionStatus'),active:()=>viewer.open&&!document.hidden&&!el('replayJunction').hidden})
 function cancelVoice(){
  if(utterance){utterance=null;try{window.speechSynthesis?.cancel()}catch{}}
 }
 function speak(text){
  if(!voice.checked||!playTimer||!viewer.open||document.hidden||phase)return
  const synth=window.speechSynthesis
  if(!synth||!window.SpeechSynthesisUtterance)return
  try{
   // Replay is parked/offline evaluation. Avoid accumulated obsolete cues at 16×.
   if(utterance)return
   const u=typeof BikeLanguage!=='undefined'?BikeLanguage.speech(text,synth):new window.SpeechSynthesisUtterance(text)
   if(!u.lang)u.lang='ja-JP'
   u.volume=typeof Voice!=='undefined'?Voice.volume:1
   utterance=u;u.onend=u.onerror=()=>{if(utterance===u)utterance=null};synth.speak(u)
  }catch{utterance=null}
 }
 function text(t){say('replayNavStatus',t);show('replayNavStatus',!!t&&enabled)}
 function clearCard(){show('replayJunction',false);view.set(null);CurveUI.replayFrame(null);el('viewerMap').classList.remove('with-curve');RideMap.replayView.setBrakePoint(null)}
 function clearRoute(){
  ++serial;abort?.abort();abort=null;pending=false;failed=false;route=null;tracker=null;arrived=false;last=-1;cancelVoice();clearCard();RideMap.replayView.setPlan()
 }
 function indexAt(t){let i=0,j=fixes.length;while(i<j){const m=(i+j)>>1;if(fixes[m].t<=t)i=m+1;else j=m}return Math.max(0,i-1)}
 function load(points){
  clearRoute();enabled=false;savedGoal=false;nav.checked=false
  // Web CSV can repeat one GPS fix in many BANK rows; keep a ~1 Hz view
  // of repeated positions, while preserving changed coordinates.
  fixes=[]
  for(const p of points){
   if(!NavCore.valid(p)||!Number.isFinite(p.acc)||p.acc<0||p.acc>100||!Number.isFinite(p.t))continue
   const prev=fixes.at(-1)
   if(prev&&(p.t<=prev.t||(p.lat===prev.lat&&p.lon===prev.lon&&p.t-prev.t<1)))continue
   fixes.push(p)
  }
  nav.disabled=fixes.length<2
  show('replaySavedGoal',false);text('')
 }
 function reset(){clearRoute();text(enabled?'▶ 再生で案内図を再計算します':'')}
 function close(){clearRoute();fixes=[];enabled=false;nav.checked=false;nav.disabled=true;show('replaySavedGoal',false);text('')}
 function frame(time,bank){
  if(!enabled||!tracker||!fixes.length)return
  view.setVehicle(replay?.vehicle??'bike');view.lean(bank)
  const i=indexAt(time);if(i<=last)return
  if(arrived){view.set(tracker.arrivalCard(fixes[i]));last=i;return}
  // A bank-only redraw must not count as a newly received GPS fix.
  let d
  for(let n=Math.max(0,last+1);n<=i;n++){
   const p=fixes[n];d=tracker.fix(p,p.t*1000,{...CurveUI.settings(replay?.vehicle??'bike'),speedVoice:false})
   if(d?.event==='arrived'){arrived=true;cancelVoice();clearCard();text('ゴール到着・ログ再生は継続');if(playTimer)speak('目的地に到着しました')
    show('replayJunction',true);say('replayJunctionDistance','到着');say('replayJunctionAngle','')
    view.setVehicle(replay?.vehicle??'bike');view.set(tracker.arrivalCard(fixes[i]))
    break}
   if(d&&playTimer&&n===i)for(const e of d.events||[])speak(e.text)
  }
  last=i;if(arrived||!d)return
  const cv=d.curve
  CurveUI.replayFrame(cv);el('viewerMap').classList.toggle('with-curve',!!(cv?.visible&&cv.shape.length>=2))
  RideMap.replayView.setBrakePoint(cv?.brakePoint)
  RideMap.replayView.setPlan(route.points,[],d.progress||0)
  if(JunctionMap.hasCard(d)){
   show('replayJunction',true);say('replayJunctionDistance',JunctionMap.distanceLabel(d.turnMeters))
   say('replayJunctionAngle',d.finalApproach?'':Number.isFinite(d.turnAngle)?Math.abs(d.turnAngle)+'°':d.turnDirection||'')
   view.setVehicle(replay?.vehicle??'bike');view.lean(bank);view.set(d)
  }else {show('replayJunction',false);view.set(null)}
 }
 async function prepare(){
  if(!enabled||!replay||!viewer.open||fixes.length<2||pending||tracker||failed)return
  const initialIndex=indexAt(replay.t),first=fixes[initialIndex],plan=NavUI.plan,goal=savedGoal&&plan.goal?plan.goal:fixes.at(-1)
  if(BikeMap.distance(first,goal)<1){failed=true;text('ログ終点付近です。GPS・BANK再生は可能');return}
  const generation=++serial,controller=abort=new AbortController();pending=true
  text('ルート計算中…（記録GPSの再生位置と目的地のみ使用）')
  try{
   const result=await NavCore.calculate([first,goal],plan.mode,plan.conditions,null,controller.signal,replay?.vehicle??'bike')
   if(generation!==serial||!enabled||!viewer.open)return
   route=result;tracker=new NavCore.Tracker(route,goal,0,true);last=initialIndex-1
   RideMap.replayView.setPlan(route.points)
   text('経路準備完了');frame(replay.t,replayBankSample)
  }catch{if(generation===serial){failed=true;text('経路取得できません。GPS・BANK再生は可能')}}
  finally{if(generation===serial){pending=false;abort=null}}
 }
 nav.onchange=()=>{
  enabled=nav.checked&&!nav.disabled;clearRoute()
  const goal=NavUI.plan.goal
  show('replaySavedGoal',enabled&&!!goal)
  savedGoal=false;say('replaySavedGoal','ログ終点へ')
  if(enabled){view.setSource(el('junctionGSI').checked?'gsi_std':el('junctionPhoto').checked?'gsi_photo':'osm');prepare()}
  else text('')
 }
 voice.onchange=()=>{if(!voice.checked)cancelVoice()}
 el('replaySavedGoal').onclick=()=>{savedGoal=!savedGoal;say('replaySavedGoal',savedGoal?'登録した目的地':'ログ終点へ');clearRoute();prepare()}
 return {load,reset,close,frame,prepare,pause:cancelVoice,get enabled(){return enabled}}
})()
