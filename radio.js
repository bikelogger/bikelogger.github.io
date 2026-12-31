'use strict'
// GPS is used only on-device for local radio. Audio is never cached.
const Radio=(()=>{
 const el=id=>document.getElementById(id),get=(k,d)=>{try{return localStorage.getItem('blradio:'+k)??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem('blradio:'+k,String(v))}catch{}}
 const https=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent||'')||(/Macintosh/.test(navigator.userAgent||'')&&navigator.maxTouchPoints>1)
 const genres=['','rock','pop','jazz','classical','80s','90s','country','j-pop','news']
 const regions=new Set('JP KR US CA MX BR AR CL PE CO UY VE EC BO PY GY SR CR PA GT HN DO CU PR JM HT NI BZ SV BS BB TT AG DM GD KN LC VC AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(' '))
 const languages=new Set('ja jp jpn japanese 日本語 ko kr kor korean 한국어 en eng english es spa spanish español pt por portuguese português fr fra fre french français de deu ger german deutsch it ita italian italiano nl nld dutch pl pol polish sv swe swedish da dan danish fi fin finnish no nor norwegian cs ces czech sk slk slovak hu hun hungarian ro ron romanian el ell greek hr hrv croatian sl slv slovenian uk ukr ukrainian bg bul bulgarian et est estonian lv lav latvian lt lit lithuanian sr srp serbian ca cat catalan is isl icelandic ga gle irish eu eus basque cy cym welsh'.split(' '))
 const normalize=s=>{
  if(!s||typeof s.name!=='string'||!s.name.trim())return null
  const url=https(s.url_resolved)||https(s.url),bitrate=Number(s.bitrate)||0
  if(!url||Number(s.hls)===1||/\.m3u8(?:[?#]|$)/i.test(url)||!['MP3','AAC','AAC+'].includes(String(s.codec).toUpperCase()))return null
  const countrycode=String(s.countrycode||'').toUpperCase()
  const language=String(s.languagecodes||s.language||'').trim().toLowerCase(),tags=String(s.tags||'').toLowerCase()
  const langs=language.split(/[,;|/]+/).map(x=>x.trim()).filter(Boolean)
  if(!regions.has(countrycode)||!langs.length||!langs.every(x=>languages.has(x)))return null
  if(/\b(ru|rus|russian|ar|ara|arabic|arab|islam\w*|quran|koran|muslim)\b|русск|عرب|قرآن|ロシア語|アラビア語/i.test([s.name,s.language,tags].join(' ')))return null
  const name=s.name.trim().slice(0,160).replace(/(?:^|\s+|[-([])\s*(?:(?:mp3|aac\+?)\s*)?\d{2,3}\s*k(?:bps|bit\/s|b\/s)?\s*(?:mp3|aac\+?)?\s*[\])]?\s*$/i,'').trim()
  if(!name)return null
  return {url,name,point:locationOf(s),bitrate:bitrate>0?bitrate:0,codec:String(s.codec).toUpperCase(),countrycode,language,tags,homepage:https(s.homepage)||null}
 }
 // Never combine different channels just because they share a broadcaster.
 const key=s=>s.countrycode+'|'+s.name.toLowerCase()+'|'+new URL(s.homepage||s.url).hostname.replace(/^www\./,'')
 function group(rows){
  const groups=new Map()
  for(const row of rows){
   const s=normalize(row)
   if(!s)continue
   const k=key(s)
   if(!groups.has(k))groups.set(k,new Map())
   groups.get(k).set(s.url,s)
  }
  return [...groups.values()].map(entries=>{
   const streams=[...entries.values()].sort((a,b)=>(a.bitrate||Infinity)-(b.bitrate||Infinity))
   return {...streams[0],point:streams.find(s=>s.point)?.point,streams}
  })
 }
 let genre=get('genre',''),country=get('country','')
 if(!genres.includes(genre))genre=''
 if(!['','JP','KR'].includes(country))country=''
 let selected=null
 try{
  const saved=JSON.parse(get('station','null'))
  selected=group(Array.isArray(saved?.streams)?saved.streams:[saved])[0]||null
 }catch{}
 let streamIndex=0,mirror=null,lookup=null
 let volume=Number(get('volume','35'))/100
 volume=Number.isFinite(volume)?Math.max(0,Math.min(1,volume)):.35
 let priority=get('priority','true')!=='false',active=false,audio=null,attempt=0,generation=0,retry=null,stall=null
 let searchId=0,searchAbort=null,servers=null,hasSearched=false,stations=selected?[selected]:[],duckSources=new Set()
 // Local mode downloads the Japanese directory, never the rider's coordinates.
 let gpsError=false,suggestFirst=true,nearestAtSelection=null
 let local=get('local','true')!=='false',normal=selected,pool=[],results=[],fix=null,watch=null,lastRank=null
 if(local){selected=null;stations=[]}
 const km=(a,b)=>111.2*Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos((a.lat+b.lat)*Math.PI/360))
 function locationOf(s){
  const lat=Number(s.geo_lat),lon=Number(s.geo_long)
  if(lat>=24&&lat<=46&&lon>=122&&lon<=154)return {lat,lon}
  return null
 }
 function nearestKey(){
  return Number.isFinite(results[0]?.distance)?key(results[0]):null
 }
 function rank(force=false){
  if(!local||!pool.length)return
  if(!force&&fix&&lastRank&&km(lastRank,fix)<1)return
  lastRank=fix
  // Keep directory order for ties and for stations without a location.
  results=pool.map(s=>({...s,distance:fix&&s.point?km(fix,s.point):Infinity}))
   .sort((a,b)=>a.distance===b.distance?0:a.distance-b.distance)
  if(suggestFirst&&!active)choose(results[0])
  searchStatus(Number.isFinite(results[0].distance)?'':'国内局を人気順に表示中')
  listResults()
 }
 function endWatch(){
  if(watch!=null)navigator.geolocation?.clearWatch(watch)
  watch=null;fix=lastRank=null
 }
 function follow(){
  const geo=navigator.geolocation
  if(!local||(!active&&!(ui().open&&el('preferences').open))){endWatch();return}
  if(watch!=null)return
  gpsError=false
  const unavailable=()=>{gpsError=true;fix=lastRank=null;rank()}
  if(!geo){unavailable();return}
  try{
   const id=geo.watchPosition(p=>{
    if(!local||watch!==id||Date.now()-p.timestamp>60000)return
    const {latitude:lat,longitude:lon,accuracy}=p.coords
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||accuracy>3000)return
    if(gpsError)lastRank=null
    gpsError=false;fix={lat,lon};rank()
   },()=>{if(watch===id)unavailable()},{maximumAge:30000,timeout:20000,enableHighAccuracy:false})
   watch=id
  }catch{unavailable()}
 }
 function listResults(){
  // Keep a playing out-of-filter station visible but never cycle through it.
  stations=selected&&!results.some(s=>key(s)===key(selected))?(local?[...results,selected]:[selected,...results]):results
  render()
 }
 function selectStation(s){
  if(local){suggestFirst=false;nearestAtSelection=nearestKey()}
  choose(s);listResults()
 }
 function step(delta){
  if(!results.length)return
  // Use the latest fix even between the 1 km list refreshes.
  if(local&&fix&&fix!==lastRank)rank(true)
  const i=results.findIndex(s=>selected&&key(s)===key(selected))
  if(local){
   if(delta<0&&i===0)return
   const nearest=nearestKey()
   if(i<0||(delta>0&&i>0&&nearest&&nearest!==nearestAtSelection)){
    selectStation(results[0]);return
   }
  }
  selectStation(results[i<0?(delta>0?0:results.length-1):(i+delta+results.length)%results.length])
 }
 function media(){
  const session=navigator.mediaSession
  if(!session)return
  for(const [action,delta] of [['nexttrack',1],['previoustrack',-1]]){
   try{session.setActionHandler(action,active?()=>step(delta):null)}catch{}
  }
  try{
   session.metadata=active?new MediaMetadata({title:selected.name,artist:'BikeLogger'}):null
   session.playbackState=active?'playing':'none'
  }catch{}
 }
 function swipe(node){
  let down=null,swiped=false
  node.addEventListener('pointerdown',e=>{
   if(e.isPrimary===false||e.button!==0)return
   swiped=false;down={id:e.pointerId,x:e.clientX,y:e.clientY}
   e.target.setPointerCapture?.(e.pointerId)
  })
  node.addEventListener('pointercancel',()=>{down=null})
  node.addEventListener('pointerup',e=>{
   if(!down||down.id!==e.pointerId)return
   let dx=e.clientX-down.x,dy=e.clientY-down.y;down=null
   if(document.body.classList.contains('turnRight'))[dx,dy]=[dy,-dx]
   if(document.body.classList.contains('turnLeft'))[dx,dy]=[-dy,dx]
   if(Math.abs(dx)<24||Math.abs(dx)<Math.abs(dy)*1.4)return
   swiped=true;step(dx<0?1:-1)
  })
  node.addEventListener('click',e=>{
   if(swiped&&e.detail!==0){swiped=false;e.preventDefault();e.stopImmediatePropagation()}
  },true)
 }
 function modeUI(){
  el('radioLocal').checked=local
  el('radioGenreField').hidden=el('radioCountryField').hidden=local
 }
 const ui=()=>el('radioPanel')
 const status=text=>{if(ui())el('radioStatus').textContent=text}
 const searchStatus=text=>{if(ui())el('radioSearchStatus').textContent=text}
 const playingButton=()=>{if(ui()){el('radioPlay').textContent=active?'停止':'再生';el('radioPlay').disabled=!active&&!selected;ui().dataset.playing=String(active);el('radioQuick').setAttribute('aria-pressed',String(active))}}
 function applyVolume(){
  if(!audio)return
  const duck=priority&&duckSources.size>0
  // iOS relies on device volume. Muting during speech is more reliable
  // there than programmatic HTMLMediaElement.volume changes.
  try{audio.volume=volume*(duck ? .2 : 1);audio.muted=(ios&&duck)||(duck&&Math.abs(audio.volume-volume*.2)>.01)}catch{try{audio.muted=duck}catch{}}
 }
 function duck(source,on){if(on)duckSources.add(source);else duckSources.delete(source);applyVolume()}
 function clearTimers(){clearTimeout(retry);clearTimeout(stall);retry=stall=null}
 function release(){const old=audio;audio=null;if(old){try{old.pause();old.removeAttribute('src');old.load()}catch{}}}
 function stop(message='停止中'){generation++;active=false;clearTimers();release();status(message);playingButton();media();follow()}
 function failed(a,g){
  if(!active||audio!==a||g!==generation)return
  clearTimers();release()
  if(streamIndex+1<selected.streams.length){
   streamIndex++;retry=setTimeout(()=>connect(g),0);return
  }
  streamIndex=0
  if(attempt>=3){stop('再生できません。別の放送局を選んでください。');return}
  status('再接続中…')
  const delay=[2000,5000,10000][attempt++]
  retry=setTimeout(()=>{if(active&&g===generation)connect(g)},delay)
 }
 function connect(g){
  if(!active||g!==generation||!selected)return
  clearTimers();release()
  const stream=selected.streams[streamIndex];showStation()
  let a
  try{a=new Audio();audio=a;a.preload='none';a.src=stream.url;applyVolume()
   const current=()=>active&&audio===a&&g===generation
   const buffering=()=>{if(!current())return;status('接続中…');if(stall==null)stall=setTimeout(()=>failed(a,g),15000)}
   a.addEventListener('playing',()=>{if(current()){clearTimers();attempt=0;status('再生中')}})
   for(const event of ['waiting','stalled'])a.addEventListener(event,buffering)
   for(const event of ['error','ended'])a.addEventListener(event,()=>failed(a,g))
   buffering()
   const play=a.play() // synchronous within the user's play click on first connection
   Promise.resolve(play).catch(error=>{
    if(!current())return
    if(error?.name==='NotAllowedError')stop('再生ボタンを押してください。')
    else failed(a,g)
   })
  }catch{if(a&&audio===a)failed(a,g);else stop('再生できません。別の放送局を選んでください。')}
 }
 function play(){if(!selected||active)return;if(local){suggestFirst=false;nearestAtSelection=nearestKey()}active=true;playingButton();follow();tune();if(!local&&!hasSearched&&!searchAbort)search()}
 function showStation(){
  if(!ui())return
  const info=el('radioStationInfo'),link=el('radioHomepage')
  el('radioName').textContent=selected?.name||'放送局を選択'
  el('radioQuick').title=selected?.name||'ラジオ'
  const stream=selected?.streams[streamIndex]
  info.textContent=stream?[stream.countrycode,stream.codec,stream.bitrate?stream.bitrate+' kbps':''].filter(Boolean).join(' · '):''
  link.hidden=!selected?.homepage
  if(selected?.homepage)link.href=selected.homepage;else link.removeAttribute('href')
  playingButton()
 }
 function tune(){
  attempt=streamIndex=0
  const g=++generation
  clearTimers();release();media();status('接続中…')
  if(lookup)lookup.ready.then(()=>connect(g))
  else connect(g)
 }
 function choose(station){
  if(station&&selected&&key(station)===key(selected)){if(local)selected=station;return}
  lookup?.abort();lookup=null
  if(!station&&active)stop()
  selected=station||null;streamIndex=0;if(!local){normal=selected;set('station',JSON.stringify(selected))}showStation()
  // The popularity list often omits low-rate streams. Look up just this
  // channel, independent of genre, and keep the initial list on failure.
  if(!local&&station&&mirror){
   const ctl=lookup=new AbortController()
   const timer=setTimeout(()=>ctl.abort(),2500)
   const params=new URLSearchParams({name:station.name,countrycode:station.countrycode,hidebroken:'true',is_https:'true',limit:'100'})
   ctl.ready=request('https://'+mirror+'/json/stations/search?'+params,ctl.signal).then(rows=>{
    if(lookup!==ctl||ctl.signal.aborted)return
    selected=group([...station.streams,...rows]).find(s=>key(s)===key(station))||station
    if(!local){normal=selected;set('station',JSON.stringify(selected))}showStation()
   }).catch(()=>{}).finally(()=>{clearTimeout(timer);if(lookup===ctl)lookup=null})
  }
  if(active)tune()
  else status('停止中')
 }
 function render(){
  const select=el('radioStation');select.replaceChildren()
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='放送局を選択';select.append(placeholder)
  for(let i=0;i<stations.length;i++){
   const s=stations[i],option=document.createElement('option');option.value=String(i);option.textContent=s.name+' · '+(local&&Number.isFinite(s.distance)?Math.round(s.distance)+' km':s.countrycode);select.append(option)
  }
  const index=stations.findIndex(s=>selected&&key(s)===key(selected))
  select.value=index<0?'':String(index)
  el('radioNext').disabled=results.length===0||(results.length===1&&stations.length===1&&index===0)
  el('radioPrev').disabled=el('radioNext').disabled||(local&&index===0)
  showStation()
 }
 async function request(url,signal){
  const controller=new AbortController(),abort=()=>controller.abort()
  signal.addEventListener('abort',abort,{once:true})
  if(signal.aborted)controller.abort()
  const timer=setTimeout(abort,6500)
  try{
   const res=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
   if(!res.ok)throw Error('directory unavailable')
   const data=await res.json()
   if(!Array.isArray(data))throw Error('invalid directory')
   return data
  }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
 }
 async function directory(signal){
  if(servers?.length)return [...new Set([...servers,'de1.api.radio-browser.info','fi1.api.radio-browser.info'])].slice(0,4)
  try{
   const entries=await request('https://all.api.radio-browser.info/json/servers',signal)
   servers=[...new Set(entries.map(s=>String(s.name||'').toLowerCase()).filter(s=>/^[a-z0-9-]+\.api\.radio-browser\.info$/.test(s)))].slice(0,4)
  }catch{}
  // A discovery outage must not prevent searching another mirror.
  return [...new Set([...(servers||[]),'de1.api.radio-browser.info','fi1.api.radio-browser.info'])].slice(0,4)
 }
 async function search(){
  if(!local){results=[];listResults()}
  const id=++searchId;searchAbort?.abort();const controller=new AbortController();searchAbort=controller
  searchStatus('放送局を検索中…');el('radioSearch').disabled=true
  const p=new URLSearchParams({hidebroken:'true',order:'clickcount',reverse:'true',limit:'200',is_https:'true'})
  if(local){
   p.set('countrycode','JP');p.set('limit','3000');follow()
  }else{
   if(genre)p.set('tag',genre)
   if(country)p.set('countrycode',country)
  }
  let found=null
  try{
   const hosts=await directory(controller.signal)
   for(const host of hosts){
    if(controller.signal.aborted||id!==searchId)return
    try{
     const rows=await request('https://'+host+'/json/stations/search?'+p,controller.signal)
     if(id!==searchId||controller.signal.aborted)return
     const choices=group(rows)
     found=local?choices.filter(s=>s.countrycode==='JP'):choices.slice(0,50)
     if(found.length){mirror=host;break}
    }catch{}
   }
   if(id!==searchId||controller.signal.aborted)return
   if(found===null){searchStatus('検索できません。通信を確認して再検索してください。');return}
   hasSearched=true
   if(local){
    pool=found;lastRank=null
    if(!pool.length){results=[];listResults();searchStatus('対応する国内局がありません')}
    else rank()
   }else{
    results=found;listResults();searchStatus(found.length?'':'該当する放送局がありません。条件を変えてください。')
   }
  }finally{if(id===searchId){searchAbort=null;el('radioSearch').disabled=false}}
 }
 function setup(){
  if(!ui())return
  const g=el('radioGenre'),c=el('radioCountry'),vol=el('radioVolume'),pr=el('radioPriority')
  g.value=genre;c.value=country;vol.value=Math.round(volume*100);pr.checked=priority
  el('radioVolumeRow').hidden=ios;el('radioDeviceVolume').hidden=!ios
  el('radioVolumeValue').textContent=vol.value+'%'
  vol.oninput=()=>{volume=Math.max(0,Math.min(1,+vol.value/100));set('volume',volume*100);el('radioVolumeValue').textContent=vol.value+'%';applyVolume()}
  pr.onchange=()=>{priority=pr.checked;set('priority',priority);applyVolume()}
  const filters=()=>{genre=g.value;country=c.value;set('genre',genre);set('country',country);search()}
  g.onchange=c.onchange=filters
  el('radioSearch').onclick=()=>{if(local&&gpsError)endWatch();search()}
  modeUI()
  el('radioLocal').onchange=()=>{
   const resume=active
   if(active&&!el('radioLocal').checked)stop()
   endWatch();lookup?.abort();lookup=null
   local=el('radioLocal').checked;set('local',local);modeUI()
   pool=[];results=[];hasSearched=false
   nearestAtSelection=null;suggestFirst=local&&!resume
   if(!local||!resume){selected=local?null:normal;streamIndex=0}
   else if(!audio)tune()
   listResults();search()
   if(resume&&selected)play()
  }
  el('preferences').addEventListener('close',follow)
  el('radioPrev').onclick=()=>step(-1)
  el('radioNext').onclick=()=>step(1)
  swipe(el('radioQuick'));swipe(el('radioDial'))
  el('radioStation').onchange=()=>selectStation(stations[Number.parseInt(el('radioStation').value,10)])
  el('radioPlay').onclick=()=>active?stop():play()
  el('radioQuick').onclick=()=>{
   if(selected)return active?stop():play()
   el('preferences').showModal();ui().open=true;if(local)follow();ui().scrollIntoView({block:'start'})
  }
  ui().addEventListener('toggle',()=>{if(ui().open&&!hasSearched&&!searchAbort)search();else follow()})
  // Stop the network immediately when the page is left, rather than
  // retaining an unseen stream. ECO and closing Settings do not stop it.
  window.addEventListener('pagehide',()=>{if(active)stop();endWatch();lookup?.abort();searchAbort?.abort()})
  render();status('停止中')
 }
 return {setup,duck,stop,get active(){return active},normalize}
})()
Radio.setup()
