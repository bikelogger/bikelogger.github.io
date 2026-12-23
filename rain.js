// JMA observed precipitation only. Base tiles and navigation never wait for radar.
'use strict'
const RainLayer=(()=>{
 const base='https://www.jma.go.jp/bosai/jmatile/data/nowc/',step=300000
 function timeOf(s){
  if(typeof s!=='string'||!/^\d{14}$/.test(s))return NaN
  const t=Date.parse(s.replace(/^(....)(..)(..)(..)(..)(..)$/,'$1-$2-$3T$4:$5:$6Z'))
  return Number.isFinite(t)&&stamp(t)===s?t:NaN
 }
 const stamp=t=>new Date(t).toISOString().replace(/\D/g,'').slice(0,14)
 const recent=(t,now)=>Number.isFinite(t)&&t<=now&&now-t<=6*step
 function latest(rows,now){
  let result=null
  if(Array.isArray(rows))for(const row of rows){
   if(!row||row.basetime!==row.validtime||!Array.isArray(row.elements)||!row.elements.includes('hrpns'))continue
   const t=timeOf(row.validtime)
   if(recent(t,now)&&t>result)result=t
  }
  return result
 }
 function source(t,z,x,y){
  const level=Math.min(10,z),k=2**(z-level),ix=Math.floor(x/k),iy=Math.floor(y/k),s=stamp(t)
  return {url:base+s+'/none/'+s+'/surf/hrpns/'+level+'/'+ix+'/'+iy+'.png',x:ix*k*256,y:iy*k*256,size:256*k}
 }
 function attach(view,initial,save){
  const status=document.getElementById('rainStatus'),toggle=document.getElementById('rainToggle')
  let enabled=initial,last=-Infinity,observed=null,controller=null,timer,failed=false
  const label=text=>{status.hidden=!text;if(status.textContent!==text)status.textContent=text}
  function update(){
   toggle.textContent='雨表示：'+(enabled?'ON':'OFF')
   toggle.setAttribute('aria-pressed',String(enabled))
   if(!enabled){label('');clearTimeout(timer);if(controller){controller.abort();controller=null;last=-Infinity}}
   view.schedule()
  }
  function flip(){enabled=!enabled;save(enabled);update()}
  toggle.onclick=()=>{flip();document.getElementById('displayMenu').close()}
  view.rainSwipe=()=>{if(document.getElementById('app').classList.contains('map-expanded'))flip()}
  async function refresh(now){
   const ctrl=controller=new AbortController()
   last=now
   const timeout=setTimeout(()=>ctrl.abort(),8000)
   try{
    const response=await fetch(base+'targetTimes_N1.json',{signal:ctrl.signal,cache:'no-store',referrerPolicy:'no-referrer'})
    if(!response.ok)throw Error()
    const t=latest(await response.json(),Date.now())
    if(controller!==ctrl)return
    if(t===null)throw Error()
    observed=t;failed=false
   }catch{if(controller===ctrl)failed=true}
   finally{
    clearTimeout(timeout)
    if(controller===ctrl){controller=null;view.schedule()}
   }
  }
  view.rain=(ctx,tiles,center)=>{
   if(!enabled)return
   if(!BikeMap.japan(view.center)){label('雨域：国内のみ');return}
   const now=Date.now()
   if(!controller&&(now-last>=step||now<last))refresh(now)
   clearTimeout(timer)
   timer=setTimeout(()=>view.schedule(),Math.max(1000,Math.min(60000,last+step-now+10)))
   let t=observed
   if(!recent(t,now)){
    if(!failed){label('雨域を取得中');return}
    // Some browsers cannot read cross-origin JSON. Probe only image URLs
    // for recent observation slots. Never show a timestamp until a tile loads.
    t=null
    for(let i=1;i<=3;i++){
     const candidate=(Math.floor(now/step)-i)*step
     const v=tiles[0];if(!v)break
     const probe=BikeMap.tile(source(candidate,view.zoom,v.x,v.y).url)
     if(probe?.state==='error')continue
     if(probe?.state==='ready')t=candidate
     break
    }
    if(!t){label('雨域未取得');return}
   }
   const seen=new Set()
   let loaded=0,missing=false
   ctx.save();ctx.globalAlpha=.70;ctx.imageSmoothingEnabled=false
   for(const v of tiles){
    const p=source(t,view.zoom,v.x,v.y)
    if(seen.has(p.url))continue
    seen.add(p.url)
    const item=BikeMap.tile(p.url)
    if(item?.state!=='ready'){missing=true;continue}
    ctx.drawImage(item.image,p.x-center.x,p.y-center.y,p.size,p.size);loaded++
   }
   ctx.restore()
   const jst=new Date(t+9*3600000).toISOString().slice(11,16)
   label(!loaded?'雨域未取得':'気象庁 雨域 '+jst+' JST'+(missing?' 一部未取得':now-t>step*2?' 更新待ち':''))
  }
  update()
 }
 return {latest,source,attach}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=RainLayer
