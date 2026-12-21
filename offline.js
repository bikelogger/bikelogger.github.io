'use strict';
async function enableOffline(){
  const status=document.getElementById('offline'),available=document.getElementById('updateAvailable'),manual=document.getElementById('checkUpdate'),notice=document.getElementById('updateStatus')
  let registration=null,checking=false,lastCheck=0
  // A manual update must never leave while samples or an unsaved buffer remain.
  function busy(){
    if(typeof phase!=='undefined'&&phase)return true
    if(typeof r!=='undefined'&&r&&!r.deleted&&!r.demo){
      if(typeof saved!=='undefined'&&!saved)return true
      if([r.normal,r.detail].filter(Boolean).some(d=>d.error||d.dropped||d.rows.length||d.persisted<d.count))return true
    }
    return false
  }
  function update(){
    if(!registration?.waiting)return false
    status.textContent='更新あり'
    if(available)available.hidden=false
    if(notice)notice.textContent='新しいバージョンがあります。STOP・ログ保存後に更新できます。'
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
  if(!('serviceWorker' in navigator)){status.textContent='圏外起動は未対応';return}
  try{
    const initialController=navigator.serviceWorker.controller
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
    // Check after returning to the app, without reloading or interfering with rides.
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden||navigator.onLine===false||checking||Date.now()-lastCheck<15000)return
      if(update())return
      lastCheck=Date.now();registration.update().catch(()=>{})
    })
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      // Another tab may have activated a newer worker. Keep this page and
      // all active sensor callbacks alive until the user elects to leave.
      if(!initialController)return
      if(available){available.hidden=false;available.textContent='更新ページへ'}
      status.textContent='更新済み・再起動可能'
    })
  }catch{status.textContent='圏外起動の準備ができませんでした'}
}
enableOffline()
