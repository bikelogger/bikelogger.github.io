'use strict'
const assert=require('node:assert/strict'),W=require('./weather.js')
const hours=Array.from({length:48},(_,i)=>new Date(Date.UTC(2026,0,1,i)).toISOString().slice(0,16))
const h={time:hours,precipitation_probability:hours.map(()=>5),precipitation:hours.map(()=>0),temperature_2m:hours.map((_,i)=>i)}
const data={timezone:'Asia/Tokyo',current:{weather_code:2,temperature_2m:5.7},hourly:h}
const at=t=>W.summarize(data,new Date('2026-01-01T'+t+':00+09:00'))
assert.match(at('09:10'),/晴れ時々曇り.*約6度.*最高気温は約21度、最低気温は約6度.*夕方まで、雨の可能性は低い/)
h.precipitation_probability[9]=90;h.precipitation_probability[19]=90
assert.match(at('09:10'),/低い/)
h.precipitation_probability[15]=25
assert.match(at('09:10'),/にわか雨/)
h.precipitation[12]=.3;h.precipitation_probability[18]=45
assert.match(at('09:10'),/12時ごろ.*最大45/)
h.precipitation_probability[24]=70
assert.match(at('22:40'),/最高気温は約34度.*今夜、深夜.*最大70/)
h.temperature_2m.fill(null)
assert.doesNotMatch(at('22:40'),/最高気温/)
assert.equal(W.summarize({}),null)
assert.equal(W.endpoint(123,0),null)
async function test(){
 const reports=[],spoken=[],requests=[]
 let resolve
 const c=W.controller({report:m=>reports.push(m),request:(url,opt)=>{requests.push({url,opt});return new Promise(r=>resolve=r)},speak:t=>{spoken.push(t);return true}})
 const f={lat:35.123456,lon:139.678912,t:20,accuracy:6}
 c.start(0,false);await c.fix(f,20);c.start(0,true)
 await c.fix(f,36);await c.fix({...f,accuracy:201},21);await c.fix(f,66)
 assert.equal(requests.length,0)
 c.start(19,true)
 const p=c.fix(f,20);await c.fix(f,21)
 assert.equal(requests.length,1)
 assert.match(requests[0].url,/latitude=35.12&longitude=139.68&/)
 assert.equal(requests[0].opt.credentials,'omit')
 c.stop();assert.ok(requests[0].opt.signal.aborted)
 resolve({ok:true,text:async()=>'bad'});await p
 assert.doesNotMatch(reports.at(-1),/できません/)
 c.start(19,true)
 const p2=c.fix(f,20)
 const today=new Date().toISOString().slice(0,10)
 resolve({ok:true,text:async()=>JSON.stringify({...data,timezone:'UTC',hourly:{...h,time:hours.map((_,i)=>new Date(Date.parse(today+'T00:00Z')+3600000*i).toISOString().slice(0,16))}})})
 await p2;c.deliver(false);assert.equal(spoken.length,0)
 c.deliver(true);c.deliver(true);assert.equal(spoken.length,1)
 c.start(19,true);const p3=c.fix(f,20);resolve({ok:false});await p3;assert.match(reports.at(-1),/継続/)
 console.log('Departure weather: time windows, missing data, opt-in, rounding, cancellation and delivery passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
