const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const src=fs.readFileSync('opening.js','utf8')
async function check(blocked,enabled){
 let initiated=0,closed=false,delay=0,finish=null,animated=false
 const opening={showModal(){initiated++},addEventListener(){},classList:{add(c){assert.equal(c,'openingRun');animated=true}},close(){closed=true}}
 const engine={play(){initiated++;return blocked&&initiated===2?Promise.reject({name:'NotAllowedError'}):Promise.resolve()},pause(){}}
 const elements={opening,openingEngine:engine}
 vm.runInNewContext(src,{document:{getElementById:id=>elements[id]},Voice:{enabled,volume:1},requestAnimationFrame:f=>f(),setTimeout:(f,ms)=>{delay=ms;finish=f}})
 await new Promise(resolve=>setImmediate(resolve))
 // Even an autoplay rejection must immediately proceed, without a button.
 assert.equal(initiated,enabled?2:1)
 assert.ok(animated);assert.equal(delay,2954);assert.ok(!closed);finish();assert.ok(closed)
 if(enabled)assert.equal(engine.volume,.6)
}
(async()=>{
 await check(false,true);await check(true,true);await check(false,false)
 for(const [name,sha] of [['opening.webp','ea053f40b2acea34f9467de9eed0768ae926e7ef'],['opening-landscape.webp','68a149498a25a0b6ec4d7d5be96435cc2d0d949a'],['opening-engine.mp3','b58410d56179562d0e271850779c5aa2d8592adc']]){
  const b=fs.readFileSync(name),actual=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');assert.equal(actual,sha)
 }
 console.log('Native opening asset hashes, 2954ms duration, autoplay rejection without interruption, mute passed')
})().catch(e=>{console.error(e);process.exitCode=1})
