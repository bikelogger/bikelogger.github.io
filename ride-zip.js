// BikeLoggerGpsReplayLog.kt compatibility, native ZIP reader + export.
// All input is device-local. ZIP directory is parsed without extracting files.
(function(root){
'use strict'
const inflater=typeof module!=='undefined'&&module.exports?require('./pako-inflate.js'):root.BikeLoggerInflate
const MAX_ZIP=64*1024*1024,MAX_TEXT=32*1024*1024,MAX_FIX=120000,MAX_BANK=200000
const finite=Number.isFinite,num=v=>v!=null&&String(v).trim()!==''&&finite(Number(v))?Number(v):null
const integer=v=>{const n=num(v);return Number.isSafeInteger(n)?n:null}
const valid=p=>finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&(p.lat!==0||p.lon!==0)
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const decoder=new TextDecoder('utf-8'),encoder=new TextEncoder()
const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0}
function crc(a){let c=0xffffffff;for(const x of a)c=(c>>>8)^table[(c^x)&255];return (c^0xffffffff)>>>0}
function bytes(x){return x instanceof Uint8Array?x:new Uint8Array(x)}
function extract(input,wanted=['gps.csv','bank.csv','car_g.csv','info.csv','web.csv']){
 const b=bytes(input),d=new DataView(b.buffer,b.byteOffset,b.byteLength)
 if(b.length<22||b.length>MAX_ZIP)throw Error('ZIPのサイズが不正です')
 const need=(i,n)=>{if(i<0||n<0||i+n>b.length)throw Error('ZIPが途中で切れています')}
 const u16=i=>{need(i,2);return d.getUint16(i,true)},u32=i=>{need(i,4);return d.getUint32(i,true)}
 let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){end=i;break}
 if(end<0)throw Error('ZIPの終端が見つかりません')
 const count=u16(end+10),size=u32(end+12),off=u32(end+16)
 if(u16(end+4)||u16(end+6)||u16(end+8)!==count||count>128||off+size!==end)throw Error('分割ZIP・ZIP64または不正なZIPは未対応です')
 let p=off,total=0;const out=Object.create(null)
 for(let i=0;i<count;i++){
  need(p,46);if(u32(p)!==0x02014b50)throw Error('ZIPの項目が不正です')
  const flags=u16(p+8),method=u16(p+10),checksum=u32(p+16),compressed=u32(p+20),length=u32(p+24),namelen=u16(p+28),extra=u16(p+30),comment=u16(p+32),offset=u32(p+42)
  const start=p; p+=46+namelen+extra+comment;if(p>end)throw Error('ZIPの項目長が不正です')
  const full=decoder.decode(b.subarray(start+46,start+46+namelen)),name=full.split('/').at(-1).toLowerCase()
  // Only the exact allowlist is decompressed; extra diagnostic streams are ignored.
  if(!wanted.includes(name))continue
  if(Object.hasOwn(out,name))throw Error('ZIP項目が重複しています: '+name)
  if(flags&0x2041||![0,8].includes(method)||u16(start+34)||length>MAX_TEXT||total+length>MAX_TEXT)throw Error('暗号化・未対応圧縮または展開上限: '+name)
  if(offset+30>off||u32(offset)!==0x04034b50)throw Error('ZIPローカルヘッダーが不正です')
  const localNameLen=u16(offset+26),localExtra=u16(offset+28),pos=offset+30+localNameLen+localExtra
  if(pos+compressed>off||u16(offset+8)!==method||u16(offset+6)!==flags||decoder.decode(b.subarray(offset+30,offset+30+localNameLen))!==full)throw Error('ZIP項目の位置が不正です')
  if(!(flags&8)&&(u32(offset+14)!==checksum||u32(offset+18)!==compressed||u32(offset+22)!==length))throw Error('ZIPヘッダーが一致しません')
  const src=b.subarray(pos,pos+compressed);let raw
  if(method===0){if(compressed!==length)throw Error('ZIPサイズが一致しません');raw=src}
  else{
   raw=new Uint8Array(length);let used=0
   const inf=new inflater.Inflate({raw:true,chunkSize:65536})
   inf.onData=chunk=>{if(used+chunk.length>length)throw Error('ZIP展開上限を超えました');raw.set(chunk,used);used+=chunk.length}
   for(let k=0;k<src.length;k+=32768){if(inf.ended)throw Error('圧縮データに余分な項目があります');const last=k+32768>=src.length;const ok=inf.push(src.subarray(k,k+32768),last);if(!ok||inf.err)throw Error('圧縮データが不正です')}
   if(!inf.ended||used!==length||inf.strm.total_in!==src.length)throw Error('ZIP展開サイズが一致しません')
  }
  if(crc(raw)!==checksum)throw Error('ZIPのCRCが一致しません: '+name)
  total+=length;out[name]=decoder.decode(raw)
 }
 if(p!==end)throw Error('ZIPディレクトリが不正です')
 return out
}
// Native Android CSV is simple comma-delimited numeric streams; strict headers
// and row bounds prevent an unrelated CSV being interpreted as a ride.
function* rows(text,required,limit){
 let header=null,count=0,i=0
 while(i<=text.length){let j=text.indexOf('\n',i);if(j<0)j=text.length
  if(j-i>4096||++count>limit)throw Error('CSV行数・行長の上限を超えました')
  const line=text.slice(i,j).trim();i=j+1;if(!line||line.startsWith('#'))continue
  const cells=line.replace(/^\ufeff/,'').split(',')
  if(!header){header=cells.map(v=>v.trim().toLowerCase());if(!required(header)||new Set(header).size!==header.length)throw Error('CSVヘッダーが認識できません');continue}
  yield k=>cells[header.indexOf(k)]?.trim()
 }if(!header)throw Error('CSVが空です')
}
function readGps(text){
 const out=[];let prev=-Infinity
 for(const get of rows(text,h=>h.includes('lat')&&h.includes('lon')&&['time_ms','elapsed_us','time_us'].some(k=>h.includes(k)),MAX_FIX*5)){
  const elapsed=integer(get('elapsed_us')),sensor=integer(get('time_us')),ms=integer(get('time_ms'))??(elapsed!=null?Math.trunc(elapsed/1000):sensor!=null?Math.trunc(sensor/1000):null)
  const p={ms,lat:num(get('lat')),lon:num(get('lon')),speed:clamp(num(get('speed_kmh'))??0,0,350),acc:clamp(num(get('accuracy_m'))>=0?num(get('accuracy_m'))??10:10,0,500),heading:num(get('bearing_deg')),sensorUs:elapsed??(sensor!=null?sensor:ms!=null?ms*1000:null)}
  if(ms==null||ms<=prev||!valid(p))continue
  if(p.heading==null||p.heading<0||p.heading>360)p.heading=null
  if(out.length>=MAX_FIX-1)throw Error('GPSログの上限を超えました')
  prev=ms;out.push(p)
 }
 if(out.length<2)throw Error('有効なGPSが2点未満です')
 return out
}
function readBank(text){
 const out=[];let prev=-Infinity
 for(const get of rows(text,h=>h.includes('time_us')&&h.includes('bank_deg'),MAX_BANK*4)){
  if(get('event')!=null&&get('event')!=='SAMPLE')continue
  const us=integer(get('time_us')),deg=num(get('bank_deg')),conf=num(get('axis_confidence'))
  if(us==null||deg==null||us<=prev)continue
  if(out.length>=MAX_BANK-1)throw Error('BANKログの上限を超えました')
  prev=us;out.push({us,bank:-deg,confidence:conf}) // native LEFT+ -> Web RIGHT+
 }return out
}
function info(text=''){
 const result=Object.create(null)
 for(const line of text.split(/\r?\n/)){const n=line.indexOf(',');if(n<0)continue;const k=line.slice(0,n).trim().toLowerCase();result[k]=line.slice(n+1).trim()}
 return result
}
function lower(a,t,key){let lo=0,hi=a.length;while(lo<hi){const i=(lo+hi)>>1;if(a[i][key]<t)lo=i+1;else hi=i}return lo}
function nativeRide(files){
 const meta=info(files['info.csv'])
 const car=String(meta.car_mode).toLowerCase()==='true'||String(meta.vehicle_mode).toUpperCase()==='CAR'||(files['car_g.csv']&&String(meta.car_mode).toLowerCase()!=='false')
 if(!files['gps.csv'])throw Error('ZIPにgps.csvがありません')
 const gps=readGps(files['gps.csv']),raw=files['bank.csv']?readBank(files['bank.csv']):[]
 const first=gps[0].ms,end=(gps.at(-1).ms-first)/1000,points=gps.map((p,i)=>({...p,t:(p.ms-first)/1000,lastGpsIndex:i,bank:null,g:null}))
 // Match both clocks using actual GPS anchors, not absolute sensor time.
 // Negative elapsed_us is Android's pre-sensor sentinel, not a valid anchor.
 const anchors=[];for(const p of points)if(Number.isSafeInteger(p.sensorUs)&&p.sensorUs>=0&&(!anchors.length||p.sensorUs>anchors.at(-1).sensorUs))anchors.push(p)
 function wall(us){
  if(!anchors.length)return null
  const i=lower(anchors,us,'sensorUs'),a=anchors[Math.max(0,i-1)],b=anchors[Math.min(i,anchors.length-1)]
  return a===b?a.t+(us-a.sensorUs)/1e6:a.t+(b.t-a.t)*(us-a.sensorUs)/(b.sensorUs-a.sensorUs)
 }
 if(car){
  const carPoints=[]
  if(files['car_g.csv']&&anchors.length){
   for(const get of rows(files['car_g.csv'],h=>['time_us','forward_g','right_g'].every(k=>h.includes(k)),MAX_BANK*4)){
    const us=integer(get('time_us')),g=num(get('forward_g')),right=num(get('right_g'))
    if(us==null||g==null||right==null)continue
    const t=wall(us)
    if(t< -2||t>end||carPoints.length&&t<=carPoints.at(-1).t)continue
    if(carPoints.length>=MAX_BANK-1)throw Error('CARログの上限を超えました')
    carPoints.push({t,g,right})
   }
  }
  return {points,carPoints,vehicle:'car',meta,startTime:integer(meta.start_unix_ms),kind:'android'}
 }
 const bankPoints=[]
 for(const p of raw){const t=wall(p.us);if(t==null||t< -2||t>end||bankPoints.length&&t<=bankPoints.at(-1).t)continue;bankPoints.push({...p,t,graphBank:p.confidence==null||p.confidence>=.60?p.bank:null})}
 return {points,bankPoints,meta,startTime:integer(meta.start_unix_ms),kind:'android'}
}
function bankAt(points,t,confidence=.65){const i=lower(points,t+1e-9,'t')-1,p=points[i];return p&&t-p.t<2&&t>=p.t&&(p.confidence==null||p.confidence>=confidence)?p.bank:null}
const baseHeader='utc,elapsed_s,mode,bank_right_deg,speed_kmh,distance_m,latitude,longitude,accuracy_m,event_hz,samples,max_gap_ms,gaps_over_100ms,left_max_deg,right_max_deg,forward_g,zero_status,zero_updates,zero_frozen,visible,record_event,event_reason'
const extendedHeader=baseHeader+',gps_fix_id,gps_elapsed_s,gps_heading_deg,gps_speed_kmh,bank_confidence'
function webRows(text){
 const out=[];let prev=-Infinity
 const fields=extendedHeader.split(',')
 for(const get of rows(text,h=>h.includes('elapsed_s')&&h.includes('bank_right_deg')&&h.includes('speed_kmh'),MAX_BANK*4)){
  const t=num(get('elapsed_s'));if(t==null||t<0||t<prev)continue
  const row=(get('right_g')!=null?[...fields,'right_g']:fields).map(k=>(get(k)??'').replace(/[\r\n]/g,'')).join(',')
  if(out.length>=MAX_BANK-1)throw Error('CSVログの上限を超えました')
  out.push(row);prev=t
 }
 if(!out.length)throw Error('有効な走行ログがありません')
 return out
}
function read(input){
 const b=bytes(input)
 if(b.length>MAX_ZIP)throw Error('ファイルは64MB以下にしてください')
 if(b[0]===0x50&&b[1]===0x4b){const files=extract(b);const meta=info(files['info.csv']);if(meta.source==='BikeLoggerWeb'&&files['web.csv'])return {rows:webRows(files['web.csv']),kind:'web',meta};return nativeRide(files)}
 if(b.length>MAX_TEXT)throw Error('CSVは32MB以下にしてください')
 return {rows:webRows(decoder.decode(b)),kind:'web'}
}
// For large diagnostic ZIPs, do not allocate or inflate detail.csv for replay.
// Read only the central directory and replay-member slices; pass the compact
// equivalent archive to the same strict CRC/size-checked reader.
async function readFile(file){
 if(file.size<=MAX_ZIP)return read(await file.arrayBuffer())
 if(file.size>0xffffffff||typeof file.slice!=='function')throw Error('ZIP32のサイズ上限を超えました')
 const at=async(offset,length)=>{
  if(!Number.isSafeInteger(offset)||offset<0||length<0||offset+length>file.size)throw Error('ZIP項目の位置が不正です')
  return new Uint8Array(await file.slice(offset,offset+length).arrayBuffer())
 }
 const first=await at(0,4);if(first[0]!==0x50||first[1]!==0x4b)throw Error('CSVは32MB以下にしてください')
 const window=Math.min(file.size,65557),tail=await at(file.size-window,window),tv=new DataView(tail.buffer)
 let end=-1;for(let i=tail.length-22;i>=0;i--)if(tv.getUint32(i,true)===0x06054b50&&i+22+tv.getUint16(i+20,true)===tail.length){end=i;break}
 if(end<0)throw Error('ZIPの終端が見つかりません')
 const count=tv.getUint16(end+10,true),size=tv.getUint32(end+12,true),off=tv.getUint32(end+16,true)
 if(tv.getUint16(end+4,true)||tv.getUint16(end+6,true)||tv.getUint16(end+8,true)!==count||count>128||off+size!==file.size-window+end||size>2*1024*1024)throw Error('分割ZIP・ZIP64または不正なZIPは未対応です')
 const dir=await at(off,size),dv=new DataView(dir.buffer),wanted=['gps.csv','bank.csv','car_g.csv','info.csv','web.csv']
 const parts=[],entries=[],seen=new Set();let p=0,pos=0,centralSize=0,rawTotal=0
 for(let i=0;i<count;i++){
  if(p+46>size||dv.getUint32(p,true)!==0x02014b50)throw Error('ZIPの項目が不正です')
  const nameLen=dv.getUint16(p+28,true),extra=dv.getUint16(p+30,true),comment=dv.getUint16(p+32,true),next=p+46+nameLen+extra+comment
  if(next>size)throw Error('ZIPの項目長が不正です')
  const name=decoder.decode(dir.subarray(p+46,p+46+nameLen)).split('/').at(-1).toLowerCase()
  if(wanted.includes(name)){
   if(seen.has(name))throw Error('ZIP項目が重複しています: '+name)
   seen.add(name)
   const compressed=dv.getUint32(p+20,true),length=dv.getUint32(p+24,true),offset=dv.getUint32(p+42,true)
   rawTotal+=length;if(rawTotal>MAX_TEXT||compressed>MAX_ZIP||offset+30>off)throw Error('再生データのサイズ上限を超えました')
   const h=await at(offset,30),hv=new DataView(h.buffer)
   if(hv.getUint32(0,true)!==0x04034b50)throw Error('ZIPローカルヘッダーが不正です')
   const total=30+hv.getUint16(26,true)+hv.getUint16(28,true)+compressed
   if(offset+total>off||pos+total+centralSize+next-p+22>MAX_ZIP)throw Error('再生データのサイズ上限を超えました')
   const entry=dir.slice(p,next);new DataView(entry.buffer).setUint32(42,pos,true)
   parts.push(file.slice(offset,offset+total));entries.push(entry);pos+=total;centralSize+=entry.length
  }
  p=next
 }
 if(p!==size)throw Error('ZIPディレクトリが不正です')
 const e=new Uint8Array(22),v=new DataView(e.buffer)
 v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,pos,true)
 return read(await new root.Blob([...parts,...entries,e]).arrayBuffer())
}
// ZIP32 store (uncompressed). Native ZIP readers accept stored entries.
// CRC checked on every member in regression tests. No timestamp-dependent paths.
function pack(files){
 const entries=Object.entries(files).map(([name,text])=>{if(!/^[a-z_]+\.csv$/.test(name))throw Error('Invalid member name');const n=encoder.encode(name),data=encoder.encode(text);return {n,data,c:crc(data)}})
 if(entries.reduce((n,e)=>n+e.data.length,0)>MAX_TEXT)throw Error('ZIPの展開サイズ上限を超えました')
 let pos=0,centralSize=0;for(const e of entries){e.off=pos;pos+=30+e.n.length+e.data.length;centralSize+=46+e.n.length}
 if(pos+centralSize+22>MAX_ZIP)throw Error('ZIPのサイズ上限を超えました')
 const out=new Uint8Array(pos+centralSize+22),v=new DataView(out.buffer),w16=(i,x)=>v.setUint16(i,x,true),w32=(i,x)=>v.setUint32(i,x,true)
 for(const e of entries){const p=e.off;w32(p,0x04034b50);w16(p+4,20);w16(p+6,0x800);w16(p+12,33);w32(p+14,e.c);w32(p+18,e.data.length);w32(p+22,e.data.length);w16(p+26,e.n.length);out.set(e.n,p+30);out.set(e.data,p+30+e.n.length)}
 let p=pos;for(const e of entries){w32(p,0x02014b50);w16(p+4,20);w16(p+6,20);w16(p+8,0x800);w16(p+14,33);w32(p+16,e.c);w32(p+20,e.data.length);w32(p+24,e.data.length);w16(p+28,e.n.length);w32(p+42,e.off);out.set(e.n,p+46);p+=46+e.n.length}
 w32(p,0x06054b50);w16(p+8,entries.length);w16(p+10,entries.length);w32(p+12,centralSize);w32(p+16,pos)
 return out
}
function webMembers(rows,id,version,filter,{vehicle="bike",allowIncomplete=false,normal=true}={}){
 const gps=['time_ms,lat,lon,speed_kmh,accuracy_m,bearing_deg,speed_accuracy_mps,elapsed_us'],bank=['time_us,bank_deg,axis_mode,axis_confidence,event']
 const car=['time_us,forward_g,right_g,ball_x_g,ball_y_g']
 let lastCar=-Infinity
 let lastGps=-Infinity,lastId=null,lastPos=null,lastBank=-Infinity,approx=false
 for(const line of rows){
  const c=line.split(','),t=num(c[1]);if(t==null||t<0)continue
  const x=num(c[3]),conf=num(c[26]),us=Math.round(t*1e6)
  if(vehicle==='car'&&us>lastCar){
   const f=num(c[15]),right=num(c[27])
   if(f!=null&&right!=null){car.push([us,f,right,-right,f].join(','));lastCar=us}
  }
  if(x!=null&&us>lastBank){bank.push([us,-x,'WEB',conf??'NaN','SAMPLE'].join(','));lastBank=us}
  const point={lat:num(c[6]),lon:num(c[7])},fid=integer(c[22]),ft=num(c[23]),actual=fid!=null&&ft!=null&&ft>=0
  if(!valid(point))continue
  // Old combined CSV does not preserve fix identity. Export only changed
  // positions, never create fake repeated GPS fixes. Explicit provenance.
  if(actual?fid===lastId:!!lastPos&&lastPos.lat===point.lat&&lastPos.lon===point.lon)continue
  const ms=Math.round((actual?ft:t)*1000)
  if(ms<=lastGps)continue
  if(!actual)approx=true
  lastGps=ms;lastId=fid;lastPos=point
  gps.push([ms,point.lat,point.lon,(actual?num(c[25]):num(c[4]))??'NaN',num(c[8])??'NaN',actual?num(c[24])??'NaN':'NaN','NaN',Math.round((actual?ft:t)*1e6)].join(','))
 }
 if(!allowIncomplete&&gps.length<3)throw Error('Android互換ZIPにはGPSが2点以上必要です。CSVは保存できます。')
 const meta=['key,value','format,BikeLogger ZIP v1','source,BikeLoggerWeb','app_version,'+version,'algorithm_version,'+filter,'log_mode,WEB_CONVERTED','car_mode,'+(vehicle==='car'),'vehicle_mode,'+vehicle.toUpperCase(),'start_unix_ms,'+id,'gps_time_reconstructed,'+approx,'bank_samples,WEB_NORMAL_LOG'].join('\n')+'\n'
 const files={'info.csv':meta,'gps.csv':gps.join('\n')+'\n','bank.csv':bank.join('\n')+'\n'}
 if(vehicle==='car'){
  delete files['bank.csv']
  if(car.length>1)files['car_g.csv']=car.join('\n')+'\n'
 }
 if(normal)files['web.csv']=extendedHeader+'\n'+rows.join('\n')+'\n'
 return {files,approx,gpsCount:gps.length-1,banks:bank.length-1}
}
function exportWeb(rows,id,version,filter){
 const result=webMembers(rows,id,version,filter)
 return {data:pack(result.files),approx:result.approx}
}
// Actual ZIP export: DEFLATE member by member. Never join the high-rate
// detail CSV or create a second giant Uint8Array just to build the archive.
// CompressionStream("deflate") is a zlib-wrapped fallback for browsers
// that do not implement deflate-raw. No preset dictionary is used.
async function archiveMember(name,source){
 if(name!=='course.json'&&!/^[a-z_]+\.csv$/.test(name))throw Error('不正なZIP項目名')
 const parts=Array.isArray(source)?source:[source],n=encoder.encode(name)
 let length=0,checksum=0xffffffff,index=0,codec=null,wrapped=false
 if(typeof root.CompressionStream==='function'&&typeof root.ReadableStream==='function'){
  try{codec=new root.CompressionStream('deflate-raw')}catch{try{codec=new root.CompressionStream('deflate');wrapped=true}catch{}}
 }
 const next=()=>{
  if(index>=parts.length)return null
  const bytes=encoder.encode(parts[index++])
  length+=bytes.length;if(length>0xffffffff)throw Error('ZIP32の項目サイズ上限を超えました')
  for(let i=0;i<bytes.length;i++)checksum=(checksum>>>8)^table[(checksum^bytes[i])&255]
  return bytes
 }
 let payload,method=0
 if(codec){
  const stream=new root.ReadableStream({pull(controller){const chunk=next();if(chunk)controller.enqueue(chunk);else controller.close()}})
  const reader=stream.pipeThrough(codec).getReader(),chunks=[]
  try{for(;;){const {value,done}=await reader.read();if(done)break;chunks.push(value)}}finally{reader.releaseLock()}
  payload=new root.Blob(chunks)
  if(wrapped){if(payload.size<6)throw Error('ZIP圧縮に失敗しました');payload=payload.slice(2,payload.size-4)}
  method=8
 }else{
  while(next()!==null){}
  payload=new root.Blob(parts)
 }
 if(payload.size>0xffffffff)throw Error('ZIP32の圧縮サイズ上限を超えました')
 return {n,payload,length,method,c:(checksum^0xffffffff)>>>0}
}
async function packArchive(files){
 const output=[],central=[];let offset=0,centralSize=0,compressed=true
 for(const [name,source] of Object.entries(files)){
  const e=await archiveMember(name,source)
  const h=new Uint8Array(30+e.n.length),d=new DataView(h.buffer)
  d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);d.setUint16(8,e.method,true);d.setUint16(12,33,true)
  d.setUint32(14,e.c,true);d.setUint32(18,e.payload.size,true);d.setUint32(22,e.length,true);d.setUint16(26,e.n.length,true);h.set(e.n,30)
  const ch=new Uint8Array(46+e.n.length),cd=new DataView(ch.buffer)
  cd.setUint32(0,0x02014b50,true);cd.setUint16(4,20,true);cd.setUint16(6,20,true);cd.setUint16(8,0x800,true);cd.setUint16(10,e.method,true);cd.setUint16(14,33,true)
  cd.setUint32(16,e.c,true);cd.setUint32(20,e.payload.size,true);cd.setUint32(24,e.length,true);cd.setUint16(28,e.n.length,true);cd.setUint32(42,offset,true);ch.set(e.n,46)
  output.push(h,e.payload);central.push(ch);offset+=h.length+e.payload.size;centralSize+=ch.length
  if(offset+centralSize+22>=0xffffffff)throw Error('ZIP32のサイズ上限を超えました')
  if(e.method!==8)compressed=false
 }
 if(!central.length||central.length>128)throw Error('ZIP項目数が不正です')
 const end=new Uint8Array(22),v=new DataView(end.buffer)
 v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true)
 return {blob:new root.Blob([...output,...central,end],{type:'application/zip'}),compressed}
}
async function archiveWeb({id,version,filter,vehicle='bike',normal,detail,events,normalHeader=extendedHeader,detailHeader=''}){
 if(!normal?.count&&!detail?.count)throw Error('保存された走行データがありません')
 const rows=normal?.count?normal.parts.join('').trimEnd().split(/\r?\n/):[]
 const result=webMembers(rows,id,version,filter,{vehicle,allowIncomplete:true,normal:false})
 const files=result.files
 if(events?.count){
  const gps=[],peaks=[]
  for(const line of events.parts.join('').trimEnd().split(/\r?\n/)){
   if(line.startsWith('G,'))gps.push(line.slice(2))
   if(line.startsWith('B,'))peaks.push(line.slice(2))
  }
  if(gps.length&&gps.length>=result.gpsCount){
   files['gps.csv']=files['gps.csv'].split('\n',1)[0]+'\n'+gps.join('\n')+'\n'
   result.gpsCount=gps.length
  }
  if(peaks.length&&files['bank.csv']){
   const [header,...samples]=files['bank.csv'].trimEnd().split('\n')
   files['bank.csv']=header+'\n'+samples.concat(peaks).sort((a,b)=>parseInt(a,10)-parseInt(b,10)).join('\n')+'\n'
  }
  files['info.csv']+='event_rows,'+events.count+'\nevent_dropped,'+(events.dropped||0)+'\n'
 }
 files['info.csv']+=['normal_rows,'+(normal?.count??0),'normal_expected,'+(normal?.expected??normal?.count??0),'normal_dropped,'+(normal?.dropped??0),'detail_rows,'+(detail?.count??0),'detail_expected,'+(detail?.expected??detail?.count??0),'detail_dropped,'+(detail?.dropped??0),'detail_format,WEB_DETAIL_CSV','native_replay_compatible,'+(result.gpsCount>=2&&(vehicle==='bike'||!!files['car_g.csv'])),'car_g_available,'+!!files['car_g.csv']].join('\n')+'\n'
 if(normal?.count)files['web.csv']=['\ufeff'+normalHeader+'\r\n',...normal.parts]
 // Keep the actual Web sensor format, not a fabricated native imu.csv.
 if(detail?.count)files['detail.csv']=['\ufeff'+detailHeader+'\r\n',...detail.parts]
 return packArchive(files)
}
const api={read,readFile,extract,pack,readGps,readBank,nativeRide,bankAt,webRows,exportWeb,archiveWeb,packArchive,baseHeader,extendedHeader,crc,MAX_ZIP}
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RideZip=api
})(typeof globalThis!=='undefined'?globalThis:this)
