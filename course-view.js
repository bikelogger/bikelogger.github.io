'use strict';
(()=>{
 const el=id=>document.getElementById(id),text=(id,value)=>{el(id).textContent=value}
 let course,origin,pins=[],route,task,serial=0
 const view=new BikeMap.View({canvas:el('map'),status:el('tiles'),credits:el('credit'),active:()=>!el('sheet').hidden,headingUp:false,
  canLongPress:()=>editing===null,onLongPress:p=>{if(NavCore.valid(p)){origin={lat:p.lat,lon:p.lon,name:'出発地',address:''};refresh()}}})
 const coords=p=>p.lat.toFixed(5)+', '+p.lon.toFixed(5)
 const label=p=>['地点','地図で指定した地点','地図で選択した地点'].includes(p.name)?p.address||coords(p):p.name
 const fit=()=>view.fit(pins.concat(route?.points||[]))
 const mode=()=>NavCore.modeForVehicle(course.plan.mode,el('vehicle').value)
 let editing=null,lookup=null,dirty=false,lastSearch=-Infinity,down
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
  if(!a.length||a.length>10||!a.every(NavCore.valid))return
  const auto=!course.title||(course.plan.goal&&course.title===label(course.plan.goal))
  course.plan.goal=a.at(-1);course.plan.via=a.slice(0,-1)
  if(auto){course.title=label(course.plan.goal).slice(0,80);text('name',course.title)}
  dirty=true;finishEdit();refresh()
 }
 function formPoint(p){
  el('pointName').value=p?.name||'';el('address').value=p?.address||''
  el('lat').value=p?.lat??'';el('lon').value=p?.lon??''
 }
 function selectPosition(p,marker='＋'){
  if(editing===null||!NavCore.valid(p))return
  el('lat').value=p.lat.toFixed(7);el('lon').value=p.lon.toFixed(7)
  view.setPlan([],[...pins,{...p,label:marker,color:'#bd5008'}])
 }
 function edit(index){
  editing=index
  const p=allStops()[index]
  el('editor').hidden=false;el('overview').hidden=true
  for(const id of ['save','print','csv','zip','navigate'])el(id).disabled=true
  document.body.classList.add('editing')
  text('editTitle',p?'地点を編集':index==='via'?'経由地を追加':'ゴールを指定')
  shownQuery='';text('searchStatus','');clearPreview()
  el('query').value='';el('matches').replaceChildren();formPoint(p)
  if(p)view.fit([p])
 }
 function finishEdit(){
  lookup?.abort();lookup=null;editing=null;clearPreview()
  el('editor').hidden=true;el('overview').hidden=false
  for(const id of ['save','print','csv','zip','navigate'])el(id).disabled=false
  document.body.classList.remove('editing')
 }
 el('pointForm').onsubmit=e=>{
  e.preventDefault()
  if(editing===null||el('lat').value===''||el('lon').value==='')return
  const p={lat:Number(el('lat').value),lon:Number(el('lon').value),name:el('pointName').value.trim()||'地点',address:el('address').value.trim()}
  const a=allStops()
  if(editing==='via')a.splice(a.length-1,0,p)
  else if(editing==='goal')a.push(p)
  else a[editing]=p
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
  chosen={button,p}
  button.setAttribute('aria-pressed','true')
  formPoint(p)
  selectPosition(p,String(num))
  view.fit([p])
  text('placeNumber',num)
  text('placeName',p.name)
  text('placeAddress',p.address||coords(p))
  const position=encodeURIComponent(p.lat+','+p.lon)
  el('placeMaps').href='https://www.google.com/maps/search/?api=1&query='+position
  el('placeStreet').href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+position
  el('placeCard').hidden=false
 }
 el('placeClose').onclick=()=>{el('placeCard').hidden=true}
 el('placeApply').onclick=()=>el('pointForm').requestSubmit()
 for(const key of ['lat','lon','pointName','address'])el(key).oninput=()=>{
  if(chosen)clearPreview()
  if(el('lat').value && el('lon').value){
   const p={lat:Number(el('lat').value),lon:Number(el('lon').value)}
   if(NavCore.valid(p))view.setPlan([],pins.concat({...p,label:'＋',color:'#bd5008'}))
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
   if(chosen){clearPreview();formPoint(allStops()[editing])}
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
 el('map').addEventListener('pointerdown',e=>{down=e.button===0&&e.isPrimary!==false?e:null})
 el('map').addEventListener('pointerup',e=>{
  if(editing!==null&&down&&down.pointerId===e.pointerId&&Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)<5){
   if(chosen){clearPreview();el('pointName').value=''}
   selectPosition(view.pointAt(e.clientX,e.clientY));el('address').value=''
  }
  down=null
 })
 window.addEventListener('beforeunload',e=>{if(dirty||editing!==null){e.preventDefault();e.returnValue=true}})
 el('add').onclick=()=>edit('via')
 el('append').onclick=()=>edit('goal')
 el('cancel').onclick=()=>{
  finishEdit()
  if(course.plan.goal)refresh()
  else {el('sheet').hidden=true;el('empty').hidden=false;dirty=false}
 }
 el('create').onclick=()=>{
  ++serial;dirty=false;course={title:'',plan:{via:[],goal:null,mode:'normal',conditions:{tolls:false,ferries:false,living:false}}}
  task?.abort();task=null;route=null;origin=null;pins=[]
  el('empty').hidden=true;el('sheet').hidden=false;text('name','新しいコース');text('meta','最初にゴールを選んでください。経由地は後から追加できます。');text('error','')
  view.setPlan([],[]);view.center={lat:36,lon:138};view.setZoom(5);view.schedule();edit('goal')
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
   const data=new TextEncoder().encode(JSON.stringify(documentForPhone()))
   const encoded=btoa(Array.from(data,b=>String.fromCharCode(b)).join(''))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
   dirty=false
   text('error','Android版が開かない場合は、CSVまたはZIPで保存し、アプリの「ルート編集」から読み込んでください。')
   location.href=intentUrl('/'+encoded)
  }
 }
 function documentForPhone(){
  const point=({name,address,lat,lon})=>({name:name.slice(0,100),address:address.slice(0,200),lat,lon})
  const p=course.plan
  return {format:'BikeLogger.Course',version:1,title:course.title.slice(0,80),plan:{goal:point(p.goal),via:p.via.map(point),mode:mode(),conditions:Object.fromEntries(flags.map(k=>[k,p.conditions[k]]))}}
 }
 el('save').onclick=()=>{
  if(editing!==null||!course.plan.goal)return
  const out=documentForPhone()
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
  task?.abort();task=null;route=null
  const {via,goal,conditions}=course.plan
  el('mode').value=mode()
  for(const opt of el('mode').children)if(opt.value==='curvy')opt.disabled=el('vehicle').value==='car'
  for(const k of flags){el(k).checked=conditions[k];el(k).disabled=mode()==='short'}
  el('add').disabled=el('append').disabled=via.length>=9
  pins=via.map((p,i)=>({...p,label:String(i+1),color:'#1864a4'}))
  pins.push({...goal,label:'G',color:'#bd2544'})
  if(origin)pins.unshift({...origin,label:'S',color:'#067564'})
  el('clear').hidden=!origin;el('route').disabled=pins.length<2
  const opts=mode()==='short'?[]:['tolls','living','ferries'].flatMap((k,i)=>conditions[k]?[['有料道路回避','生活道路回避','フェリー回避'][i]]:[])
  text('meta',['経由地 '+via.length+' か所',NavCore.modes[mode()][0],...opts].join('　／　'))
  text('summary',origin?'出発地からゴールまで':via.length?'第1経由地からゴールまで':'ゴールのみ。出発地を指定すると計算できます。')
  lines();view.setPlan([],pins);fit()
 }
 el('route').onclick=async()=>{
  if(task||pins.length<2)return
  const controller=task=new AbortController()
  el('route').disabled=true;text('summary','計算中…')
  try{
   const result=await NavCore.calculate(pins,mode(),course.plan.conditions,null,controller.signal,el('vehicle').value)
   if(controller!==task)return
   route=result
   text('summary',(origin?'S':'1')+' → G　'+route.km.toFixed(1)+' km　約'+Math.ceil(route.seconds/60)+'分'+(route.hasFerry?'（フェリーあり）':''))
   lines();view.setPlan(route.points,pins);fit()
  }catch{if(controller===task){route=null;view.setPlan([],pins);lines();text('summary','道路ルートを取得できません。地点のみ表示しています。')}}
  finally{if(controller===task){task=null;el('route').disabled=false}}
 }
 el('vehicle').onchange=()=>{if(mode()!==course.plan.mode){course.plan.mode=mode();dirty=true}refresh()}
 el('clear').onclick=()=>{origin=null;refresh()}
 el('fit').onclick=fit
 el('plus').onclick=()=>view.setZoom(view.zoom+1)
 el('minus').onclick=()=>view.setZoom(view.zoom-1)
 el('print').onclick=()=>window.print()
 function courseCsv(){
  const quote=value=>'"'+String(value).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"'
  const {title,plan}=documentForPhone()
  const extra=[title,plan.mode,...flags.map(k=>plan.conditions[k])]
  const rows=[['順番','地点名','住所','緯度','経度','コース名','検索条件','有料道路回避','フェリー回避','生活道路回避'],
   ...pins.map(p=>[p.label,label(p),p.address||'',p.lat,p.lon,...extra])]
  return '\ufeff'+rows.map(row=>row.map(v=>typeof v==='number'?v:quote(v)).join(',')).join('\r\n')
 }
 async function downloadCourse(zip){
  if(editing!==null||!course?.plan.goal)return
  const name=course.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)
  const csv=courseCsv()
  try{
   const blob=zip?(await RideZip.packArchive({'course.csv':csv})).blob
    :new Blob([csv],{type:'text/csv;charset=utf-8'})
   const a=document.createElement('a'),url=URL.createObjectURL(blob)
   a.download=name+(zip?'.zip':'.csv');a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch{text('error','保存できませんでした。別の形式をお試しください。')}
 }
 el('csv').onclick=()=>downloadCourse(false)
 el('zip').onclick=()=>downloadCourse(true)
 async function load(file){
  if(!file)return
  const id=++serial
  let data
  try{data=await readBikeCourse(file)}catch{if(id===serial)text('error','読み込めません。BikeLoggerで書き出したコースのJSONファイルを選んでください。');return}
  if(id!==serial||!confirmReplace())return
  if(data.plan.mode==='curvy')el('vehicle').value='bike'
  finishEdit();dirty=false
  course=data;origin=null;text('error','');text('name',data.title)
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
