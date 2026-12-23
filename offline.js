'use strict';
async function enableOffline(){
  const status=document.getElementById('offline'),available=document.getElementById('updateAvailable'),manual=document.getElementById('checkUpdate'),notice=document.getElementById('updateStatus')
  let registration=null,checking=false,lastCheck=0
  // A manual update must never leave while samples or an unsaved buffer remain.
  function busy(){
    if(typeof LogFolder!=='undefined'&&LogFolder.busy)return true
    if(typeof phase!=='undefined'&&phase)return true
    if(typeof r!=='undefined'&&r&&!r.deleted&&!r.demo){
      if(typeof saved!=='undefined'&&!saved)return true
      if([r.normal,r.detail,r.extra].filter(Boolean).some(d=>d.error||d.dropped||d.rows.length||d.persisted<d.count))return true
    }
    return false
  }
  let activeChanged=false,activating=null,reloading=false,quietUntil=0
  function idle(){
    return !document.hidden&&!busy()&&!document.querySelector('dialog[open]')&&
      !document.getElementById('mainDestination')?.value&&Date.now()>=quietUntil
  }
  function applyWhenIdle(){
    if(reloading||checking||!registration||!idle())return
    if(activeChanged){
      reloading=true
      location.reload()
      return
    }
    const worker=registration.waiting
    if(worker&&worker!==activating&&!registration.installing){
      activating=worker
      try{worker.postMessage({type:'BIKELOGGER_ACTIVATE_UPDATE'})}catch{activating=null}
    }
  }
  function update(){
    if(!registration?.waiting)return false
    status.textContent='自動更新待ち'
    if(available)available.hidden=false
    if(notice)notice.textContent='新しいバージョンを準備しました。操作終了・ログ保存後に自動更新します。'
    return true
  }
  function openUpdater(){
    if(busy()){if(notice)notice.textContent='停止し、ログの保存を確認してから更新してください。';alert('計測中または未保存のログがあります。STOPして保存を確認してください。');return}
    if(navigator.onLine===false){if(notice)notice.textContent='オンラインで更新してください。';return}
    // Do not clear site data or caches from the page. The recovery page is
    // deliberately not in the offline asset list, including on old releases.
    location.assign('./update.html')
  }
  if(available)available.onclick=openUpdater
  if(manual)manual.onclick=async()=>{
    if(busy()){if(notice)notice.textContent='STOP・ログ保存後に更新してください。';return}
    if(typeof TrafficUI!=='undefined')TrafficUI.refreshData(true)
    if(!registration){openUpdater();return}
    if(update()){openUpdater();return}
    if(checking)return
    if(navigator.onLine===false){if(notice)notice.textContent='オンラインで更新してください。';return}
    checking=true;manual.disabled=true
    if(notice)notice.textContent='最新版を確認中…'
    try{
      await registration.update()
      if(!update()){
        if(registration.installing){if(notice)notice.textContent='更新を準備中です。準備後に更新ボタンが表示されます。'}
        else if(notice)notice.textContent='現在のバージョンは最新です。'
      }else openUpdater()
    }catch{if(notice)notice.textContent='確認できませんでした。通信を確認してください。'}
    finally{checking=false;manual.disabled=false;lastCheck=Date.now()}
  }
  if(!('serviceWorker' in navigator)){if(typeof TrafficUI!=='undefined')TrafficUI.refreshData();status.textContent='圏外起動は未対応';return}
  try{
    let hadController=!!navigator.serviceWorker.controller
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      // Claiming the first installation does not require a reload.
      if(!hadController&&!activating){hadController=true;return}
      activeChanged=true
      status.textContent='更新済み・待機中'
      applyWhenIdle()
    })
    for(const event of ['pointerdown','pointerup','keydown','input','wheel'])
      document.addEventListener(event,()=>{quietUntil=Date.now()+12000},{passive:true,capture:true})
    registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    function watch(worker){
      if(!worker)return
      worker.addEventListener('statechange',()=>{if(worker.state==='installed'&&registration.active)update()})
    }
    registration.addEventListener('updatefound',()=>watch(registration.installing))
    watch(registration.installing)
    await navigator.serviceWorker.ready
    status.textContent='圏外起動の準備完了'
    update()
    function check(){
      if(document.hidden||checking||navigator.onLine===false)return
      if(typeof TrafficUI!=='undefined')TrafficUI.refreshData()
      if(Date.now()-lastCheck<60000)return
      lastCheck=Date.now()
      registration.update().then(update).catch(()=>{})
    }
    document.addEventListener('visibilitychange',check)
    window.addEventListener('online',check)
    setInterval(check,30*60*1000)
    setInterval(()=>{if(activeChanged||registration.waiting)applyWhenIdle()},2500)
    check()
    applyWhenIdle()
  }catch{status.textContent='圏外起動の準備ができませんでした'}
}
enableOffline()
