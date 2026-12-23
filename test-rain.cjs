'use strict'
const assert=require('node:assert/strict'),Rain=require('./rain')
const now=Date.UTC(2026,11,23,10,45)
const item=t=>({basetime:t,validtime:t,elements:['hrpns']})
assert.equal(Rain.latest([item('20261223104000'),item('20261223104500'),item('20261223105000')],now),now)
assert.equal(Rain.latest([item('20261223101200'),item('20260230104500'),{...item('20261223104500'),basetime:'20261223103000'},{...item('20261223104500'),elements:[]}],now),null)
const a=Rain.source(now,16,55555,25776)
assert.equal(a.url,'https://www.jma.go.jp/bosai/jmatile/data/nowc/20261223104500/none/20261223104500/surf/hrpns/10/868/402.png')
assert.equal(a.size,16384)
assert.equal(a.x,868*a.size);assert.equal(a.y,402*a.size)
assert.equal(Rain.source(now,8,220,102).size,256)
let active=false,allowed=true,requests=0,failed=false,images=0
const nodes={rainStatus:{},rainToggle:{setAttribute(){}},displayMenu:{close(){}},app:{classList:{contains:()=>true}}}
global.document={getElementById:k=>nodes[k]}
global.BikeMap={japan:()=>allowed,tile:()=>({state:'ready',image:{}})}
global.fetch=async()=>{requests++;if(failed)throw Error('CORS');return {ok:true,json:async()=>[item('20261223104500')]}}
const view={schedule(){},zoom:16},draw=()=>view.rain({save(){},restore(){},drawImage(){images++}},[{x:55555,y:25776},{x:55556,y:25776}],{x:0,y:0})
const tick=()=>new Promise(resolve=>setImmediate(resolve))
;(async()=>{
 const original=Date.now
 let clock=now
 Date.now=()=>clock
 Rain.attach(view,false,v=>{active=v})
 try{
  draw();assert.equal(requests,0)
  nodes.rainToggle.onclick();assert.ok(active)
  allowed=false;draw();assert.equal(requests,0)
  allowed=true;draw();await tick();draw()
  assert.equal(images,1);assert.equal(requests,1);assert.match(nodes.rainStatus.textContent,/19:45 JST/)
  clock+=299999;draw();assert.equal(requests,1)
  clock++;draw();await tick();assert.equal(requests,2)
  failed=true;clock+=1800000;draw();await tick();draw()
  assert.match(nodes.rainStatus.textContent,/20:15 JST/)
  view.rainSwipe();assert.equal(active,false);assert.ok(nodes.rainStatus.hidden)
  draw();assert.equal(requests,3)
 }finally{if(active)view.rainSwipe();Date.now=original}
 console.log('Rain visibility, domestic gate, UTC, freshness, tile scaling, retry and swipe passed')
})().catch(e=>{console.error(e);process.exitCode=1})
