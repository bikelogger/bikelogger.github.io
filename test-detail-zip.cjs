'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),Z=require('./ride-zip')
const header=Z.extendedHeader
const detailHeader='elapsed_s,raw_ax,display_bank_deg'
function row(t,mode,bank,speed){const c=Array(27).fill('');c[0]='2026-12-22';c[1]=t;c[2]=mode;c[3]=bank;c[4]=speed;return c.join(',')}
const bike=[row(0,'live',0,0),row(3,'live',25,0),row(4,'live',0,0)]
const detailParts=['0.001,9.8,0\r\n0.002,9.7,25\r\n','4,9.8,0\r\n']
const meta={id:1797890000000,version:'0.2.16',filter:'android',normalHeader:header,detailHeader}
const data=rows=>({parts:[rows.join('\r\n')+'\r\n'],count:rows.length})
// Independent verification of local headers, CRC, central directory and
// DEFLATE with node:zlib. Does not share exporter/inflater implementation.
function inspect(bytes){
 const b=Buffer.from(bytes),end=b.length-22
 assert.equal(b.readUInt32LE(end),0x06054b50)
 let p=b.readUInt32LE(end+16),out={}
 for(let i=0;i<b.readUInt16LE(end+10);i++){
  assert.equal(b.readUInt32LE(p),0x02014b50)
  const method=b.readUInt16LE(p+10),crc=b.readUInt32LE(p+16),compressed=b.readUInt32LE(p+20),size=b.readUInt32LE(p+24),n=b.readUInt16LE(p+28),off=b.readUInt32LE(p+42),name=b.toString('utf8',p+46,p+46+n)
  assert.equal(b.readUInt32LE(off),0x04034b50);assert.equal(b.readUInt16LE(off+8),method)
  assert.equal(b.readUInt32LE(off+14),crc);assert.equal(b.readUInt32LE(off+18),compressed);assert.equal(b.readUInt32LE(off+22),size)
  const pos=off+30+b.readUInt16LE(off+26)+b.readUInt16LE(off+28),raw=b.subarray(pos,pos+compressed)
  const decoded=method===8?zlib.inflateRawSync(raw):raw
  assert.equal(decoded.length,size);assert.equal(Z.crc(decoded),crc)
  out[name]={method,decoded,size};p+=46+n+b.readUInt16LE(p+30)+b.readUInt16LE(p+32)
 }
 assert.equal(p,end);return out
}
;(async()=>{
 let result=await Z.archiveWeb({...meta,normal:data(bike),detail:{parts:detailParts,count:3,expected:3,dropped:0}})
 assert.equal(result.compressed,true);assert.equal(result.blob.type,'application/zip')
 let zip=await result.blob.arrayBuffer(),files=inspect(zip)
 assert.deepEqual(Object.keys(files),['info.csv','gps.csv','bank.csv','web.csv','detail.csv'])
 assert.equal(files['detail.csv'].decoded.toString(),'\ufeff'+detailHeader+'\r\n'+detailParts.join(''))
 assert.equal(files['gps.csv'].decoded.toString().trim().split('\n').length,1)
 assert.match(files['info.csv'].decoded.toString(),/detail_rows,3/)
 assert.match(files['info.csv'].decoded.toString(),/native_replay_compatible,false/)
 assert.deepEqual(Z.read(zip).rows,bike)
 assert.ok(Object.values(files).every(f=>f.method===8))
 // Every CAR and no-GPS log can be exported and reopened in the Web viewer.
 const car=[row(0,'CAR GPS','',0),row(4,'CAR GPS','',30)]
 result=await Z.archiveWeb({...meta,vehicle:'car',normal:data(car)})
 files=inspect(await result.blob.arrayBuffer())
 assert.equal(files['detail.csv'],undefined);assert.equal(files['car_g.csv'],undefined)
 assert.match(files['info.csv'].decoded.toString(),/vehicle_mode,CAR/)
 assert.deepEqual(Z.read(await result.blob.arrayBuffer()).rows,car)
 const measured=car.map((line,i)=>{const c=line.split(',');c[15]=i?'.12':'';c[27]=i?'-.34':'';return c.join(',')})
 const archive=await Z.archiveWeb({...meta,normalHeader:header+',right_g',vehicle:'car',normal:data(measured)})
 const bytes=await archive.blob.arrayBuffer()
 assert.deepEqual(Z.read(bytes).rows,measured)
 assert.match(inspect(bytes)['car_g.csv'].decoded.toString(),/4000000,0.12,-0.34,0.34,0.12/)
 result=await Z.archiveWeb({...meta,normal:{count:0,parts:[],expected:3},detail:{parts:detailParts,count:3,dropped:2,expected:5}})
 files=inspect(await result.blob.arrayBuffer())
 assert.equal(files['web.csv'],undefined);assert.ok(files['detail.csv'])
 assert.match(files['info.csv'].decoded.toString(),/detail_dropped,2/)
 assert.match(files['info.csv'].decoded.toString(),/normal_expected,3/)
 // Simulate WebKit/older browsers with only zlib-wrapped deflate or no codec.
 const source=fs.readFileSync(require.resolve('./ride-zip'),'utf8')
 const wrap=class{constructor(mode){if(mode==='deflate-raw')throw Error('unsupported');return new CompressionStream(mode)}}
 for(const codec of [wrap,undefined]){
  const scope={TextDecoder,TextEncoder,Blob,ReadableStream,CompressionStream:codec}
  vm.runInNewContext(source,scope)
  const r=await scope.RideZip.packArchive({'detail.csv':['header\n','1,2,3\n','4,5,6\n']})
  const f=inspect(await r.blob.arrayBuffer())['detail.csv']
  assert.equal(f.decoded.toString(),'header\n1,2,3\n4,5,6\n')
  assert.equal(f.method,codec?8:0);assert.equal(r.compressed,!!codec)
 }
 // 60 minutes of 60 Hz raw diagnostic rows, >32 MiB uncompressed.
 // The old normal-only ZIP pack intentionally rejects that much data.
 const chunks=[],count=216000,tail=','+Array(60).fill('0.123456').join(',')+'\r\n',longHeader='elapsed_s,'+Array.from({length:60},(_,i)=>'sample_'+i).join(',')
 for(let i=0;i<count;i+=600){let text='';for(let j=i;j<Math.min(i+600,count);j++)text+=(j/60).toFixed(6)+tail;chunks.push(text)}
 result=await Z.archiveWeb({...meta,normal:data(bike),detailHeader:longHeader,detail:{parts:chunks,count}})
 zip=await result.blob.arrayBuffer()
 files=inspect(zip)
 assert.ok(files['detail.csv'].size>32*1024*1024)
 let lines=0;for(const c of files['detail.csv'].decoded)if(c===10)lines++
 assert.equal(lines,count+1)
 assert.deepEqual(Z.read(zip).rows,bike)
 // A legacy browser may store the diagnostic member uncompressed. Replay
 // reads only the normal members, never allocates this huge detail member.
 const fallback={TextDecoder,TextEncoder,Blob,ReadableStream}
 vm.runInNewContext(source,fallback)
 const large=await fallback.RideZip.packArchive({'info.csv':'key,value\nsource,BikeLoggerWeb\n','web.csv':[header+'\n',...data(bike).parts],'detail.csv':chunks})
 assert.ok(large.blob.size>Z.MAX_ZIP)
 let bulkRead=false
 const file={size:large.blob.size,slice:(start,end)=>large.blob.slice(start,end),arrayBuffer:async()=>{bulkRead=true;throw Error('must not read full detail ZIP')}}
 assert.deepEqual((await Z.readFile(file)).rows,bike);assert.equal(bulkRead,false)
 console.log('Unified ZIP: parked BIKE, CAR, detail-only recovery, deflate variants, 216,000 detailed rows, CRC and Web re-import passed')
})().catch(e=>{console.error(e);process.exitCode=1})
