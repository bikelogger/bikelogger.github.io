const assert=require('node:assert/strict'),BankSectionVoice=require('./bank-voice.js')
// Kotlin BikeLoggerBankSectionVoiceTest replay, sign converted to right-positive.
function ride(end,bank,mult=1,trusted=()=>true,gpsGood=()=>true){
 const detector=new BankSectionVoice(),results=[];let heading=15,last=0
 for(let i=0;i<=end*20;i++){
  const t=i/20,ms=1000+i*50
  if(i>0)heading=(heading+9.80665*Math.tan(last*Math.PI/180)/10*180/Math.PI*.05*mult+360)%360
  if(i%20===0){const a=detector.onGps(ms,10,heading,gpsGood(t));if(a!=null)results.push({t,a})}
  const a=bank(t),reply=detector.onBank(ms,a,trusted(t));if(reply!=null){assert.ok(detector.straightNow(ms));results.push({t,a:reply})}
  last=a
 }
 return results
}
const curve=t=>t>=5&&t<10?-30:0
let r=ride(18,t=>t>=5&&t<8?-20:t>=8.5&&t<12?35:0)
assert.deepEqual(r.map(x=>x.a),[35]);assert.ok(r[0].t>=14)
assert.deepEqual(ride(16,curve,0),[]);assert.deepEqual(ride(16,curve,-1),[])
r=ride(32,t=>t>=5&&t<17?-30:t>=22&&t<26?25:0)
assert.deepEqual(r.map(x=>x.a),[25]);assert.ok(r[0].t>=28)
assert.deepEqual(ride(16,curve,1,t=>t!==7),[])
assert.deepEqual(ride(16,curve,1,()=>true,t=>t!==7),[])
assert.deepEqual(ride(14,t=>t>=5&&t<5.15?-30:0),[])
console.log('Native bank-section voice regression: S-bend maximum, GPS/noise/timeout/trust rejection passed')
