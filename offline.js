'use strict';
async function enableOffline(){
  const status=document.getElementById('offline'),manual=document.getElementById('checkUpdate'),notice=document.getElementById('updateStatus')
  const sw=navigator.serviceWorker
  let registration,registering=false,checking=false,manualRequested=false,reloading=false,pending=null,lastCheck=0,quietUntil=0
  const say=text=>{if(notice)notice.textContent=text}
  const unfinished=d=>d&&!d.deleted&&(d.error||d.dropped||d.rows.length||d.persisted<d.count)
  function busy(){
    if(typeof LogFolder!=='undefined'&&LogFolder.busy)return true
    if(typeof phase!=='undefined'&&phase)return true
    if(typeof r!=='undefined'&&r&&!r.deleted&&!r.demo){
      if(typeof saved!=='undefined'&&!saved)return true
      if([r.normal,r.detail,r.extra].some(unfinished))return true
    }
    // A previous ride can still be flushing after a second ride starts.
    for(const group of [typeof normalRecorders!=='undefined'&&normalRecorders,
                        typeof detailRecorders!=='undefined'&&detailRecorders,
                        typeof eventRecorders!=='undefined'&&eventRecorders]){
      if(group)for(const recorder of group.values())if(unfinished(recorder))return true
    }
    return false
  }
  // The splash is safe to replace. Never interrupt a ride, an edit or a save.
  function apply(){
    if(!pending||reloading||document.hidden||busy()||(!manualRequested&&typeof Radio!=='undefined'&&Radio.active))return
    const exclude=manualRequested?':not(#preferences)':''
    if(document.querySelector('dialog[open]:not(#opening)'+exclude)||
       document.getElementById('mainDestination')?.value||(!manualRequested&&Date.now()<quietUntil))return
    try{sessionStorage.setItem('bike-update-launch',pending)}catch{}
    reloading=true
    location.reload()
  }
  // A resumed page may have missed controllerchange. Ask the actual controller,
  // not the network, which release would answer the next navigation.
  function reconcile(){
    const worker=sw.controller
    if(!worker||reloading)return
    const channel=new MessageChannel()
    const timer=setTimeout(()=>channel.port1.close(),5000)
    channel.port1.onmessage=event=>{
      clearTimeout(timer);channel.port1.close()
      if(worker!==sw.controller||reloading)return
      const version=event.data?.version
      if(!version)return
      if(version===APP_VERSION){pending=null;return}
      pending=version
      status.textContent='更新済み・待機中'
      say('新しいバージョンを準備しました。操作終了・ログ保存後に自動更新します。')
      apply()
    }
    try{worker.postMessage({type:'BIKELOGGER_VERSION'},[channel.port2])}
    catch{clearTimeout(timer);channel.port1.close()}
  }
  function failed(){
    if(manualRequested)say('確認できませんでした。通信を確認してください。')
    manualRequested=false
  }
  const watched=new WeakSet()
  function watch(worker){
    if(!worker||watched.has(worker))return
    watched.add(worker)
    const changed=()=>{
      if(worker.state==='installed'&&registration.waiting===worker){
        // Also support releases which still wait for this message.
        worker.postMessage({type:'BIKELOGGER_ACTIVATE_UPDATE'})
      }
      if(worker.state==='activated'){
        status.textContent='圏外起動の準備完了'
        reconcile()
      }
      if(worker.state==='redundant'&&!pending&&!registration.installing)failed()
    }
    worker.addEventListener('statechange',changed)
    changed()
  }
  async function check(force=false){
    if(reloading)return
    apply()
    if(reloading)return
    reconcile()
    if(!registration||checking||navigator.onLine===false)return
    if(!force&&Date.now()-lastCheck<60000)return
    lastCheck=Date.now()
    checking=true
    try{
      await registration.update()
      watch(registration.installing);watch(registration.waiting)
      if(manualRequested&&!pending&&!registration.installing&&!registration.waiting&&registration.active?.state==='activated'){
        say('現在のバージョンは最新です。')
        manualRequested=false
      }
    }catch{lastCheck=0;failed()}
    finally{checking=false}
  }
  if(manual)manual.onclick=()=>{
    if(busy()){say('STOP・ログ保存後に更新してください。');return}
    if(pending){manualRequested=true;apply();return}
    if(navigator.onLine===false){say('オンラインで更新してください。');return}
    if(typeof TrafficUI!=='undefined')TrafficUI.refreshData(true)
    if(!sw){say('圏外起動は未対応');return}
    manualRequested=true
    say('最新版を確認中…')
    return registration?check(true):register()
  }
  if(typeof TrafficUI!=='undefined')TrafficUI.refreshData()
  if(!sw){status.textContent='圏外起動は未対応';return}
  sw.addEventListener('controllerchange',reconcile)
  for(const name of ['pointerdown','keydown','input','wheel']){
    document.addEventListener(name,()=>{quietUntil=Date.now()+1500},{passive:true,capture:true})
  }
  function resume(){
    if(document.hidden)return
    if(registration)check()
    else if(navigator.onLine!==false)register()
    if(typeof TrafficUI!=='undefined')TrafficUI.refreshData()
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()})
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('online',()=>{lastCheck=0;resume()})
  document.addEventListener('close',apply,true)
  setInterval(()=>{if(pending)apply()},1000)
  setInterval(resume,30*60*1000)
  async function register(){
    if(registering)return
    registering=true
    try{
      registration=await sw.register('./sw.js',{updateViaCache:'none'})
      registration.addEventListener('updatefound',()=>watch(registration.installing))
      watch(registration.installing);watch(registration.waiting)
      if(registration.active)status.textContent='圏外起動の準備完了'
      await check(true)
    }catch{status.textContent='圏外起動の準備ができませんでした';failed()}
    finally{registering=false}
  }
  await register()
}
enableOffline()
