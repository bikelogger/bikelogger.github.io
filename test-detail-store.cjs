'use strict'
const assert=require('node:assert/strict'),{Recorder,LIMIT,BATCH}=require('./detail-store')
async function test(){
 const map=new Map()
 let failed=false
 const storage={
  async put(id,seq,rows){
   if(failed)throw Error('quota')
   if(!map.has(id))map.set(id,[])
   map.get(id)[seq]={count:rows.length,text:rows.join('\r\n')+'\r\n'}
  },
  async read(id){return map.get(id)||[]},
  async remove(id){map.delete(id)}
 }
 const d=new Recorder(1,storage)
 // 60 minutes at 60 Hz, including the former 10-minute cutoff.
 const n=216000
 for(let i=0;i<n;i++){
  assert.equal(d.append('sample,'+i),true)
  if(i%BATCH===BATCH-1)await d.flush()
 }
 d.append('stop,manual')
 await d.flush()
 assert.equal(d.count,n+1);assert.equal(d.persisted,n+1);assert.equal(d.dropped,0);assert.equal(d.rows.length,0)
 const result=await d.parts(),rows=result.parts.join('').trimEnd().split('\r\n')
 assert.equal(result.count,n+1)
 for(let i=0;i<n;i++)assert.equal(rows[i],'sample,'+i)
 assert.equal(rows.at(-1),'stop,manual')
 assert.equal((await storage.read(1)).reduce((t,c)=>t+c.count,0),n+1)
 const other=new Recorder(2,storage)
 other.append('other');await other.flush()
 await d.remove()
 assert.equal((await storage.read(1)).length,0);assert.equal((await storage.read(2)).length,1)
 // Quota error retains the current batch, exports saved+pending in order, and
 // explicitly counts any further rows exceeding the fallback memory limit.
 failed=true
 other.append('pending');await other.flush()
 assert.ok(other.error);assert.equal(other.rows.length,1)
 assert.equal((await other.parts()).parts.join(''),'other\r\npending\r\n')
 for(let i=1;i<LIMIT;i++)assert.ok(other.append('pending'+i))
 assert.equal(other.append('overflow'),false);assert.equal(other.dropped,1)
 const unavailable=new Recorder(3,null)
 assert.ok(unavailable.error);assert.ok(unavailable.append('fallback'))
 assert.equal((await unavailable.parts()).count,1)
 console.log('216,000 samples (60 min at 60 Hz), stop marker, ordering, isolation, quota and fallback OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
