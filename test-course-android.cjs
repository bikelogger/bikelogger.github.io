'use strict'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const RideZip=require('./ride-zip.js'),NavCore=require('./nav-core.js')
const html=fs.readFileSync(__dirname+'/course.html','utf8')
const script=fs.readFileSync(__dirname+'/course-file.js','utf8')+'\n'+fs.readFileSync(__dirname+'/course-view.js','utf8')
async function check(pkg){
 const node=()=>({setAttribute(k,v){this[k]=v},children:[],style:{},classList:{add(){},remove(){}},append(...a){this.children.push(...a)},replaceChildren(){this.children=[]},addEventListener(){},click(){this.onclick?.()}})
 const nodes=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],node()]))
 nodes.navigate.hidden=true
 nodes.pointForm.reportValidity=()=>true
 nodes.pointForm.requestSubmit=()=>nodes.pointForm.onsubmit({preventDefault(){}})
 const key='12345678-1234-1234-1234-123456789abc'
 const location={hash:'#android='+pkg+'&session='+key,search:'?vehicle=car'}
 let captured,map
 class View{constructor(opts){map=opts}fit(){}setPlan(){}schedule(){}}
 vm.runInNewContext(script,{document:{createElement:node,getElementById:id=>nodes[id],body:node()},window:node(),
  location,URLSearchParams,URL:{createObjectURL(blob){captured=blob;return 'blob:test'}},TextEncoder,btoa,Blob,
  BikeMap:{View},NavCore,RideZip,setTimeout(){}})
 if(!pkg.startsWith('com.robotjp.')){assert.ok(nodes.navigate.hidden);return}
 assert.equal(nodes.vehicle.value,'car')
 assert.ok(nodes.back.href.endsWith(';package='+pkg+';end'))
 nodes.demo.onclick()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(nodes.sheet.hidden,false)
 nodes.mode.value='time';nodes.mode.onchange()
 nodes.ferries.checked=true;nodes.ferries.onchange()
 map.onLongPress({lat:34,lon:139});nodes.useStart.onclick()
 await nodes.csv.onclick()
 const csv=await captured.text()
 assert.match(csv,/^"順番".*"生活道路回避"\r\n"S"/)
 assert.match(csv,/"G","三ヶ日周辺".*"time","false","true","false"$/)
 await nodes.zip.onclick()
 const extracted=RideZip.extract(await captured.arrayBuffer(),['course.csv'])
 assert.equal(extracted['course.csv'],csv)
 nodes.save.onclick()
 const saved=JSON.parse(await captured.text())
 nodes.navigate.onclick()
 const url=location.href
 location.href=''
 nodes.back.onclick({preventDefault(){}})
 assert.equal(location.href,url)
 assert.ok(url.startsWith('intent://course/'+key+'/')&&url.endsWith(';scheme=bikelogger;package='+pkg+';end'))
 const parsed=JSON.parse(Buffer.from(url.split('#')[0].split('/').at(-1),'base64url'))
 assert.deepEqual(saved.previewStart,{lat:34,lon:139,name:'地点',address:''})
 delete saved.previewStart
 assert.deepEqual(parsed,saved)
 assert.equal(parsed.plan.via.length,2)
 assert.equal(parsed.plan.goal.name,'三ヶ日周辺')
 assert.equal(parsed.plan.mode,'time')
 assert.equal(parsed.plan.conditions.ferries,true)
}
Promise.all(['','other.app','com.robotjp.bikelogger','com.robotjp.bikelogger.navtest'].map(check))
 .then(()=>console.log('Course CSV, ZIP, Android handoff and regular browser checks passed'))
 .catch(e=>{console.error(e);process.exitCode=1})
