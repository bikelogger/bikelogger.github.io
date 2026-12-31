'use strict'
// Optional live radio. Directory requests are made only when the rider opens
// Radio; the selected broadcaster streams directly to the browser. No GPS,
// route or ride data is read, and nothing is recorded or cached.
const Radio=(()=>{
 const el=id=>document.getElementById(id),get=(k,d)=>{try{return localStorage.getItem('blradio:'+k)??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem('blradio:'+k,String(v))}catch{}}
 const https=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent||'')||(/Macintosh/.test(navigator.userAgent||'')&&navigator.maxTouchPoints>1)
 const genres=['','rock','pop','jazz','classical','80s','90s','country','j-pop','news']
 const rates=['32','64','128','0']
 const normalize=(s,cap=0)=>{
  if(!s||typeof s.name!=='string'||!s.name.trim())return null
  const url=https(s.url_resolved)||https(s.url),bitrate=Number(s.bitrate)||0
  if(!url||Number(s.hls)===1||/\.m3u8(?:[?#]|$)/i.test(url)||!['MP3','AAC','AAC+'].includes(String(s.codec).toUpperCase()))return null
  if(cap&&(!bitrate||bitrate>cap))return null
  return {url,name:s.name.trim().slice(0,160),bitrate,codec:String(s.codec).toUpperCase(),countrycode:String(s.countrycode||'').slice(0,3),homepage:https(s.homepage)||null}
 }
 let genre=get('genre',''),rate=get('rate','64'),country=get('country','')
 if(!genres.includes(genre))genre=''
 if(!rates.includes(rate))rate='64'
 if(!['','JP'].includes(country))country=''
 let selected=null
 try{selected=normalize(JSON.parse(get('station','null')))}catch{}
 let volume=Number(get('volume','35'))/100
 volume=Number.isFinite(volume)?Math.max(0,Math.min(1,volume)):.35
 let priority=get('priority','true')!=='false',active=false,audio=null,attempt=0,generation=0,retry=null,stall=null
 let searchId=0,searchAbort=null,servers=null,hasSearched=false,stations=selected?[selected]:[],duckSources=new Set()
 const ui=()=>el('radioPanel')
 const status=text=>{if(ui())el('radioStatus').textContent=text}
 const searchStatus=text=>{if(ui())el('radioSearchStatus').textContent=text}
 const playingButton=()=>{if(ui()){el('radioPlay').textContent=active?'停止':'再生';el('radioPlay').disabled=!active&&!selected;el('radioPanel').dataset.playing=String(active)}}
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
  if(attempt>=3){stop('再生できません。別の放送局を選んでください。');return}
  status('再接続中…')
  const delay=[2000,5000,10000][attempt++]
  retry=setTimeout(()=>{if(active&&g===generation)connect(g)},delay)
 }
 function connect(g){
  if(!active||g!==generation||!selected)return
  clearTimers();release()
  let a
  try{a=new Audio();audio=a;a.preload='none';a.src=selected.url;applyVolume()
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
 function play(){if(!selected||active)return;active=true;attempt=0;playingButton();connect(++generation)}
 function showStation(){
  if(!ui())return
  const info=el('radioStationInfo'),link=el('radioHomepage')
  info.textContent=selected?[selected.countrycode,selected.codec,selected.bitrate?selected.bitrate+' kbps':''].filter(Boolean).join(' · '):''
  link.hidden=!selected?.homepage
  if(selected?.homepage)link.href=selected.homepage;else link.removeAttribute('href')
  playingButton()
 }
 function choose(station){
  if(active&&station?.url!==selected?.url)stop()
  selected=station||null;set('station',JSON.stringify(selected));showStation()
 }
 function render(){
  const select=el('radioStation');select.replaceChildren()
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='放送局を選択';select.append(placeholder)
  for(let i=0;i<stations.length;i++){
   const s=stations[i],option=document.createElement('option');option.value=String(i);option.textContent=s.name+(s.bitrate?' · '+s.bitrate+' kbps':'');select.append(option)
  }
  const index=stations.findIndex(s=>s.url===selected?.url)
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
  if(+rate)p.set('bitrateMax',rate)
  let found=null
  try{
   const hosts=await directory(controller.signal)
   for(const host of hosts){
    if(controller.signal.aborted||id!==searchId)return
    try{
     const rows=await request('https://'+host+'/json/stations/search?'+p,controller.signal)
     const unique=new Map()
     for(const row of rows){const s=normalize(row,+rate);if(s&&!unique.has(s.url))unique.set(s.url,s)}
     found=[...unique.values()].slice(0,50)
     if(found.length)break
    }catch{}
   }
   if(id!==searchId||controller.signal.aborted)return
   if(found===null){searchStatus('検索できません。通信を確認して再検索してください。');return}
   hasSearched=true
   if(selected&&!found.some(s=>s.url===selected.url))stations=[selected,...found]
   else stations=found
   render();searchStatus(found.length?'':'該当する放送局がありません。条件を変えてください。')
  }finally{if(id===searchId){searchAbort=null;el('radioSearch').disabled=false}}
 }
 function setup(){
  if(!ui())return
  const g=el('radioGenre'),b=el('radioRate'),c=el('radioCountry'),vol=el('radioVolume'),pr=el('radioPriority')
  g.value=genre;b.value=rate;c.value=country;vol.value=Math.round(volume*100);pr.checked=priority
  el('radioVolumeRow').hidden=ios;el('radioDeviceVolume').hidden=!ios
  el('radioVolumeValue').textContent=vol.value+'%'
  vol.oninput=()=>{volume=Math.max(0,Math.min(1,+vol.value/100));set('volume',volume*100);el('radioVolumeValue').textContent=vol.value+'%';applyVolume()}
  pr.onchange=()=>{priority=pr.checked;set('priority',priority);applyVolume()}
  const filters=()=>{genre=g.value;rate=b.value;country=c.value;set('genre',genre);set('rate',rate);set('country',country);search()}
  g.onchange=b.onchange=c.onchange=filters
  el('radioSearch').onclick=search
  el('radioStation').onchange=()=>choose(stations[Number.parseInt(el('radioStation').value,10)])
  el('radioPlay').onclick=()=>active?stop():play()
  ui().addEventListener('toggle',()=>{if(ui().open&&!hasSearched&&!searchAbort)search()})
  // Stop the network immediately when the page is left, rather than
  // retaining an unseen stream. ECO and closing Settings do not stop it.
  window.addEventListener('pagehide',()=>{if(active)stop();searchAbort?.abort()})
  render();status('停止中')
 }
 return {setup,duck,stop,get active(){return active},normalize}
})()
Radio.setup()
