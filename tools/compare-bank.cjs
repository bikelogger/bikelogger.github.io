// Compare two right-positive BANK traces with exactly matching motion timestamps.
'use strict'
const fs=require('node:fs')
const read=path=>fs.readFileSync(path,'utf8').trim().split(/\r?\n/).map(line=>line.split(','))
const web=read(process.argv[2]),android=read(process.argv[3])
if(!web.length||web.length!==android.length)throw Error('Different trace lengths')
let sourceMismatch=0,verificationMismatch=0
const all=[],moving=[],quiet=[]
for(let i=0;i<web.length;i++){
 const w=web[i],a=android[i]
 const error=Math.abs(Number(w[1])-Number(a[1]))
 if(!Number.isFinite(error)||Number(w[0])!==Number(a[0]))throw Error('Invalid pair at row '+(i+1))
 sourceMismatch+=Number(w[2]!==a[2])
 verificationMismatch+=Number(w[3]!==a[3])
 all.push(error)
 if(Number(w[6])>=15)moving.push(error)
 if(Number(w[6])<1&&Number(w[12])<2)quiet.push(error)
}
function stats(errors){
 if(!errors.length)return null
 errors.sort((a,b)=>a-b)
 return {count:errors.length,mae:errors.reduce((sum,x)=>sum+x,0)/errors.length,p95:errors[Math.ceil(errors.length*.95)-1],max:errors.at(-1)}
}
const first=trace=>trace.find(r=>r[3]==='1')?.[0]??null
console.log(JSON.stringify({firstWeb:first(web),firstAndroid:first(android),sourceMismatch,verificationMismatch,all:stats(all),moving:stats(moving),quiet:stats(quiet)}))
