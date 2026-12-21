// External logs are read-only. No automatic upload, copy or source deletion.
'use strict'
const LogImport=(()=>{
 const $l=id=>document.getElementById(id),viewer=$l('viewer'),input=$l('logFileInput'),open=$l('openLogFile'),status=$l('logImportStatus'),kml=$l('externalKml')
 let serial=0,busy=false
 function sync(){
  open.disabled=busy||!!phase;input.disabled=open.disabled
  kml.hidden=!replay?.external||!replay.points.some(BikeMap.valid)
 }
 function progress(text){status.textContent=text;status.hidden=!text}
 open.onclick=()=>{if(!phase&&!busy)input.click()}
 input.onchange=async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file||busy||phase)return
  const generation=++serial;busy=true;sync();progress('ログを読み込み中…')
  try{
   if(file.size>RideZip.MAX_ZIP)throw Error('ファイルは64MB以下にしてください')
   const buffer=await file.arrayBuffer()
   if(generation!==serial||!viewer.open||phase)return
   const result=RideZip.read(buffer)
   if(generation!==serial||!viewer.open||phase)return
   openReplay({...result,id:result.startTime??Date.now(),name:String(file.name||'選択ログ').slice(0,200),external:true})
   progress('');sync()
  }catch(e){if(generation===serial)progress('読込失敗：'+e.message)}
  finally{if(generation===serial){busy=false;sync();if(phase)progress('STOP後にログを開いてください')}}
 }
 viewer.addEventListener('close',()=>{++serial;busy=false;progress('');sync()})
 kml.onclick=()=>{
  if(phase||!replay?.external)return
  const points=replay.points;if(!points.some(BikeMap.valid)){alert('GPS位置が記録されていません。');return}
  const name=(replay.name||'BikeLogger').replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_'),a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([BikeMap.kml(points,name)],{type:'application/vnd.google-earth.kml+xml'}));a.download=name+'.kml';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 sync()
 return {sync}
})()
