'use strict';
(()=>{
 const el=id=>document.getElementById(id),text=(id,value)=>{el(id).textContent=value}
 let course,origin,pins=[],route,task,serial=0
 let photo=true,candidate=false,panStart=null
 class CourseMap extends BikeMap.View {
  setZoom(z){super.setZoom(Math.min(18,z))}
  draw(){
   if(!this.center)return
   const japan=BikeMap.japan(this.center)
   this.source=photo&&this.zoom>=14?'gsi_photo':'gsi_std'
   el('layer').hidden=!japan
   text('layer',this.source==='gsi_photo'?'標準地図':'航空写真')
   streetLink(this.center)
   super.draw()
   el('grus').hidden=!japan||this.source!=='gsi_photo'
  }
 }
 const view=new CourseMap({canvas:el('map'),status:el('tiles'),credits:el('credit'),active:()=>!el('sheet').hidden,headingUp:false,
  source:'gsi_photo',onLongPress:p=>{panStart=null;pickMapPoint(p)}})
 el('layer').onclick=()=>{
  photo=view.source!=='gsi_photo'
  if(photo&&view.zoom<14)view.setZoom(16)
  view.schedule()
 }
 el('map').addEventListener('pointerdown',()=>{panStart=view.center})
 function endPan(){
  const start=panStart
  panStart=null
  if(!start||!view.center||(start.lat===view.center.lat&&start.lon===view.center.lon))return
  if(editing!==null)pickMapPoint(view.center)
  else candidate=true
 }
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])el('map').addEventListener(ev,endPan)
 const coords=p=>p.lat.toFixed(5)+', '+p.lon.toFixed(5)
 const label=p=>['地点','地図で指定した地点','地図で選択した地点'].includes(p.name)?p.address||coords(p):p.name
 const fit=()=>view.fit(pins.concat(route?.points||[]))
 const mode=()=>NavCore.modeForVehicle(course.plan.mode,el('vehicle').value)
 let editing=null,lookup=null,dirty=false,lastSearch=-Infinity
 const allStops=()=>course.plan.goal?[...course.plan.via,course.plan.goal]:[]
 const confirmReplace=()=>!dirty&&editing===null||confirm('保存していない編集内容を破棄しますか？')
 const buttons=(i,total)=>{
  const bar=document.createElement('div');bar.className='actions'
  function action(name,fn,disabled=false){
   const b=document.createElement('button');b.textContent=name;b.disabled=disabled;b.onclick=fn;bar.append(b)
  }
  const move=delta=>{const a=allStops();[a[i],a[i+delta]]=[a[i+delta],a[i]];commit(a)}
  action('編集',()=>edit(i));action('↑',()=>move(-1),!i);action('↓',()=>move(1),i===total-1)
  action('削除',()=>{const a=allStops();if(confirm(label(a[i])+' を外しますか？')){a.splice(i,1);commit(a)}},total===1)
  return bar
 }
 function commit(a){
  if(!a.length||!a.every(NavCore.valid))return
  const auto=!course.title||(course.plan.goal&&course.title===label(course.plan.goal))
  course.plan.goal=a.at(-1);course.plan.via=a.slice(0,-1)
  if(auto){course.title=label(course.plan.goal).slice(0,80);text('name',course.title)}
  dirty=true;finishEdit();refresh()
 }
 function formPoint(p){
  el('pointName').value=p?.name||'';el('address').value=p?.address||''
  el('lat').value=p?.lat??'';el('lon').value=p?.lon??''
 }
 function selectPosition(p){
  if(editing===null||!NavCore.valid(p))return
  el('lat').value=p.lat.toFixed(7);el('lon').value=p.lon.toFixed(7)
 }
 function role(){
  if(editing==='pick')return ''
  if(editing==='start')return 'start'
  if(editing==='via'||(typeof editing==='number'&&editing<course.plan.via.length))return 'via'
  return editing===null?'':'goal'
 }
 let insertAt=0,focusSlot=null
 const steps=el('steps'),startButton=el('startStep'),goalButton=el('goalStep'),addButton=el('viaStep')
 function canLeave(){
  if(editing===null)return true
  const p=existing(editing)
  const changed=['pointName','address','lat','lon'].some((id,i)=>el(id).value!==String([p?.name,p?.address,p?.lat,p?.lon][i]??''))
  return !changed||confirm('入力中の地点を確定せず、別の地点に切り替えますか？')
 }
 function switchTo(index,pos=course.plan.via.length){
  if(candidate){assign(index,pos);return}
  if(index===editing&&(index!=='via'||pos===insertAt))return
  if(!canLeave())return
  edit(index,pos)
 }
 function reorder(from,to){
  if(from===to||!canLeave())return
  const points=[origin,...course.plan.via,course.plan.goal]
  if(!points[from]||!points[to])return
  points.splice(to,0,...points.splice(from,1))
  origin=points.shift()
  focusSlot=to
  if(course.plan.goal)commit(points)
  else{
   course.plan.via=points.slice(0,-1);dirty=true;edit('goal')
  }
 }
 function dragCard(card,from){
  const grip=document.createElement('b')
  grip.textContent='⠿';grip.setAttribute('aria-hidden','true')
  card.append(grip)
  card.onkeydown=e=>{
   if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return
   e.preventDefault()
   reorder(from,from+(e.key==='ArrowUp'?-1:1))
   steps.querySelector('[data-slot="'+(from+(e.key==='ArrowUp'?-1:1))+'"]')?.focus()
  }
  card.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||(e.pointerType!=='mouse'&&e.target!==grip))return
   const id=e.pointerId
   card.setPointerCapture(id)
   let moving=false,y=e.clientY,x=e.clientX,target,frame
   const cards=Array.from(steps.querySelectorAll('[data-slot]'))
   function track(){
    const rect=steps.getBoundingClientRect()
    const inside=x>=rect.left-16&&x<=rect.right+16&&y>=rect.top-30&&y<=rect.bottom+30
    if(inside)steps.scrollTop+=y<rect.top+30?-6:y>rect.bottom-30?6:0
    const distance=c=>{const b=c.getBoundingClientRect();return Math.abs(y-(b.top+b.bottom)/2)}
    const next=inside?cards.reduce((a,b)=>distance(a)<distance(b)?a:b):null
    if(next!==target){
     target?.classList.remove('drop');target=next
     if(target!==card)target?.classList.add('drop')
    }
    frame=requestAnimationFrame(track)
   }
   card.onpointermove=m=>{
    if(m.pointerId!==id)return
    x=m.clientX;y=m.clientY
    if(!moving&&Math.hypot(x-e.clientX,y-e.clientY)>6){
     moving=true;card.classList.add('lift');track()
    }
   }
   card.onpointerup=card.onpointercancel=card.onlostpointercapture=u=>{
    if(u.pointerId!==id)return
    card.onpointermove=card.onpointerup=card.onpointercancel=card.onlostpointercapture=null
    if(!moving)return
    if(u.type==='pointerup'){cancelAnimationFrame(frame);x=u.clientX;y=u.clientY;track()}
    cancelAnimationFrame(frame);card.classList.remove('lift');target?.classList.remove('drop')
    const click=card.onclick
    card.onclick=null
    setTimeout(()=>{if(!card.onclick)card.onclick=click},0)
    if(target&&u.type==='pointerup')reorder(from,Number(target.dataset.slot))
   }
  }
 }
 function updateSteps(){
  const key=role(),n=course.plan.via.length
  const viaNum=editing==='via'?insertAt+1:Number(editing)+1
  const titles={start:'出発地',via:'経由地 '+viaNum,goal:'ゴール'}
  const top=steps.scrollTop
  steps.replaceChildren()
  let current
  function card(btn,index,slot,badge,title,p,empty){
   const active=index===editing
   btn.type='button';btn.className='card'
   btn.replaceChildren()
   const icon=document.createElement('i'),name=document.createElement('span'),sub=document.createElement('small')
   icon.textContent=badge;name.textContent=title+(active?' · 入力中':'')
   sub.textContent=p?label(p):empty
   name.append(sub);btn.append(icon,name)
   btn.title=title+'　'+sub.textContent
   btn.setAttribute('aria-pressed',String(active))
   btn.onclick=()=>switchTo(index)
   btn.onpointerdown=btn.onkeydown=null
   btn.removeAttribute?.('data-slot')
   if(p){btn.setAttribute('data-slot',slot);dragCard(btn,slot)}
   steps.append(btn)
   if(active||focusSlot===slot)current=btn
  }
  card(startButton,'start',0,'S','出発地',origin,'現在地から')
  for(let i=0;i<=n;i++){
   const plus=i===n?addButton:document.createElement('button')
   const active=editing==='via'&&i===insertAt
   plus.type='button';plus.className='insert';plus.replaceChildren()
   const icon=document.createElement('i');icon.textContent='＋';plus.append(icon)
   plus.title='ここに経由地 '+(i+1)+' を追加'
   plus.setAttribute('aria-label',plus.title)
   plus.setAttribute('aria-pressed',String(active))
   if(active||i===n)plus.append(active?titles.via+' を入力中':'経由地を追加')
   plus.onclick=()=>switchTo('via',i)
   steps.append(plus)
   if(active)current=plus
   if(i<n)card(document.createElement('button'),i,i+1,String(i+1),'経由地 '+(i+1),course.plan.via[i])
  }
  card(goalButton,course.plan.goal?n:'goal',n+1,'G','ゴール',course.plan.goal,'未設定')
  steps.scrollTop=top||0
  if(current?.getBoundingClientRect){
   const r=current.getBoundingClientRect(),s=steps.getBoundingClientRect()
   if(r.top<s.top+4)steps.scrollTop+=r.top-s.top-4
   else if(r.bottom>s.bottom-4)steps.scrollTop+=r.bottom-s.bottom+4
  }
  focusSlot=null
  text('editTitle',key?titles[key]+'を編集中 ・ 十字の位置を登録':'十字の位置をどこに登録しますか？')
  for(const [id,k] of [['useStart','start'],['useVia','via'],['useGoal','goal']]){
   el(id).setAttribute('aria-pressed',String(key===k))
  }
  text('useVia',key==='via'?titles.via:'＋ 経由地')
  text('useNext',course.plan.goal?'末尾に追加':'仮登録')
 }
 // The itinerary selects a field first or accepts a pending search/map point.
 // Quick actions always use the crosshair, including after a manual pan.
 function assign(index,pos=course.plan.via.length){
  if(!NavCore.valid(view.center))return
  if(!candidate&&view.zoom<10&&index!==editing){
   switchTo(index,pos)
   return
  }
  const current=existing(index)
  if(current&&index!==editing&&!confirm(label(current)+' を十字の位置に変更しますか？'))return
  if(editing===null)edit('pick')
  const p=view.center
  if(el('lat').value&&el('lon').value&&(Math.abs(Number(el('lat').value)-p.lat)>1e-7||Math.abs(Number(el('lon').value)-p.lon)>1e-7)){
   formPoint(null)
  }
  el('lat').value=p.lat.toFixed(7);el('lon').value=p.lon.toFixed(7)
  if(!el('pointForm').reportValidity())return
  editing=index;insertAt=pos
  el('pointForm').requestSubmit()
 }
 el('useStart').onclick=()=>assign('start')
 el('useGoal').onclick=()=>assign(course.plan.goal&&editing!=='goal'?course.plan.via.length:'goal')
 el('useVia').onclick=()=>role()==='via'?assign(editing,insertAt):assign('via')
 el('useNext').onclick=()=>assign('goal')
 function existing(index){return index==='start'?origin:course.plan.via[index]??(index===course.plan.via.length?course.plan.goal:null)}
 function pinPlan(){
  pins=course.plan.via.map((p,i)=>({...p,label:String(i+1),color:'#1864a4'}))
  if(course.plan.goal)pins.push({...course.plan.goal,label:'G',color:'#bd2544'})
  if(origin)pins.unshift({...origin,label:'S',color:'#067564'})
 }
 function pickMapPoint(p){
  if(!NavCore.valid(p))return
  if(editing===null)edit('pick')
  candidate=true
  if(chosen&&Math.abs(chosen.p.lat-p.lat)<1e-7&&Math.abs(chosen.p.lon-p.lon)<1e-7){
   el('placeCard').hidden=false
   return
  }
  const previous={lat:Number(el('lat').value),lon:Number(el('lon').value)}
  const nearby=el('lat').value!==''&&Math.abs(previous.lat-p.lat)<.005&&Math.abs(previous.lon-p.lon)<.005
  const keepName=(nearby||!el('lat').value)?el('pointName').value:''
  const keepAddress=nearby?el('address').value:''
  clearPreview()
  formPoint(null)
  el('pointName').value=keepName;el('address').value=keepAddress
  selectPosition(p)
  view.center={lat:p.lat,lon:p.lon}
  view.schedule()
  text('placeNumber',role()==='start'?'S':role()==='goal'?'G':'＋')
  text('placeName',keepName||'地図で指定した地点')
  text('placeAddress',coords(p))
  el('placeMaps').hidden=!keepName
  if(keepName)el('placeMaps').href='https://www.google.com/search?q='+encodeURIComponent(keepName)
  streetLink(p)
  el('placeCard').hidden=false
 }
 function streetLink(p){
  el('placeStreet').href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+encodeURIComponent(p.lat+','+p.lon)+'&pitch=0&fov=90'
 }
 function edit(index,pos=course.plan.via.length){
  candidate=false
  insertAt=pos
  lookup?.abort();lookup=null
  task?.abort();task=null
  pinPlan()
  editing=index
  const p=existing(index)
  el('editor').hidden=false;el('overview').hidden=true
  for(const id of ['save','print','csv','zip','navigate'])el(id).disabled=true
  document.body.classList.add('editing')
  updateSteps()
  shownQuery='';text('searchStatus','');clearPreview()
  el('query').value='';el('matches').replaceChildren();formPoint(p)
  if(p)view.fit([p])
 }
 function finishEdit(){
  candidate=false;lookup?.abort();lookup=null;editing=null;clearPreview()
  el('query').value='';shownQuery='';el('matches').replaceChildren();text('searchStatus','')
  el('editor').hidden=true;el('overview').hidden=false
  for(const id of ['save','print','csv','zip','navigate'])el(id).disabled=false
  document.body.classList.remove('editing')
 }
 el('pointForm').onsubmit=e=>{
  e.preventDefault()
  if(editing==='pick'){text('editTitle','出発地・経由地・ゴールを選んでください');return}
  if(editing===null||el('lat').value===''||el('lon').value==='')return
  const p={lat:Number(el('lat').value),lon:Number(el('lon').value),name:el('pointName').value.trim()||'地点',address:el('address').value.trim()}
  if(!NavCore.valid(p))return
  if(editing==='start'){
   origin=p;dirty=true
   if(!course.plan.goal){edit('goal');return}
   finishEdit();refresh();return
  }
  if(!course.plan.goal){
   if(editing==='via'){course.plan.via.splice(insertAt,0,p);dirty=true;edit('goal');return}
   if(typeof editing==='number'){course.plan.via[editing]=p;dirty=true;edit('goal');return}
   commit([...course.plan.via,p]);return
  }
  const a=allStops()
  if(editing==='via')a.splice(insertAt,0,p)
  else if(editing==='goal')a.push(p)
  else a[editing]=p
  focusSlot=editing==='via'?insertAt+1:editing==='goal'?a.length:editing+1
  commit(a)
 }
 let chosen=null,shownQuery=''
 function clearPreview(){
  if(chosen)chosen.button.setAttribute('aria-pressed','false')
  chosen=null
  el('placeCard').hidden=true
  view.setPlan([],pins)
 }
 function preview(p,button,num){
  clearPreview()
  candidate=true;chosen={button,p}
  button.setAttribute('aria-pressed','true')
  formPoint(p)
  selectPosition(p)
  view.fit([p])
  text('placeNumber',num)
  text('placeName',p.name)
  text('placeAddress',p.address||coords(p))
  el('placeMaps').hidden=false
  el('placeMaps').href='https://www.google.com/search?q='+encodeURIComponent(p.name)
  streetLink(p)
  el('placeCard').hidden=false
 }
 // Keep the expanded map visible beside a separate Google search window on desktop.
 el('placeMaps').onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||window.innerWidth<1024||navigator.maxTouchPoints>0)return
  e.preventDefault()
  const width=Math.max(380,Math.round(window.innerWidth*0.35))
  window.open(el('placeMaps').href,'_blank','popup,noopener,noreferrer,width='+width+',height='+Math.max(440,window.innerHeight-90)+',left='+window.screenX+',top='+(window.screenY+60))
 }
 el('placeClose').onclick=()=>{el('placeCard').hidden=true}
 for(const key of ['lat','lon','pointName','address'])el(key).oninput=()=>{
  clearPreview()
  candidate=false
  if(el('lat').value && el('lon').value){
   const p={lat:Number(el('lat').value),lon:Number(el('lon').value)}
   if(NavCore.valid(p)){
    candidate=true;view.center=p;view.schedule();streetLink(p)
   }
  }
 }
 el('query').oninput=()=>{
  lookup?.abort();lookup=null
  text('searchStatus','')
 }
 el('search').onsubmit=async e=>{
  e.preventDefault()
  const query=el('query').value.trim()
  if(!query)return
  if(editing===null){edit('pick');el('query').value=query}
  if(query===shownQuery){
   if(chosen){view.fit([chosen.p]);el('placeCard').hidden=false}
   return
  }
  if(performance.now()-lastSearch<1200){text('searchStatus','少し待ってから検索してください。');return}
  lastSearch=performance.now();lookup?.abort()
  const req=lookup=new AbortController()
  text('searchStatus','検索中…')
  try{
   const results=await NavCore.search(query,view.center,req.signal,true)
   if(lookup!==req)return
   const list=el('matches')
   if(chosen){clearPreview();candidate=false;formPoint(null)}
   list.replaceChildren();list.scrollTop=0
   shownQuery=results.length?query:''
   text('searchStatus',results.length?'候補 '+results.length+'件':'候補が見つかりません。')
   results.forEach((p,i)=>{
    const b=document.createElement('button'),num=document.createElement('span')
    const title=document.createElement('strong'),address=document.createElement('small')
    b.type='button';b.setAttribute('aria-pressed','false')
    num.textContent=i+1;title.textContent=p.name;address.textContent=p.address||coords(p)
    b.append(num,title,address)
    b.onclick=()=>preview(p,b,i+1)
    list.append(b)
   })
  }catch{if(lookup===req)text('searchStatus','検索できません。地図上で指定できます。')}
  finally{if(lookup===req)lookup=null}
 }
 window.addEventListener('beforeunload',e=>{if(dirty||editing!==null){e.preventDefault();e.returnValue=true}})
 el('add').onclick=()=>edit('via')
 el('append').onclick=()=>edit('goal')
 el('detailsButton').onclick=()=>{
  const b=el('detailsButton')
  b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'))
 }
 el('cancel').onclick=()=>{
  if(!course.plan.goal&&!['pick','goal'].includes(editing)){edit('pick');return}
  if(!course.plan.goal && (course.plan.via.length||origin) && !confirm('作成中のコースを破棄しますか？'))return
  finishEdit()
  if(course.plan.goal)refresh()
  else {el('sheet').hidden=true;el('empty').hidden=false;dirty=false}
 }
 el('create').onclick=()=>{
  el('part').value='0';++serial;dirty=false;course={title:'',plan:{via:[],goal:null,mode:'normal',conditions:{tolls:false,ferries:false,living:false}}}
  task?.abort();task=null;route=null;origin=null;pins=[]
  el('empty').hidden=true;el('sheet').hidden=false;text('name','新しいコース');text('meta','');text('error','')
  view.setPlan([],[]);view.center={lat:36,lon:138};view.setZoom(5);view.schedule();edit('pick')
 }
 el('rename').onclick=()=>{
  const name=prompt('コース名',course.title)?.trim().slice(0,80)
  if(name){course.title=name;text('name',name);dirty=true}
 }
 for(const [k,v] of Object.entries(NavCore.modes)){
  const o=document.createElement('option');o.value=k;o.textContent=v[0];el('mode').append(o)
 }
 const flags=['tolls','ferries','living']
 el('mode').onchange=()=>{course.plan.mode=el('mode').value;dirty=true;refresh()}
 for(const k of flags)el(k).onchange=()=>{course.plan.conditions[k]=el(k).checked;dirty=true;refresh()}
 // An Android launch carries a one-time return key in the fragment. No
 // destination data or key is sent to GitHub Pages by the return link.
 const launch=new URLSearchParams(location.hash.slice(1))
 const app=launch.get('android'),session=launch.get('session')
 const android=['com.robotjp.bikelogger','com.robotjp.bikelogger.navtest'].includes(app)
   && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(session)
 if(android){
  const vehicle=new URLSearchParams(location.search).get('vehicle')
  el('vehicle').value=vehicle==='car'?'car':'bike'
  const intentUrl=payload=>'intent://course/'+session+payload+'#Intent;scheme=bikelogger;package='+app+';end'
  const back=el('back')
  back.textContent='Android版に戻る'
  back.href=intentUrl('')
  back.onclick=e=>{
   if(editing!==null){
    e.preventDefault()
    text('error','編集中の地点を「決定」または「キャンセル」してから戻ってください。')
    return
   }
   if(course?.plan.goal){
    e.preventDefault()
    el('navigate').click()
   }
  }
  el('navigate').hidden=false
  el('navigate').onclick=()=>{
   if(editing!==null||!course?.plan.goal)return
   const data=new TextEncoder().encode(JSON.stringify(documentForPhone(true)))
   const encoded=btoa(Array.from(data,b=>String.fromCharCode(b)).join(''))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
   if(course.plan.via.length<=9)dirty=false
   text('error','Android版が開かない場合は、CSVまたはZIPで保存し、アプリの「ルート編集」から読み込んでください。')
   location.href=intentUrl('/'+encoded)
  }
 }
 function partNumber(){return Number(el('part').value)||0}
 function phoneStops(){return allStops().slice(partNumber()*10,partNumber()*10+10)}
 function documentForPhone(segment=false){
  const point=({name,address,lat,lon})=>({name:name.slice(0,100),address:address.slice(0,200),lat,lon})
  const p=course.plan
  const a=segment?phoneStops():allStops()
  const prefix=segment&&p.via.length>9?'区間'+(partNumber()+1)+' ':''
  return {format:'BikeLogger.Course',version:1,title:(prefix+course.title).slice(0,80),plan:{goal:point(a.at(-1)),via:a.slice(0,-1).map(point),mode:mode(),conditions:Object.fromEntries(flags.map(k=>[k,p.conditions[k]]))}}
 }
 el('save').onclick=()=>{
  if(editing!==null||!course.plan.goal)return
  const out=documentForPhone()
  if(origin)out.previewStart={name:origin.name.slice(0,100),address:origin.address.slice(0,200),lat:origin.lat,lon:origin.lon}
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}))
  a.download=out.title.replace(/[\\/:*?"<>|]/g,'_')+'.bikelogger.json';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);dirty=false
 }
 function lines(){
  el('list').replaceChildren()
  pins.forEach((p,i)=>{
   const btn=document.createElement('button'),n=document.createElement('i'),box=document.createElement('div')
   n.textContent=p.label;n.style.background=p.color;box.textContent=label(p)
   const details=[p.address,coords(p)].filter((v,k,a)=>v&&v!==box.textContent&&a.indexOf(v)===k)
   if(route&&i){
    const end=route.roadStops[i-1].shapeIndex,start=i===1?0:route.roadStops[i-2].shapeIndex
    details.push('前の地点から約 '+((route.distances[end]-route.distances[start])/1000).toFixed(1)+' km')
   }
   for(const value of details){const small=document.createElement('small');small.textContent=value;box.append(small)}
   btn.className='stop';btn.append(n,box);btn.onclick=()=>view.fit([p]);const row=document.createElement('div')
   row.append(btn)
   if(p.label!=='S'){const bar=buttons(i-(origin?1:0),pins.length-(origin?1:0));row.append(bar)}
   el('list').append(row)
  })
 }
 function refresh(){
  candidate=false;task?.abort();task=null;route=null
  const {via,goal,conditions}=course.plan
  el('mode').value=mode()
  for(const opt of el('mode').children)if(opt.value==='curvy')opt.disabled=el('vehicle').value==='car'
  for(const k of flags){el(k).checked=conditions[k];el(k).disabled=mode()==='short'}
  const select=el('part'),a=allStops()
  const prev=partNumber()
  select.replaceChildren()
  el('parts').hidden=a.length<=10
  for(let i=0;i<a.length;i+=10){
   const opt=document.createElement('option')
   opt.value=String(i/10);opt.textContent='区間 '+(i/10+1)+'　'+(i+1)+'〜'+Math.min(a.length,i+10)+'　'+label(a[Math.min(a.length,i+10)-1])+' まで'
   select.append(opt)
  }
  select.value=String(Math.min(prev,Math.floor((a.length-1)/10)))
  pinPlan();updateSteps()
  el('clear').hidden=!origin;el('route').disabled=pins.length<2
  const opts=mode()==='short'?[]:['tolls','living','ferries'].flatMap((k,i)=>conditions[k]?[['有料道路回避','生活道路回避','フェリー回避'][i]]:[])
  text('meta',['経由地 '+via.length+' か所',NavCore.modes[mode()][0],...opts].join('　／　'))
  text('summary',!origin&&via.length?'最初の経由地からゴールまでを計算します。':'')
  el('route').hidden=pins.length<2
  lines();view.setPlan([],pins);fit()
 }
 el('route').onclick=async()=>{
  if(task||pins.length<2)return
  const controller=task=new AbortController()
  el('route').disabled=true;text('summary','計算中…')
  try{
   const result={points:[],distances:[],roadStops:[],km:0,seconds:0,hasFerry:false}
   for(let i=0;i<pins.length-1;i+=10){
    if(i)text('summary','計算中… '+(1+i/10)+' / '+Math.ceil((pins.length-1)/10))
    const leg=await NavCore.calculate(pins.slice(i,i+11),mode(),course.plan.conditions,null,controller.signal,el('vehicle').value)
    if(controller!==task)return
    const offset=Math.max(0,result.points.length-1),meters=result.distances.at(-1)||0
    result.points=result.points.concat(leg.points.slice(i?1:0))
    result.distances=result.distances.concat(leg.distances.slice(i?1:0).map(d=>d+meters))
    result.roadStops.push(...leg.roadStops.map(stop=>({...stop,shapeIndex:offset+stop.shapeIndex})))
    result.km+=leg.km;result.seconds+=leg.seconds;result.hasFerry||=leg.hasFerry
   }
   if(controller!==task)return
   route=result
   text('summary',(origin?'S':'1')+' → G　'+route.km.toFixed(1)+' km　約'+Math.ceil(route.seconds/60)+'分'+(route.hasFerry?'（フェリーあり）':''))
   lines();view.setPlan(route.points,pins);fit()
  }catch{if(controller===task){route=null;view.setPlan([],pins);lines();text('summary','道路ルートを取得できません。地点のみ表示しています。')}}
  finally{if(controller===task){task=null;el('route').disabled=false}}
 }
 el('vehicle').onchange=()=>{if(mode()!==course.plan.mode){course.plan.mode=mode();dirty=true}refresh()}
 el('clear').onclick=()=>{origin=null;dirty=true;refresh()}
 el('fit').onclick=()=>{fit();if(editing!==null&&pins.length)pickMapPoint(view.center)}
 el('plus').onclick=()=>view.setZoom(view.zoom+1)
 el('minus').onclick=()=>view.setZoom(view.zoom-1)
 el('print').onclick=()=>window.print()
 function courseCsv(){
  const quote=value=>'"'+String(value).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"'
  const {title,plan}=documentForPhone(true)
  const rowsForPhone=phoneStops().map((p,i,arr)=>({...p,label:i===arr.length-1?'G':String(i+1)}))
  const start=partNumber()?allStops()[partNumber()*10-1]:origin
  if(start)rowsForPhone.unshift({...start,label:'S'})
  const extra=[title,plan.mode,...flags.map(k=>plan.conditions[k])]
  const rows=[['順番','地点名','住所','緯度','経度','コース名','検索条件','有料道路回避','フェリー回避','生活道路回避'],
   ...rowsForPhone.map(p=>[p.label,label(p),p.address||'',p.lat,p.lon,...extra])]
  return '\ufeff'+rows.map(row=>row.map(v=>typeof v==='number'?v:quote(v)).join(',')).join('\r\n')
 }
 async function downloadCourse(zip){
  if(editing!==null||!course?.plan.goal)return
  const name=course.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)
  const suffix=course.plan.via.length>9?'-'+String(partNumber()+1).padStart(2,'0'):''
  const csv=courseCsv()
  try{
   const blob=zip?(await RideZip.packArchive({'course.csv':csv})).blob
    :new Blob([csv],{type:'text/csv;charset=utf-8'})
   const a=document.createElement('a'),url=URL.createObjectURL(blob)
   a.download=name+suffix+(zip?'.zip':'.csv');a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch{text('error','保存できませんでした。別の形式をお試しください。')}
 }
 el('csv').onclick=()=>downloadCourse(false)
 el('zip').onclick=()=>downloadCourse(true)
 async function load(file){
  if(!file)return
  const id=++serial
  let data
  try{data=await readBikeCourse(file,true)}catch{if(id===serial)text('error','読み込めません。BikeLoggerで書き出したコースのJSONファイルを選んでください。');return}
  if(id!==serial||!confirmReplace())return
  if(data.plan.mode==='curvy')el('vehicle').value='bike'
  finishEdit();dirty=false
  el('part').value='0';course=data;origin=data.previewStart||null;text('error','');text('name',data.title)
  el('empty').hidden=true;el('sheet').hidden=false;refresh()
 }
 el('pick').onclick=el('open').onclick=()=>el('file').click()
 el('file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
 window.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag')})
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')})
 window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');load(e.dataTransfer.files[0])})
 el('demo').onclick=()=>{
  const point=(name,lat,lon)=>({name,lat,lon,address:''})
  load(new Blob([JSON.stringify({format:'BikeLogger.Course',version:1,title:'浜名湖周辺（サンプル）',plan:{
   via:[point('弁天島周辺',34.689,137.604),point('舘山寺周辺',34.766,137.617)],
   goal:point('三ヶ日周辺',34.803,137.551),mode:'normal',conditions:{tolls:false,ferries:false,living:false}
  }})]))
 }
})()
