// Android navigation port: 790b8e82. Only the browser transport differs.
// No position originates here; every route request uses an explicit plan + GPS fix.
(function(root){
 'use strict'
 const geo=typeof module!=='undefined'&&module.exports?require('./map.js'):root.BikeMap
 const curves=typeof module!=='undefined'&&module.exports?require('./route-curves.js'):root.RouteCurves
 const finite=Number.isFinite,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rad=Math.PI/180
 const valid=p=>geo.valid(p)&&Math.abs(p.lat)<=85
 const modes={
  normal:['道順シンプル（標準）',{maneuver_penalty:25}],time:['時間重視',{}],
  short:['距離優先（有料道路も可）',{shortest:true}],highway:['高速道路を優先',{use_highways:1}],
  less_highway:['高速道路を控える',{use_highways:0}],curvy:['カーブの多い道を優先',{use_curvature:1}],
  main_roads:['幹線道路優先（細道を控える）',{use_highways:.65,maneuver_penalty:45,use_living_streets:0,service_penalty:65,service_factor:3}]
 }
 function modeForVehicle(mode,vehicle='bike'){return Object.hasOwn(modes,mode)&&!(vehicle==='car'&&mode==='curvy')?mode:'normal'}
 function request(points,mode='normal',conditions={},heading=null,vehicle='bike'){
  if(points.length<2||points.length>11||!points.every(valid))throw Error('経由地は最大9件です')
  mode=modeForVehicle(mode,vehicle)
  const locations=points.map(p=>({lat:p.lat,lon:p.lon,type:'break'}))
  if(finite(heading))Object.assign(locations[0],{heading:(heading%360+360)%360,heading_tolerance:45})
  const profile=vehicle==='car'?'auto':'motorcycle'
  const options={use_ferry:1,...(vehicle==='car'?{}:{use_trails:0}),...modes[mode][1]}
  if(mode!=='short'){if(conditions.tolls)options.use_tolls=0;if(conditions.ferries)options.use_ferry=0;if(conditions.living)options.use_living_streets=0}
  return {locations,costing:profile,costing_options:{[profile]:options},units:'kilometers',directions_options:{units:'kilometers',language:typeof BikeLanguage==='undefined'?'ja-JP':BikeLanguage.routeLanguage}}
 }
 function decode(encoded){
  if(typeof encoded!=='string')throw Error('道路形状なし')
  let i=0,lat=0,lon=0,out=[]
  function read(){let result=0,shift=0;while(i<encoded.length){const n=encoded.charCodeAt(i++)-63;if(n<0||n>63||shift>35)throw Error('経路形状の復号エラー');result+=(n&31)*2**shift;if(n<32)return result%2?-(Math.floor(result/2)+1):result/2;shift+=5}throw Error('不完全な経路形状')}
  while(i<encoded.length){lat+=read();lon+=read();const p={lat:lat/1e6,lon:lon/1e6};if(!valid(p)||out.length>=100000)throw Error('無効な経路形状');out.push(p)}
  return out
 }
 function parseTrip(root,pointCount){
  const trip=root?.trip,legs=trip?.legs
  if(!trip||Number(trip.status||0)!==0||!Array.isArray(legs)||legs.length!==pointCount-1)throw Error('経由地に対応する道路経路がありません')
  let points=[],turns=[],roadStops=[],hasFerry=!!trip.summary?.has_ferry
  const angle=x=>Number.isInteger(x)&&x>=0&&x<360?x:null
  for(const leg of legs){const line=decode(leg?.shape);if(line.length<2)throw Error('道路形状が不足しています')
   const offset=points.length?points.length-1:0;points=points.concat(points.length?line.slice(1):line)
   // Keep each road leg aligned with its actual snapped endpoint.
   if(points.length>100000)throw Error('経路が長すぎます')
   roadStops.push({shapeIndex:offset+line.length-1,point:line.at(-1)})
   for(const m of leg.maneuvers||[]){const type=Number.isInteger(m.type)?m.type:-1;const ferry=!!m.ferry||type===28||type===29;hasFerry||=ferry
    turns.push({type,instruction:String(m.instruction||'').slice(0,200),voice:String(m.verbal_pre_transition_instruction||m.instruction||'').slice(0,200),beginIndex:offset+clamp(Number.isInteger(m.begin_shape_index)?m.begin_shape_index:0,0,line.length-1),ferry,before:angle(m.bearing_before),after:angle(m.bearing_after)})
   }
  }
  const km=trip.summary?.length,seconds=trip.summary?.time
  if(points.length<2||!finite(km)||km<0||!finite(seconds)||seconds<0)throw Error('経路の距離情報が正しくありません')
  const distances=[0];for(let i=1;i<points.length;i++)distances.push(distances[i-1]+geo.distance(points[i-1],points[i]))
  return {points,turns,roadStops,km,seconds,hasFerry,distances}
 }
 async function json(url,options,signal,timeout=25000){
  const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,timeout)
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true})
  try{
   const response=await fetch(url,{...options,credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal})
   if(!response.ok)throw Object.assign(Error(response.status===429||response.status===503?'サーバーが混雑しています。時間をおいて再試行してください':'通信エラー（HTTP '+response.status+'）'),{status:response.status})
   if(+(response.headers.get('content-length')||0)>5000000)throw Error('応答が大きすぎます')
   let body
   if(response.body?.getReader){const reader=response.body.getReader(),decoder=new TextDecoder();let total=0;body=''
    try{for(;;){const x=await reader.read();if(x.done)break;total+=x.value.byteLength;if(total>5000000){await reader.cancel();throw Error('応答が大きすぎます')}body+=decoder.decode(x.value,{stream:true})}body+=decoder.decode()}finally{reader.releaseLock()}
   }else{body=await response.text();if(body.length>5000000)throw Error('応答が大きすぎます')}
   try{return JSON.parse(body)}catch{throw Error('サーバーの応答を読み取れません')}
  }catch(e){if(e.name==='AbortError')throw Error('通信を中止またはタイムアウトしました');if(e instanceof TypeError)throw Error('サーバーに接続できません（通信・ブラウザ制限）');throw e}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 }
 function photonResults(data,query,origin,local=false){
  const found=[]
  for(const f of data?.features||[]){const [lon,lat]=f.geometry?.coordinates||[],p=f.properties||{}
   const name=String(p.name||p.street||p.city||'地点').slice(0,100),address=[p.housenumber,p.street,p.district,p.city,p.county,p.state,p.country].filter(x=>x&&x!==name)
   const japan=local && (String(p.countrycode).toUpperCase()==='JP'||p.country==='日本')
   const parts=japan?[p.state,p.county,p.city,p.district,p.locality,p.street,p.housenumber].filter(x=>x&&x!==name):address
   const joiner=japan && parts.some(x=>/[一-龠ぁ-ヿ]/.test(x))?'':' / '
   const stop={name,address:[...new Set(parts)].join(joiner).slice(0,200),lat,lon}
   if(valid(stop)&&!found.some(s=>s.name===name&&s.lat===lat&&s.lon===lon))found.push(stop)
   if(found.length>=40)break
  }
  const normalize=name=>name.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
  const term=normalize(query)
  const rank=s=>{const name=normalize(s.name);return name===term?0:name.includes(term)?1:2}
  return found.sort((a,b)=>rank(a)-rank(b)||(valid(origin)?geo.distance(a,origin)-geo.distance(b,origin):0)).slice(0,8)
 }
 // Bias the server's candidate set before ranking. Never send an exact GPS fix.
 function searchURL(query,origin){
  let url='https://photon.komoot.io/api/?q='+encodeURIComponent(query.trim())+'&limit=40'
  if(valid(origin))url+='&lat='+origin.lat.toFixed(2)+'&lon='+origin.lon.toFixed(2)
  return url
 }
 async function search(query,origin,signal,local=false){
  const get=async url=>photonResults(await json(url+(local?'&lang=default':''),{method:'GET'},signal,15000),query,origin,local)
  const plain='https://photon.komoot.io/api/?q='+encodeURIComponent(query.trim())
  if(!valid(origin))return get(plain)
  try{
   const hits=await get(searchURL(query,origin))
   if(hits.length)return hits
  }catch(e){
   if(e.status!==400&&e.status!==422)throw e
  }
  // Retry a plain query only for empty or unsupported biased lookups.
  if(signal?.aborted)throw Error('通信を中止またはタイムアウトしました')
  return get(plain)
 }
 // Native demo endpoint and identifying header. Deliberately no anonymous fallback.
 const calculate=async(points,mode,conditions,heading,signal,vehicle='bike')=>parseTrip(await json('https://valhalla1.openstreetmap.de/route',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','X-Client-Id':'robot-jp.com/BikeLogger-Web'},body:JSON.stringify(request(points,mode,conditions,heading,vehicle))},signal),points.length)
 function turnDegrees(t){if(t.before==null||t.after==null)return null;const n=(t.after-t.before+540)%360-180;return n===-180&&t.type===12?180:n}
 function direction(t){const d=turnDegrees(t);if(d!=null)return d<=-5?'左':d>=5?'右':'直進';if([9,10,11,12,18,20,23,37].includes(t.type))return '右';if([13,14,15,16,19,21,24,38].includes(t.type))return '左';return '直進'}
 const special=t=>[26,27,28,29].includes(t.type)
 function turnText(t){const d=turnDegrees(t);if(special(t)||d==null)return t.instruction||direction(t);return d<=-5?'左'+Math.abs(d)+'°':d>=5?'右'+d+'°':'直進0°'}
 function finalCue(m,v,acc){if(![m,v,acc].every(finite)||acc<0||acc>35||v<.45)return false;return m>=-clamp(v*1.2+5,6,16)&&m<=clamp(v*1.6+Math.min(acc,4),5,65)}
 function goalFixes(acc,road,centre,remaining,off,speed,via){
  if(via>0||!finite(acc)||acc<0||acc>25||!finite(road)||road<0)return 0
  if(road<=55)return 2
  const slow=finite(speed)&&speed>=0&&speed<=3,stopped=finite(speed)&&speed>=0&&speed<=1.2
  if(slow&&road<=110)return 3
  if(slow&&centre>=0&&centre<=100&&road<=260)return 3
  if(stopped&&centre>=0&&centre<=130&&road<=350&&acc<=15)return 4
  if(remaining>=0&&remaining<=55&&off>=0&&off<=40&&road<=100)return 2
  return 0
 }
 function projection(route,gps,prev=0){
  const p=route.points,d=route.distances
  const scaleX=6371000*rad*Math.cos(gps.lat*rad),scaleY=6371000*rad
  let best=null
  for(let i=Math.max(0,prev-120);i<=Math.min(p.length-2,prev+600);i++){
   const a=p[i],b=p[i+1],ax=geo.delta(a.lon,gps.lon)*scaleX,ay=(a.lat-gps.lat)*scaleY,dx=geo.delta(b.lon,a.lon)*scaleX,dy=(b.lat-a.lat)*scaleY,l=dx*dx+dy*dy
   const f=l>1e-6?clamp((-ax*dx-ay*dy)/l,0,1):0,off=Math.hypot(ax+dx*f,ay+dy*f)
   if(!best||off<best.off)best={index:i,along:d[i]+(d[i+1]-d[i])*f,off}
  }return best
 }
 function waypointQualifies(stop,route,gps,match){if(!stop||!match||gps.acc<0||gps.acc>35)return false
  const ahead=route.distances[stop.shapeIndex]-match.along
  return ahead>=-45&&ahead<=85&&match.off<=clamp(gps.acc*1.5,18,45)&&geo.distance(gps,stop.point)<=90
 }
 const distLabel=m=>m>=1000?(m/1000).toFixed(1)+'km':Math.round(m/10)*10+'m'
 function junction(route,index,along){
  const p=route.points,d=route.distances;if(index<1||index>=p.length-1)return null
  let from=index,to=index,approach=index;const mid=d[index]
  while(from>0&&mid-d[from]<95)from--
  while(to<p.length-1&&d[to]-mid<95)to++
  while(approach>from&&mid-d[approach]<35)approach--
  const q=p[index],lonFactor=111195*Math.cos(q.lat*rad),a=p[approach],east=geo.delta(q.lon,a.lon)*lonFactor,north=(q.lat-a.lat)*111195,len=Math.hypot(east,north)
  if(len<2)return null
  const ux=east/len,uy=north/len,heading=Math.atan2(ux,uy)/rad
  const xy=s=>{const dx=geo.delta(s.lon,q.lon)*lonFactor,dy=(s.lat-q.lat)*111195;return [.5+(dx*uy-dy*ux)/120*.44,.5-(dx*ux+dy*uy)/120*.44]}
  // Keep true unclipped coordinates so diagonal approaches stay aligned with
  // raster streets; the drawing viewport clips the path, not its vertices.
  let i=0,j=d.length-1;while(i<j){const m=(i+j)>>1;if(d[m]<along)i=m+1;else j=m}const k=Math.max(0,i-1),f=d[i]>d[k]?clamp((along-d[k])/(d[i]-d[k]),0,1):0
  const pos={lat:p[k].lat+(p[i].lat-p[k].lat)*f,lon:p[k].lon+geo.delta(p[i].lon,p[k].lon)*f}
  const line=[],step=Math.max(1,Math.floor((to-from)/110));for(let n=from;n<=to;n+=step)line.push(xy(p[n]));if((to-from)%step)line.push(xy(p[to]))
  const marker=xy(pos),markerHeading=(k!==i&&geo.distance(p[k],p[i])>1?geo.bearing(p[k],p[i]):heading)-heading
  return {line,marker,markerHeading,heading,center:{lat:q.lat,lon:q.lon}}

 }
 // Native guidance gates. Cross-track uses projected road segments, so sparse
 // vertices on a straight road do not themselves trigger a Web reroute.
 // Estimate the diagram marker only. Raw route distance still owns voice and arrival.
 class JunctionMotion{
  update(id,m,speed,acc,now){
   const v=finite(speed)?clamp(speed,0,35):0
   const reset=id!==this.id||now<=0||now<=this.at||now-this.at>3000||!finite(this.value)
   if(reset){this.id=id;this.value=m;this.recent=[]}
   const dt=reset?0:(now-this.at)/1000;this.at=now
   if(acc<=25&&v>.6&&(reset||m>=35&&m<=250)){
    this.recent.push(v);if(this.recent.length>6)this.recent.shift()
   }
   if(v>=.6&&!reset){
    const rolling=this.recent.length?this.recent.reduce((s,x)=>s+x,0)/this.recent.length:v
    const predicted=this.value-(.65*rolling+.35*v)*dt,error=m-predicted
    this.value=Math.min(this.value,predicted+(acc<=18&&Math.abs(error)<=20?clamp(.12*error,-1.2,1.2):0))
   }
   return this.value
  }
 }
 // Android goal block, 4 m cells in a 1.2 km square. Open blocks are unusable.
 function streetBlock(goal,roads){
  if(!valid(goal)||!roads.length)return null
  const side=301,mask=new Uint8Array(side*side),scale=111195*Math.cos(goal.lat*rad)
  const xy=p=>[geo.delta(p.lon,goal.lon)*scale/4+150,(p.lat-goal.lat)*111195/4+150]
  let segments=0
  for(const road of roads)for(let i=1;i<road.length;i++){
   if(++segments>28000)return null
   const [x,y]=xy(road[i-1]),[a,b]=xy(road[i]),n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)*2.5))
   if(n>1875)continue
   for(let j=0;j<=n;j++){
    const u=Math.round(x+(a-x)*j/n),v=Math.round(y+(b-y)*j/n)
    for(let k=v-1;k<=v+1;k++)for(let l=u-1;l<=u+1;l++)if(k>=0&&k<side&&l>=0&&l<side)mask[k*side+l]=1
   }
  }
  let seed=-1
  outer:for(let r=0;r<=4;r++)for(let y=150-r;y<=150+r;y++)for(let x=150-r;x<=150+r;x++){
   if(!mask[y*side+x]){seed=y*side+x;break outer}
  }
  if(seed<0)return null
  const q=new Int32Array(mask.length);q[0]=seed;mask[seed]=2
  let tail=1,left=side,right=0,top=side,bottom=0
  for(let j=0;j<tail;j++){
   const i=q[j],x=i%side,y=Math.floor(i/side)
   if(!x||!y||x===300||y===300||tail>75000)return null
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
   for(const k of [i-1,i+1,i-side,i+side])if(!mask[k]){mask[k]=2;q[tail++]=k}
  }
  if(tail<90||right-left>265||bottom-top>265)return null
  return p=>{
   const [x,y]=xy(p).map(Math.round)
   if(x<0||x>=side||y<0||y>=side)return false
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i*i+j*j<=4&&x+i>=0&&x+i<side&&mask[(y+j)*side+x+i]===2)return true
   return false
  }
 }
 async function roadsAt(p,radius,signal){
  if(!valid(p))return []
  const kinds='motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link'
  const query='[out:json][timeout:8];way(around:'+radius+','+p.lat.toFixed(5)+','+p.lon.toFixed(5)+')[highway~"^('+kinds+')$"];out geom;'
  const res=await fetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(query),{signal,referrerPolicy:'no-referrer'})
  if(!res.ok)throw Error('road lookup')
  const json=await res.json()
  if(json.remark||!Array.isArray(json.elements))return []
  return json.elements.filter(e=>e.type==='way'&&Array.isArray(e.geometry)&&e.geometry.length>1&&e.geometry.every(valid)).map(e=>e.geometry)
 }
 // Keep the road endpoint and the selected destination separate.
 // Follow the local road at junction scale. Interpolate even on sparse routes.
 function goalDiagram(route,goal,gps,remaining,arrived=false){
  const points=route.points,d=route.distances,last=points.length-1,end=points[last]
  const destination=valid(goal)?{lat:goal.lat,lon:goal.lon}:end
  const along=Math.max(0,d[last]-remaining)
  function indexAt(m){
   let lo=0,hi=last
   while(lo<hi){const mid=(lo+hi)>>1;if(d[mid]<m)lo=mid+1;else hi=mid}
   return lo
  }
  function at(m){
   const i=indexAt(m),k=Math.max(0,i-1),f=d[i]>d[k]?clamp((m-d[k])/(d[i]-d[k]),0,1):0
   return {lat:points[k].lat+(points[i].lat-points[k].lat)*f,
    lon:points[k].lon+geo.delta(points[i].lon,points[k].lon)*f}
  }
  const pos=at(along)
  const eastAtPos=111195*Math.cos(pos.lat*rad)
  const from=at(Math.min(along,d[last]-35)),to=at(along+35)
  const dx=geo.delta(to.lon,from.lon)*eastAtPos,dy=(to.lat-from.lat)*111195
  const a=Math.hypot(dx,dy)<2?0:Math.atan2(dx,dy),heading=a/rad,c=Math.cos(a),s=Math.sin(a)
  // Avoid dragging the view away from the road for a distant off-road pin.
  const near=geo.distance(pos,destination)
  const blend=clamp((140-Math.max(remaining,near))/75,0,1)
  const center=arrived||blend===1?destination:{
   lat:pos.lat+(1-blend)*60*c/111195+blend*(destination.lat-pos.lat),
   lon:pos.lon+(1-blend)*60*s/eastAtPos+blend*geo.delta(destination.lon,pos.lon)}
  const east=111195*Math.cos(center.lat*rad)
  const path=points.slice(Math.max(0,indexAt(along-160)-1),indexAt(along+450)+1)
  const xy=p=>{
   const x=geo.delta(p.lon,center.lon)*east,y=(p.lat-center.lat)*111195
   return [.5+(x*c-y*s)*.44/120,.5-(x*s+y*c)*.44/120]
  }
  const marker=gps.acc<=35?xy(gps):null,line=path.map(xy)
  // Select the actual pin, never the last routable point. Keep local detail
  // on long approaches and allow for a building set back from the road.
  const pin=arrived||remaining<=140?xy(destination):null
  let zoom=16
  if(pin){
   const extent=Math.max(...[pin,marker,line.at(-1)].filter(Boolean).flat().map(v=>Math.abs(v-.5)))
   while(zoom>14&&extent/2**(16-zoom)>.40)zoom--
  }
  return {center,heading,marker,markerHeading:0,line,zoom,pin}
 }
 class Tracker{
  constructor(route,goal,remainingVia,replayMode=false){this.motion=new JunctionMotion();this.replayMode=replayMode;this.route=route;this.goal=goal;this.via=remainingVia;this.index=0;this.maxProgress=0;this.waypoint=0;this.arrival=0;this.missed=0;this.stable=0;this.off=false;this.announced=new Set();this.lastPeriodic=null;this.turns=route.turns.filter(t=>t.beginIndex>1&&t.beginIndex<route.points.length&&(t.type<0||t.type>6))}
  arrivalCard(gps){
   return {event:'arrived',events:[],remaining:0,turnMeters:0,finalApproach:true,
    diagram:goalDiagram(this.route,this.goal,gps,0,true),progress:this.maxProgress}
  }
  fix(gps,clock,curveConfig=null){
   if(!valid(gps)||!finite(gps.acc)||gps.acc<0||gps.acc>100)return null
   const r=this.route,d=r.distances,match=projection(r,gps,this.index);if(!match)return null
   this.index=match.index;const along=match.along,remaining=Math.max(0,d.at(-1)-along),off=match.off,spd=finite(gps.speed)?gps.speed/3.6:NaN
   let events=[];if(this.lastPeriodic==null)this.lastPeriodic=clock
   if(this.via>0){this.waypoint=waypointQualifies(r.roadStops[0],r,gps,match)?this.waypoint+1:0;if(this.waypoint>=2)return {event:'waypoint',events:[],remaining}}
   let required=goalFixes(gps.acc,geo.distance(gps,r.roadStops.at(-1).point),geo.distance(gps,this.goal),remaining,off,spd,this.via)
   if(!this.replayMode&&!this.via&&gps.acc<=15&&spd>=0&&spd<=1.4&&geo.distance(gps,this.goal)<=540&&this.block?.(gps))required=Math.min(required||4,4)
   this.arrival=required>0?this.arrival+1:0;if(required>0&&this.arrival>=required)return this.arrivalCard(gps)
   this.missed=!this.replayMode&&gps.acc<=35&&off>100?this.missed+1:0
   this.stable=gps.acc<=35&&off<=Math.max(40,gps.acc*1.5)?this.stable+1:0
   if(this.off&&this.stable>=5){this.off=false;this.missed=0;events.push({text:'ルートに戻りました'})}
   if(this.missed>=5&&!this.off){this.off=true;events.push({text:'ルートを外れました'})}
   if(gps.acc<=35&&off<=Math.max(40,gps.acc*1.5))this.maxProgress=Math.max(this.maxProgress,match.index)
   const base={events,remaining,seconds:d.at(-1)>1?r.seconds*remaining/d.at(-1):null,progress:this.maxProgress}
   if(this.off){if(this.curveGuide){this.curveGuide.armed=false;this.curveGuide.anchor=null}return {...base,event:this.missed>=5?'offroute':null,instruction:'ルートから外れています',diagram:null}}
   const turns=this.turns;let ti=turns.findIndex((t,i)=>{const gap=turns[i+1]?d[turns[i+1].beginIndex]-d[t.beginIndex]:Infinity;return d[t.beginIndex]>=along-(gap>=1&&gap<=70?6:Math.max(35,gps.acc*2.5))})
   if(curveConfig&&curves){
    if(!this.curveGuide)this.curveGuide=new curves.Guide(r)
    const priority=ti>=0&&d[turns[ti].beginIndex]-along<=300
    base.curve=this.curveGuide.update(along,gps,clock,off,!priority,curveConfig)
    if(base.curve)events.push(...base.curve.events)
   }
   if(ti<0)return {...base,instruction:'G 目的地まで '+distLabel(remaining),diagram:goalDiagram(r,this.goal,gps,remaining),finalApproach:true,turnMeters:remaining}
   const t=turns[ti],signed=d[t.beginIndex]-along,m=Math.max(0,signed),dir=direction(t),phonetic=dir==='左'?'ひだり':dir==='右'?'みぎ':'まっすぐ'
   const next=turns[ti+1],gap=next?d[next.beginIndex]-d[t.beginIndex]:Infinity
   const emit=(key,text,urgent=false)=>{key=t.beginIndex+':'+key;if(!this.announced.has(key)){this.announced.add(key);events.push({text,urgent,turnIndex:t.beginIndex})}}
   // Suppress directional speech on poor/off-road fixes, even before reroute.
   if(gps.acc<=35&&off<=Math.max(40,gps.acc*1.5)){
    const imminent=finalCue(signed,spd,gps.acc),already=this.announced.has(t.beginIndex+':final')
    if(imminent)emit('final',special(t)?turnText(t):phonetic,true)
    else if(m>=1200&&clock-this.lastPeriodic>=300000){this.lastPeriodic=clock;events.push({text:'次の'+(dir==='直進'?dir:dir+'折')+'まで、あと'+(m/1000).toFixed(1)+'キロメートル',turnIndex:t.beginIndex})}
    if(!imminent&&!already){
     const threshold=gap>=1&&gap<=160&&m>=301&&m<=700?700:m>=650&&m<=1050?1000:m>=145&&m<=320?300:m>=75&&m<=144?100:m>=30&&m<=74?50:null
     if(threshold){const chain=gap>=1&&gap<=160?'。続いて'+Math.round(gap)+'メートル、'+direction(next)+'方向':'';const text=special(t)?distLabel(m)+'先、'+turnText(t):threshold===1000?'約1キロメートル先、'+phonetic+'です':threshold===100?'100メートル先を'+phonetic:threshold===50?'50メートル':Math.round(m/10)*10+'メートル先、'+phonetic+'です'+chain;emit(threshold,text)}
    }
   }
   const estimated=this.replayMode||gps.acc>35? signed:this.motion.update(t.beginIndex,signed,spd,gps.acc,clock)
   const diagram=junction(r,t.beginIndex,clamp(d[t.beginIndex]-estimated,0,d.at(-1)))
  if(diagram&&(gps.acc>35||off>Math.max(40,gps.acc*1.5)))diagram.marker=null
  return {...base,instruction:distLabel(m)+'  '+turnText(t),turnIndex:t.beginIndex,turnMeters:m,turnAngle:turnDegrees(t),turnDirection:dir,diagram}
  }
 }
 const api={modeForVehicle,valid,modes,request,decode,parseTrip,search,calculate,photonResults,turnDegrees,turnText,finalCue,goalFixes,projection,waypointQualifies,junction,goalDiagram,JunctionMotion,streetBlock,roadsAt,Tracker,distLabel}
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NavCore=api
})(typeof globalThis!=='undefined'?globalThis:this)
