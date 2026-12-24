'use strict';
// Separate navigation controller; never owns the IMU, ride recorder or GPS watch.
const NavUI=(()=>{
 const $n=id=>document.getElementById(id),say=(id,t)=>{$n(id).textContent=t||''},show=(id,on)=>{$n(id).hidden=!on}
 const storage='blnav:',read=(key,d)=>{try{return JSON.parse(localStorage.getItem(storage+key))??d}catch{return d}},write=(key,value)=>{try{localStorage.setItem(storage+key,JSON.stringify(value));return true}catch{return false}}
 const point=p=>NavCore.valid(p)?{name:String(p.name||'地点').slice(0,100),address:String(p.address||'').slice(0,200),lat:p.lat,lon:p.lon}:null
 const stops=a=>Array.isArray(a)?a.map(point).filter(Boolean).slice(0,9):[]
 const conditions=x=>({tolls:!!x?.tolls,ferries:!!x?.ferries,living:!!x?.living})
 const mode=x=>Object.hasOwn(NavCore.modes,x)?x:'normal'
 const clean=x=>({goal:point(x?.goal),via:stops(x?.via),mode:mode(x?.mode),conditions:conditions(x?.conditions)})
 let plan=clean(read('active',{})),draft=clean({}),selected=null,results=[],lastFix=null,lastCourse=null,preview=null,activePreview=null,previewAbort=null,searchAbort=null,previewSerial=0,searchSerial=0,previewAwaitFix=false
 let active=false,arrived=false,tracker=null,ridePlan=null,rideAbort=null,rideSerial=0,pending=false,lastRequest=-Infinity,headCorrect=false,displayTurn=null,reroutes=[],pauseUntil=0,requestStamp=-Infinity,searchStamp=-Infinity,staleShown=false,previousVehicle=null
 const searchDialog=$n('navSearchDialog'),editor=$n('routeEditor'),listDialog=$n('routeListDialog')
 const canEdit=()=>!phase
 const fresh=()=>lastFix&&performance.now()/1000-lastFix.t<=15&&performance.now()/1000-lastFix.t>=0&&lastFix.acc<=50
 const parked=()=>fresh()&&performance.now()/1000-lastFix.t<=6&&Number.isFinite(lastFix.speed)&&lastFix.speed<3
 const speak=(s,valid=()=>active,urgent=false)=>{if(typeof Voice!=='undefined')Voice.navigation(s,valid,urgent)}
 const pins=(p,route=null,origin=null,progressVia=0)=>[
  ...(origin&&NavCore.valid(origin)?[{...origin,label:'S',color:'#2368d1'}]:[]),
  ...p.via.map((x,i)=>({...x,label:String(i+progressVia+1),color:'#6850a4'})),
  ...(p.goal?[{...p.goal,label:'G',color:'#d33739'}]:[])
 ]
 const navView=new BikeMap.View({canvas:$n('navCanvas'),credits:$n('navCredits'),status:$n('navMapStatus'),
  active:()=>searchDialog.open&&!document.hidden,headingUp:false,source:RideMap.live.source,zoom:15,
  onLongPress:selectMapPoint,canLongPress:()=>canEdit()&&searchDialog.open})
 function previewMap(p,route=null,fit=true){
  const origin=fresh()?lastFix:null,all=pins(p,route,origin),shape=route?.points||[]
  navView.setPlan(shape,all);if(origin)navView.setPoint(origin,lastCourse)
  if(fit&&(shape.length||all.length))navView.fit(shape.length?shape.concat(all):all)
 }
 function livePlan(p,route=null,progress=0,progressVia=0,fit=false){
  const marker=pins(p,route,null,progressVia),points=route?.points||[],step=Math.max(1,Math.ceil(points.length/4999))
  if(route&&!route.displayPoints)route.displayPoints=points.filter((_,i)=>i%step===0||i===points.length-1)
  RideMap.live.setPlan(route?.displayPoints||[],marker,Math.floor(progress/step))
  if(fit&&points.length&&RideMap.live.point)RideMap.live.fit(points.concat(marker))
 }
 // Android's two-page instrument preference is independent of recording.
 let roadbookData=null,baseRoadbook=null,curveData=null,roadbookPreferences={bike:read('roadbookPrimary',false)===true,car:read('roadbookPrimaryCar',true)===true},roadbookPrimary=false,roadbookVisible=false
 const junction=new JunctionMap.View({canvas:$n('junctionCanvas'),credits:$n('junctionCredits'),status:$n('junctionStatus'),
  active:()=>roadbookVisible&&!document.hidden&&!$n('viewer').open})
 const sourceIds={osm:'junctionOSM',gsi_std:'junctionGSI',gsi_photo:'junctionPhoto'}
 function setJunctionSource(value){
  if(!Object.hasOwn(sourceIds,value))value='osm'
  for(const [key,id] of Object.entries(sourceIds))$n(id).checked=key===value
  write('junctionSource',value);junction.setSource(value)
 }
 function setRoadbookPage(preferred,mode=vehicle){
  roadbookPreferences[mode]=!!preferred;write(mode==='car'?'roadbookPrimaryCar':'roadbookPrimary',!!preferred)
  updatePageControls();syncRoadbook()
 }
 function updatePageControls(){
  for(const [id,on] of [['navBikeGauge',!roadbookPreferences.bike],['navBikeJunction',roadbookPreferences.bike],['navCarGauge',!roadbookPreferences.car],['navCarJunction',roadbookPreferences.car]]){
   $n(id).classList.toggle('selected',on);$n(id).setAttribute('aria-pressed',String(on))
  }
 }
 function toggleRoadbookPage(){
  if(!roadbookVisible||(!active&&!arrived&&!roadbookData?.traffic)||$n('app').classList.contains('map-expanded'))return false
  setRoadbookPage(!roadbookPreferences[vehicle]);return true
 }
 function syncRoadbook(){
  $n('app').classList.toggle('guiding',active)
  if(RideMap.live.guidance!==active){RideMap.live.guidance=active;RideMap.live.schedule()}
  show('mapOverview',active&&!!tracker?.route?.points?.length)
  const enabled=(active||roadbookData?.traffic||(arrived&&roadbookData?.event==='arrived'))&&!eco&&JunctionMap.hasCard(roadbookData)&&!$n('viewer').open
  const primary=!!(enabled&&roadbookPreferences[vehicle]&&!$n('app').classList.contains('map-expanded'))
  if(primary!==roadbookPrimary){
   roadbookPrimary=primary;(primary?$n('gauge'):$n('junctionHost')).append($n('junctionCard'))
  }
  $n('app').classList.toggle('roadbook-primary',primary)
  $n('app').classList.toggle('roadbook-open',!!enabled)
  const changed=roadbookVisible!==!!enabled;roadbookVisible=!!enabled
  if(changed&&roadbookVisible&&RideMap.live.follow)RideMap.live.recenter()
  const curveVisible=active&&!eco&&!$n('viewer').open&&CurveUI.settings().display&&curveData?.visible&&curveData.shape?.length>=2
  $n('mapSurface').classList.toggle('with-curve',!!curveVisible)
  CurveUI.liveFrame(curveVisible?curveData:null)
  show('junctionHost',roadbookVisible);show('junctionCard',roadbookVisible);show('compactBike',primary&&vehicle==='bike');show('compactCar',primary&&vehicle==='car')
  show('bikeInstrument',vehicle==='bike'&&!primary);show('carInstrument',vehicle==='car'&&!primary)
  $n('mapSurface').classList.toggle('with-junction',roadbookVisible)
  $n('junctionSwap').setAttribute('aria-label',primary?(vehicle==='car'?'車両表示に戻す':'バンク角表示に戻す'):'交差点案内図をメイン表示')
  show('navInstruction',!roadbookVisible&&!$n('navSummary').classList.contains('progressBox'))
  const navSpeed=active&&!eco&&vehicle==='bike'&&(primary||$n('app').classList.contains('map-expanded'))
  show('navSpeed',navSpeed)
  if(navSpeed)say('navSpeed',(Number.isFinite(speed)?Math.round(speed):'—')+' km/h')
  if(primary&&vehicle==='car')say('compactCarSpeed',Number.isFinite(speed)?Math.round(speed)+' km/h':'— km/h')
  if(primary&&vehicle==='bike'){
   const angle=Number.isFinite(bank)?bank:0
   const box=driveRect($n('compactBike'))
   BikeScenery.draw('compact',box.width,box.height,box.width/2,box.height*.76,angle)
   $n('compactGround').style.transform='rotate('+angle+'deg)'
   say('compactBank',Number.isFinite(bank)?Math.abs(angle).toFixed(1)+'°':'—')
   say('compactSpeed',Number.isFinite(speed)?Math.round(speed)+' km/h':'—')
   $n('compactZero').disabled=$n('zero').disabled
  }
  if(roadbookVisible){junction.setVehicle(vehicle);junction.lean(vehicle==='car'?r?.carSample?.right:bank);if(changed||primary!==syncRoadbook.previousPrimary)junction.schedule()}
  syncRoadbook.previousPrimary=primary
 }
 function summary(text,sub='',data=null){
  $n('navSummary').classList.toggle('progressBox',active&&Number.isFinite(data?.remaining))
  show('navSummary',!!text);say('navInstruction',text);say('navRemaining',sub)
  baseRoadbook=data
  const decorated=data?.event==='arrived'?data:TrafficUI.decorate(data,active)
  roadbookData=JunctionMap.hasCard(decorated)?decorated:null
  curveData=data?.curve??null;RideMap.live.setBrakePoint(CurveUI.settings().brake?curveData?.brakePoint:null)
  if(roadbookData){
   say('junctionDistance',roadbookData.event==='arrived'?'到着':JunctionMap.distanceLabel(roadbookData.turnMeters))
   say('junctionAngle',roadbookData.finalApproach?'':Number.isFinite(roadbookData.turnAngle)?Math.abs(roadbookData.turnAngle)+'°':roadbookData.turnDirection||'—')
  }
  syncRoadbook();junction.set(roadbookData)
 }
 const routeSummary=r=>r.km.toFixed(1)+' km / 約'+Math.round(r.seconds/60)+'分'+(r.hasFerry?' / ⛴ フェリーあり（要乗船確認）':'')
 function saveActive(){write('active',plan)}
 let draftTitle='',draftKey=''
 function buildButton(title,subtitle,action,selected=false){
  const b=document.createElement('button');b.type='button';b.className='navCandidate'+(selected?' selected':'')
  const t=document.createElement('strong');t.textContent=title;b.append(t)
  if(subtitle){const sub=document.createElement('small');sub.textContent=subtitle;b.append(sub)}
  b.onclick=action;return b
 }
 function invalidatePreview(){previewSerial++;previewAbort?.abort();previewAbort=null;preview=null;previewAwaitFix=false}
 function invalidateSearch(){searchSerial++;searchAbort?.abort();searchAbort=null}
 function preferences(){draft.mode=NavCore.modeForVehicle($n('navMode').value,vehicle);draft.conditions={tolls:$n('navTolls').checked,ferries:$n('navFerries').checked,living:$n('navLiving').checked}}
 function selectPreferences(){ draft.mode=NavCore.modeForVehicle(draft.mode,vehicle);$n('navCurvy').disabled=vehicle==='car';$n('navMode').value=draft.mode;$n('navTolls').checked=draft.conditions.tolls;$n('navFerries').checked=draft.conditions.ferries;$n('navLiving').checked=draft.conditions.living;for(const id of ['navTolls','navFerries','navLiving'])$n(id).disabled=draft.mode==='short'}
 function updateVia(){say('navViaCount','経由地 '+draft.via.length);$n('navAddVia').disabled=draft.via.length>=9}
 function resultList(){
  const container=$n('navResults');container.replaceChildren()
  results.forEach(x=>container.append(buildButton(x.name,x.address,()=>select(x),selected===x)))
 }
 function openSearch(keep=false,query='',fromPlan=null,title=''){
  if(!canEdit())return
  if(editor.open)editor.close()
  invalidatePreview();invalidateSearch();results=[];selected=null
  draft=clean(fromPlan||{...plan,goal:null,via:keep?plan.via:[]})
  draftTitle=title;draftKey=draft.goal?courseKey(draft):''
  if(!searchDialog.open)searchDialog.showModal()
  selectPreferences();updateVia();resultList();show('navSelected',false)
  $n('navQuery').value=query;navView.setSource(RideMap.live.source);navView.reset();navView.setPlan()
  if(fresh()){navView.setPoint(lastFix,lastCourse,true);navView.setZoom(15)}
  else {navView.center={lat:36,lon:138};navView.setZoom(5);navView.schedule()}
  previewMap(draft,null,false);say('navSearchStatus','地名・施設名を検索するか、赤い十字または地図の長押しで指定してください。')
  RideMap.resumeIdle(true)
  if(draft.goal){selected=draft.goal;displaySelection();previewRoute()}else if(query.trim())runSearch()
 }
 function closeSearch(){navView.cancelLongPress();invalidatePreview();invalidateSearch();searchDialog.close();RideMap.live.schedule()}
 function displaySelection(){
  show('navSelected',!!selected);if(!selected)return
  const label=draftTitle&&courseKey(clean({...draft,goal:selected}))===draftKey?draftTitle+' · G ':''
  say('navPlace',label?label+goalLabel(selected):selected.name==='地図で指定した地点'?local(selected.name):selected.name);say('navAddress',selected.address);say('navSearchStatus','');updateVia();resultList()
  previewMap({...draft,goal:selected});say('navRouteStatus','道路ルートを準備中…')
 }
 function selectMapPoint(p){
  if(!canEdit()||!searchDialog.open||!BikeMap.valid(p))return
  invalidateSearch()
  select({...p,name:'地図で指定した地点',address:p.lat.toFixed(5)+', '+p.lon.toFixed(5)})
 }
 function selectFromMainMap(p){
  if(!canEdit()||!BikeMap.valid(p))return
  openSearch(true)
  selectMapPoint(p)
 }
 function select(x){if(!canEdit())return;invalidatePreview();selected=x;displaySelection();previewRoute()}
 async function runSearch(){
  if(!canEdit()||!searchDialog.open)return
  const query=$n('navQuery').value.trim();if(!query){say('navSearchStatus','検索語を入力してください。');return}
  if(performance.now()-searchStamp<1200){say('navSearchStatus','少し待ってから検索してください。');return}
  searchStamp=performance.now();invalidatePreview();invalidateSearch();const serial=searchSerial,controller=searchAbort=new AbortController()
  selected=null;show('navSelected',false);results=[];resultList();say('navSearchStatus','検索中…')
  try{const found=await NavCore.search(query,fresh()?lastFix:null,controller.signal);if(serial!==searchSerial||!searchDialog.open)return
   results=found;resultList();say('navSearchStatus',found.length?'候補を選んでください。':'候補がありません。検索語を変えるか地図で指定してください。')
   navView.setPlan([],results.map((p,i)=>({...p,label:String(i+1)})));if(results.length)navView.fit(results)
  }catch(e){if(serial===searchSerial)say('navSearchStatus',e.message)}
 }
 async function routeRequest(points,options,heading,signal){
  const delay=Math.max(0,1200-(performance.now()-requestStamp));if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
  if(signal.aborted)throw Error('中止')
  requestStamp=performance.now();return NavCore.calculate(points,options.mode,options.conditions,heading,signal,options.vehicle??vehicle)
 }
 async function previewRoute(){
  if(!selected||!searchDialog.open||!canEdit())return
  invalidatePreview();preferences();const serial=previewSerial,goal=selected,current={...clean({...draft,goal}),vehicle}
  if(!fresh()){previewAwaitFix=true;say('navRouteStatus','GPS受信待ち。STARTで先に記録できます。');return}
  const origin={...lastFix},controller=previewAbort=new AbortController()
  say('navRouteStatus','道路ルートを計算中…')
  try{const route=await routeRequest([origin,...current.via,goal],current,null,controller.signal)
   if(serial!==previewSerial||!searchDialog.open||selected!==goal)return
   preview={route,origin,plan:current,vehicle:current.vehicle};previewMap(current,route);say('navRouteStatus','道路 '+routeSummary(route))
  }catch(e){if(serial===previewSerial&&searchDialog.open)say('navRouteStatus',e.message+'。STARTで記録を先に開始できます。')}
 }
 function commit(start){
  if(!selected||!canEdit())return
  preferences();plan=clean({...draft,goal:selected});saveActive();remember(plan,courseKey(plan)===draftKey?draftTitle:'');activePreview=preview
  if(activePreview)livePlan(plan,activePreview.route,0,0,!start);else livePlan(plan)
  summary(plan.goal.name,activePreview?routeSummary(activePreview.route):'GPS・経路取得待ち')
  closeSearch()
  $n('mainDestination').value=''
  if(start)startLogging()
 }
 function updateEditor(){
  const container=$n('routeDetails');container.replaceChildren()
  for(const [i,p] of plan.via.entries()){const row=document.createElement('div');row.textContent=(i+1)+'　'+p.name;container.append(row)}
  if(plan.goal){const row=document.createElement('strong');row.textContent='G　'+plan.goal.name;container.append(row)}
  else if(!plan.via.length)container.textContent='目的地が設定されていません。'
  $n('routeOrder').disabled=!plan.goal&&plan.via.length<2;$n('routeSave').disabled=!plan.goal;$n('routeClear').disabled=!plan.goal&&!plan.via.length
 }
 function clearPlan(){
  plan=clean({mode:plan.mode,conditions:plan.conditions});saveActive();activePreview=null;RideMap.live.setPlan();summary('')
 }
 function openEditor(){if(!canEdit())return;updateEditor();editor.showModal()}
 const same=(a,b)=>BikeMap.distance(a,b)<1
 const local=text=>typeof BikeLanguage==='undefined'?text:BikeLanguage.resolve(text).text
 function savePoint(p){if(!p)return;const old=read('points',[]),a=Array.isArray(old)?old.filter(x=>point(x)):[];if(a.length>=30&&!a.some(x=>same(x,p))){alert('メモリ地点は最大30件です');return}if(write('points',[p,...a.filter(x=>!same(x,p))].slice(0,30)))alert(local('メモリ地点に登録しました'));else alert(local('保存できませんでした'))}
 let order=null
 function openOrder(isDraft=false){
  const target=isDraft?{...draft,goal:selected}:plan,all=[...target.via,...(target.goal?[target.goal]:[])]
  if(!all.length)return
  show('courseImport',false);order={target,all,picked:[],isDraft};say('routeListTitle','通る順番を決める');show('routeListActions',true);drawOrder();listDialog.showModal()
 }
 function drawOrder(){
  const {picked,all,target}=order,container=$n('routeListItems');container.replaceChildren()
  say('routeListHint','地点を順にタップ。'+(target.goal?'最後に選んだ地点がG。':'')+'選ばなかった地点は除外。 '+picked.length+' / '+all.length)
  all.forEach((p,i)=>{const n=picked.indexOf(i),label=n<0?'○':target.goal&&n===picked.length-1?'G':String(n+1);container.append(buildButton(label+'　'+p.name,p.address,()=>{const k=picked.indexOf(i);if(k>=0)picked.splice(k,1);else picked.push(i);drawOrder()},n>=0))})
  $n('routeListConfirm').disabled=!picked.length
 }
 function confirmOrder(){
  if(!order?.picked.length)return
  const a=order.picked.map(i=>order.all[i]),target=clean({...order.target,goal:order.target.goal?a.pop():null,via:a})
  listDialog.close()
  if(order.isDraft){draft=target;selected=draft.goal;invalidatePreview();updateVia();displaySelection();if(selected)previewRoute();else previewMap(draft)}
  else{plan=target;saveActive();activePreview=null;livePlan(plan);summary(plan.goal?.name||'',plan.goal?'ルート再計算が必要です':'');updateEditor();if(plan.goal)openSearch(true,'',plan)}
 }
 const courseDialog=$n('courseMenu'),fileInput=$n('courseFile')
 const titleOf=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,80):''
 const goalLabel=p=>['地点','地図で指定した地点','地図で選択した地点'].includes(p.name)
  ?(p.address||p.lat.toFixed(5)+', '+p.lon.toFixed(5)):p.name
 const courseKey=p=>JSON.stringify([[...p.via,p.goal].map(x=>[x.lat,x.lon]),p.mode,p.conditions])
 const recentPlan=x=>clean(x?.plan||{...plan,goal:x,via:[]})
 function remember(p,title=''){
  if(!p.goal)return
  const old=read('recent',[]),rest=[],key=courseKey(p)
  for(const x of Array.isArray(old)?old:[]){
   const prev=recentPlan(x)
   if(!prev.goal)continue
   if(courseKey(prev)===key)title=titleOf(x.title)||title
   else rest.push(x)
  }
  if(!write('recent',[{...p.goal,plan:clean(p),title:titleOf(title),at:Date.now()},...rest].slice(0,10)))alert(local('保存できませんでした'))
 }
 let currentCourse=null
 function courseEntry(c,kind,items,index,p){
  const item=items[index],title=titleOf(['地図で指定した地点','地図で選択した地点','地点'].includes(item.title)?'':item.title)||goalLabel(p.goal)
  const date=item.at?new Date(item.at).toLocaleString():null
  const stops=p.via.map(goalLabel)
  const desc=[date,p.goal.address!==title?p.goal.address:'',local('経由地 '+stops.length),local(NavCore.modes[p.mode][0])].filter(Boolean)
  const caption=kind==='recent'?'↻ ':kind==='points'?'★ ':'★ ↝ '
  const row=document.createElement('div');row.className='courseRow'
  const button=buildButton(caption+title,desc.join(' · '),()=>{})
  if(stops.length||title!==goalLabel(p.goal)){
   const route=document.createElement('small');route.textContent=[...stops,'G '+goalLabel(p.goal)].join(' → ');button.append(route)
  }
  let timer,held=false,x,y
  const cancel=()=>{clearTimeout(timer);timer=null}
  const menu=()=>{
   cancel();held=true
   if(courseDialog.open)return
   currentCourse={kind,items,index,p,title}
   say('courseTitle',title);courseDialog.showModal()
  }
  button.onpointerdown=e=>{
   if(e.isPrimary===false||e.button!==0)return
   cancel();held=false;x=e.clientX;y=e.clientY;timer=setTimeout(menu,550)
  }
  button.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)cancel()}
  button.onpointerup=button.onpointercancel=button.onpointerleave=cancel
  button.oncontextmenu=e=>{e.preventDefault();if(!courseDialog.open)menu()}
  button.onclick=e=>{
   cancel()
   if(courseDialog.open||held&&e?.detail){held=false;return}
   listDialog.close();openSearch(true,'',p,titleOf(item.title))
  }
  const more=document.createElement('button');more.className='outlineButton';more.textContent='⋯'
  more.setAttribute('aria-label','⋯ '+title);more.onclick=menu
  row.append(button,more);c.append(row)
 }
 function openHistory(){
  order=null
  say('routeListTitle','履歴・保存ルート');say('routeListHint','長押しで名前変更・書き出し');show('routeListActions',false);show('courseImport',true)
  const c=$n('routeListItems');c.replaceChildren()
  for(const kind of ['recent','saved','points']){
   const items=read(kind,[])
   if(!Array.isArray(items))continue
   items.forEach((x,i)=>{
    const p=kind==='recent'?recentPlan(x):kind==='points'?clean({...plan,goal:x,via:[]}):clean(x?.plan)
    if(p.goal)courseEntry(c,kind,items,i,p)
   })
  }
  if(!c.children.length)c.textContent=local('保存した地点・ルートはありません。')
  if(!listDialog.open)listDialog.showModal()
 }
 $n('courseClose').onclick=()=>courseDialog.close()
 $n('courseRename').onclick=()=>{
  const {kind,items,index,title}=currentCourse
  const next=titleOf(prompt(local('ルート名'),title));if(!next)return
  const updated=items.slice();updated[index]={...items[index],title:next}
  if(JSON.stringify(read(kind,[]))!==JSON.stringify(items)||!write(kind,updated)){alert(local('保存できませんでした'));return}
  courseDialog.close();openHistory()
 }
 $n('courseExport').onclick=()=>{
  const {title,p}=currentCourse
  const course={format:'BikeLogger.Course',version:1,title,plan:clean(p)}
  const url=URL.createObjectURL(new Blob([JSON.stringify(course,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=title.replace(/[\\/:*?"<>|]/g,'_')+'.bikelogger.json'
  try{a.click();courseDialog.close()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
 }
 $n('courseImport').onclick=()=>fileInput.click()
 fileInput.onchange=async()=>{
  const file=fileInput.files?.[0];fileInput.value=''
  if(!file||!canEdit())return
  let course
  try{
   if(file.size>65536)throw Error()
   course=JSON.parse(await file.text())
   const p=course.plan
   if(course.format!=='BikeLogger.Course'||course.version!==1||!titleOf(course.title)||
      !Array.isArray(p.via)||p.via.length>9||![...p.via,p.goal].every(x=>NavCore.valid(x)&&typeof x.name==='string'&&typeof x.address==='string')||
      typeof p.mode!=='string'||!Object.hasOwn(NavCore.modes,p.mode)||!['tolls','living','ferries'].every(k=>typeof p.conditions?.[k]==='boolean'))throw Error()
  }catch{alert(local('コースを読み込めません'));return}
  if(!canEdit()||!listDialog.open||order)return
  listDialog.close();openSearch(true,'',clean(course.plan),titleOf(course.title))
 }
 function saveNamed(){
  if(!plan.goal)return
  const title=String(prompt(local('ルート名'),goalLabel(plan.goal))||'').trim().slice(0,80);if(!title)return
  const old=read('saved',[]),list=Array.isArray(old)?old.filter(x=>x?.title!==title||!x.plan?.goal||courseKey(clean(x.plan))!==courseKey(plan)):[]
  if(list.length>=20){alert(local('保存ルートは最大20件です'));return}
  if(write('saved',[{title,plan:clean(plan),at:Date.now()},...list]))alert(local('ルートを保存しました'));else alert(local('保存できませんでした'))
 }
 // A ride owns its independent copy. STOP clears the active selection but not history.
 const useRoads=read('roads',true)===true
 let goalRoads=null,goalTask=null,sideTask=null,block=null,side=null
 function cancelRoads(){
  goalTask?.abort();sideTask?.abort();goalRoads=goalTask=sideTask=block=side=null
 }
 function loadRoads(p,range,done){
  const task=new AbortController(),limit=setTimeout(()=>task.abort(),10000)
  NavCore.roadsAt(p,range,task.signal).then(ways=>{if(!task.signal.aborted&&active)done(ways)}).catch(()=>{}).finally(()=>clearTimeout(limit))
  return task
 }
 function sideRoads(data){
  const d=data.diagram
  if(!useRoads||!d?.center||data.turnMeters>320)return
  if(data.finalApproach&&goalRoads?.length){d.roads=goalRoads;return}
  if(side?.key!==d.center.lat+','+d.center.lon){
   sideTask?.abort()
   const next=side={key:d.center.lat+','+d.center.lon,ways:[]}
   sideTask=loadRoads(d.center,185,ways=>{next.ways=ways;d.roads=ways})
  }
  d.roads=side.ways
 }
 function start(){
  TrafficUI.reset()
  if(fresh())TrafficUI.prepare(lastFix,{active:false})
  if(!plan.goal)return
  active=true;arrived=false;staleShown=false;ridePlan={...clean(plan),vehicle,mode:NavCore.modeForVehicle(plan.mode,vehicle),reached:0};tracker=null;pending=false;lastRequest=-Infinity;headCorrect=true;reroutes=[];pauseUntil=0;displayTurn=null
  cancelRoads()
  if(useRoads){
   const goal=ridePlan.goal
   goalTask=loadRoads(goal,570,ways=>{goalRoads=ways;block=NavCore.streetBlock(goal,ways)})
  }
  show('navActions',true);summary('予約START済み・GPS測位待ち',plan.goal.name);livePlan(ridePlan)
  RideMap.live.recenter()
  const old=activePreview;activePreview=null
  if(fresh()&&old&&old.vehicle===vehicle&&BikeMap.distance(old.origin,lastFix)<=35){
   tracker=new NavCore.Tracker(old.route,ridePlan.goal,ridePlan.via.length);lastRequest=performance.now();livePlan(ridePlan,old.route);summary('ルート取得完了',routeSummary(old.route));progress(lastFix,lastCourse)
  }else if(fresh())requestRide(lastFix,lastCourse,'initial')
 }
 function stop(){
  cancelRoads();TrafficUI.reset()
  const had=active||arrived||!!plan.goal||plan.via.length>0
  rideSerial++;rideAbort?.abort();rideAbort=null;pending=false;active=false;arrived=false;tracker=null;ridePlan=null;displayTurn=null;show('navActions',false)
  if(had)clearPlan();else summary('','')
 }
 function arrive(text='目的地に到着しました。お疲れ様でした。',snapshot=null){
  cancelRoads();TrafficUI.clearNotice()
  rideSerial++;rideAbort?.abort();pending=false;active=false;arrived=true;displayTurn=null
  // Automatic arrival can precede the entrance. Keep the route and GPS
  // marker until STOP, without restarting voice guidance or rerouting.
  if(snapshot){
   livePlan(ridePlan,tracker.route,snapshot.progress,ridePlan.reached)
  }else{tracker=null;RideMap.live.setPlan()}
  show('navActions',false);summary('案内完了','計測は継続中',snapshot);speak(text,()=>arrived&&!!phase,true)
 }
 const usableHeading=(p,heading)=>Number.isFinite(heading)&&p.speed>=7.2&&p.acc<=25?heading:null
 async function requestRide(p,course,reason){
  if(!active||pending||!ridePlan?.goal||!NavCore.valid(p))return
  const heading=usableHeading(p,course);if(heading!=null)headCorrect=false
  TrafficUI.clearNotice();pending=true;tracker=null;displayTurn=null;const serial=++rideSerial,controller=rideAbort=new AbortController();lastRequest=performance.now()
  livePlan(ridePlan);summary('道路ルートを計算中…','Valhalla')
  if(reason==='offroute')speak('ルートを再検索します',()=>active&&pending)
  try{
   const route=await routeRequest([p,...ridePlan.via,ridePlan.goal],ridePlan,heading,controller.signal)
   if(serial!==rideSerial||!active)return
   pending=false;TrafficUI.prepare(lastFix||p,{active:true,route:route.points,progress:0});tracker=new NavCore.Tracker(route,ridePlan.goal,ridePlan.via.length);livePlan(ridePlan,route,0,ridePlan.reached);summary('ルート取得完了',routeSummary(route))
   if(reason==='offroute')speak('新しいルートで案内します')
   if(fresh())progress(lastFix,lastCourse)
  }catch(e){if(serial!==rideSerial||!active)return;pending=false;tracker=null;summary('経路が見つかりません',e.message+' / 記録継続中')}
 }
 function progress(p,course){
  if(!active||pending)return
  const time=performance.now()
  if(!tracker){if(time-lastRequest>=60000)requestRide(p,course,'initial');return}
  if(headCorrect&&usableHeading(p,course)!=null){headCorrect=false;requestRide(p,course,'heading');return}
  tracker.block=block
  const data=tracker.fix(p,time,CurveUI.settings());if(!data)return
  sideRoads(data)
  const traffic=TrafficUI.update(p,course,{active:true,arrived:false,route:tracker.off?null:tracker.route.points,progress:tracker.index,turnMeters:data.turnMeters},true)
  if(data.event==='arrived'){arrive(undefined,data);return}
  if(data.event==='waypoint'){TrafficUI.clearNotice();ridePlan.via.shift();ridePlan.reached++;displayTurn=null;summary('経由地を通過','次の目的地を計算中');requestRide(p,course,'waypoint');return}
  displayTurn=data.turnIndex??null;curveData=data.curve??null
  TrafficUI.speak(traffic)
  for(const v of data.events){
   if(traffic&&['radius','curveSpeed'].includes(v.kind))continue
   speak(v.text,()=>{
    if(!active||!phase||!fresh()||performance.now()/1000-lastFix.t>6)return false
    if(v.turnIndex!=null&&v.turnIndex!==displayTurn)return false
    if(v.curveId==null)return true
    if(v.curveId!==curveData?.id||!curveData.allowAnnouncement)return false
    const cfg=CurveUI.settings()
    if(v.kind==='brake')return cfg.brake&&!!curveData.brakePoint
    if(curveData.brakePoint)return false
    if(v.kind==='curveSpeed')return cfg.speedVoice&&curveData.distance>0&&curveData.distance<=130&&!TrafficUI.notice
    return cfg.voice
   },v.urgent)
  }
  if(data.event==='offroute'&&time-lastRequest>=20000&&time>=pauseUntil){
   reroutes=reroutes.filter(t=>time-t<180000)
   if(reroutes.length>=3){pauseUntil=time+300000;speak('地図と道路が一致しません。案内を一時停止します')}
   else{reroutes.push(time);requestRide(p,course,'offroute');return}
  }
  if(!tracker.off&&tracker.stable>=5){pauseUntil=0}
  const route=tracker.route,eta=Number.isFinite(data.seconds)?'到着 '+new Date(Date.now()+data.seconds*1000).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',hour12:false}):'到着 --:--'
  summary(tracker.off&&time<pauseUntil?'地図と道路が一致しない可能性があります':data.instruction,'残り '+(data.remaining<1000?Math.max(0,Math.round(data.remaining))+'m':NavCore.distLabel(data.remaining))+'\n'+eta,tracker.off?null:data)
  livePlan(ridePlan,route,data.progress||0,ridePlan.reached)
 }
 function fix(p,course,record){
  const duplicate=lastFix&&p.t<=lastFix.t
  if(!duplicate){lastFix=p;lastCourse=course}
  if(searchDialog.open&&!phase&&!duplicate){if(!navView.point)navView.setPoint(p,course);if(previewAwaitFix&&selected)previewRoute()}
  if(record&&active&&!duplicate){if(!Number.isFinite(p.acc)||p.acc>50)return;staleShown=false;if(!tracker||pending)TrafficUI.speak(TrafficUI.update(p,course,{active:true,arrived:false,route:null},record));progress(p,course)}
  else if(!duplicate){
   const hit=TrafficUI.update(p,course,{active:false,arrived},record);TrafficUI.speak(hit)
   if(record&&arrived&&tracker&&NavCore.valid(p)){
    const card=tracker.arrivalCard(p)
    card.diagram.roads=baseRoadbook?.diagram?.roads
    summary('案内完了','計測は継続中',card)
   }else if(phase&&!arrived&&!active)summary('','',null)
  }
 }
 function refreshCurveSettings(){
  if(!CurveUI.settings().brake){RideMap.live.setBrakePoint(null);if(curveData)curveData={...curveData,brakePoint:null,brakeDistance:null}}
  if(!CurveUI.settings().display)CurveUI.liveFrame(null)
  syncRoadbook()
 }
 function sync(){
  TrafficUI.sync();if((roadbookData?.traffic&&!TrafficUI.notice)||(roadbookData?.trafficSigns?.length&&!TrafficUI.validData)){roadbookData=JunctionMap.hasCard(baseRoadbook)?baseRoadbook:null;if(roadbookData){say('junctionDistance',roadbookData.event==='arrived'?'到着':JunctionMap.distanceLabel(roadbookData.turnMeters));say('junctionAngle',roadbookData.finalApproach?'':Number.isFinite(roadbookData.turnAngle)?Math.abs(roadbookData.turnAngle)+'°':roadbookData.turnDirection||'—')}junction.set(roadbookData)}
  CurveUI.syncSpeed()
  const edit=canEdit();$n('curveParamsOpen').disabled=!edit||vehicle==='car';$n('brakeGuideEnabled').disabled=vehicle==='car'
  for(const id of ['routeEdit','mainSearch','mainDestination'])$n(id).disabled=!edit
  show('navActions',active)
  if(vehicle!==previousVehicle){previousVehicle=vehicle;activePreview=null;updatePageControls();navView.setVehicle(vehicle);if(!phase&&plan.goal){livePlan(plan);summary(plan.goal.name,'STARTで案内開始')}}
  if(active&&!staleShown&&(!lastFix||performance.now()/1000-lastFix.t>6)){staleShown=true;displayTurn=null;summary('GPS更新待ち','記録継続中',baseRoadbook?.diagram?.pin?{finalApproach:true,turnMeters:baseRoadbook.turnMeters,diagram:{...baseRoadbook.diagram,marker:null}}:null)}
  syncRoadbook()
 }
 function navigationActions(){
  if(!active||!parked()){alert('ナビ操作は停車してGPSを受信してから行ってください。');return}
  $n('navRetry').disabled=pending
  $n('navSkip').disabled=pending||!ridePlan?.via.length
  $n('navFinish').disabled=!ridePlan?.goal||BikeMap.distance(lastFix,ridePlan.goal)>500||lastFix.acc>35
  $n('navActionDialog').showModal()
 }
 $n('mainSearch').onclick=()=>openSearch(false,$n('mainDestination').value)
 $n('mainDestination').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();openSearch(false,$n('mainDestination').value)}})
 $n('navSearchForm').addEventListener('submit',e=>{e.preventDefault();runSearch()})
 $n('navClose').onclick=closeSearch
 searchDialog.addEventListener('close',()=>{navView.cancelLongPress();invalidatePreview();invalidateSearch();RideMap.live.schedule()})
 $n('navMode').onchange=()=>{preferences();selectPreferences();if(selected)previewRoute()}
 for(const id of ['navTolls','navFerries','navLiving'])$n(id).onchange=()=>{preferences();if(selected)previewRoute()}
 $n('navMinus').onclick=()=>navView.setZoom(navView.zoom-1);$n('navPlus').onclick=()=>navView.setZoom(navView.zoom+1)
 $n('navCenter').onclick=()=>{navView.recenter();RideMap.resumeIdle(true)}
 $n('navMapPick').onclick=()=>selectMapPoint(navView.center)
 $n('navViaCount').onclick=()=>openOrder(true)
 $n('navAddVia').onclick=()=>{if(!selected||draft.via.length>=9||!canEdit())return;draft.via.push(point(selected));selected=null;draft.goal=null;invalidatePreview();results=[];resultList();show('navSelected',false);updateVia();$n('navQuery').value='';say('navSearchStatus','経由地に追加しました。次の目的地を検索してください。');previewMap(draft)}
 $n('navSavePoint').onclick=()=>savePoint(point(selected));$n('navSetGoal').onclick=()=>commit(false);$n('navStart').onclick=()=>commit(true)
 $n('routeEdit').onclick=openEditor;$n('routeClose').onclick=()=>editor.close();$n('routeAdd').onclick=()=>openSearch(true,'');$n('routeOrder').onclick=()=>openOrder(false)
 $n('routeHistory').onclick=openHistory;$n('routeSave').onclick=saveNamed;$n('routeClear').onclick=()=>{if(canEdit()){clearPlan();updateEditor()}}
 $n('routeListClose').onclick=()=>listDialog.close();$n('routeListReset').onclick=()=>{if(order){order.picked=[];drawOrder()}};$n('routeListConfirm').onclick=confirmOrder
 $n('mapOverview').onclick=()=>{
  if(!active||!tracker?.route?.points?.length)return
  const view=RideMap.live
  view.fit(tracker.route.points.concat(view.planPins,view.point||[]))
 }
 $n('navActions').onclick=navigationActions;$n('navActionClose').onclick=()=>$n('navActionDialog').close()
 $n('navRetry').onclick=()=>{if(active&&parked()){$n('navActionDialog').close();pauseUntil=0;requestRide(lastFix,lastCourse,'manual')}}
 $n('navSkip').onclick=()=>{if(active&&!pending&&parked()&&ridePlan.via.length&&confirm('次の経由地を今回だけ飛ばしますか？')){$n('navActionDialog').close();ridePlan.via.shift();ridePlan.reached++;requestRide(lastFix,lastCourse,'skip')}}
 $n('navFinish').onclick=()=>{if(active&&parked()&&lastFix.acc<=35&&BikeMap.distance(lastFix,ridePlan.goal)<=500&&confirm('案内だけ終了します。記録はSTOPまで継続します。')){$n('navActionDialog').close();arrive('ゴール付近で案内を終了しました。記録は継続します。')}}
 setJunctionSource(read('junctionSource','osm'))
 for(const [key,id] of Object.entries(sourceIds))$n(id).onchange=()=>{if($n(id).checked)setJunctionSource(key)}
 $n('navBikeGauge').onclick=()=>setRoadbookPage(false,'bike');$n('navBikeJunction').onclick=()=>setRoadbookPage(true,'bike')
 $n('navCarGauge').onclick=()=>setRoadbookPage(false,'car');$n('navCarJunction').onclick=()=>setRoadbookPage(true,'car')
 $n('junctionSwap').onclick=toggleRoadbookPage
 $n('compactTire').src=document.querySelector('#bikeInstrument image').getAttribute('href')
 $n('compactZero').onclick=()=>{if(!$n('zero').disabled)$n('zero').onclick()}
 updatePageControls();syncRoadbook()
 window.addEventListener('resize',()=>junction.schedule())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)junction.schedule()})
 if(plan.goal){livePlan(plan);summary(plan.goal.name,'STARTで案内開始')}
 sync()
 return {fix,start,stop,sync,refreshCurveSettings,selectFromMainMap,toggleRoadbookPage,get active(){return active},get weatherBlocked(){return active&&(!fresh()||pending||!tracker||!Number.isFinite(baseRoadbook?.turnMeters)||baseRoadbook.turnMeters<=900)},get plan(){return clean(plan)}}
})()