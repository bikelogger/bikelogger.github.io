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
const scope={performance,URLSearchParams,location:{hash:'',search:''},Blob,AbortController,NavCore,URL:{createObjectURL:b=>{output=b;return 'blob:1'},revokeObjectURL(){}},setTimeout(){},
 BikeMap:{View:class{schedule(){}setZoom(){}constructor(opt){view=this;this.options=opt}fit(p){this.bounds=p;this.center=p[0]}setPlan(p,pins){this.points=p;this.pins=pins}}},
 document:{getElementById:id=>els[id],createElement:()=>({...element(),click(){}}),body:{classList:{add(){},remove(){}}}},
 window:{addEventListener:(k,f)=>events[k]=f}}
for(const path of ['course-file.js','course-view.js'])vm.runInNewContext(read(path),scope)
const tick=()=>new Promise(r=>setImmediate(r))
;(async()=>{
 els.demo.onclick();await tick()
 assert.equal(els.list.children.length,3);assert.equal(view.pins.map(p=>p.label).join(','),'1,2,G')
 assert.equal(view.points.length,0)
 els.list.children[0].children[0].onclick();assert.equal(view.bounds.length,1)
 view.options.onLongPress({lat:35,lon:137});assert.equal(view.pins.length,3);els.useStart.onclick();assert.equal(view.pins[0].label,'S')
 await els.route.onclick();assert.match(els.summary.textContent,/2.0 km/);assert.equal(view.points.length,4)
 els.clear.onclick();assert.equal(view.points.length,0)
 els.csv.onclick();assert.equal((await output.text()).split('\r\n').length,4)
 events.drop({preventDefault(){},dataTransfer:{files:[new Blob(['{}'])]}});await tick()
 assert.match(els.error.textContent,/読み込めません/);assert.equal(view.pins.length,3)
 els.create.onclick()
 let calls=0
 NavCore.search=async(q,center,signal,local)=>{
  calls++;assert.equal(local,true)
  return [1,2,3].map(i=>({name:'春華堂 '+i,address:'静岡県浜松市中央区',lat:34.7,lon:137+i/10}))
 }
 els.query.value='春華堂'
 const search=()=>els.search.onsubmit({preventDefault(){}})
 await search()
 const matches=els.matches
 matches.scrollTop=73
 matches.children[1].onclick()
 assert.equal(matches.children.length,3)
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
 els.startStep.onclick()
 assert.equal(view.pins[0].name,'春華堂 3')
 assert.equal(els.placeCard.hidden,true)
 els.create.onclick()
 function put(name,lat){els.pointName.value=name;els.lat.value=String(lat);els.lon.value='137';els.pointForm.onsubmit({preventDefault(){}})}
 els.goalStep.onclick();put('終点',35);els.add.onclick();put('公園',36);els.append.onclick();put('海岸',34)
 els.list.children[1].children[1].children[1].onclick()
 els.mode.value='time';els.mode.onchange();els.tolls.checked=true;els.tolls.onchange()
 els.save.onclick()
 const saved=await vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:output})
 assert.equal(saved.plan.via.map(p=>p.name).join(','),'終点,公園');assert.equal(saved.plan.goal.name,'海岸')
 assert.equal(saved.plan.mode,'time');assert.equal(saved.plan.conditions.tolls,true)
 assert.equal(view.options.source,'gsi_photo')
 els.create.onclick()
 assert.equal(els.goalStep['aria-pressed'],'false')
 els.startStep.onclick()
 assert.equal(els.startStep['aria-pressed'],'true')
 els.map.pointerdown()
 view.center={lat:34.7,lon:137.72}
 els.map.pointerup()
 assert.equal(els.lat.value,'34.7000000')
 els.useStart.onclick()
 assert.equal(els.goalStep['aria-pressed'],'true')
 view.options.onLongPress({lat:35.5,lon:139.1})
 assert.equal(view.center.lon,139.1)
 els.pointForm.onsubmit({preventDefault(){}})
 assert.equal(view.pins.map(p=>p.label).join(','),'S,G')
 els.viaStep.onclick()
 assert.equal(els.viaStep['aria-pressed'],'true')
 view.options.onLongPress({lat:35.2,lon:138})
 els.pointForm.onsubmit({preventDefault(){}})
 assert.equal(view.pins.map(p=>p.label).join(','),'S,1,G')
 assert.equal(view.pins[0].lon,137.72)
 assert.equal(view.pins[1].lon,138)
 assert.equal(view.pins[2].lon,139.1)
 els.create.onclick()
 els.goalStep.onclick();put('民宿',36)
 const stops=['三方原霊園','設楽のファミマ','茶臼山グリーンパーク','ひまわりの湯向いの酒屋','妻籠宿','開田高原の蕎麦屋','展望台','休憩']
 for(const [i,name] of stops.entries()){els.viaStep.onclick();put(name,34+i/10)}
 const names=()=>Array.from(view.pins,p=>p.name)
 assert.deepEqual(names(),[...stops,'民宿'])
 els.steps.children[3].onclick()
 put('途中追加',35)
 assert.equal(names()[1],'途中追加')
 els.steps.children[4].onclick()
 assert.equal(els.pointName.value,'途中追加')
 put('編集済み',35)
 const cards=()=>els.steps.children.filter(b=>b['data-slot'])
 els.steps.querySelector=()=>null
 cards()[1].onkeydown({key:'ArrowUp',altKey:true,preventDefault(){}})
 assert.deepEqual(names().slice(0,3),['編集済み',...stops.slice(0,2)])
 // Drag by touch handle, then drag back with the mouse.
 for(const pointerType of ['touch','mouse']){
  const rows=cards()
  scope.requestAnimationFrame=()=>1
  scope.cancelAnimationFrame=()=>{}
  els.steps.querySelectorAll=()=>rows
  els.steps.getBoundingClientRect=()=>({top:0,bottom:300,left:0,right:250})
  rows.forEach((row,i)=>{
   row.setPointerCapture=()=>{}
   row.dataset={slot:String(row['data-slot'])}
   row.getBoundingClientRect=()=>({top:i*70+10,bottom:i*70+60})
   row.classList={add(){},remove(){}}
  })
  const first=rows[0],evt={pointerId:1,clientX:100,clientY:35,button:0,isPrimary:true,pointerType,target:first.children[2]}
  first.onpointerdown(evt)
  first.onpointermove({...evt,clientY:105})
  first.onpointerup({...evt,type:'pointerup',clientY:105})
  assert.equal(names()[0],pointerType==='touch'?stops[0]:'編集済み')
 }
 delete els.steps.getBoundingClientRect
 delete els.goalStep.getBoundingClientRect
 assert.ok(els.parts.hidden)
 els.viaStep.onclick();put('夕食',35)
 assert.equal(els.parts.hidden,false)
 assert.equal(els.part.children.length,2)
 els.csv.onclick()
 assert.match(await output.text(),/"G","夕食"/)
 els.part.value='1'
 els.csv.onclick()
 assert.match(await output.text(),/"S","夕食".*\r\n"G","民宿"/)
 els.save.onclick()
 const full=output
 await assert.rejects(vm.runInNewContext('readBikeCourse(blob)',{...scope,blob:full}))
 const readBack=await vm.runInNewContext('readBikeCourse(blob,true)',{...scope,blob:full})
 assert.equal(readBack.plan.via.length,10)
 assert.equal(readBack.plan.goal.name,'民宿')
 view.options.onLongPress({lat:34,lon:137});els.useStart.onclick()
 NavCore.calculate=async pts=>{
  assert.ok(pts.length<=11)
  return {points:pts,km:1,seconds:120,distances:pts.map((_,i)=>i*1000),roadStops:pts.slice(1).map((_,i)=>({shapeIndex:i+1}))}
 }
 await els.route.onclick()
 assert.match(els.summary.textContent,/2.0 km/)
 assert.equal(view.points.length,12)
 els.create.onclick()
 view.options.onLongPress({lat:35,lon:137})
 els.useNext.onclick()
 assert.equal(view.pins.at(-1).lat,35)
 view.options.onLongPress({lat:36,lon:138})
 els.useNext.onclick()
 assert.equal(view.pins.map(p=>p.label).join(','),'1,G')
 assert.equal(view.pins.at(-1).lat,36)
 console.log('PC routing, mobile bypass, preview, optional start, road route, CSV, invalid drop passed')
})().catch(e=>{console.error(e);process.exitCode=1})
for(const page of ['index.html','course.html']){
 const html=read(page)
 const v=html.match(/Web (\d+\.\d+\.\d+)/)[1]
 assert.ok(html.includes('src="nav-core.js?bl='+v+'"'))
}
