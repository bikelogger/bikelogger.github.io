'use strict';
(()=>{
 const el=id=>document.getElementById(id),text=(id,value)=>{el(id).textContent=value}
 // Rotate a matched pair once per page load, never during map redraws.
 let scene=Math.floor(Math.random()*3)
 try{
  const last=localStorage.getItem('bike.course.scene')
  if(last!==null)scene=(Number(last)+1)%3
  localStorage.setItem('bike.course.scene',String(scene))
 }catch{}
 for(const id of ['scene0','scene1']){
  const image=el(id)
  if(scene&&image?.dataset)image.src=scene===1?image.dataset.coast:image.dataset.sakura
 }
 let course,pins=[],route,task,serial=0
 let awaitingPick=false
 let photo=true,candidate=false,panStart=null
 class CourseMap extends BikeMap.View {
  setZoom(z){super.setZoom(Math.min(18,z))}
  draw(){
   if(!this.center)return
   const japan=BikeMap.japan(this.center)
   this.source=photo&&this.zoom>=14?'gsi_photo':'gsi_std'
   el('layer').hidden=!japan
   const standard=this.source==='gsi_photo'
   el('layer').classList.toggle('showStandard',standard)
   const title=standard?'標準地図':'航空写真'
   if(el('layerLabel').textContent!==title)text('layerLabel',title)
   updateAvailability()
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
  action('削除',()=>removeStop(i))
  return bar
 }
 function commit(a){
  if(!a.length){
   text('name','新しいコース');course.title='';
   dirty=true;course.plan.goal=null;course.plan.via=[];pins=[];route=null
   text('meta','');edit('pick');return
  }
  if(!a.every(NavCore.valid))return
  const auto=!course.title||(course.plan.goal&&course.title===label(course.plan.goal))
  course.plan.goal=a.at(-1);course.plan.via=a.slice(0,-1)
  if(auto){course.title=label(course.plan.goal).slice(0,80);text('name',course.title)}
  el('part').value='-1';dirty=true;finishEdit();refresh()
 }
 function formPoint(p){
  el('pointName').value=p?.name||'';el('address').value=p?.address||''
  el('lat').value=p?.lat??'';el('lon').value=p?.lon??''
 }
 function selectPosition(p){
  if(editing===null||!NavCore.valid(p))return
  el('lat').value=p.lat.toFixed(7);el('lon').value=p.lon.toFixed(7)
 }
 let insertAt=0,focusSlot=null
 const steps=el('steps')
 const grid=el('courseGrid')
 function fitScreen(){
  if(el('sheet').hidden||!grid.getBoundingClientRect)return
  const top=Math.ceil(grid.getBoundingClientRect().top+window.scrollY)
  grid.style.setProperty('--above-map',Math.max(0,top)+'px')
 }
 if(typeof ResizeObserver!=='undefined'){
  const layout=new ResizeObserver(fitScreen)
  for(const item of document.querySelectorAll('header,#sheet>.line,#meta,#parts,#saveStatus,#error'))layout.observe(item)
  window.addEventListener('resize',fitScreen)
 }
 function updateAvailability(){
  const wide=view.zoom<10
  el('fit').hidden=!pins.length
  el('orderActions').hidden=editing===null||wide
  el('insert').hidden=wide||awaitingPick
  if(awaitingPick)text('editTitle','候補を選ぶか、地図で位置を指定してください')
  // With no registered points the empty '+' row is another copy of Add.
  steps.hidden=wide&&!pins.length
 }
 function canLeave(){
  if(editing===null)return true
  const p=existing(editing)
  const changed=['pointName','address','lat','lon'].some((id,i)=>el(id).value!==String([p?.name,p?.address,p?.lat,p?.lon][i]??''))
  return !changed||confirm('入力中の地点を確定せず、別の地点に切り替えますか？')
 }
 function insertHere(pos){
  const query=el('query').value?.trim()
  if(editing===null&&query){
   edit('insert',pos);el('query').value=query
   awaitingPick=true;updateSteps()
   return
  }
  if(awaitingPick){
   insertAt=pos;editing='insert';updateSteps()
   return
  }
  if(candidate&&!(view.zoom<10)){assign(pos);return}
  if(!canLeave())return
  edit('insert',pos)
 }
 function reorder(from,to){
  const points=allStops()
  if(!points[from]||!points[to]||from===to||!canLeave())return
  points.splice(to,0,...points.splice(from,1))
  focusSlot=to
  commit(points)
 }
 let grabbed=null
 function renameStop(index){
  const point=allStops()[index]
  const original=label(point)
  const next=prompt('地点名を変更',original===coords(point)?'':original)?.trim().slice(0,100)
  if(!next||next===original)return
  if(point===course.plan.goal&&course.title===original){
   course.title=next.slice(0,80);text('name',course.title)
  }
  point.name=next
  if(editing===index)el('pointName').value=next
  dirty=true;text('saveStatus','')
  pinPlan();updateSteps();lines()
  view.setPlan(route?.points||[],pins)
 }
 function removeStop(i){
  const a=allStops()
  if(!a[i]||!canLeave()||!confirm('「'+label(a[i])+'」をコースから削除しますか？'))return
  a.splice(i,1)
  focusSlot=Math.min(i,a.length-1)
  commit(a)
 }
 function showMoves(i){
  grabbed=grabbed===i?null:i
  const panel=el('movePanel'),all=allStops()
  panel.hidden=grabbed===null
  for(const grip of steps.querySelectorAll('.grip'))grip.setAttribute('aria-expanded',String(grabbed!==null&&Number(grip.dataset.index)===grabbed))
  if(panel.hidden)return
  text('movingName',(i+1)+'　'+label(all[i]))
  el('toTop').disabled=el('upOne').disabled=!i
  el('toEnd').disabled=el('downOne').disabled=i===all.length-1
 }
 for(const [id,to] of Object.entries({toTop:()=>0,upOne:i=>i-1,downOne:i=>i+1,toEnd:()=>allStops().length-1})){
  el(id).onclick=()=>{if(grabbed!==null)reorder(grabbed,to(grabbed))}
 }
 function dragCard(row,card,from,p,count){
  const grip=document.createElement('button'),trash=document.createElement('button')
  grip.type=trash.type='button';grip.className='grip';trash.className='trash'
  grip.textContent='⠿';grip.title=label(p)+' の順番を変更'
  grip.setAttribute('aria-label',grip.title);grip.setAttribute('aria-expanded','false')
  grip.setAttribute('data-index',String(from))
  grip.setAttribute('aria-controls','movePanel')
  grip.onclick=()=>showMoves(from)
  grip.disabled=count<2
  trash.title=label(p)+' を削除'
  trash.setAttribute('aria-label',trash.title)
  trash.innerHTML='<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6H21M9 6V3H15V6M5 6L6.4 21H17.6L19 6M10 10V17M14 10V17"/></svg>'
  trash.onclick=()=>removeStop(from)
  row.append(card,grip,trash)
  row.onkeydown=e=>{
   if(e.key==='F2'){e.preventDefault();renameStop(from);return}
   if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return
   e.preventDefault()
   const to=from+(e.key==='ArrowUp'?-1:1)
   reorder(from,to)
   steps.querySelector('[data-slot="'+to+'"] .card')?.focus()
  }
  row.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||grip.disabled||trash.contains(e.target)||(e.pointerType!=='mouse'&&e.target!==grip))return
   const id=e.pointerId,handle=e.target===grip?grip:card
   // Capture on the name itself so an ordinary mouse click still reaches it.
   const capture=e.target.className==='renameName'?e.target:handle
   capture.setPointerCapture(id)
   const box=row.getBoundingClientRect(),ghost=el('floating')
   const dx=e.clientX-box.left,dy=e.clientY-box.top
   let moving=false,y=e.clientY,x=e.clientX,target,frame
   const cards=Array.from(steps.querySelectorAll('[data-slot]'))
   function track(){
    const rect=steps.getBoundingClientRect()
    const inside=x>=rect.left-24&&x<=rect.right+24&&y>=rect.top-42&&y<=rect.bottom+42
    if(inside)steps.scrollTop+=y<rect.top+30?-6:y>rect.bottom-30?6:0
    ghost.style.transform='translate3d('+(x-dx)+'px,'+(y-dy-8)+'px,0)'
    const distance=c=>{const b=c.getBoundingClientRect();return Math.abs(y-(b.top+b.bottom)/2)}
    const next=inside?cards.reduce((a,b)=>distance(a)<distance(b)?a:b):null
    if(next!==target){
     target?.classList.remove('before','after');target=next
     if(target&&target!==row)target.classList.add(Number(target.dataset.slot)<from?'before':'after')
     text('dropPosition',target?(Number(target.dataset.slot)+1)+'番目':'キャンセル')
    }
    frame=requestAnimationFrame(track)
   }
   row.onpointermove=m=>{
    if(m.pointerId!==id)return
    x=m.clientX;y=m.clientY
    if(!moving&&Math.hypot(x-e.clientX,y-e.clientY)>5){
     moving=true;row.classList.add('lift')
     text('movingLabel',label(p))
     ghost.style.width=box.width+'px';ghost.style.height=box.height+'px'
     ghost.hidden=false;document.body.classList.add('sorting');track()
    }
   }
   row.onpointerup=row.onpointercancel=row.onlostpointercapture=u=>{
    if(u.pointerId!==id)return
    row.onpointermove=row.onpointerup=row.onpointercancel=row.onlostpointercapture=null
    if(!moving)return
    if(u.type==='pointerup'){cancelAnimationFrame(frame);x=u.clientX;y=u.clientY;track()}
    cancelAnimationFrame(frame)
    ghost.hidden=true;document.body.classList.remove('sorting')
    row.classList.remove('lift');target?.classList.remove('before','after')
    const click=handle.onclick
    handle.onclick=null
    setTimeout(()=>{handle.onclick=click},0)
    if(target&&u.type==='pointerup')reorder(from,Number(target.dataset.slot))
   }
  }
 }
 function updateSteps(){
  const points=allStops(),top=steps.scrollTop
  grabbed=null;el('movePanel').hidden=true
  steps.replaceChildren()
  if(points.length){
   // The phone supplies the origin at navigation time. Never add it to the plan.
   const origin=document.createElement('div')
   origin.className='origin';origin.textContent='現在地'
   steps.append(origin)
  }
  let current
  for(let i=0;i<=points.length;i++){
   const plus=document.createElement('button')
   const adding=editing==='insert'&&i===insertAt
   plus.type='button';plus.className='insert'
   const icon=document.createElement('i');icon.textContent='＋';plus.append(icon)
   plus.title=points.length===0?'最初の地点を追加':i===0?'先頭に追加':i===points.length?'末尾に追加':(i+1)+'番目に追加'
   plus.setAttribute('aria-label',plus.title)
   plus.setAttribute('aria-pressed',String(adding))
   if(adding||i===points.length||!i)plus.append(plus.title)
   plus.onclick=()=>insertHere(i)
   steps.append(plus)
   if(adding)current=plus
   if(i===points.length)break
   const p=points[i],active=editing===i
   const btn=document.createElement('button'),badge=document.createElement('i')
   const name=document.createElement('span'),sub=document.createElement('small')
   btn.type='button';btn.className=i===points.length-1?'card last':'card'
   badge.textContent=String(i+1)
   name.textContent=active?'編集中':i===points.length-1?'最終目的地':'目的地'
   sub.textContent=label(p);name.append(sub);btn.append(badge,name)
   btn.title=(i+1)+'　'+label(p)
   btn.setAttribute('aria-pressed',String(active))
   const row=document.createElement('div');row.className='stopRow';row.setAttribute('data-slot',i)
   sub.className='renameName';sub.title='地点名を変更'
   btn.onclick=event=>{
    if(event?.target===sub){renameStop(i);return}
    if(!active&&canLeave())edit(i)
   }
   dragCard(row,btn,i,p,points.length);steps.append(row)
   if(active||focusSlot===i)current=row
  }
  steps.scrollTop=top||0
  if(current?.getBoundingClientRect){
   const r=current.getBoundingClientRect(),s=steps.getBoundingClientRect()
   if(r.top<s.top+4)steps.scrollTop+=r.top-s.top-4
   else if(r.bottom>s.bottom-4)steps.scrollTop+=r.bottom-s.bottom+4
  }
  focusSlot=null
  const change=typeof editing==='number'
  const middle=editing==='insert'&&insertAt<points.length
  text('editTitle',change?'地点 '+(editing+1)+' を編集中':middle?(insertAt+1)+'番目に追加':'赤い十字を行き先に合わせてください')
  updateAvailability()
  fitScreen()
  text('insert',change?'変更を反映':'地点を追加')
 }
 function assign(pos,replace=false){
  if(awaitingPick||!NavCore.valid(view.center)||view.zoom<10)return
  if(editing===null)edit('pick')
  const p=view.center
  if(el('lat').value&&el('lon').value&&(Math.abs(Number(el('lat').value)-p.lat)>1e-7||Math.abs(Number(el('lon').value)-p.lon)>1e-7))formPoint(null)
  const exact=chosen?.p||existing(editing)
  const same=exact&&Math.abs(exact.lat-p.lat)<1e-10&&Math.abs(exact.lon-p.lon)<1e-10
  el('lat').value=String(same?exact.lat:p.lat);el('lon').value=String(same?exact.lon:p.lon)
  if(!el('pointForm').reportValidity())return
  editing=replace?pos:'insert';insertAt=pos
  el('pointForm').requestSubmit()
 }
 el('insert').onclick=()=>{
  if(typeof editing==='number')assign(editing,true)
  else assign(editing==='insert'?insertAt:allStops().length)
 }
 function existing(index){return typeof index==='number'?allStops()[index]:null}
 function pinPlan(){
  pins=allStops().map((p,i)=>({...p,label:String(i+1),color:i===course.plan.via.length?'#bd2544':'#1864a4'}))
 }
 function allowPoint(){
  if(!awaitingPick)return
  awaitingPick=false
  text('searchStatus','')
  updateSteps()
 }
 function pickMapPoint(p){
  if(!NavCore.valid(p))return
  if(editing===null)edit('pick')
  allowPoint()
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
  text('placeNumber','＋')
  text('placeName',keepName||'地図で指定した地点')
  text('placeAddress',coords(p))
  el('placeMaps').hidden=!keepName
  if(keepName)el('placeMaps').href='https://www.google.com/search?q='+encodeURIComponent(keepName)
  streetLink(p)
  el('placeCard').hidden=false
 }
 function panoramaUrl(p){
  return 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+encodeURIComponent(p.lat+','+p.lon)+'&pitch=0&fov=90'
 }
 function streetLink(p){el('placeStreet').href=panoramaUrl(p)}
 function legStreet(p){
  const link=document.createElement('a')
  link.className='legStreet';link.href=panoramaUrl(p)
  link.target='_blank';link.rel='noopener noreferrer'
  link.title=label(p)+' 周辺のストリートビューを開く（別タブ）'
  link.setAttribute('aria-label',link.title)
  link.innerHTML='<svg viewBox="0 0 96 38" aria-hidden="true"><path fill="#d6edf7" d="M0 0h96v38H0z"/><path fill="#89bfa9" d="M0 20 19 9l14 9 8-4 13 6L75 7l21 12v19H0z"/><path fill="#566f84" stroke="white" stroke-width="2" d="M19 40 45 18h6l26 22"/><path stroke="white" stroke-width="2" stroke-dasharray="5 4" d="M48 39V21"/><path d="m18 20-7 6 7 6m-7-6h15m52-6 7 6-7 6m7-6H70" stroke="#143953" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>ストリートビュー ↗'
  return link
 }
 function edit(index,pos=course.plan.via.length){
  awaitingPick=false
  text('saveStatus','')
  candidate=false
  insertAt=pos
  lookup?.abort();lookup=null
  task?.abort();task=null
  pinPlan()
  editing=index
  const p=existing(index)
  el('pointDetails').open=false
  el('editor').hidden=false;el('overview').hidden=true
  for(const id of ['save','navigate'])el(id).disabled=true
  document.body.classList.add('editing')
  updateSteps()
  shownQuery='';text('searchStatus','');clearPreview()
  el('query').value='';el('matches').replaceChildren();formPoint(p)
  if(p)view.fit([p])
 }
 function finishEdit(){
  awaitingPick=false
  candidate=false;lookup?.abort();lookup=null;editing=null;clearPreview()
  el('query').value='';shownQuery='';el('matches').replaceChildren();text('searchStatus','')
  el('editor').hidden=true;el('overview').hidden=false
  for(const id of ['save','navigate'])el(id).disabled=false
  document.body.classList.remove('editing')
 }
 el('pointForm').onsubmit=e=>{
  e.preventDefault()
  if(awaitingPick||editing===null||view.zoom<10||el('lat').value===''||el('lon').value==='')return
  const p={lat:Number(el('lat').value),lon:Number(el('lon').value),name:el('pointName').value.trim()||'地点',address:el('address').value.trim()}
  if(!NavCore.valid(p))return
  const a=allStops(),replace=typeof editing==='number'
  focusSlot=replace?editing:editing==='insert'?insertAt:a.length
  a.splice(focusSlot,replace?1:0,p)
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
  // Searching from a selected stop creates a new stop. Only explicit edits
  // to the selected stop itself can change its coordinates.
  if(typeof editing==='number'){editing='pick';updateSteps()}
  allowPoint()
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
    if(key==='lat'||key==='lon')allowPoint()
    candidate=true;view.center=p;if(view.zoom<10)view.setZoom(16);view.schedule();streetLink(p)
   }
  }
 }
 el('query').oninput=()=>{
  lookup?.abort();lookup=null
  candidate=false
  if(editing!==null){
   if(chosen||shownQuery){clearPreview();formPoint(null);shownQuery='';el('matches').replaceChildren()}
   awaitingPick=!!el('query').value.trim()
   updateSteps()
  }
  text('searchStatus','')
 }
 el('search').onsubmit=async e=>{
  e.preventDefault()
  const query=el('query').value.trim()
  if(!query)return
  if(editing===null){edit('pick');el('query').value=query}
  if(query===shownQuery){
   if(!chosen){awaitingPick=true;candidate=false;updateSteps()}
   if(chosen){view.fit([chosen.p]);el('placeCard').hidden=false}
   return
  }
  awaitingPick=true;candidate=false
  clearPreview();formPoint(null);shownQuery='';el('matches').replaceChildren()
  updateSteps()
  if(performance.now()-lastSearch<1200){text('searchStatus','少し待ってから検索してください。');return}
  lastSearch=performance.now();lookup?.abort()
  const req=lookup=new AbortController()
  text('searchStatus','検索中…')
  try{
   const results=await NavCore.search(query,view.center,req.signal,true)
   if(lookup!==req)return
   const list=el('matches')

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
 el('detailsButton').onclick=()=>{
  const b=el('detailsButton')
  b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'))
 }
 el('cancel').onclick=()=>{
  finishEdit()
  if(course.plan.goal)refresh()
  else {el('sheet').hidden=true;el('empty').hidden=false;dirty=false}
 }
 el('create').onclick=()=>{
  el('part').value='-1';++serial;dirty=false;course={title:'',plan:{via:[],goal:null,mode:'normal',conditions:{tolls:false,ferries:false,living:false}}}
  task?.abort();task=null;route=null;pins=[]
  el('empty').hidden=true;el('sheet').hidden=false;text('name','新しいコース');text('meta','');text('error','')
  view.setPlan([],[]);view.center={lat:36,lon:138};view.setZoom(5);view.schedule();edit('pick')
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
   if(course.plan.via.length>9&&partNumber()<0){text('error','ナビする区間を選んでください。');return}
   const data=new TextEncoder().encode(JSON.stringify(documentForPhone(true)))
   const encoded=btoa(Array.from(data,b=>String.fromCharCode(b)).join(''))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
   if(course.plan.via.length<=9)dirty=false
   text('error','Android版が開かない場合は、コースを保存し、アプリの「ルート編集」から読み込んでください。')
   location.href=intentUrl('/'+encoded)
  }
 }
 function partNumber(){return Number(el('part').value)||0}
 function phoneStops(){const start=Math.max(0,partNumber())*10;return allStops().slice(start,start+10)}
 function documentForPhone(segment=false){
  const point=({name,address,lat,lon})=>({name:name.slice(0,100),address:address.slice(0,200),lat,lon})
  const p=course.plan
  const a=segment?phoneStops():allStops()
  const prefix=segment&&p.via.length>9?'区間'+(partNumber()+1)+' ':''
  return {format:'BikeLogger.Course',version:1,title:(prefix+course.title).slice(0,80),plan:{goal:point(a.at(-1)),via:a.slice(0,-1).map(point),mode:mode(),conditions:Object.fromEntries(flags.map(k=>[k,p.conditions[k]]))}}
 }
 function zipName(title){return title.replace(/[\\/:*?"<>|]/g,'_').replace(/\.zip$/i,'')+'.zip'}
 el('save').onclick=async()=>{
  if(editing!==null||!course?.plan.goal||el('save').disabled)return
  const segment=course.plan.via.length>9&&partNumber()>=0
  const out=documentForPhone(segment)
  const snapshot=JSON.stringify(documentForPhone()),original=course
  let handle,title
  text('saveStatus','');text('error','')
  el('save').disabled=true
  try{
   if(typeof window.showSaveFilePicker==='function'){
    try{
     handle=await window.showSaveFilePicker({
      id:'bikelogger-courses',suggestedName:zipName(out.title),
      types:[{description:'BikeLogger コース',accept:{'application/zip':['.zip']}}],
      excludeAcceptAllOption:true
     })
    }catch(err){
     if(err.name==='AbortError')return
     if(!['SecurityError','NotSupportedError'].includes(err.name))throw err
    }
   }
   if(handle){
    if(!/\.zip$/i.test(handle.name)){text('error','ファイル名の末尾に .zip を付けてください。');return}
    title=handle.name.slice(0,-4).trim().slice(0,80)
   }else{
    title=prompt('コース名を確認してください。保存先はブラウザのダウンロード先です。',out.title)?.trim().slice(0,80)
   }
   if(!title)return
   out.title=title
   const raw=JSON.stringify(out)
   if(new Blob([raw]).size>8388608)throw Error()
   const {blob}=await RideZip.packArchive({'course.json':raw})
   let status
   if(handle){
    const stream=await handle.createWritable()
    try{await stream.write(blob);await stream.close()}
    catch(err){try{await stream.abort()}catch{}throw err}
    status=handle.name+' を選択した場所に保存しました。'
   }else{
    const a=document.createElement('a'),url=URL.createObjectURL(blob)
    a.download=zipName(title);a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
    status=a.download+' の保存先はブラウザのダウンロード一覧で確認できます。'
   }
   if(course===original&&snapshot===JSON.stringify(documentForPhone())){
    if(!segment){course.title=title;text('name',title);dirty=false}
    text('saveStatus',status)
   }
  }catch{ text('error','保存できませんでした。別の保存先を選んでください。') }
  finally{el('save').disabled=editing!==null}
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
   row.className='leg'
   row.append(btn,buttons(i,pins.length),legStreet(p))
   el('list').append(row)
  })
 }
 function refresh(){
  text('saveStatus','')
  candidate=false;task?.abort();task=null;route=null
  const {via,goal,conditions}=course.plan
  el('mode').value=mode()
  for(const opt of el('mode').children)if(opt.value==='curvy')opt.disabled=el('vehicle').value==='car'
  for(const k of flags){el(k).checked=conditions[k];el(k).disabled=mode()==='short'}
  const select=el('part'),a=allStops()
  const prev=partNumber()
  select.replaceChildren()
  el('parts').hidden=a.length<=10
  const whole=document.createElement('option')
  whole.value='-1';whole.textContent='全体（再編集用）';select.append(whole)
  for(let i=0;i<a.length;i+=10){
   const opt=document.createElement('option')
   opt.value=String(i/10);opt.textContent='区間 '+(i/10+1)+'　'+(i+1)+'〜'+Math.min(a.length,i+10)+'　'+label(a[Math.min(a.length,i+10)-1])+' まで'
   select.append(opt)
  }
  select.value=String(a.length<=10||prev>=Math.ceil(a.length/10)?-1:prev)
  pinPlan();updateSteps()
  el('route').disabled=pins.length<2
  const opts=mode()==='short'?[]:['tolls','living','ferries'].flatMap((k,i)=>conditions[k]?[['有料道路回避','生活道路回避','フェリー回避'][i]]:[])
  text('meta',['全 '+a.length+' 地点',NavCore.modes[mode()][0],...opts].join('　／　'))
  text('summary','')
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
   text('summary','1 → '+pins.length+'　'+route.km.toFixed(1)+' km　約'+Math.ceil(route.seconds/60)+'分'+(route.hasFerry?'（フェリーあり）':''))
   lines();view.setPlan(route.points,pins);fit()
  }catch{if(controller===task){route=null;view.setPlan([],pins);lines();text('summary','道路ルートを取得できません。地点のみ表示しています。')}}
  finally{if(controller===task){task=null;el('route').disabled=false}}
 }
 el('vehicle').onchange=()=>{if(mode()!==course.plan.mode){course.plan.mode=mode();dirty=true}refresh()}
 el('fit').onclick=()=>{
  if(!pins.length)return
  fit()
  if(editing!==null){clearPreview();candidate=false;formPoint(null)}
  updateAvailability()
 }
 el('plus').onclick=()=>view.setZoom(view.zoom+1)
 el('minus').onclick=()=>view.setZoom(view.zoom-1)
 async function load(file){
  if(!file)return
  const id=++serial
  let data
  try{data=await readBikeCourse(file,true)}catch{if(id===serial)text('error','読み込めません。BikeLoggerで保存したコースを選んでください。');return}
  if(id!==serial||!confirmReplace())return
  if(data.plan.mode==='curvy')el('vehicle').value='bike'
  finishEdit();dirty=false
  el('part').value='-1';course=data
  if(data.previewStart)course.plan.via.unshift(data.previewStart)
  text('error','');text('name',data.title)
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
