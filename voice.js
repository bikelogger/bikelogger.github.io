'use strict'
// Android guide messages, using the browser speech engine instead of Android TTS.
// Nothing here feeds back to ZERO, BANK, GPS, or storage.
const Voice=(()=>{
 const el=id=>document.getElementById(id)
 const get=(k,def)=>{try{return localStorage.getItem('blvoice:'+k)??def}catch{return def}}
 const set=(k,v)=>{try{localStorage.setItem('blvoice:'+k,String(v))}catch{}}
 let enabled=get('enabled','true')==='true',volume=Number(get('volume','1')),bankEnabled=get('bank','true')==='true'
 volume=Number.isFinite(volume)?Math.max(0,Math.min(1,volume)):1
 let active=null,queue=[],noticeTimer=null,watchdog=null,epoch=0
 const detector=new BankSectionVoice(),radiusDetector=typeof PassiveRadius!=='undefined'?new PassiveRadius():null
 let radiusDisplay=get('radiusDisplay','true')==='true',radiusVoice=get('radiusVoice','true')==='true',radius=null,radiusArmed=true,radiusStraight=0,lastRadius=-Infinity
 function radiusLabel(){const e=el('passiveRadius');if(e){e.hidden=!radiusDisplay||radius==null;e.textContent=radius==null?'':'推定 R '+radius+'m'}}
 function resetRadius(){radiusDetector?.reset();radius=null;radiusArmed=true;radiusStraight=0;lastRadius=-Infinity;radiusLabel()}
 function radiusFix(gps,angle,trusted){
  if(!radiusDetector)return
  if(typeof NavUI!=='undefined'&&NavUI.active){if(radius!=null)resetRadius();return}
  radius=radiusDetector.observe(gps.speed,angle,gps.accuracy);radiusLabel()
  if(!radiusVoice)return
  if(radius==null){if(++radiusStraight>=4)radiusArmed=true;return}
  radiusStraight=0
  if(!trusted||!detector.corroboratesRadius(radius,angle))return
  const t=performance.now()
  if(radiusArmed&&t-lastRadius>=15000){radiusArmed=false;lastRadius=t;if(enabled)show(radius+'アール')}
 }
 const synth=()=>window.speechSynthesis
 function radioDuck(on){try{if(typeof Radio!=='undefined')Radio.duck('voice',on)}catch{}}
 function status(message){if(el('voiceStatus'))el('voiceStatus').textContent=message}
 function visual(message){const e=el('guideBanner');if(!e)return;e.textContent=message;e.hidden=!message;clearTimeout(noticeTimer);if(message)noticeTimer=setTimeout(()=>{e.hidden=true},Math.max(3000,1000+message.length*130))}
 function weather(text){
  if(!enabled||active||queue.length||!synth()||!window.SpeechSynthesisUtterance)return false
  queue.push({text,valid:()=>true,weather:true});next();return true
 }
 function show(text,valid=()=>true){
  if(active?.weather&&valid())clearSpeech()
  if(!valid())return
  if(!enabled||!synth()||!window.SpeechSynthesisUtterance){visual(text);if(enabled)status('音声合成を利用できません');return}
  if(queue.some(x=>x.text===text)||active?.text===text)return
  queue.push({text,valid});next()
 }
 function restriction(text,id,valid,onStart,label){
  if(!enabled||!valid())return
  if(!synth()||!window.SpeechSynthesisUtterance){visual(label);return}
  if(active?.id===id||queue.some(q=>q.id===id))return
  if(active&&!active.restriction){
   const pending=queue;clearSpeech();queue=pending
  }
  queue.unshift({text,id,valid,onStart,label,restriction:true});next()
 }
 function next(){
  if(active||!enabled)return
  let item;while(queue.length){const x=queue.shift();if(x.valid()){item=x;break}}
  if(!item){radioDuck(false);return}
  radioDuck(volume>0)
  const generation=epoch
  active=item;if(!item.weather)visual(item.label||item.text)
  function finish(error){
   if(generation!==epoch||active!==item)return
   clearTimeout(watchdog);watchdog=null;active=null
   if(error)status('音声案内：'+error+'。端末の音声設定を確認してください。')
   next()
  }
  try{
   const u=typeof BikeLanguage!=='undefined'?BikeLanguage.speech(item.text,synth()):new window.SpeechSynthesisUtterance(item.text)
   if(!u.lang)u.lang='ja-JP'
   u.volume=volume
   u.onstart=()=>{if(generation===epoch&&active===item){status('');item.onStart?.()}}
   u.onend=()=>finish();u.onerror=e=>finish(e.error||'再生失敗')
   watchdog=setTimeout(()=>{if(active===item&&generation===epoch){epoch++;active=null;try{synth().cancel()}catch{};status('音声の応答がありません');next()}},Math.max(15000,item.text.length*450))
   synth().speak(u)
  }catch{finish('再生失敗')}
 }
 function clearSpeech(){epoch++;queue=[];active=null;clearTimeout(watchdog);try{synth()?.cancel()}catch{};radioDuck(false);visual('')}
 function navigation(text,valid,urgent=false){if(!valid())return;if(urgent&&!active?.restriction)clearSpeech();show(text,valid)}
 function clear(){clearSpeech();detector.reset();resetRadius()}
 function start(){clear();show('記録を開始しました。')}
 function stop(){clear();show('記録を保存します。')}
 function bankResult(angle){if(angle!=null&&bankEnabled&&enabled)show('最大バンク角、'+angle+'度',()=>bankEnabled&&enabled&&detector.straightNow(Math.round(performance.now())))}
 function setup(){
  const on=el('voiceEnabled'),vol=el('voiceVolume'),bank=el('bankVoiceEnabled')
  on.checked=enabled;vol.value=volume*100;bank.checked=bankEnabled
  const sync=()=>{el('voiceControls').hidden=!enabled;el('voiceVolumeValue').textContent=Math.round(volume*100)+'%'}
  on.onchange=()=>{enabled=on.checked;set('enabled',enabled);clearSpeech();sync();if(enabled)show('音声案内を有効にしました。')}
  vol.oninput=()=>{volume=+vol.value/100;set('volume',volume);sync()}
  bank.onchange=()=>{bankEnabled=bank.checked;set('bank',bankEnabled);if(!bankEnabled)detector.reset()}
  const rd=el('radiusDisplayEnabled'),rv=el('radiusVoiceEnabled')
  if(rd){rd.checked=radiusDisplay;rd.onchange=()=>{radiusDisplay=rd.checked;set('radiusDisplay',radiusDisplay);radiusLabel();if(typeof NavUI!=='undefined')NavUI.refreshCurveSettings()}}
  if(rv){rv.checked=radiusVoice;rv.onchange=()=>{radiusVoice=rv.checked;set('radiusVoice',radiusVoice)}}
  sync();if(enabled&&(!synth()||!window.SpeechSynthesisUtterance))status('音声合成を利用できません')
 }
 return {restriction,show,weather,clear,start,stop,setup,detector,bankResult,radiusFix,navigation,get enabled(){return enabled},get volume(){return volume}}
})()
Voice.setup()
