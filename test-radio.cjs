'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync('radio.js','utf8'),voice=fs.readFileSync('voice.js','utf8')
const markup=fs.readFileSync('index.html','utf8')
const station={name:'Test Radio',url_resolved:'https://station.example/live',bitrate:32,codec:'MP3',countrycode:'JP',languagecodes:'ja',homepage:'https://station.example/'}
const tick=()=>new Promise(r=>setImmediate(r))
function setup({ios=false,saved=false,local}={}){
 const nodes={},events={},store={},calls=[],audio=[],timers=new Map(),speech=[]
 let i=0,blocked=false
 if(local!==undefined)store['blradio:local']=String(local)
 if(saved)store['blradio:station']=JSON.stringify(station)
 const element=()=>({parentElement:{},children:[],dataset:{},value:'',textContent:'',hidden:false,checked:false,events:{},
  showModal(){this.open=true},scrollIntoView(){this.scrolled=true},setAttribute(k,v){this[k]=v},replaceChildren(){this.children=[]},append(o){this.children.push(o)},removeAttribute(k){delete this[k]},addEventListener(k,f){this.events[k]=f}})
 for(const [,id] of markup.matchAll(/\bid="([^"]+)"/g))nodes[id]=element()
 class Audio{
  constructor(){this.events={};this.volume=1;this.muted=false;audio.push(this)}
  play(){this.started=true;return blocked?Promise.reject({name:'NotAllowedError'}):Promise.resolve()}
  pause(){this.paused=true}
  load(){}
  removeAttribute(k){delete this[k]}
  addEventListener(k,f){this.events[k]=f}
  emit(k){this.events[k]?.()}
 }
 class BankSectionVoice{reset(){}}
 const synth={speak:u=>speech.push(u),cancel(){}}
 const keys={},gps={},rotation={value:''}
 const mediaSession={setActionHandler:(k,v)=>keys[k]=v}
 const geolocation={watchPosition(f,err){gps.send=(lat,lon)=>f({timestamp:Date.now(),coords:{latitude:lat,longitude:lon,accuracy:10}});gps.error=err;return 7},clearWatch(){gps.cleared=true}}
 const nearby=[0,.15,.7,3].map((offset,i)=>({...station,name:'Local '+i,geo_lat:35+offset,geo_long:137,url_resolved:'https://local.example/'+i}))
 const scope={MediaMetadata:class{constructor(x){Object.assign(this,x)}},URL,URLSearchParams,AbortController,Audio,BankSectionVoice,performance:{now:()=>0},navigator:{mediaSession,geolocation,userAgent:ios?'iPhone':'Android'},
  document:{body:{classList:{contains:k=>k===rotation.value}},getElementById:id=>nodes[id],createElement:element},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},
  window:{addEventListener:(k,f)=>events[k]=f,speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text}}},
  fetch:async url=>{calls.push(url);if(url.includes('/servers'))return {ok:true,json:async()=>[{name:'test.api.radio-browser.info'},{name:'unsafe.example'}]}
   if(url.includes('test.api.'))throw Error('mirror offline')
   if(url.includes('limit=3000'))return {ok:true,json:async()=>[station,...nearby]}
   if(url.includes('tag=jazz'))return {ok:true,json:async()=>[station]}
   return {ok:true,json:async()=>[station,station,...(url.includes('name=Other')?[{...station,name:'Other Radio (24 kbps)',bitrate:24,url_resolved:'https://low.example/x'},{...station,name:'Other Radio',bitrate:0,url_resolved:'https://unknown.example/x'}]:[]),{...station,url_resolved:'http://insecure.example/x'},{...station,name:'Other Radio',bitrate:128,url_resolved:'https://high.example/x'},{...station,codec:'OGG',url_resolved:'https://ogg.example/x'},{...station,hls:1,url_resolved:'https://hls.example/x'}]}},
  setTimeout:(f,ms)=>{timers.set(++i,{f,ms});return i},clearTimeout:id=>timers.delete(id)}
 const ctx=vm.createContext(scope),run=s=>vm.runInContext(s,ctx)
 run(source);run(voice)
 function fire(ms){const item=[...timers].find(([,t])=>t.ms===ms);assert.ok(item,'timer '+ms);timers.delete(item[0]);item[1].f()}
 return {keys,mediaSession,gps,rotation,run,nodes,calls,audio,store,speech,fire,events,blocked:()=>blocked=true}
}
(async()=>{
 let t=setup()
 assert.equal(t.nodes.radioLocal.checked,true)
 assert.equal(t.calls.length,0)
 t=setup({local:false})
 assert.equal(t.nodes.radioLocal.checked,false)
 assert.equal(t.calls.length,0);assert.equal(t.audio.length,0)
 assert.equal(t.nodes.radioPlay.disabled,true)
 t.nodes.radioPanel.open=true;t.nodes.radioPanel.events.toggle();await tick()
 assert.equal(t.calls.length,3)
 assert.doesNotMatch(t.calls[2],/bitrateMax/);assert.match(t.calls[2],/is_https=true/)
 assert.equal(t.nodes.radioStation.children.length,3,'duplicates, HTTP, unsupported codec and HLS filtered')
 t.nodes.radioStation.value='0';t.nodes.radioStation.onchange();await tick()
 assert.equal(t.audio.length,0,'selection does not autoplay');assert.match(t.store['blradio:station'],/Test Radio/)
 t.nodes.radioPlay.onclick();let a=t.audio.at(-1)
 assert.equal(a.src,station.url_resolved);assert.equal(a.volume,.35);assert.equal(t.run('Radio.active'),true)
 a.emit('playing');assert.equal(t.nodes.radioStatus.textContent,'再生中')
 t.run("Voice.show('次の交差点、左です。');Voice.show('40キロ規制です')")
 assert.ok(Math.abs(a.volume-.07)<.00001,'duck before actual speech starts')
 t.speech[0].onend();assert.ok(a.volume<.08,'keep ducking queued speech')
 t.speech[1].onend();assert.equal(a.volume,.35)
 t.run("Voice.show('案内');Voice.clear()");assert.equal(a.volume,.35)
 t.run("Voice.show('案内')");t.fire(15000);assert.equal(a.volume,.35,'watchdog restores volume')
 t.nodes.radioPriority.checked=false;t.nodes.radioPriority.onchange();t.run("Voice.show('案内')");assert.equal(a.volume,.35)
 t.run('Voice.clear()')
 a.emit('error');assert.equal(a.src,undefined);assert.equal(t.nodes.radioStatus.textContent,'再接続中…')
 t.fire(2000);a=t.audio.at(-1);assert.equal(a.started,true)
 a.emit('error');t.fire(5000);a=t.audio.at(-1);a.emit('error');t.fire(10000);a=t.audio.at(-1);a.emit('error')
 assert.equal(t.run('Radio.active'),false);assert.match(t.nodes.radioStatus.textContent,/再生できません/)
 t.nodes.radioPlay.onclick();a=t.audio.at(-1);t.nodes.radioPlay.onclick();assert.equal(a.paused,true);assert.equal(a.src,undefined);assert.equal(t.run('Radio.active'),false)
 t=setup({local:false,saved:true,ios:true})
 assert.equal(t.calls.length,0);assert.equal(t.audio.length,0);assert.equal(t.nodes.radioPlay.disabled,false);assert.equal(t.nodes.radioVolumeRow.hidden,true)
 t.nodes.radioPlay.onclick();a=t.audio.at(-1);t.run("Voice.show('案内')");assert.equal(a.muted,true);t.run('Voice.clear()');assert.equal(a.muted,false)
 t.events.pagehide();assert.equal(a.src,undefined)
 t=setup({local:false,saved:true});t.blocked();t.nodes.radioPlay.onclick();await tick();assert.equal(t.run('Radio.active'),false);assert.match(t.nodes.radioStatus.textContent,/再生ボタン/)
 t=setup({local:false})
 t.nodes.radioQuick.onclick()
 assert.ok(t.nodes.preferences.open&&t.nodes.radioPanel.scrolled)
 t.nodes.radioPanel.events.toggle();await tick()
 const select=i=>{t.nodes.radioStation.value=String(i);t.nodes.radioStation.onchange()}
 for(const patch of [{countrycode:'RU'},{countrycode:'EG'},{languagecodes:'en,ru'},{languagecodes:'ar'},{languagecodes:''},{tags:'arabic'},{tags:'islamic'}]){
  assert.equal(t.run('Radio.normalize('+JSON.stringify({...station,...patch})+')'),null)
 }
 select(0);await tick();t.nodes.radioQuick.onclick()
 const old=t.audio.at(-1);old.emit('playing')
 select(1);await tick()
 assert.ok(old.paused);old.emit('error')
 assert.equal(t.nodes.radioQuick['aria-pressed'],'true')
 assert.equal(t.audio.at(-1).src,'https://low.example/x')
 t.audio.at(-1).emit('error');t.fire(0)
 assert.equal(t.audio.at(-1).src,'https://high.example/x')
 t.fire(15000);t.fire(0);assert.equal(t.audio.at(-1).src,'https://unknown.example/x')
 const count=t.audio.length
 select(0);t.nodes.radioQuick.onclick();await tick()
 assert.equal(t.nodes.radioQuick['aria-pressed'],'false')
 select(1);await tick();assert.equal(t.audio.length,count)
 t.nodes.radioQuick.onclick()
 t.keys.nexttrack();await tick()
 assert.equal(t.mediaSession.metadata.title,'Test Radio')
 t.keys.previoustrack();await tick()
 assert.equal(t.mediaSession.metadata.title,'Other Radio')
 const flick=(x,y)=>{
  const n=t.nodes.radioQuick
  n.events.pointerdown({button:0,target:n,clientX:0,clientY:0,pointerId:1})
  n.events.pointerup({clientX:x,clientY:y,pointerId:1})
  let suppressed=false
  n.events.click({detail:1,preventDefault(){},stopImmediatePropagation(){suppressed=true}})
  return suppressed
 }
 assert.ok(flick(-55,2));await tick()
 assert.equal(t.mediaSession.metadata.title,'Test Radio')
 t.rotation.value='turnRight';assert.ok(flick(0,55));await tick()
 assert.equal(t.mediaSession.metadata.title,'Other Radio')
 assert.ok(!flick(2,2))
 t.nodes.radioGenre.value='jazz';t.nodes.radioGenre.onchange();await tick()
 t.keys.nexttrack();await tick();t.keys.nexttrack();await tick()
 assert.equal(t.mediaSession.metadata.title,'Test Radio','exclude previous out-of-filter station')
 t.nodes.radioQuick.onclick();assert.equal(t.keys.nexttrack,null)
 t.nodes.radioLocal.checked=true;t.nodes.radioLocal.onchange();await tick()
 const names=()=>t.nodes.radioStation.children.slice(1).map(x=>x.textContent.split(' · ')[0])
 assert.deepEqual(names(),['Test Radio','Local 0','Local 1','Local 2','Local 3'],'show stations before GPS')
 t.gps.error()
 assert.equal(t.nodes.radioName.textContent,'Test Radio')
 assert.equal(t.nodes.radioSearchStatus.textContent,'国内局を人気順に表示中')
 t.gps.send(35,137)
 assert.deepEqual(names(),['Local 0','Local 1','Local 2','Local 3','Test Radio'])
 assert.match(t.nodes.radioStation.children[4].textContent,/334 km/)
 assert.equal(t.nodes.radioName.textContent,'Local 0')
 assert.equal(t.run('Radio.active'),false)
 t.nodes.radioPlay.onclick()
 const playing=t.audio.at(-1)
 assert.ok(t.nodes.radioPrev.disabled)
 t.rotation.value=''
 t.keys.previoustrack();t.nodes.radioPrev.onclick();assert.ok(flick(50,0))
 assert.equal(t.audio.at(-1),playing,'previous at nearest does not wrap or reconnect')
 assert.equal(t.mediaSession.metadata.title,'Local 0')
 t.gps.send(35.15,137)
 assert.equal(names()[0],'Local 1')
 assert.equal(t.mediaSession.metadata.title,'Local 0','keep playing as order changes')
 assert.equal(t.audio.at(-1),playing)
 t.keys.previoustrack();assert.equal(t.mediaSession.metadata.title,'Local 1')
 t.gps.send(39.5,137)
 assert.equal(names()[0],'Local 3','all stations farther than 100 km')
 assert.equal(t.mediaSession.metadata.title,'Local 1')
 t.keys.nexttrack();assert.equal(t.mediaSession.metadata.title,'Local 3','advance to new nearest')
 assert.ok(t.nodes.radioPrev.disabled)
 t.nodes.radioNext.onclick();assert.equal(t.mediaSession.metadata.title,'Local 2')
 assert.equal(t.nodes.radioPrev.disabled,false)
 t.nodes.radioNext.onclick();assert.equal(t.mediaSession.metadata.title,'Local 1')
 t.gps.error()
 assert.equal(names()[0],'Test Radio')
 assert.equal(t.mediaSession.metadata.title,'Local 1')
 assert.ok(!t.calls.some(url=>url.includes('137')||url.includes('geo_lat')||url.includes('35.15')))
 t.nodes.radioLocal.checked=false;t.nodes.radioLocal.onchange();await tick()
 assert.ok(t.gps.cleared);assert.equal(t.mediaSession.metadata.title,'Test Radio')
 t.nodes.radioLocal.checked=true;t.nodes.radioLocal.onchange();await tick()
 t.gps.send(35,137)
 assert.equal(t.mediaSession.metadata.title,'Test Radio')
 t.nodes.radioNext.onclick();assert.equal(t.mediaSession.metadata.title,'Local 0')
 assert.ok(t.run('Radio.active'))
 t.nodes.radioNext.onclick();assert.equal(t.mediaSession.metadata.title,'Local 1')
 t.nodes.radioPrev.onclick();assert.equal(t.mediaSession.metadata.title,'Local 0')
 t.nodes.radioQuick.onclick();t.nodes.preferences.open=false;t.nodes.preferences.events.close()
 assert.equal(t.run('Radio.active'),false)
 t=setup({local:false})
 t.nodes.radioQuick.onclick();t.nodes.radioPanel.events.toggle();await tick()
 t.run('navigator.geolocation=undefined')
 t.nodes.radioLocal.checked=true;t.nodes.radioLocal.onchange();await tick()
 assert.equal(t.nodes.radioStation.children.length,6,'no geolocation API')
 t.nodes.radioStation.value='2';t.nodes.radioStation.onchange()
 assert.equal(t.nodes.radioName.textContent,'Local 1')
 t=setup()
 t.nodes.radioQuick.onclick();t.nodes.radioPanel.events.toggle();await tick()
 t.gps.send(35.074,137);t.nodes.radioPlay.onclick()
 assert.equal(t.mediaSession.metadata.title,'Local 0')
 t.gps.send(35.076,137);assert.ok(flick(-50,0))
 assert.equal(t.mediaSession.metadata.title,'Local 1','use latest fix before 1 km refresh')
 assert.ok(t.nodes.radioPrev.disabled)
 assert.ok(flick(50,0));assert.equal(t.mediaSession.metadata.title,'Local 1')
 t.nodes.radioNext.onclick();assert.equal(t.mediaSession.metadata.title,'Local 0')
 t.nodes.radioPrev.onclick();assert.equal(t.mediaSession.metadata.title,'Local 1')
 console.log('Radio: user-initiated playback, discovery fallback, safe filtering, saved station, voice queue/cancel/watchdog, retry/stop, iOS mute, autoplay denial passed')
})().catch(e=>{console.error(e);process.exitCode=1})
