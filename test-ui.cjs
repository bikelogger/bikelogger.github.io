'use strict'
// Real HTML IDs and control bindings exercised in a small DOM test double.
// This is not a substitute for rendering in Android/iOS browsers.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync('index.html','utf8'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
assert.equal(new Set(ids).size,ids.length,'unique IDs')
let t=1,w=360,h=200,pressTimers=new Map(),timerId=0
const noop=()=>{}
function element(){
 const attrs={},classes=new Set(),handlers={}
 return {attrs,handlers,style:{},dataset:{},hidden:false,checked:false,disabled:false,textContent:'',innerHTML:'',
  classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle(c,b){if(b===undefined)b=!classes.has(c);if(b)classes.add(c);else classes.delete(c);return b}},
  getContext:()=>new Proxy({},{get:()=>noop}),getBoundingClientRect:()=>({left:0,top:0,width:w,height:h}),
  setAttribute:(k,v)=>attrs[k]=String(v),getAttribute:k=>attrs[k],addEventListener:(k,f)=>handlers[k]=f,
  append:noop,replaceChildren:noop,showModal(){this.open=true},close(){this.open=false;handlers.close?.()},querySelectorAll:()=>[]}
}
const els=Object.fromEntries(ids.map(id=>[id,element()]))
els.gps.checked=els.keepScreen.checked=true
const bike=element(),car=element();bike.dataset.vehicle='bike';car.dataset.vehicle='car'
const rates=[1,4,16].map(v=>{const e=element();e.dataset.rate=String(v);return e})
const ranges=[.25,.5,1].map(v=>{const e=element();e.value=String(v);return e})
const art=element();art.setAttribute('href','data:image/webp;base64,abc')
const body=element(),theme=element(),store={},spoken=[]
const synth={speak(u){spoken.push(u)},cancel(){},getVoices(){return [{lang:'ja-JP',localService:true}]}}
function Utterance(text){this.text=text}
const scope={AbortController,fetch:async()=>{throw Error('offline test')},performance:{now:()=>t},document:{hidden:false,body,documentElement:element(),getElementById:id=>els[id]||null,querySelectorAll:q=>q==='[data-vehicle]'?[bike,car]:q==='[data-rate]'?rates:q==='[name=gRange]'?ranges:[],querySelector:q=>q==='#bikeInstrument image'?art:q==='meta[name="theme-color"]'?theme:null,createElement:element,createTextNode:noop,addEventListener:noop},window:{speechSynthesis:synth,SpeechSynthesisUtterance:Utterance,addEventListener:noop,removeEventListener:noop,screen:{orientation:{angle:0}}},navigator:{},localStorage:{setItem(k,v){store[k]=v},getItem(k){return store[k]??null}},setInterval:noop,clearInterval:noop,setTimeout:(fn,ms)=>{if(ms===550){pressTimers.set(++timerId,fn);return timerId}},clearTimeout:id=>pressTimers.delete(id),requestAnimationFrame:f=>f(),alert:noop}
const run=s=>vm.runInNewContext(s,scope)
for(const file of ['attitude.js','android-bank.js','detail-store.js','android-session.js','bank-voice.js','radius.js','voice.js','ride.js','map.js','replay-graph.js','tire-outline.js','ui.js','map-ui.js','nav-core.js','nav-ui.js'])run(fs.readFileSync(file,'utf8'))
assert.equal(els.start.disabled,false);assert.equal(els.bikeInstrument.hidden,false);assert.equal(els.carInstrument.hidden,true)
assert.equal(els.bikeSky.attrs.viewBox,'0 0 360 200')
w=380;h=280;run('render()');assert.equal(els.bikeSky.attrs.viewBox,'0 0 380 280')
car.onclick();assert.ok(els.start.disabled);assert.ok(!els.carInstrument.hidden);assert.ok(els.bikeInstrument.hidden)
run('startLogging()');assert.equal(run('phase'),'')
run('begin(true)');assert.equal(run('phase'),'demo');assert.equal(els.start.disabled,false);assert.ok(car.disabled)
t+=1000;run('tick()');assert.match(els.carForward.textContent,/G$/);assert.equal(els.start.textContent,'STOP')
run('stop("test")');assert.equal(els.start.disabled,true);assert.ok(!car.disabled)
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
els.ecoToggle.onclick();assert.ok(body.classList.contains('eco'));assert.equal(els.displayButton.textContent,'ECO')
els.nightToggle.onclick();assert.ok(body.classList.contains('dark'))
els.mapExpand.onclick();assert.ok(els.app.classList.contains('map-expanded'));els.mapExpand.onclick();assert.ok(!els.app.classList.contains('map-expanded'))
run('uiOpenViewer()');assert.ok(els.viewer.open);assert.equal(els.logListPanel.hidden,false)
run('openReplay({id:12,rows:["2026-12-21,0,live,10,12,0,,,,60,1,1,0,0,0,.2","2026-12-21,1,live,-20,12,0,,,,60,2,1,0,0,0,.2"]})')
assert.ok(!els.viewerTirePanel.hidden);assert.equal(els.logListPanel.hidden,true);assert.ok(els.replayMap.hidden);assert.equal(els.seek.hidden,false)
run('openReplay({id:13,rows:["2026-12-21,0,live,10,25,0,35.7,139.7,4,60,1,1,0,0,0,.2","2026-12-21,5,live,-20,30,44,35.7004,139.7,4,60,2,1,0,0,0,.2"]})')
assert.equal(els.replayMap.hidden,false);assert.equal(els.seek.hidden,true);assert.match(els.graphAxis.textContent,/表示幅/);els.replayPlus.onclick();els.viewerMapSource.onclick();assert.match(els.viewerMapSource.textContent,/地理院/);run('drawReplay(5)')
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
els.gps.checked=false;els.gps.onchange()
els.routeEdit.onclick();assert.ok(els.routeEditor.open);els.routeAdd.onclick();assert.ok(els.navSearchDialog.open)
mapHold(els.navCanvas,w*.7,h*.4);assert.equal(els.navSelected.hidden,false);assert.equal(els.navPlace.textContent,'地図で指定した地点');els.navAddVia.onclick();assert.equal(els.navViaCount.textContent,'経由地 1')
els.navMapPick.onclick();els.navStart.onclick();assert.ok(run('NavUI.active'));assert.equal(run('NavUI.plan.via.length'),1);assert.equal(run('phase'),'waiting');assert.equal(els.start.textContent,'STOP')
run('stop("USER_BUTTON")');assert.equal(run('NavUI.active'),false);assert.equal(run('NavUI.plan.goal'),null);assert.equal(run('phase'),'');assert.ok(JSON.parse(store['blnav:recent']).length===1)
console.log('UI markup, both vehicle layouts, CAR preview guard, START/STOP, ECO/night, map expand and LogViewer controls OK')
