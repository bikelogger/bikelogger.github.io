'use strict'
// BikeLoggerDepartureWeather.kt, Android 0.5.0. Use forecast-local wall
// times throughout. Hourly precipitation describes the preceding hour.
const DepartureWeather=(()=>{
 const validTemp=x=>Number.isFinite(x)&&x>=-95&&x<=65
 function endpoint(lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null
  return 'https://api.open-meteo.com/v1/forecast?latitude='+lat.toFixed(2)+'&longitude='+lon.toFixed(2)+
   '&current=temperature_2m,weather_code&hourly=precipitation_probability,precipitation,temperature_2m&forecast_days=2&timezone=auto'
 }
 function describe(code){
  const groups=[[0],[1,2],[3],[45,48],[51,53,55,56,57],[61,63,65,66,67,80,81,82],[71,73,75,77,85,86],[95,96,99]]
  return ['晴れ','晴れ時々曇り','曇り','霧','霧雨','雨','雪','雷雨'][groups.findIndex(g=>g.includes(code))]
 }
 function summarize(data,instant=new Date()){
  const h=data?.hourly
  if(!data?.timezone||data.error||!Array.isArray(h?.time))return null
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:data.timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
  const d=Object.fromEntries(clock.formatToParts(instant).map(p=>[p.type,+p.value]))
  const hour=3600000,midnight=Date.UTC(d.year,d.month-1,d.day)
  const start=midnight+d.hour*hour,now=start+d.minute*60000+d.second*1000
  const evening=d.hour<18,end=midnight+(evening?18:24)*hour
  const temps=new Map(),rain=[]
  for(let i=0;i<h.time.length;i++){
   const stamp=h.time[i]
   if(!/^\d{4}-\d\d-\d\dT\d\d:00$/.test(stamp))continue
   const t=Date.parse(stamp+'Z'),c=h.temperature_2m?.[i]
   if(t>=now&&t<=now+12*hour&&validTemp(c))temps.set(t,c)
   const p=h.precipitation_probability?.[i],mm=h.precipitation?.[i]
   if(t>start&&t<=end&&Number.isInteger(p)&&p>=0&&p<=100&&Number.isFinite(mm)&&mm>=0)rain.push({t,p,mm})
  }
  if(!rain.length)return null
  const code=describe(data.current?.weather_code),current=data.current?.temperature_2m
  let text=code?'現在地付近の予報は'+code+'です。':''
  if(validTemp(current))text+='気温は約'+Math.round(current)+'度。'
  if(temps.size>=10&&Math.max(...temps.keys())>=now+11*hour){
   const values=[...temps.values()]
   if(validTemp(current))values.push(current)
   text+='この先12時間の予想最高気温は約'+Math.round(Math.max(...values))+'度、最低気温は約'+Math.round(Math.min(...values))+'度です。'
  }
  const max=Math.max(...rain.map(x=>x.p)),first=rain.sort((a,b)=>a.t-b.t).find(x=>x.p>=45||x.mm>=.3)
  text+=evening?'夕方まで、':'今夜、'
  if(first){
   const hr=new Date(first.t).getUTCHours()
   text+=(hr?hr+'時ごろ':'深夜')+'には雨の可能性があります。'
  }else if(max>=25)text+='にわか雨の可能性があります。'
  else return text+'雨の可能性は低い予報です。'
  return text+'各時間帯の降水確率は最大'+max+'パーセントです。'
 }
 function controller({report,request,speak}){
  let ride=null
  function stop(){
   const old=ride;ride=null
   old?.abort?.abort()
  }
  function start(time,enabled){
   stop()
   ride=enabled?{time,attempted:false,text:null}:null
   report(enabled?'出発地点のGPSを待っています。':'')
  }
  function expire(time){
   if(ride&&!ride.attempted&&time-ride.time>65){
    ride.attempted=true
    report('出発地点のGPSを取得できませんでした。')
   }
  }
  async function fix(gps,time){
   expire(time)
   const s=ride
   if(!s||s.attempted)return
   const url=endpoint(gps.lat,gps.lon)
   if(!url||!(time>=s.time&&time>=gps.t&&time-gps.t<=15)||!Number.isFinite(gps.accuracy)||gps.accuracy<0||gps.accuracy>200)return
   s.attempted=true
   let timeout
   try{
    s.abort=new AbortController()
    timeout=setTimeout(()=>s.abort.abort(),9500)
    report('出発地の予報を取得中…')
    const res=await request(url,{signal:s.abort.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
    if(!res.ok)throw Error()
    const body=await res.text()
    if(ride!==s)return
    if(body.length>250000||!(s.text=summarize(JSON.parse(body))))throw Error()
    report(s.text)
   }catch{if(ride===s)report('予報を取得できませんでした。記録は継続します。')}
   finally{clearTimeout(timeout)}
  }
  function deliver(ready){
   if(ready&&ride?.text&&speak(ride.text))ride.text=null
  }
  return {start,stop,fix,deliver,expire}
 }
 return {endpoint,summarize,controller}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=DepartureWeather
