'use strict'
// Optional live radio. Directory requests are made only when the rider opens
// Radio; the selected broadcaster streams directly to the browser. No GPS,
// route or ride data is read, and nothing is recorded or cached.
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
  return {url,name,bitrate:bitrate>0?bitrate:0,codec:String(s.codec).toUpperCase(),countrycode,language,tags,homepage:https(s.homepage)||null}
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
   return {...streams[0],streams}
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
 function stop(message='停止中'){generation++;active=false;clearTimers();release();status(message);playingButton()}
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
 function play(){if(!selected||active)return;active=true;playingButton();tune()}
 function showStation(){
  if(!ui())return
  const info=el('radioStationInfo'),link=el('radioHomepage')
  const stream=selected?.streams[streamIndex]
  info.textContent=stream?[stream.countrycode,stream.codec,stream.bitrate?stream.bitrate+' kbps':''].filter(Boolean).join(' · '):''
  link.hidden=!selected?.homepage
  if(selected?.homepage)link.href=selected.homepage;else link.removeAttribute('href')
  playingButton()
 }
 function tune(){
  attempt=streamIndex=0
  const g=++generation
  clearTimers();release();status('接続中…')
  if(lookup)lookup.ready.then(()=>connect(g))
  else connect(g)
 }
 function choose(station){
  if(station&&selected&&key(station)===key(selected))return
  lookup?.abort();lookup=null
  if(!station&&active)stop()
  selected=station||null;streamIndex=0;set('station',JSON.stringify(selected));showStation()
  // The popularity list often omits low-rate streams. Look up just this
  // channel, independent of genre, and keep the initial list on failure.
  if(station&&mirror){
   const ctl=lookup=new AbortController()
   const timer=setTimeout(()=>ctl.abort(),2500)
   const params=new URLSearchParams({name:station.name,countrycode:station.countrycode,hidebroken:'true',is_https:'true',limit:'100'})
   ctl.ready=request('https://'+mirror+'/json/stations/search?'+params,ctl.signal).then(rows=>{
    if(lookup!==ctl||ctl.signal.aborted)return
    selected=group([...station.streams,...rows]).find(s=>key(s)===key(station))||station
    set('station',JSON.stringify(selected));showStation()
   }).catch(()=>{}).finally(()=>{clearTimeout(timer);if(lookup===ctl)lookup=null})
  }
  if(active)tune()
  else status('停止中')
 }
 function render(){
  const select=el('radioStation');select.replaceChildren()
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='放送局を選択';select.append(placeholder)
  for(let i=0;i<stations.length;i++){
   const s=stations[i],option=document.createElement('option');option.value=String(i);option.textContent=s.name+' · '+s.countrycode;select.append(option)
  }
  const index=stations.findIndex(s=>selected&&key(s)===key(selected))
  select.value=index<0?'':String(index)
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
  const id=++searchId;searchAbort?.abort();const controller=new AbortController();searchAbort=controller
  searchStatus('放送局を検索中…');el('radioSearch').disabled=true
  const p=new URLSearchParams({hidebroken:'true',order:'clickcount',reverse:'true',limit:'200',is_https:'true'})
  if(genre)p.set('tag',genre)
  if(country)p.set('countrycode',country)
  let found=null
  try{
   const hosts=await directory(controller.signal)
   for(const host of hosts){
    if(controller.signal.aborted||id!==searchId)return
    try{
     const rows=await request('https://'+host+'/json/stations/search?'+p,controller.signal)
     found=group(rows).slice(0,50)
     if(found.length){mirror=host;break}
    }catch{}
   }
   if(id!==searchId||controller.signal.aborted)return
   if(found===null){searchStatus('検索できません。通信を確認して再検索してください。');return}
   hasSearched=true
   if(selected&&!found.some(s=>key(s)===key(selected)))stations=[selected,...found]
   else stations=found
   render();searchStatus(found.length?'':'該当する放送局がありません。条件を変えてください。')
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
  el('radioSearch').onclick=search
  el('radioStation').onchange=()=>choose(stations[Number.parseInt(el('radioStation').value,10)])
  el('radioPlay').onclick=()=>active?stop():play()
  el('radioQuick').onclick=()=>{
   if(selected)return active?stop():play()
   el('preferences').showModal();ui().open=true;ui().scrollIntoView({block:'start'})
  }
  ui().addEventListener('toggle',()=>{if(ui().open&&!hasSearched&&!searchAbort)search()})
  // Stop the network immediately when the page is left, rather than
  // retaining an unseen stream. ECO and closing Settings do not stop it.
  window.addEventListener('pagehide',()=>{if(active)stop();lookup?.abort();searchAbort?.abort()})
  render();status('停止中')
 }
 return {setup,duck,stop,get active(){return active},normalize}
})()
Radio.setup()
