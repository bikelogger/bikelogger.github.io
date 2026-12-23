'use strict'
const assert=require('node:assert/strict'),zlib=require('node:zlib'),Z=require('./ride-zip.js')
const gps='time_ms,lat,lon,speed_kmh,accuracy_m,bearing_deg,speed_accuracy_mps,elapsed_us\n100,34.7,137.7,0,5,NaN,NaN,-1\n1100,34.701,137.7,36,4,0,NaN,5010000\n2100,34.702,137.7,40,4,0,NaN,6010000\n4100,34.703,137.7,40,4,0,NaN,8010000\n'
const bank='time_us,bank_deg,axis_mode,axis_confidence,event\n5010000,12,A,.8,SAMPLE\n5210000,30,A,.8,MAX_LEFT\n5510000,-20,A,.8,SAMPLE\n5710000,8,A,.62,SAMPLE\n6010000,-8,A,.5,SAMPLE\n'
const files={'gps.csv':gps,'bank.csv':bank,'info.csv':'key,value\ncar_mode,false\n'}
const stored=Z.pack(files),r=Z.read(stored)
assert.equal(r.points.length,4);assert.equal(r.points[1].t,1);assert.equal(r.bankPoints.length,4)
assert.equal(r.bankPoints[1].t,1.5);assert.equal(Z.bankAt(r.bankPoints,1),-12);assert.equal(Z.bankAt(r.bankPoints,1.5),20);assert.equal(Z.bankAt(r.bankPoints,1.7),null)
assert.equal(r.bankPoints[2].graphBank,-8);assert.equal(r.bankPoints[3].graphBank,null)
assert.equal(Z.bankAt(r.bankPoints,4),null);assert.equal(Z.bankAt(r.bankPoints,0),null)
assert.equal(r.points[0].heading,null);assert.equal(r.points[1].heading,0)
const carZip=Z.read(Z.pack({'info.csv':'car_mode,true\n','gps.csv':gps,'car_g.csv':'time_us,forward_g,right_g,ball_x_g,ball_y_g\n5510000,-0.2,0.3,-0.3,-0.2\n'}))
assert.equal(carZip.vehicle,'car')
assert.deepEqual(carZip.carPoints,[{t:1.5,g:-.2,right:.3}])
assert.equal(Z.read(Z.pack({'info.csv':'car_mode,true\n','gps.csv':gps})).carPoints.length,0)
assert.throws(()=>Z.read(Z.pack({'bank.csv':bank})),/gps.csv/)
assert.throws(()=>Z.read(Z.pack({'gps.csv':gps.split('\n').slice(0,2).join('\n')})),/2点未満/)
const broken=stored.slice();broken[30+'gps.csv'.length+5]^=1;assert.throws(()=>Z.read(broken),/CRC/)
assert.throws(()=>Z.read(stored.slice(0,-1)),/終端/)
// Java ZipOutputStream uses DEFLATE and data descriptor (bit 3). Build
// the same container using node:zlib, independently of our export writer.
function deflateZip(files){
 const parts=[],central=[];let pos=0
 for(const [name,text] of Object.entries(files)){
  const n=Buffer.from(name),b=Buffer.from(text),c=zlib.deflateRawSync(b),crc=Z.crc(b),h=Buffer.alloc(30+n.length),d=Buffer.alloc(16),ch=Buffer.alloc(46+n.length)
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(8,6);h.writeUInt16LE(8,8);h.writeUInt16LE(n.length,26);n.copy(h,30)
  d.writeUInt32LE(0x08074b50);d.writeUInt32LE(crc,4);d.writeUInt32LE(c.length,8);d.writeUInt32LE(b.length,12)
  ch.writeUInt32LE(0x02014b50);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(8,8);ch.writeUInt16LE(8,10);ch.writeUInt32LE(crc,16);ch.writeUInt32LE(c.length,20);ch.writeUInt32LE(b.length,24);ch.writeUInt16LE(n.length,28);ch.writeUInt32LE(pos,42);n.copy(ch,46)
  parts.push(h,c,d);central.push(ch);pos+=h.length+c.length+d.length
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(central.length,8);end.writeUInt16LE(central.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(pos,16)
 return Buffer.concat([...parts,cd,end])
}
const compressed=deflateZip({...files,'diagnostics.csv':'unused'.repeat(100000),'info.csv':files['info.csv']})
assert.deepEqual(Z.read(compressed).bankPoints,r.bankPoints)
const mismatch=compressed.slice();const dir=mismatch.readUInt32LE(mismatch.length-6);mismatch.writeUInt32LE(4,dir+24);assert.throws(()=>Z.read(mismatch),/展開上限/)
function row(t,id,ft,lat,angle,conf,spd){const c=Array(27).fill('');c[1]=t;c[3]=angle;c[4]=spd;c[6]=lat;c[7]=137.7;c[8]=5;c[15]=.2;c[22]=id;c[23]=ft;c[24]=0;c[25]=spd;c[26]=conf;return c.join(',')}
const web=[row(1,1,.8,34.7,10,.8,20),row(1.4,1,.8,34.7,15,.8,20),row(2,2,1.9,34.701,-20,.7,30)]
let result=Z.exportWeb(web,1797900000000,'0.2.11','t04');assert.equal(result.approx,false)
const ex=Z.extract(result.data),native=Z.nativeRide(ex)
assert.equal(native.points.length,2);assert.equal(native.points[0].ms,800);assert.equal(native.points[1].ms,1900);assert.equal(Z.readBank(ex['bank.csv'])[2].bank,-20)
assert.deepEqual(Z.read(result.data).rows,web)
const old=web.map(x=>x.split(',').slice(0,22).join(','));result=Z.exportWeb(old,1797900000000,'0.2.11','t04');assert.ok(result.approx)
assert.equal(Z.readGps(Z.extract(result.data)['gps.csv']).length,2)
assert.throws(()=>Z.exportWeb([old[0]],1,'v','f'),/2点以上/)
assert.throws(()=>Z.webRows('utc,elapsed_s,raw_ax\n1,2,3'),/ヘッダー/)
console.log('ZIP/CSV: native DEFLATE + data descriptors, CRC/limits, independent clocks, confidence/left-right, old/new Web export and re-import passed')
;(async()=>{
 const normal={count:1,parts:['utc,1,bike,4,20,0,35,139,4\r\n']}
 const events={count:3,parts:['G,100,35,139,20,4,90,NaN,100000\r\nB,500000,15,C,0.9,MAX_LEFT\r\nG,900,35,139.001,21,4,90,NaN,900000\r\n']}
 const {blob}=await Z.archiveWeb({id:1,version:'test',normal,events})
 const files=Z.extract(new Uint8Array(await blob.arrayBuffer()))
 assert.equal(Z.readGps(files['gps.csv']).length,2)
 assert.match(files['bank.csv'],/500000,15,C,0.9,MAX_LEFT\n1000000,-4/)
 assert.equal(Z.readBank(files['bank.csv']).length,1)
})().catch(e=>{console.error(e);process.exitCode=1})
