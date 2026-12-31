'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8')
const entry=read('index.html').split('<script id="desktop-entry">')[1].split('</script>')[0]
function redirect(userAgent,search='',maxTouchPoints=0){
 let url=null
 vm.runInNewContext(entry,{navigator:{userAgent,maxTouchPoints},matchMedia:()=>({matches:true}),location:{search,hash:'',replace:u=>url=u}})
 return url
}
for(const ua of ['Windows NT 10.0','Macintosh','X11 Linux','CrOS']){
 assert.equal(redirect(ua),'./course.html')
 assert.equal(redirect(ua,'?app=1'),null)
}
for(const ua of ['iPhone','iPad','Android 11','Macintosh'])assert.equal(redirect(ua,'',5),null)
const els={},events={}
function element(){return {children:[],setAttribute(k,v){this[k]=v},style:{},addEventListener(k,f){this[k]=f},append(...a){this.children.push(...a)},replaceChildren(){this.children=[]}}}
for(const m of read('course.html').matchAll(/ id="(.*?)"/g))els[m[1]]=element()
els.vehicle.value='bike'
els.pointForm.reportValidity=()=>true
els.pointForm.requestSubmit=()=>els.pointForm.onsubmit({preventDefault(){}})
let view,output
const NavCore={...require('./nav-core.js'),calculate:async pts=>({points:pts,km:2,seconds:180,distances:[0,1000,2000,3000],roadStops:pts.slice(1).map((p,i)=>({shapeIndex:i+1}))})}
let now=0
const RideZip=require('./ride-zip.js')
const scope={RideZip,prompt:()=> '高山旅行',performance:{now:()=>now},URLSearchParams,location:{hash:'',search:''},Blob,AbortController,NavCore,URL:{createObjectURL:b=>{output=b;return 'blob:1'},revokeObjectURL(){}},setTimeout(){},
 BikeMap:{View:class{schedule(){}setZoom(z){this.zoom=z}constructor(opt){view=this;this.options=opt}fit(p){this.zoom=17;this.bounds=p;this.center=p[0]}setPlan(p,pins){this.points=p;this.pins=pins}}},
 document:{getElementById:id=>els[id],createElement:()=>({...element(),click(){}}),body:{classList:{add(){},remove(){}}}},
 window:{addEventListener:(k,f)=>events[k]=f}}
for(const path of ['course-file.js','course-view.js'])vm.runInNewContext(read(path),scope)
const tick=()=>new Promise(r=>setImmediate(r))
;(async()=>{
 els.demo.onclick();await tick()
 assert.equal(els.list.children.length,3);assert.equal(view.pins.map(p=>p.label).join(','),'1,2,3')
 assert.match(read('course.html'),/id="route"[^>]*>表示<\/button><button[^>]*id="save">保存/)
 function checkStreet(){
  els.list.children.forEach((row,i)=>{
   const link=row.children[2],url=new URL(link.href),p=view.pins[i]
   assert.equal(url.searchParams.get('map_action'),'pano')
   assert.equal(url.searchParams.get('viewpoint'),p.lat+','+p.lon)
   assert.equal(link.target,'_blank')
   assert.match(link.innerHTML,/ストリートビュー/)
  })
 }
 checkStreet()
 assert.equal(els.steps.children[0].textContent,'現在地')
 assert.equal(els.steps.children[1].title,'先頭に追加')
 assert.equal(view.points.length,0)
 els.list.children[0].children[0].onclick();assert.equal(view.bounds.length,1)
 view.options.onLongPress({lat:35,lon:137});assert.equal(view.pins.length,3);els.steps.children.find(b=>b.className==='insert').onclick();assert.equal(view.pins[0].lat,35)
 await els.route.onclick();assert.match(els.summary.textContent,/2.0 km/);assert.equal(view.points.length,4)
 assert.equal(view.pins.length,4)
 checkStreet()
 events.drop({preventDefault(){},dataTransfer:{files:[new Blob(['{}'])]}});await tick()
 assert.match(els.error.textContent,/読み込めません/);assert.equal(view.pins.length,4)
 els.create.onclick()
 assert.equal(els.insert.hidden,true)
 assert.equal(els.steps.hidden,true)
 assert.equal(els.fit.hidden,true)
 els.insert.onclick()
 assert.equal(view.pins.length,0)
 assert.doesNotMatch(els.editTitle.textContent,/拡大してください/)
 let calls=0
 NavCore.search=async(q,center,signal,local)=>{
  calls++;assert.equal(local,true)
  return [1,2,3].map(i=>({name:'春華堂 '+i,address:'静岡県浜松市中央区',lat:34.7,lon:137+i/10}))
 }
 els.query.value='春華堂'
 const search=()=>els.search.onsubmit({preventDefault(){}})
 view.zoom=16
 view.center={lat:34.7,lon:137}
 const pending=search()
 assert.equal(els.insert.hidden,true)
 await pending
 els.insert.onclick()
 assert.equal(view.pins.length,0)
 assert.equal(els.insert.hidden,true)
 const matches=els.matches
 matches.scrollTop=73
 matches.children[1].onclick()
 assert.equal(matches.children.length,3)
 assert.equal(els.insert.hidden,false)
 assert.equal(matches.children[1]['aria-pressed'],'true')
 assert.equal(els.placeCard.hidden,false)
 assert.equal(els.placeName.textContent,'春華堂 2')
 assert.equal(els.pointName.value,'春華堂 2')
 assert.equal(view.center.lon,137.2)
 assert.equal(new URL(els.placeMaps.href).hostname,'www.google.com')
 assert.equal(new URL(els.placeMaps.href).pathname,'/search')
 assert.equal(new URL(els.placeMaps.href).searchParams.get('q'),'春華堂 2')
 assert.equal(new URL(els.placeStreet.href).searchParams.get('viewpoint'),'34.7,137.2')
 els.placeClose.onclick();assert.equal(els.placeCard.hidden,true)
 await search();assert.equal(calls,1);assert.equal(matches.scrollTop,73)
 matches.children[2].onclick()
 assert.equal(matches.children[1]['aria-pressed'],'false')
 assert.equal(matches.children[2]['aria-pressed'],'true')
 assert.equal(view.center.lon,137.3)
 assert.equal(view.bounds[0].lon,137.3)
 els.insert.onclick()
 assert.equal(view.pins[0].name,'春華堂 3')
 assert.equal(els.fit.hidden,false)
 assert.equal(els.placeCard.hidden,true)
 now+=2000
 NavCore.search=async()=>[{name:'ナフコ',address:'浜松',lat:34.9,lon:137.5}]
 els.query.value='ナフコ';await search()
 matches.children[0].onclick()
 els.steps.children.find(b=>b.className==='insert').onclick()
 assert.deepEqual(Array.from(view.pins,p=>[p.name,p.lat,p.lon]),[['ナフコ',34.9,137.5],['春華堂 3',34.7,137.3]])
 await els.save.onclick()
 const two=await vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:output})
 assert.equal(two.plan.via[0].name,'ナフコ')
 assert.equal(two.plan.goal.name,'春華堂 3')
 assert.equal(two.plan.goal.lon,137.3)
 events.drop({preventDefault(){},dataTransfer:{files:[output]}});await tick()
 assert.equal(view.pins[0].name,'ナフコ')
 assert.equal(view.pins[1].name,'春華堂 3')
 const previous=output
 scope.prompt=()=>null
 await els.save.onclick()
 assert.equal(output,previous)
 let closed=false,download
 scope.window.showSaveFilePicker=async opts=>{
  assert.equal(opts.suggestedName,'高山旅行.zip')
  return {name:'浜松ドライブ.zip',createWritable:async()=>({write:async b=>{download=b},close:async()=>{closed=true}})}
 }
 await els.save.onclick()
 assert.ok(closed)
 assert.equal((await vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:download})).title,'浜松ドライブ')
 assert.match(els.saveStatus.textContent,/浜松ドライブ.zip/)
 scope.window.showSaveFilePicker=async()=>{throw Object.assign(Error(),{name:'AbortError'})}
 await els.save.onclick()
 assert.equal(els.save.disabled,false)
 assert.equal(output,previous)
 delete scope.window.showSaveFilePicker
 scope.prompt=()=> '高山旅行'
 els.create.onclick()
 view.zoom=15
 function put(name,lat){els.pointName.value=name;els.lat.value=String(lat);els.lon.value='137';els.pointForm.onsubmit({preventDefault(){}})}
 const plus=i=>els.steps.children.filter(b=>b.className==='insert')[i].onclick()
 put('終点',35);plus(0);put('公園',36);plus(2);put('海岸',34)
 els.list.children[1].children[1].children[1].onclick()
 els.mode.value='time';els.mode.onchange();els.tolls.checked=true;els.tolls.onchange()
 await els.save.onclick()
 assert.equal(output.type,"application/zip")
 const saved=await vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:output})
 assert.equal(saved.plan.via.map(p=>p.name).join(','),'終点,公園');assert.equal(saved.plan.goal.name,'海岸')
 assert.equal(saved.title,'高山旅行')
 assert.equal(saved.plan.mode,'time');assert.equal(saved.plan.conditions.tolls,true)
 assert.equal(view.options.source,'gsi_photo')
 els.create.onclick()
 view.zoom=15
 plus(0)
 els.map.pointerdown()
 view.center={lat:34.7,lon:137.72}
 els.map.pointerup()
 assert.equal(els.lat.value,'34.7000000')
 assert.equal(els.insert.hidden,false)
 els.insert.onclick()
 now+=2000
 NavCore.search=async()=>[]
 els.query.value='杏林堂'
 await search()
 assert.equal(els.insert.hidden,true)
 els.insert.onclick()
 assert.equal(view.pins.length,1)
 view.options.onLongPress({lat:34.77127,lon:137.78343})
 assert.equal(els.insert.hidden,false)
 els.cancel.onclick()
 const card=els.steps.children.find(b=>b.className==='stopRow').children[0]
 scope.prompt=()=> '杏林堂 中郡店'
 card.onclick({target:card.children[1].children[0]})
 assert.equal(view.pins[0].name,'杏林堂 中郡店')
 assert.equal(view.pins[0].lat,34.7)
 assert.equal(view.pins[0].lon,137.72)
 scope.prompt=()=> '高山旅行'
 view.options.onLongPress({lat:35.5,lon:139.1})
 els.insert.onclick()
 plus(1)
 view.options.onLongPress({lat:35.2,lon:138})
 els.insert.onclick()
 assert.deepEqual(Array.from(view.pins,p=>p.lon),[137.72,138,139.1])
 els.create.onclick()
 view.zoom=15
 put('民宿',36)
 const stops=['三方原霊園','設楽のファミマ','茶臼山グリーンパーク','ひまわりの湯向いの酒屋','妻籠宿','開田高原の蕎麦屋','展望台','休憩']
 for(const [i,name] of stops.entries()){plus(i);put(name,34+i/10)}
 const names=()=>Array.from(view.pins,p=>p.name)
 assert.deepEqual(names(),[...stops,'民宿'])
 plus(1)
 put('途中追加',35)
 assert.equal(names()[1],'途中追加')
 els.steps.children.filter(b=>b['data-slot']!==undefined)[1].children[0].onclick()
 assert.equal(els.pointName.value,'途中追加')
 put('編集済み',35)
 const cards=()=>els.steps.children.filter(b=>b['data-slot']!==undefined)
 els.steps.querySelector=()=>null
 cards()[1].onkeydown({key:'ArrowUp',altKey:true,preventDefault(){}})
 assert.deepEqual(names().slice(0,3),['編集済み',...stops.slice(0,2)])
 // Drag by touch handle, then drag back with the mouse.
 for(const pointerType of ['touch','mouse']){
  const rows=cards()
  scope.requestAnimationFrame=()=>1
  scope.cancelAnimationFrame=()=>{}
  els.steps.querySelectorAll=selector=>selector==='.grip'?rows.map(r=>r.children[1]):rows
  els.steps.getBoundingClientRect=()=>({top:0,bottom:300,left:0,right:250})
  rows.forEach((row,i)=>{
   row.children[0].setPointerCapture=row.children[1].setPointerCapture=()=>{}
   row.children[1].dataset={index:String(i)}
   row.children[2].contains=()=>false
   row.dataset={slot:String(row['data-slot'])}
   row.getBoundingClientRect=()=>({top:i*70+10,bottom:i*70+60,left:0,height:50,width:250})
   row.classList={add(){},remove(){}}
  })
  const first=rows[0],evt={pointerId:1,clientX:100,clientY:35,button:0,isPrimary:true,pointerType,target:first.children[pointerType==='touch'?1:0]}
  first.onpointerdown(evt)
  first.onpointermove({...evt,clientY:105})
  assert.equal(els.floating.hidden,false)
  assert.equal(els.dropPosition.textContent,'2番目')
  assert.match(els.floating.style.transform,/72px/)
  first.onpointerup({...evt,type:'pointerup',clientY:105})
  assert.equal(els.floating.hidden,true)
  assert.equal(names()[0],pointerType==='touch'?stops[0]:'編集済み')
 }
 delete els.steps.getBoundingClientRect

 assert.ok(els.parts.hidden)
 plus(9);put('夕食',35)
 assert.equal(els.parts.hidden,false)
 assert.equal(els.part.children.length,3)
 for(const [i,title] of ['夕食','民宿'].entries()){
  els.part.value=String(i)
  await els.save.onclick()
  const section=await vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:output})
  assert.equal(section.plan.goal.name,title)
 }
 els.part.value='-1'
 await els.save.onclick()
 const full=output
 await assert.rejects(vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:full}))
 const readBack=await vm.runInNewContext('readBikeCourse(blob,true)',{...scope,blob:full})
 assert.equal(readBack.plan.via.length,10)
 assert.equal(readBack.plan.goal.name,'民宿')
 view.options.onLongPress({lat:34,lon:137});els.steps.children.find(b=>b.className==='insert').onclick()
 NavCore.calculate=async pts=>{
  assert.ok(pts.length<=11)
  return {points:pts,km:1,seconds:120,distances:pts.map((_,i)=>i*1000),roadStops:pts.slice(1).map((_,i)=>({shapeIndex:i+1}))}
 }
 await els.route.onclick()
 assert.match(els.summary.textContent,/2.0 km/)
 assert.equal(view.points.length,12)
 els.create.onclick()
 view.zoom=15
 view.options.onLongPress({lat:35,lon:137})
 els.insert.onclick()
 assert.equal(view.pins.at(-1).lat,35)
 view.options.onLongPress({lat:36,lon:138})
 els.insert.onclick()
 assert.equal(view.pins.map(p=>p.label).join(','),'1,2')
 assert.equal(view.pins.at(-1).lat,36)
 scope.confirm=()=>true
 const oldFile={...two,previewStart:{lat:36,lon:138,name:'旧出発地',address:''}}
 events.drop({preventDefault(){},dataTransfer:{files:[new Blob([JSON.stringify(oldFile)])]}});await tick()
 assert.deepEqual(names(),['旧出発地','ナフコ','春華堂 3'])
 await els.save.onclick()
 events.drop({preventDefault(){},dataTransfer:{files:[output]}});await tick()
 assert.deepEqual(names(),['旧出発地','ナフコ','春華堂 3'])
 els.steps.querySelectorAll=()=>cards().map((r,i)=>Object.assign(r.children[1],{dataset:{index:String(i)}}))
 cards()[1].children[1].onclick()
 assert.equal(els.movePanel.hidden,false)
 els.toTop.onclick()
 assert.deepEqual(names(),['ナフコ','旧出発地','春華堂 3'])
 scope.confirm=()=>false
 cards()[1].children[2].onclick()
 assert.equal(names().length,3)
 scope.confirm=()=>true
 cards()[1].children[2].onclick()
 assert.deepEqual(names(),['ナフコ','春華堂 3'])
 cards()[1].children[2].onclick();cards()[0].children[2].onclick()
 assert.equal(view.pins.length,0)
 assert.equal(els.editor.hidden,false)
 console.log('PC routing, mobile bypass, preview, first stop insertion, road route, ZIP, invalid drop passed')
})().catch(e=>{console.error(e);process.exitCode=1})
for(const page of ['index.html','course.html']){
 const html=read(page)
 if(page==="course.html"){const group=html.split('<div class="mapViews">')[1].split("</div>")[0];assert.ok(group.indexOf('id="layer"')>=0 && group.indexOf('id="placeStreet"')>group.indexOf('id="layer"'))}
 const v=html.match(/Web (\d+\.\d+\.\d+)/)[1]
 assert.ok(html.includes('src="nav-core.js?bl='+v+'"'))
}

// Route editing must expose the link before opening history. Keep only one
// immediately editable text field, directly below the course map.
const routeHtml=read('index.html').split('<dialog id="routeEditor"')[1].split('</dialog>')[0]
assert.match(routeHtml,/href="\.\/course\.html"[^>]*>コースエディタ<\/a>[\s\S]*id="routeHistory"/)
const courseHtml=read('course.html')
assert.match(courseHtml,/<canvas id="map"[\s\S]*?<\/section>\s*<form id="search">/)
assert.match(courseHtml,/<details id="pointDetails">[^]*?id="pointName"[^]*?id="address"[^]*?<\/details>/)
assert.match(read('nav-ui.js'),/NavCore.search\(query,navView.center,controller.signal,true\)/)
