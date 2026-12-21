'use strict';
// This recovery script and update.html remain outside the offline asset list.
// They are fetched from the network even by the 0.2.2 cache-first worker.
(()=>{
 const button=document.getElementById('apply'),status=document.getElementById('status'),back=document.getElementById('back')
 const say=t=>status.textContent=t
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 function version(worker){
  if(!worker)return Promise.resolve(null)
  return new Promise(resolve=>{
   const channel=new MessageChannel()
   const timer=setTimeout(()=>{channel.port1.close();resolve(null)},800)
   channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(typeof e.data?.version==='string'?e.data.version:null)}
   try{worker.postMessage({type:'BIKELOGGER_VERSION'},[channel.port2])}catch{clearTimeout(timer);channel.port1.close();resolve(null)}
  })
 }
 async function waitUntilReady(reg){
  // The old release may already have a waiting worker with no update protocol.
  // Wait for the most recent installation, not that old waiting worker.
  const end=Date.now()+30000
  while(Date.now()<end){
   if(reg.installing){say('新しいファイルを準備しています…');await pause(200);continue}
   if(reg.waiting){
    const v=await version(reg.waiting)
    if(v)return {worker:reg.waiting,version:v}
   }else if(reg.active){
    const v=await version(reg.active)
    if(v)return {worker:null,version:v}
   }
   await pause(400)
  }
  throw new Error('新しいバージョンを準備できませんでした。少し待ってもう一度更新してください。')
 }
 async function activate(reg,newest){
  if(!newest.worker)return
  const worker=newest.worker
  worker.postMessage({type:'BIKELOGGER_ACTIVATE_UPDATE'})
  const end=Date.now()+30000
  while(Date.now()<end){
   if(worker.state==='redundant')throw new Error('更新が切り替わりました。もう一度お試しください。')
   // Ensure activation, including the new cache and claim, has completed.
   if(reg.active===worker&&worker.state==='activated')return
   await pause(200)
  }
  throw new Error('更新の切り替えを確認できませんでした。もう一度お試しください。')
 }
 button.onclick=async()=>{
  button.disabled=true;back.hidden=true
  try{
   if(!('serviceWorker' in navigator))throw new Error('このブラウザはオフライン更新に対応していません。')
   if(navigator.onLine===false)throw new Error('インターネットに接続してから更新してください。')
   say('最新版を確認しています…')
   const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
   await reg.update()
   const newest=await waitUntilReady(reg)
   say('バージョン '+newest.version+' に切り替えています…')
   await activate(reg,newest)
   say('更新完了：'+newest.version+'。BikeLoggerを開きます。')
   location.replace('./')
  }catch(e){say(e?.message||'更新できませんでした。通信を確認してください。');button.disabled=false;back.hidden=false}
 }
})()
