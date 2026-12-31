'use strict'
// Real HTML IDs and control bindings exercised in a small DOM test double.
// This is not a substitute for rendering in Android/iOS browsers.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync('index.html','utf8'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
assert.equal(new Set(ids).size,ids.length,'unique IDs')
assert.equal(html.split('href="#carFace"').length,3,'main and inset use the same car dial')
let t=1,w=360,h=200,pressTimers=new Map(),intervals=new Map(),timerId=0,downloads=[],downloadBlobs=new Map()
const noop=()=>{}
function element(){
 const attrs={},classes=new Set(),handlers={},children=[]
 return {attrs,handlers,children,style:{},dataset:{},hidden:false,checked:false,disabled:false,textContent:'',innerHTML:'',
  classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle(c,b){if(b===undefined)b=!classes.has(c);if(b)classes.add(c);else classes.delete(c);return b}},
  getContext:()=>new Proxy({},{get:()=>noop}),getBoundingClientRect:()=>({left:0,top:0,width:w,height:h}),
  setAttribute:(k,v)=>attrs[k]=String(v),getAttribute:k=>attrs[k],addEventListener:(k,f)=>{const prior=handlers[k];handlers[k]=prior?(...args)=>{prior(...args);f(...args)}:f},
  append(...nodes){for(const child of nodes){children.push(child);if(child&&typeof child==='object')child.parentNode=this}},replaceChildren(...nodes){children.length=0;this.append(...nodes)},showModal(){this.open=true},close(){this.open=false;handlers.close?.()},querySelectorAll:()=>[]}
}
const els=Object.fromEntries(ids.map(id=>[id,element()]))
els.keepScreen.checked=true
const bike=element(),car=element();bike.dataset.vehicle='bike';car.dataset.vehicle='car'
const rates=[1,4,16].map(v=>{const e=element();e.dataset.rate=String(v);return e})
const ranges=[.25,.5,1].map(v=>{const e=element();e.value=String(v);return e})
const art=element();art.setAttribute('href','data:image/webp;base64,abc')
const body=element(),theme=element(),store={},spoken=[]
const synth={speak(u){spoken.push(u)},cancel(){},getVoices(){return [{lang:'ja-JP',localService:true}]}}
function Utterance(text){this.text=text}
const scope={TextDecoder,TextEncoder,Blob,ReadableStream,CompressionStream,URL:class extends URL{static createObjectURL(blob){const url="blob:test/"+downloadBlobs.size;downloadBlobs.set(url,blob);return url}static revokeObjectURL(){}},AbortController,fetch:async()=>{throw Error('offline test')},performance:{now:()=>t},document:{hidden:false,body,documentElement:element(),getElementById:id=>els[id]||null,querySelectorAll:q=>q==='[data-vehicle]'?[bike,car]:q==='[data-rate]'?rates:q==='[name=gRange]'?ranges:[],querySelector:q=>q==='#bikeInstrument image'?art:q==='meta[name="theme-color"]'?theme:null,createElement:tag=>{const e=element();if(tag==="a")e.click=()=>downloads.push({name:e.download,blob:downloadBlobs.get(e.href)});return e},createTextNode:noop,addEventListener:noop},window:{speechSynthesis:synth,SpeechSynthesisUtterance:Utterance,addEventListener:noop,removeEventListener:noop,screen:{orientation:{angle:0}}},navigator:{},localStorage:{setItem(k,v){store[k]=v},getItem(k){return store[k]??null}},setInterval:(fn,ms)=>{intervals.set(++timerId,{fn,ms});return timerId},clearInterval:id=>intervals.delete(id),setTimeout:(fn,ms)=>{if(ms===550){pressTimers.set(++timerId,fn);return timerId}},clearTimeout:id=>pressTimers.delete(id),requestAnimationFrame:f=>f(),alert:noop,confirm:()=>true}
const markup=require('node:fs').readFileSync('index.html','utf8')
assert.doesNotMatch(markup.split('<main id="app">')[1].split('</main>')[0],/id="recordDetails"|class="mapFoot"|id="imu"/)
assert.match(markup,/<div hidden><div class="recordDetails" id="recordDetails"/)
const run=s=>vm.runInNewContext(s,scope)
for(const file of ['attitude.js','android-bank.js','detail-store.js','android-session.js','bank-voice.js','radius.js','weather.js','voice.js','pako-inflate.js','ride-zip.js','ride.js','log-folder.js','map.js','replay-graph.js','tire-outline.js','scenery.js','ui.js','rain.js','map-ui.js','route-curves.js','nav-core.js','curve-ui.js','junction.js','traffic-core.js','traffic-osm.js','traffic-japan.js','traffic-ui.js','course-file.js','nav-ui.js','replay-nav.js','log-import.js'])run(fs.readFileSync(file,'utf8'))
assert.equal(els.start.disabled,false);assert.equal(els.bikeInstrument.hidden,false);assert.equal(els.carInstrument.hidden,true)
for(const id of ['demo','prepare','gps','driveRotation','diagnostics','differences','trafficJapanOsm','roadLookup'])assert.ok(!els[id],id)
assert.match(markup.split('<dialog id="privacy">')[1].split('</dialog>')[0],/https:\/\/motomak.github.io\/BikeLogger-Public\/guide.html/)
for(const id of ['weatherEnabled','carReverse','brakeGuideEnabled','voiceEnabled','trafficSpeedEnabled','trafficDiagramEnabled','trafficSpeedVoice','trafficStopVoice','bankVoiceEnabled','radiusVoiceEnabled','radiusDisplayEnabled'])assert.equal(els[id].checked,true,id)
assert.equal(els.detailEnabled.checked,false)
assert.equal(els.curveSpeedVoice.checked,false)
assert.equal(els.bikeSky.attrs.viewBox,'0 0 360 200')
assert.equal(run('BikeScenery.advance(1,0,36,true)'),0)
assert.equal(run('BikeScenery.advance(1,100,36,true)'),1)
assert.equal(run('BikeScenery.advance(1,200,2,true)'),1)
assert.equal(run('BikeScenery.advance(1,7200,36,true)'),4)
assert.equal(run('BikeScenery.advance(1,7500,36,false);BikeScenery.advance(1,8500,36,true)'),4)
assert.equal(run('BikeScenery.advance(2,9000,36,true)'),0)
assert.match(run('BikeScenery.tile(9)'),/--cat/)
// Pre-START preview has no ride state and leaves the live GPS map alone.
run('RideMap.fix({lat:35,lon:139,accuracy:4,speed:0,t:now()/1000},0,false)')
const idlePoint=run('RideMap.live.point')
for(const [degrees,x,y] of [[0,-4.9,8.487],[90,8.487,4.9],[180,4.9,-8.487],[270,-8.487,-4.9]]){
 scope.window.screen.orientation.angle=degrees;t+=350
 run('idleMotion({accelerationIncludingGravity:{x:'+x+',y:'+y+',z:0}})')
 assert.equal(els.angle.textContent,'30.0°')
 assert.ok(run("phase===''&&bank===null&&r===null"))
 assert.equal(run('RideMap.live.point'),idlePoint)
 assert.equal(els.liveMap.hidden,false)
}
scope.window.screen.orientation.angle=0
function previewSample(deg,rate,ms=17){
 t+=ms
 const a=deg*Math.PI/180
 scope.previewEvent={timeStamp:t,accelerationIncludingGravity:{x:-9.81*Math.sin(a),y:9.81*Math.cos(a),z:0},
  rotationRate:rate==null?null:{alpha:0,beta:0,gamma:rate}}
 run('idleMotion(previewEvent)')
}
previewSample(0,0,400)
for(let i=0;i<120;i++){previewSample(i%2?1:-1,0);assert.equal(els.angle.textContent,'0.0°')}
for(let i=1;i<=30;i++)previewSample(i*.85,-50)
assert.equal(els.angle.textContent,'25.5°')
for(let i=0;i<90;i++)previewSample(0,null)
assert.ok(Math.abs(run('idleTilt.value'))<.2)
assert.ok(run("phase===''&&bank===null&&r===null&&RideMap.live.point")===idlePoint)
// Tilted START must not make easing back toward upright reverse the horizon.
for(const side of [-1,1]){
 previewSample(20*side,0,400)
 const before=els.ground.attrs.transform
 run('startLogging();motion(previewEvent);render()')
 assert.equal(els.ground.attrs.transform,before)
 for(let j=1;j<=10;j++){
  previewSample((20-j)*side,50*side,20)
  run('motion(previewEvent);render()')
 }
 assert.ok(parseFloat(els.ground.attrs.transform.slice(7))*side<0)
 assert.ok(run('bank')*side<0)
 run('departed=true;render()')
 assert.ok(parseFloat(els.ground.attrs.transform.slice(7))*side>0)
 run('stop("tilt test")')
}
w=380;h=280;run('render()');assert.equal(els.bikeSky.attrs.viewBox,'0 0 380 280')
car.onclick();assert.equal(els.start.disabled,false);assert.ok(!els.carInstrument.hidden);assert.ok(els.bikeInstrument.hidden)
run('startLogging()');assert.equal(run('phase'),'waiting');assert.ok(run('isCarRide()'));assert.equal(run('session'),null)
 t+=1000;run('position({coords:{latitude:35.7,longitude:139.7,accuracy:4,speed:10,heading:0},timestamp:1});tick()');assert.equal(els.carSpeed.textContent,36);assert.equal(run('bank'),null);assert.equal(run('r.samples'),0);assert.equal(run('phase'),'live');assert.ok(!els.liveMap.hidden)
 assert.ok(run('r.normal.rows.join("").includes("CAR GPS")'));run('stop("test CAR GPS")');
run("begin(false)")
// A moving GPS fix vetoes the startup window. Later stops allow a fresh reference.
run(`{
 const still=[0,0,9.80665],quiet={alpha:0,beta:0,gamma:0}
 const m=new CarMeter(0,false)
 m.fix({t:0,speed:36,accuracy:4})
 for(let t=0;t<2000;t+=25)m.add(t,0,still,quiet)
 if(m.ref)throw Error('captured while moving')
 m.fix({t:11,speed:0,accuracy:4});m.fix({t:12,speed:0,accuracy:4})
 for(let t=12000;t<13200;t+=25)m.add(t,0,still,quiet)
 if(!m.ref)throw Error('missed auto-retry')
 const old=m.ref
 if(!m.requestReference(13200))throw Error('refused stopped calibration')
 for(let t=13200;t<13800;t+=25)m.add(t,0,still,quiet)
 m.fix({t:13.8,speed:12,accuracy:4});m.add(13800,0,still,quiet)
 if(m.manual||m.ref!==old||m.requestReference(13800))throw Error('re-zero while moving')
 m.fix({t:14,speed:0,accuracy:4});m.requestReference(14000)
 for(let t=14000;t<=15100;t+=25)m.add(t,0,still,quiet)
 if(m.manual||m.ref===old)throw Error('stationary re-zero failed')
 if(m.requestReference(18000))throw Error('stale GPS accepted')
 const d=new CarMeter(0,false)
 for(const [t,f,right] of [[0,0,0],[100,.2,0],[200,.3,0],[300,0,-.9],[10400,0,0]])d.recordG({t,f,right})
 if(d.trace.length!==1||d.density.size!==2||d.peaks.filter(Boolean).length!==2||!d.peaks.some(q=>q.radius===.3))throw Error('G history')
 drawCarHistory(d,(x,y)=>[x,y])
 if(!carHistoryTest())throw Error('missing history dots')
 function carHistoryTest(){return uiGet('carHistory').innerHTML.includes('<circle')&&uiGet('carHistory').innerHTML.includes('<path')}
 m.add(15200,1,still,quiet)
 if(m.ref||m.sample)throw Error('stale reference after rotation')
 for(const q of [0,1,2,3])for(const reverse of [true,false]){
  const v=new CarMeter(0,reverse)
  for(let t=0;t<1200;t+=25)v.add(t,q,still,quiet)
  const front=[[0,-1],[-1,0],[0,1],[1,0]][q]
  v.add(1200,q,[front[0]*.980665,front[1]*.980665,9.80665],quiet)
  if(Math.abs(v.sample.rawF-(reverse?-.1:.1))>1e-6||v.sample.rawRight!==0)throw Error('incorrect axis')
 }
}`)
const drive=(x,y)=>{t+=25;scope.acc={x,y,z:9.80665};run("motion({accelerationIncludingGravity:acc,rotationRate:{alpha:0,beta:0,gamma:0}});tick()")}
for(let i=0;i<45;i++)drive(0,0)
assert.equal(els.carForward.textContent,'+0.00G')
for(let i=0;i<16;i++)drive(.980665,1.96133)
assert.equal(els.carForward.textContent,'+0.20G')
assert.equal(els.carRight.textContent,'+0.10G')
assert.equal(run('r.normal.rows.at(-1).split(",")[27]'),'0.10000')
assert.equal(run('bank'),null)
assert.match(els.carMaxForward.textContent,/0.20G/)
assert.match(els.carMaxRight.textContent,/0.10G/)
t+=700;run('tick()');assert.equal(els.carForward.textContent,'--')
run("stop('CAR G')")
assert.equal(run('phase'),'')
run('begin(true)');assert.equal(run('phase'),'demo');assert.equal(els.start.disabled,false);assert.ok(car.disabled)
t+=1000;run('tick()');assert.match(els.carForward.textContent,/G$/);assert.equal(els.start.textContent,'STOP')
run('stop("test")');assert.equal(els.start.disabled,false);assert.ok(!car.disabled)
bike.onclick();assert.equal(els.start.disabled,false)
for(let i=0;i<6;i++){els.versionTap.onclick();assert.equal(els.developerOptions.hidden,true);assert.equal(els.devNotice.textContent,'')}
els.versionTap.onclick()
assert.equal(els.developerOptions.hidden,false)
els.detailEnabled.checked=true;els.detailEnabled.onchange()
for(let i=0;i<7;i++)els.versionTap.onclick()
assert.equal(els.developerOptions.hidden,true);assert.equal(els.detailEnabled.checked,true)
for(let i=0;i<7;i++)els.versionTap.onclick()
assert.equal(els.developerOptions.hidden,false);assert.ok(els.detailEnabled.checked)
assert.equal(els.developerOff,undefined)
assert.ok(els.zipFolder.hidden)
assert.equal(els.logSaving.checked,true)
els.logSaving.checked=false;els.logSaving.onchange()
assert.equal(store.blOverwrite,'false')
for(const pre of [false,true]){
 if(pre)run('begin(false,true)')
 run('startLogging()')
 const key=run('prefix+r.id')
 assert.ok(run('!r.overwrite&&r.normal&&r.detail'))
 assert.ok(els.logSaving.disabled)
 t+=31001;run('tick();visibility()')
 assert.equal(els.state.textContent,'● REC')
 run('stop("USER_BUTTON")')
 assert.ok(!els.logSaving.disabled)
 assert.ok(store[key]);delete store[key]
}
els.logSaving.checked=true;els.logSaving.onchange()
els.detailEnabled.checked=false;els.detailEnabled.onchange()
run('begin(false)');assert.ok(bike.disabled&&car.disabled);assert.equal(els.start.textContent,'STOP')
assert.equal(spoken.at(-1).text,'記録を開始しました。')
run('position({coords:{latitude:35.7,longitude:139.7,accuracy:4,speed:0,heading:null},timestamp:1})');assert.equal(els.liveMap.hidden,false);assert.equal(els.mapUnavailable.hidden,true)
els.mapNorth.onclick();assert.ok(els.mapNorth.classList.contains('square'));els.mapNorth.onclick();assert.ok(els.mapNorth.classList.contains('round'));els.mapPlus.onclick();els.mapMinus.onclick()
for(let i=0;i<7;i++)els.versionTap.onclick()
assert.equal(els.developerOptions.hidden,false);assert.match(els.devNotice.textContent,/STOP/)
spoken.at(-1).onend()
run('r.samples=1; stop("USER_BUTTON")')
assert.equal(spoken.at(-1).text,'記録を保存します。');assert.ok(!els.viewer.open)
run('begin(false)')
run('stop("test empty")');assert.ok(!bike.disabled&&!car.disabled);assert.equal(els.settingsStart.textContent,'START')
assert.equal(spoken.at(-1).text,'保存に失敗しました。');assert.ok(!els.viewer.open)
els.voiceEnabled.checked=false;els.voiceEnabled.onchange();const n=spoken.length
run('begin(false);stop("USER_BUTTON")');assert.equal(spoken.length,n)
els.voiceEnabled.checked=true;els.voiceEnabled.onchange();assert.equal(spoken.at(-1).text,'音声案内を有効にしました。')
els.voiceVolume.value='35';els.voiceVolume.oninput();assert.equal(els.voiceVolumeValue.textContent,'35%')
assert.ok(!run('automaticEco'))
run('batteryInfo={level:.30,charging:false};uiGet("autoEco").checked=true;begin(false);uiSync()')
assert.ok(run('automaticEco&&eco'))
run('batteryInfo.charging=true;checkBatteryEco()')
assert.ok(run('!automaticEco&&!eco'))
run('batteryInfo.charging=false;checkBatteryEco()')
els.ecoToggle.onclick();run('uiSync()')
assert.ok(run('!automaticEco&&!eco'))
run('stop("test battery");batteryInfo=null')
els.ecoToggle.onclick();assert.ok(body.classList.contains('eco'));assert.equal(els.displayButton.textContent,'ECO')
els.nightToggle.onclick();assert.ok(body.classList.contains('dark'))
els.mapExpand.onclick();assert.ok(els.app.classList.contains('map-expanded'));assert.equal(els.navActions.parentNode,els.mapPanel)
els.mapExpand.onclick();assert.equal(els.navActions.parentNode,els.recGroup);assert.ok(!els.app.classList.contains('map-expanded'))
run('uiOpenViewer()');assert.ok(els.viewer.open);assert.equal(els.logListPanel.hidden,true)
let filePicks=0;els.logFileInput.click=()=>filePicks++;els.selectLog.onclick();assert.equal(filePicks,1);assert.ok(els.logListPanel.hidden)
run('openReplay({id:12,rows:["2026-12-21,0,live,10,12,0,,,,60,1,1,0,0,0,.2","2026-12-21,1,live,-20,12,0,,,,60,2,1,0,0,0,.2"]})')
assert.equal(els.viewerBank.textContent,'-10.0°');assert.ok(els.replayNav.disabled)
els.play.onclick();assert.equal(els.play.textContent,'一時停止');t+=500;intervals.get(run('playTimer')).fn();assert.equal(run('replay.t'),.5);els.play.onclick();assert.equal(els.play.textContent,'▶ 再生');assert.equal(run('replay.t'),.5);els.play.onclick();t+=500;intervals.get(run('playTimer')).fn();assert.equal(run('replay.t'),1);assert.equal(run('playTimer'),null);els.play.onclick();assert.equal(run('replay.t'),0);els.replayStop.onclick();assert.equal(run('playTimer'),null);
for(const [w,h] of [[134,168],[108,134],[80,90]])for(const bank of [-80,-55,-30,0,30,55,80,null]){
 const q=run(`replayTireGeometry(${w},${h},${bank})`)
 const rx=q.width/2,ry=q.height/2,a=q.angle*Math.PI/180,projection=Math.hypot(rx*Math.sin(a),ry*Math.cos(a))
 assert.ok(Math.abs(q.top+ry+projection-h*.84)<1e-6,'fixed ground contact Y')
 assert.ok(Math.abs(q.left+rx+(rx*rx-ry*ry)*Math.sin(a)*Math.cos(a)/projection-w/2)<1e-6,'fixed contact X')
 assert.ok(Math.abs(q.angle)<=55)
}
assert.equal(run('replayTireGeometry(134,168,null).label'),'ZERO待')
assert.match(fs.readFileSync('ui.css','utf8'),/#viewerTireGround\{position:absolute;inset:84% 0 0;/)
assert.ok(!els.viewerTirePanel.hidden);assert.equal(els.logListPanel.hidden,true);assert.ok(els.replayMap.hidden);assert.equal(els.seek.hidden,false)
run('openReplay({id:13,rows:["2026-12-21,0,live,10,25,0,35.7,139.7,4,60,1,1,0,0,0,.2","2026-12-21,5,live,-20,30,44,35.7004,139.7,4,60,2,1,0,0,0,.2"]})')
assert.equal(els.replayMap.hidden,false);assert.equal(els.seek.hidden,true);assert.match(els.graphAxis.textContent,/表示幅/);els.replayPlus.onclick();els.viewerMapSource.onclick();assert.ok(els.replayLayers.open);els.layerStd.onclick();assert.match(els.viewerMapSource.textContent,/地理院/);run('drawReplay(5)')
rates[2].onclick();assert.equal(run('factor'),16);assert.equal(els.play.disabled,false)
els.replayStop.onclick();assert.equal(run('replay.t'),0)
els.viewer.close();assert.equal(els.play.disabled,true)
// Long-press on pre-START main map opens the same destination selection.
function mapHold(el,x,y){
 const e={button:0,pointerId:1,clientX:x,clientY:y}
 el.handlers.pointerdown(e)
 for(const [id,fn] of [...pressTimers]){pressTimers.delete(id);fn()}
 el.handlers.pointerup(e)
}
if(body.classList.contains('eco'))els.ecoToggle.onclick()
run('RideMap.live.setPoint({lat:35.7,lon:139.7},0,true);RideMap.sync()')
mapHold(els.liveCanvas,w*.7,h*.4)
assert.ok(els.navSearchDialog.open);assert.equal(els.navSelected.hidden,false);assert.equal(els.navPlace.textContent,'地図で指定した地点')
els.navClose.onclick()
assert.ok(!els.navSearchDialog.open)
run('begin(false)')
mapHold(els.liveCanvas,w*.7,h*.4)
assert.ok(!els.navSearchDialog.open)
run('stop("USER_BUTTON")')
// Navigation editing and reserved START do not depend on network or GPS.
t+=100000
els.routeEdit.onclick();assert.ok(els.routeEditor.open);els.routeAdd.onclick();assert.ok(els.navSearchDialog.open)
mapHold(els.navCanvas,w*.7,h*.4);assert.equal(els.navSelected.hidden,false);assert.equal(els.navPlace.textContent,'地図で指定した地点');els.navAddVia.onclick();assert.equal(els.navViaCount.textContent,'経由地 1')
els.navMapPick.onclick();els.navStart.onclick();assert.ok(run('NavUI.active'));assert.equal(run('NavUI.plan.via.length'),1);assert.equal(run('phase'),'waiting');assert.equal(els.start.textContent,'STOP')
run('stop("USER_BUTTON")');assert.equal(run('NavUI.active'),false);assert.equal(run('NavUI.plan.goal'),null);assert.equal(run('phase'),'');assert.ok(JSON.parse(store['blnav:recent']).length===1)
; (async()=>{
 // Save the ordered plan, rename with a long press, and round trip a shared course.
 {
  const original=JSON.parse(store['blnav:recent'])[0]
  assert.equal(original.plan.via.length,1)
  els.routeEdit.onclick();els.routeHistory.onclick()
  const first=()=>els.routeListItems.children[0].children[0]
  assert.ok(first().children[0].textContent.includes(original.address))
  first().onpointerdown({button:0,clientX:1,clientY:2})
  first().onpointermove({clientX:1,clientY:35})
  assert.ok(!els.courseMenu.open)
  first().onpointerdown({button:0,clientX:1,clientY:2})
  Array.from(pressTimers.values()).at(-1)()
  assert.ok(els.courseMenu.open)
  scope.prompt=()=> '山道コース'
  els.courseRename.onclick()
  assert.match(first().children[0].textContent,/山道コース/)
  els.routeListItems.children[0].children[1].onclick()
  els.courseExport.onclick()
  const file=downloads.pop()
  assert.equal(file.name,'山道コース.bikelogger.json')
  const data=JSON.parse(await file.blob.text())
  assert.deepEqual(data.plan,original.plan)
  assert.deepEqual(Object.keys(data).sort(),['format','plan','title','version'])
  async function load(obj){
   els.courseFile.files=[new Blob([JSON.stringify(obj)])]
   await els.courseFile.onchange()
  }
  for(const bad of [{version:2},{plan:{...data.plan,via:Array(10).fill(data.plan.goal)}},{plan:{...data.plan,goal:{...data.plan.goal,lat:100}}}]){
   await load({...data,...bad});assert.ok(els.routeListDialog.open);assert.equal(run('NavUI.plan.goal'),null)
  }
  await load(data)
  assert.ok(els.navSearchDialog.open);assert.equal(run('phase'),'')
  assert.match(els.navPlace.textContent,/山道コース/)
  els.navSetGoal.onclick()
  assert.deepEqual(JSON.parse(store['blnav:active']),original.plan)
  const other={...data,title:'海岸コース',plan:{...data.plan,via:[{...data.plan.goal,name:'港',lat:35},...data.plan.via],mode:'time'}}
  els.routeEdit.onclick();els.routeHistory.onclick();await load(other);els.navSetGoal.onclick()
  assert.deepEqual(JSON.parse(store['blnav:active']),other.plan)
  assert.deepEqual(JSON.parse(store['blnav:recent']).map(x=>x.title),['海岸コース','山道コース'])
  els.routeEdit.onclick();els.routeClear.onclick();els.routeClose.onclick()
 }
 // Drive a synthetic, non-networked route through the real navigation
 // controller. This fixture never enters the published app.
 const wait=()=>new Promise(resolve=>setImmediate(resolve))
 t+=100000
 run(`const testOrigin={lat:35.7,lon:139.7},testP=(x,y)=>({lat:testOrigin.lat+y/111195,lon:testOrigin.lon+x/(111195*Math.cos(testOrigin.lat*Math.PI/180))})
 const testLine=[testP(0,0),testP(0,100),testP(0,200),testP(0,250),testP(100,250),testP(250,250),testP(500,250)]
 const testDistances=[0];for(let i=1;i<testLine.length;i++)testDistances.push(testDistances[i-1]+BikeMap.distance(testLine[i-1],testLine[i]))
 const testRoute={points:testLine,distances:testDistances,turns:[{type:10,beginIndex:3,before:0,after:90,instruction:'右折'}],roadStops:[{shapeIndex:6,point:testLine.at(-1)}],seconds:180,km:.75}
 NavCore.calculate=async()=>testRoute
 NavUI.fix({...testOrigin,t:now()/1000,acc:5,speed:0},null,false)`)
 els.mainSearch.onclick();els.navMapPick.onclick();await wait()
 assert.match(els.navRouteStatus.textContent,/道路 0.8 km/)
 els.navStart.onclick();await wait()
 assert.equal(run('NavUI.active'),true)
 assert.equal(els.junctionCard.hidden,false);assert.equal(els.junctionDistance.textContent,'250m');assert.equal(els.junctionAngle.textContent,'90°')
 assert.equal(run('NavUI.weatherBlocked'),true)
 assert.ok(els.app.classList.contains('guiding')&&els.navSummary.classList.contains('progressBox'))
 assert.match(els.navRemaining.textContent,/^残り 750m\n到着 /)
 assert.equal(els.mapOverview.hidden,false)
 els.mapOverview.onclick();assert.equal(run('RideMap.live.follow'),false)
 els.mapFollow.onclick();assert.equal(run('RideMap.live.follow'),true)
 assert.equal(els.bikeInstrument.hidden,false);assert.equal(els.compactBike.hidden,true);assert.equal(els.navInstruction.hidden,true)
 els.junctionSwap.onclick();assert.ok(els.app.classList.contains('roadbook-primary'));assert.equal(els.junctionCard.parentNode,els.gauge);assert.equal(els.bikeInstrument.hidden,true);assert.equal(els.compactBike.hidden,false)
 run('speed=36;NavUI.sync()');assert.equal(els.navSpeed.textContent,'36 km/h');assert.ok(!els.navSpeed.hidden)
 els.gauge.handlers.pointerdown({clientX:150,clientY:100});els.gauge.handlers.pointerup({clientX:30,clientY:100})
 assert.equal(els.junctionCard.parentNode,els.junctionHost);assert.equal(els.bikeInstrument.hidden,false)
 els.navBikeJunction.onclick();assert.equal(els.compactBike.hidden,false);assert.equal(JSON.parse(store['blnav:roadbookPrimary']),true)
 els.mapExpand.onclick();assert.equal(els.junctionCard.parentNode,els.junctionHost);assert.equal(els.compactBike.hidden,true)
 els.mapExpand.onclick();assert.equal(els.junctionCard.parentNode,els.gauge)
 els.junctionPhoto.checked=true;els.junctionPhoto.onchange();assert.equal(JSON.parse(store['blnav:junctionSource']),'gsi_photo')
 els.ecoToggle.onclick();await wait();assert.ok(els.junctionCard.hidden&&!els.bikeInstrument.hidden);els.ecoToggle.onclick();await wait();assert.ok(!els.junctionCard.hidden)
 t+=1000;run('NavUI.fix({...testP(0,180),t:now()/1000,acc:5,speed:0},null,true)')
 assert.equal(els.junctionDistance.textContent,'70m')
 t+=7000;run('NavUI.sync()');assert.equal(els.junctionCard.hidden,true);assert.equal(els.start.textContent,'STOP')
 t+=1000;run('NavUI.fix({...testP(100,250),t:now()/1000,acc:5,speed:0},null,true)')
 assert.equal(els.junctionDistance.textContent,'400m');assert.equal(els.junctionAngle.textContent,'');assert.equal(els.junctionCard.hidden,false)
 run('stop("USER_BUTTON")');assert.equal(els.junctionCard.hidden,true);assert.equal(els.bikeInstrument.hidden,false)
 // Real controller: route R is a separate panel, not a replacement for junction.
 t+=100000
 run(`const arcp=(x,y)=>testP(x,y),arcPoints=[]
 for(let y=0;y<=500;y+=10)arcPoints.push(arcp(0,y))
 for(let a=.05;a<=Math.PI/2;a+=.05)arcPoints.push(arcp(100*(1-Math.cos(a)),500+100*Math.sin(a)))
 arcPoints.push(arcp(100,600));for(let x=110;x<=600;x+=10)arcPoints.push(arcp(x,600))
 const arcDistances=[0];for(let i=1;i<arcPoints.length;i++)arcDistances.push(arcDistances[i-1]+BikeMap.distance(arcPoints[i-1],arcPoints[i]))
 const arcRoute={points:arcPoints,distances:arcDistances,turns:[],roadStops:[{shapeIndex:arcPoints.length-1,point:arcPoints.at(-1)}],seconds:150,km:1.2}
 NavCore.calculate=async()=>arcRoute;NavUI.fix({...arcPoints[0],t:now()/1000,acc:5,speed:0},null,false)`)
 // Enable developer speech for BIKE only. Exercise the real tracker and speech guard.
 assert.equal(run('CurveUI.settings().speedVoice'),false)
 run('devEnabled=true')
 els.curveSpeedVoice.checked=true;els.curveSpeedVoice.onchange()
 assert.equal(run("CurveUI.settings('car').speedVoice"),false)
 assert.equal(run('CurveUI.settings().speedVoice'),true)
 // Enable optional experimental B switch, verify persistence and default setting.
 assert.equal(els.brakeGuideEnabled.checked,true)
 els.brakeGuideEnabled.checked=true;els.brakeGuideEnabled.onchange();assert.equal(store['blcurve:brake'],'true')
 els.curveParamsOpen.onclick();assert.ok(els.curveParams.open);els.curveBank.value='20';els.curveDecel.value='.2';els.curveReaction.value='1.5';els.curveReserve.value='0';els.curveParamsApply.onclick();assert.ok(!els.curveParams.open)
 els.mainSearch.onclick();els.navMapPick.onclick();await wait();els.navStart.onclick();await wait()
 assert.equal(run('NavUI.active'),true);assert.ok(els.curveCard.hidden&&!els.junctionCard.hidden)
 const navSpeak=run('Voice.navigation'),cues=[]
 scope.captureSpeed=(s,valid)=>{if(valid()&&s.startsWith('次のカーブ'))cues.push(s)}
 run('Voice.navigation=captureSpeed')
 t+=1000;run('NavUI.fix({...RouteCurves.at(arcRoute,RouteCurves.detect(arcRoute)[0].entry-100),t:now()/1000,acc:5,speed:36},null,true)')
 assert.equal(cues.length,1)
 scope.restoreSpeak=navSpeak;run('Voice.navigation=restoreSpeak')
 t+=1000;run('NavUI.fix({...RouteCurves.at(arcRoute,400),t:now()/1000,acc:5,speed:36},null,true)')
 assert.ok(!els.curveCard.hidden&&!els.junctionCard.hidden);assert.ok(els.mapSurface.classList.contains('with-curve'))
 els.navBikeGauge.onclick();assert.ok(!els.curveCard.hidden&&!els.junctionCard.hidden)
 els.radiusDisplayEnabled.checked=false;els.radiusDisplayEnabled.onchange();assert.ok(els.curveCard.hidden)
 els.radiusDisplayEnabled.checked=true;els.radiusDisplayEnabled.onchange()
 t+=1000;run('NavUI.fix({...RouteCurves.at(arcRoute,440),t:now()/1000,acc:5,speed:36},null,true)');assert.ok(!els.curveCard.hidden)
 t+=7000;run('NavUI.sync()');assert.ok(els.curveCard.hidden&&els.junctionCard.hidden)
 run('stop("USER_BUTTON")');assert.ok(els.curveCard.hidden);els.brakeGuideEnabled.checked=false;els.brakeGuideEnabled.onchange()
 // Replay navigation: only route endpoints, no live GPS or real recorder mutation.
 run(`uiOpenViewer();const replayRows=testLine.flatMap((p,i)=>[  ['2026-12-21',i*10,'live',12,36,0,p.lat,p.lon,5,60,1,1,0,0,0,.2].join(','),  ['2026-12-21',i*10+1,'live',-20,36,0,p.lat,p.lon,5,60,1,1,0,0,0,.2].join(',')]);  let replayRequests=0,replayEndpoints=null;NavCore.calculate=async(points)=>{replayRequests++;replayEndpoints=points;return testRoute};  openReplay({id:14,rows:replayRows})`)
 assert.equal(els.replayNav.disabled,false);assert.equal(run('replayRequests'),0)
 els.replayNav.checked=true;els.replayNav.onchange();await wait()
 assert.equal(run('replayRequests'),1);assert.equal(run('replayEndpoints.length'),2)
 assert.equal(els.replayJunction.hidden,false);assert.equal(els.replayJunctionDistance.textContent,'250m')
 assert.equal(run('NavUI.active'),false);assert.equal(run('phase'),'')
 els.replayVoice.checked=true;const before=spoken.length
 run('playTimer=99;drawReplay(20)')
 assert.ok(spoken.length>before)
 els.replayVoice.checked=false;els.replayVoice.onchange();run('drawReplay(20)')
 assert.equal(els.replayJunctionDistance.textContent,'50m');assert.equal(run('replayRequests'),1)
 // Seeking cancels navigation, does not make requests until play.
 run('pauseReplay();ReplayNav.reset();drawReplay(30)')
 assert.ok(els.replayJunction.hidden);assert.equal(run('replayRequests'),1)
 await run('ReplayNav.prepare()');assert.equal(run('replayRequests'),2)
 run('playTimer=99;drawReplay(61)')
 assert.match(els.replayNavStatus.textContent,/ゴール到着/);assert.equal(els.replayJunction.hidden,false);assert.equal(els.replayJunctionDistance.textContent,'到着');assert.equal(run('playTimer'),99);assert.equal(run('replay.t'),61)
 // OFF/close abort and clear; network failure never prevents replay.
 els.replayNav.checked=false;els.replayNav.onchange();assert.equal(run('RideMap.replayView.plan.length'),0)
 run('pauseReplay();drawReplay(0);NavCore.calculate=async()=>{throw Error("offline")}')
 els.replayNav.checked=true;els.replayNav.onchange();await wait()
 assert.match(els.replayNavStatus.textContent,/GPS・BANK再生は可能/);run('drawReplay(10)');assert.equal(run('replay.t'),10)
 els.replayNav.checked=false;els.replayNav.onchange()
 run('let finishPending=null;NavCore.calculate=()=>new Promise(resolve=>{finishPending=resolve})')
 els.replayNav.checked=true;els.replayNav.onchange();assert.match(els.replayNavStatus.textContent,/ルート計算中/)
 els.viewer.close();run('finishPending(testRoute)');await wait()
 assert.equal(run('replay'),null);assert.ok(els.replayNav.disabled);assert.ok(els.replayJunction.hidden);assert.equal(run('RideMap.replayView.plan.length'),0)
 // Replay uses the same R detector without touching the live recorder.
 run(`uiOpenViewer();NavCore.calculate=async()=>arcRoute;const arcReplayRows=[0,390,420,450,500,600,800,arcDistances.at(-1)].map((m,i)=>{const p=RouteCurves.at(arcRoute,m);return ['2026-12-21',i*10,'live',0,36,0,p.lat,p.lon,5,60,1,1,0,0,0,0].join(',')});openReplay({id:15,rows:arcReplayRows})`)
 els.replayNav.checked=true;els.replayNav.onchange();await wait()
 run('drawReplay(20)');assert.ok(!els.replayCurve.hidden&&!els.replayJunction.hidden);assert.ok(els.viewerMap.classList.contains('with-curve'));assert.equal(run('NavUI.active'),false)
 els.viewer.close();assert.ok(els.replayCurve.hidden&&els.replayJunction.hidden)
 // Import a synthetic native binary pack through the same Settings file input.
 const f=Buffer.alloc(4+16+4+8+2)
 f.writeInt16BE(40,0);f.writeUInt16BE(2,2);f.writeInt32BE(34700000,4);f.writeInt32BE(137720000,8);f.writeInt32BE(34700500,12);f.writeInt32BE(137720000,16)
 f.writeInt16BE(400,20);f.writeUInt16BE(1,22);f.writeInt32BE(34700500,24);f.writeInt32BE(137720000,28)
 const f2=Buffer.from(f.subarray(0,20));f2.writeInt16BE(50);f2.writeInt32BE(34700500,4);f2.writeInt32BE(34701000,12)
 const main=Buffer.concat([f.subarray(0,-2),f2,Buffer.alloc(2)])
 const approach=Buffer.alloc(18);approach[0]=2;approach.writeInt32BE(34700500,1);approach.writeInt32BE(137720000,5);approach.writeInt32BE(34700000,9);approach.writeInt32BE(137720000,13)
 const head=Buffer.alloc(13);head.write('BLTR1');head.writeUInt32BE(main.length,5);head.writeUInt32BE(approach.length,9)
 const pack=Buffer.concat([head,main,approach])
 await els.trafficImport.onchange({target:{files:[{size:pack.length,arrayBuffer:async()=>pack.buffer.slice(pack.byteOffset,pack.byteOffset+pack.byteLength)}],value:'pack'}})
 assert.match(els.trafficDataStatus.textContent,/今回のみ利用/);assert.equal(els.trafficSpeedEnabled.checked,true)
 run('begin(false)');t+=1000;run('NavUI.fix({lat:34.7001,lon:137.72,acc:4,speed:36,t:now()/1000},0,true)')
 assert.ok(els.trafficSpeed.hidden)
 t+=1000;run('NavUI.fix({lat:34.70015,lon:137.72,acc:4,speed:36,t:now()/1000},0,true)')
 assert.equal(els.trafficSpeed.textContent,'40');assert.ok(!els.trafficSpeed.hidden);assert.ok(!els.junctionCard.hidden);assert.equal(els.junctionAngle.textContent,'止まれ（推定）')
 assert.equal(els.stopAlert.textContent,'一時停止 39m');assert.ok(!els.stopAlert.hidden)
 assert.equal(spoken.at(-1).text,'とまれ');spoken.at(-1).onstart();spoken.at(-1).onend()
 assert.equal(els.guideBanner.textContent,'一時停止に注意');assert.match(els.trafficReview.textContent,/発声開始 1回/)
 t+=1000;run('NavUI.fix({lat:34.70015,lon:137.72,acc:4,speed:0,t:now()/1000},null,true)')
 assert.ok(!els.trafficSpeed.hidden);assert.ok(!els.junctionCard.hidden)
 assert.ok(!els.stopAlert.hidden);assert.equal(els.stopAlert.textContent,"一時停止 39m")
 const startCount=spoken.length
 for(const lat of [34.7006,34.7007,34.7008]){
  t+=1000;run('NavUI.fix({lat:'+lat+',lon:137.72,acc:4,speed:36,t:now()/1000},0,true)')
 }
 assert.equal(els.trafficSpeed.textContent,'50');assert.equal(spoken.length,startCount+1)
 assert.equal(spoken.at(-1).text,'50キロ規制です')
 t+=4000;run('NavUI.sync()');assert.ok(els.trafficSpeed.hidden);run('stop("USER_BUTTON")')
 console.log('Traffic UI: native pack import, non-nav sign/roadbook, stopped speed and stale GPS passed')
 // Android ZIP is opened without mutating any live recorder or inventing
 // interpolated GPS fixes for BANK-only samples.
 run('uiOpenViewer()')
 const archive=run(`RideZip.pack({'gps.csv':'time_ms,lat,lon,speed_kmh,accuracy_m,bearing_deg,elapsed_us\\n0,34.7,137.7,30,4,0,5000000\\n1000,34.7001,137.7,40,4,0,6000000\\n3000,34.7002,137.7,30,4,0,8000000\\n','bank.csv':'time_us,bank_deg,axis_mode,axis_confidence,event\\n5000000,12,A,.8,SAMPLE\\n5500000,-25,A,.8,SAMPLE\\n'})`)
 await els.logFileInput.onchange({target:{files:[{name:'BikeLogger_test.zip',size:archive.length,arrayBuffer:async()=>archive.buffer.slice(archive.byteOffset,archive.byteOffset+archive.byteLength)}],value:'archive'}})
 assert.equal(els.viewerFile.textContent,'BikeLogger_test.zip');assert.equal(els.viewerBank.textContent,'12.0°');assert.equal(run('replay.points.length'),3);assert.equal(run('replay.bankPoints.length'),2);assert.equal(run('phase'),'')
 rates[0].onclick();els.play.onclick();t+=500;intervals.get(run('playTimer')).fn();assert.equal(els.viewerBank.textContent,'-25.0°');assert.equal(run('RideMap.replayView.point.lat'),34.7);els.play.onclick();assert.equal(run('playTimer'),null)
 run('drawReplay(3)');assert.equal(els.viewerBank.textContent,'ZERO待')
 els.manageLog.onclick()
 const bad=new Uint8Array([80,75,0])
 await els.logFileInput.onchange({target:{files:[{name:'bad.zip',size:bad.length,arrayBuffer:async()=>bad.buffer}],value:'bad'}})
 assert.match(els.logImportStatus.textContent,/読込失敗/);assert.equal(els.viewerFile.textContent,'BikeLogger_test.zip');assert.equal(run('replay.points.length'),3)
 els.viewer.close();assert.equal(run('replay'),null)
 console.log('LogViewer ZIP: direct import, native sign, independent GPS/BANK timing, failed import preserves replay passed')
 // CAR uses the same real controller, but never reuse a BIKE costing result.
 t+=100000;run("let carRequests=[];NavCore.calculate=async(...args)=>{carRequests.push(args[5]);return testRoute};NavUI.fix({...testOrigin,t:now()/1000,acc:4,speed:0},null,false)")
 els.mainSearch.onclick();els.navMapPick.onclick();await wait()
 assert.equal(run('carRequests.at(-1)'),'bike')
 els.navSetGoal.onclick();assert.ok(run('RideMap.live.plan.length')>0)
 car.onclick();assert.ok(run('NavUI.plan.goal'));assert.equal(run('RideMap.live.plan.length'),0);assert.equal(run('RideMap.live.vehicle'),'car')
 // CAR search is available, including crosshair / long press, and the
 // motorcycle-only profile cannot be chosen for a CAR request.
 t+=2000;run('NavUI.selectFromMainMap(testLine.at(-1))');assert.equal(els.navCurvy.disabled,true);await wait()
 assert.equal(run('carRequests.at(-1)'),'car');assert.match(els.navRouteStatus.textContent,/道路/)
 let motionRequests=0,watchCalls=0,clearCalls=0,gpsCallback=null
 scope.window.DeviceMotionEvent={requestPermission:()=>{motionRequests++;return Promise.resolve('denied')}}
 scope.navigator.geolocation={watchPosition:cb=>{watchCalls++;gpsCallback=cb;return 77},clearWatch:()=>clearCalls++}
 els.navStart.onclick();await wait()
 assert.ok(run('NavUI.active'));assert.equal(run('r.vehicle'),'car');assert.equal(run('session'),null)
 assert.equal(motionRequests,1);assert.equal(watchCalls,1);assert.ok(gpsCallback)
 assert.equal(els.junctionCard.parentNode,els.gauge);assert.ok(!els.compactCar.hidden&&els.compactBike.hidden)
 assert.ok(els.carInstrument.hidden);assert.equal(els.brakeGuideEnabled.disabled,true)
 els.junctionSwap.onclick();assert.equal(els.junctionCard.parentNode,els.junctionHost);assert.ok(!els.carInstrument.hidden)
 assert.equal(store['blnav:roadbookPrimaryCar'],undefined,'temporary swap keeps CAR default')
 assert.equal(els.navCarJunction.attrs['aria-pressed'],'true')
 assert.equal(JSON.parse(store['blnav:roadbookPrimary']),false)
 els.navCarJunction.onclick();assert.ok(!els.compactCar.hidden)
 t+=1000;const carStart=run('testLine[2]');gpsCallback({coords:{latitude:carStart.lat,longitude:carStart.lon,accuracy:4,speed:10,heading:null},timestamp:100})
 run('tick()');assert.equal(els.compactCarSpeed.textContent,'36 km/h');assert.equal(run('bank'),null)
 assert.equal(run('r.samples'),0);assert.equal(run('r.points'),1);assert.equal(run('phase'),'live')
 assert.ok(run('r.normal.rows.join("").includes("CAR GPS")'))
 t+=1000;const carGoal=run('testLine.at(-1)');gpsCallback({coords:{latitude:carGoal.lat,longitude:carGoal.lon,accuracy:4,speed:0,heading:null},timestamp:101})
 t+=1000;gpsCallback({coords:{latitude:carGoal.lat,longitude:carGoal.lon,accuracy:4,speed:0,heading:null},timestamp:102})
 assert.equal(run('NavUI.active'),false);assert.equal(run('phase'),'live');assert.match(els.navInstruction.textContent,/案内完了/)
 assert.equal(els.junctionCard.hidden,false);assert.equal(els.junctionDistance.textContent,'到着')
 assert.equal(els.junctionCard.parentNode,els.gauge);assert.equal(els.compactCar.hidden,false)
 t+=15000;gpsCallback({coords:{latitude:carGoal.lat,longitude:carGoal.lon+.0001,accuracy:4,speed:0,heading:null},timestamp:103})
 assert.equal(els.junctionCard.hidden,false);assert.ok(run("RideMap.live.planPins.some(p=>p.label==='G')&&RideMap.live.plan.length>1"))
 els.junctionSwap.onclick();assert.equal(els.junctionCard.parentNode,els.junctionHost)
 run('stop("USER_BUTTON")');assert.equal(clearCalls,1);assert.equal(run('phase'),'');assert.equal(run('NavUI.plan.goal'),null)
 run("openReplay({vehicle:'car',points:[{t:0,speed:0},{t:4,speed:10}],carPoints:[{t:1,g:-.12,right:.34}]});drawReplay(1.2)")
 assert.match(els.values.textContent,/前後 -0.12 G　左右 0.34 G/)
 run('drawReplay(2)');assert.doesNotMatch(els.values.textContent,/0.34 G/)
 run('closeReplay()')
 // CAR normal CSV is replayable without a BANK image or BIKE routing.
 run(`uiOpenViewer();openReplay({id:16,rows:testLine.map((p,i)=>['2026-12-21',i*10,'CAR GPS','',36,0,p.lat,p.lon,4].join(','))})`)
 assert.equal(run('replay.vehicle'),'car');assert.ok(els.viewerTirePanel.hidden);assert.match(els.values.textContent,/CAR GPS/)
 assert.equal(run('RideMap.replayView.vehicle'),'car')
 els.replayNav.checked=true;els.replayNav.onchange();await wait();assert.equal(run('carRequests.at(-1)'),'car');rates[0].onclick();els.play.onclick();t+=12000;intervals.get(run('playTimer')).fn();assert.equal(run('replay.t'),12);assert.equal(els.elapsed.textContent,'00:00:12');els.replayStop.onclick();assert.equal(run('replay.t'),0)
 els.viewer.close();delete scope.window.DeviceMotionEvent;delete scope.navigator.geolocation
 bike.onclick();assert.equal(els.brakeGuideEnabled.disabled,false);assert.equal(run('RideMap.live.vehicle'),'bike')
 // Normal log list reads both legacy localStorage rows and IndexedDB chunks.
 const testId=4090000000000,legacyId=testId-10000,carId=testId-20000,testRows=['2026-12-21,0,live,0,12,0,,,,60,1,1,0,0,0,.2','2026-12-21,4,live,20,15,0,,,,60,2,1,0,0,0,.3']
 const carRows=['2026-12-21,0,CAR GPS,,36,0,35.7,139.7,4','2026-12-21,4,CAR GPS,,40,44,35.7004,139.7,4']
 for(const info of [{id:testId,seconds:4,normalLog:true,rowCount:2,points:8,vehicle:'bike',detailEnabled:true,detailCount:2,detailHeader:'elapsed_s,raw_ax'},{id:legacyId,seconds:4,rows:testRows,points:0,vehicle:'bike'},{id:carId,seconds:4,normalLog:true,rowCount:2,points:2,vehicle:'car'}]){
  const key='blweb1:'+info.id;scope.localStorage[key]=store[key]=JSON.stringify(info)
 }
 scope.testChunks=[{text:testRows.join('\r\n')+'\r\n',count:2}]
 scope.testCarChunks=[{text:carRows.join('\r\n')+'\r\n',count:2}]
 scope.testDetailChunks=[{text:'0,9.81\r\n4,9.73\r\n',count:2}]
 run('DetailStore.driver.read=async id=>id===-4090000000000?testChunks:id===-4089999980000?testCarChunks:id===4090000000000?testDetailChunks:[]')
 els.viewerOpen.onclick()
 await wait();assert.equal(run("replay?.end"),4);assert.ok(els.logListPanel.hidden);els.manageLog.onclick();assert.ok(!els.logListPanel.hidden)
 const findRow=(id)=>els.logs.children.find(e=>e.children[0]?.textContent.startsWith(new Date(id).toLocaleString('ja-JP'))&&e.children[0]?.children.some(b=>b.textContent==='再生'))
 for(const id of [testId,legacyId,carId]){
  // Locate the actual log-list button by its displayed timestamp.
  const btn=findRow(id).children[0].children.find(b=>b.textContent==='再生')
  await btn.onclick();assert.equal(run('replay.end'),4);assert.equal(els.logListPanel.hidden,true);assert.equal(run('replay.vehicle'),id===carId?'car':'bike')
  rates[0].onclick();els.play.onclick();t+=1000;intervals.get(run('playTimer')).fn()
  assert.equal(els.elapsed.textContent,'00:00:01');assert.equal(run('replay.t'),1)
  els.replayStop.onclick();els.manageLog.onclick()
  const actions=findRow(id).children[0].children
  assert.ok(!actions.some(b=>/CSV/.test(b.textContent)))
  const zip=actions.find(b=>b.textContent.startsWith('ZIP'));assert.ok(zip)
  const saving=zip.onclick();assert.ok(zip.disabled);assert.match(zip.textContent,/作成中/);await saving;assert.equal(zip.disabled,false)
  const archive=downloads.at(-1);assert.equal(archive.name,'BikeLoggerWeb_'+id+'.zip');assert.ok(archive.blob instanceof Blob)
  const zipBytes=new Uint8Array(await archive.blob.arrayBuffer()),entries=require('./ride-zip').extract(zipBytes,['web.csv','detail.csv','info.csv'])
  assert.ok(entries['web.csv']);assert.equal(!!entries['detail.csv'],id===testId)
  if(id===testId)assert.equal(entries['detail.csv'],'elapsed_s,raw_ax\r\n0,9.81\r\n4,9.73\r\n')
 }
 assert.throws(()=>run('openReplay({id:1,points:3,rows:[]})'),/有効な走行データがありません/)
 els.viewer.close()
 // With no route and no traffic alert, the saved main map still follows the rider.
 const nonNavFix=()=>{t+=1000;run('NavUI.fix({lat:34.7,lon:137.72,acc:4,speed:36,t:now()/1000},0,true);NavUI.sync()')}
 els.navBikeJunction.onclick();els.navCarGauge.onclick()
 for(const pick of [bike,car]){
  pick.onclick();run('begin(false)');nonNavFix()
  assert.equal(run('NavUI.active'),false)
  assert.equal(els.app.classList.contains('roadbook-primary'),pick===bike)
  assert.equal(els.junctionDistance.textContent,'')
  assert.equal(els.junctionAngle.textContent,'')
  assert.ok(run('NavUI.toggleRoadbookPage()'));nonNavFix()
  assert.equal(els.app.classList.contains('roadbook-primary'),pick===car)
  assert.equal(store['blnav:roadbookPrimary'],'true')
  assert.equal(store['blnav:roadbookPrimaryCar'],'false')
  run('stop("USER_BUTTON");begin(false)');nonNavFix()
  assert.equal(els.app.classList.contains('roadbook-primary'),pick===bike)
  t+=7000;run('NavUI.sync()');assert.ok(els.junctionCard.hidden)
  run('stop("USER_BUTTON")')
 }
 console.log('Log list buttons: saved IndexedDB/legacy replay plus combined ZIP export for BIKE, CAR and detail')
 console.log('CAR: vehicle-specific route cache, GPS-only START, arrival without STOP, independent roadbook, CSV replay and BIKE switch passed')
 console.log('UI: native replay tire geometry and signed text, independent replay route, voice, scrub, arrival, offline; live route and roadbook regression passed')

// Narrow and main roadbooks share the same drawing code. Check measured
// text positions independently of the turn shape and label lengths.
for(const [width,height] of [[176,120],[218,140],[280,250]]){
 const labels=[],card=run('CurveUI.live')
 const before={ctx:card.ctx,canvas:card.canvas,data:card.data}
 card.canvas={getBoundingClientRect:()=>({width,height})}
 card.ctx=new Proxy({measureText:()=>({width:85}),fillText(value,x,y){labels.push({value,x,y,size:parseFloat(this.font.split(' ')[1])})}},{get:(o,k)=>o[k]??noop})
 card.data={shape:[[.5,.9],[.5,.5],[.8,.1]],radius:130,distance:125,brakeDistance:101}
 card.draw()
 const [b,m,radius]=labels
 assert.equal(m.x,width/2)
 assert.equal(m.value,'125m')
 assert.equal(b.size,24)
 assert.ok(radius.size>=30)
 assert.ok(b.y+b.size/2<radius.y-radius.size/2)
 assert.ok(radius.y+radius.size/2<m.y-m.size/2)
 assert.ok(m.y+m.size/2<height)
 Object.assign(card,before)
}

// Physical mounting direction and the browser's own rotation are independent.
assert.ok(html.indexOf('id="language"')>html.indexOf('id="voiceEnabled"'))
assert.ok(!els.inverted)
function holdMount(x,y,z,ms){
 for(let i=0;i<=ms;i+=50){t+=50;run('observeMount({x:'+x+',y:'+y+',z:'+z+'},now())')}
}
for(const mode of ['bike','car']){
 run("phase='';vehicle='"+mode+"';preview=false;mount.accepted=null;releaseMount()")
 holdMount(0,-9.8,0,850)
 assert.equal(run('frameAngle()'),0)
 holdMount(0,-9.8,0,0)
 assert.equal(run('frameAngle()'),2)
 assert.ok(body.classList.contains('inverted'))
 holdMount(0,0,9.8,1500)
 holdMount(7,7,0,1500)
 holdMount(0,20,0,1200)
 assert.equal(run('frameAngle()'),2)
 scope.window.screen.orientation.angle=180
 run('refreshMount()')
 assert.ok(!body.classList.contains('inverted'))
 scope.window.screen.orientation.angle=0
 run('refreshMount();r={demo:false};mountFix({accuracy:32,speed:20},0);mountFix({accuracy:5,speed:20},5000);mountFix({accuracy:5,speed:4},0)')
 assert.equal(run('mount.locked'),null)
 run('mountFix({accuracy:5,speed:4},0);mountFix({accuracy:3,speed:0},0)')
 holdMount(0,9.8,0,2400)
 assert.equal(run('frameAngle()'),2)
 scope.window.screen.orientation.angle=90
 run('refreshMount()')
 assert.equal(run('displayTurnQ'),1)
 scope.window.screen.orientation.angle=0
 run('releaseMount()')
 holdMount(-9.8,0,0,1500)
 assert.equal(run('displayTurnQ'),3)
 holdMount(9.8,0,0,2200)
 assert.equal(run('displayTurnQ'),1)
 run('mountFix({accuracy:20,speed:10},0)')
 assert.equal(run('mount.locked'),1)
}
// Settings stay in a full viewport shell, with both exits outside the scroller.
const settingsHtml=markup.split('<dialog id="preferences"')[1].split('</dialog>')[0]
assert.match(settingsHtml,/<div class="settingsFrame">\s*<form method="dialog"[^>]*>[^]*aria-label="戻る"[^]*aria-label="設定を閉じる"[^]*<\/form>\s*<div class="settingsBody" id="settingsScroll">/)
const layoutCss=fs.readFileSync('ui.css','utf8')
assert.match(layoutCss,/body dialog#preferences.fullDialog\{[^}]*transform:none/)
assert.match(layoutCss,/\.settingsFrame>\.settingsBody\{[^}]*overflow-y:auto/)
assert.match(layoutCss,/body.turnRight \.settingsFrame\{[^}]*rotate\(90deg\) translateY\(-100%\)/)
assert.match(layoutCss,/body.turnLeft \.settingsFrame\{[^}]*rotate\(-90deg\) translateX\(-100%\)/)
const panel=els.settingsScroll
panel.clientHeight=200
for(const turn of [1,3,0]){
 run('displayTurnQ='+turn)
 panel.scrollTop=160
 const touch=(x,slider=false)=>({target:{closest:()=>slider},touches:[{clientX:x,clientY:90}],cancelable:true,preventDefault:noop})
 panel.handlers.touchstart(touch(100))
 panel.handlers.touchmove(touch(160))
 assert.equal(panel.scrollTop,turn===1?220:turn===3?100:160)
 panel.handlers.touchend()
 const after=panel.scrollTop
 panel.handlers.touchstart(touch(100,true));panel.handlers.touchmove(touch(200))
 assert.equal(panel.scrollTop,after)
 els.settingsDown.onclick();assert.equal(panel.scrollTop,after+158)
 els.settingsUp.onclick();assert.equal(panel.scrollTop,after)
}
run("phase='';r={id:7654,rows:['2026-12-31,0,CAR GPS']};showSavedRide(r)")
assert.equal(els.rideSaved.hidden,false)
assert.match(els.savedInfo.textContent,/保存先にZIP保存/)
await els.savedRetry.onclick()
assert.match(els.savedInfo.textContent,/ダウンロード/)
assert.equal(els.savedDownload.disabled,false)
await els.savedDownload.onclick()
assert.equal(downloads.at(-1).name,'BikeLoggerWeb_7654.zip')
run('LogFolder.reserve=x=>async make=>x.id===7654&&(await make()).blob.size>0')
await els.savedRetry.onclick()
assert.equal(els.savedInfo.textContent,'保存完了')
assert.equal(els.savedRetry.hidden,true)
els.savedClose.onclick();assert.equal(els.rideSaved.hidden,true)
console.log('Mount hysteresis, departure, OS compensation and language control OK')
 })().catch(e=>{console.error(e);process.exitCode=1})
