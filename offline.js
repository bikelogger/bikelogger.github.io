async function enableOffline(){
  const status=document.getElementById('offline')
  try {
    const registration=await navigator.serviceWorker.register('./sw.js')
    await navigator.serviceWorker.ready
    status.textContent='圏外起動の準備完了'
    const update=()=>{status.textContent='更新あり・記録終了後に全画面を閉じて再起動'}
    if(registration.waiting)update()
    registration.addEventListener('updatefound',()=>{
      const worker=registration.installing
      worker?.addEventListener('statechange',()=>{
        if(worker.state==='installed' && registration.active)update()
      })
    })
  } catch {
    status.textContent='圏外起動の準備ができませんでした'
  }
}
enableOffline()
