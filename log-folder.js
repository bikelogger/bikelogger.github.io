'use strict'
// Directory handles are structured-cloned into IndexedDB. Never put one in a ride or ZIP.
const LogFolder=(()=>{
 const get=id=>document.getElementById(id),mode={mode:'readwrite'}
 const enabled=get('logSaving'),pick=get('zipFolder'),reset=get('zipReset'),grant=get('zipGrant')
 const supported=typeof window.showDirectoryPicker==='function'
 let folder=null,permission=false,editing=false,loading=supported,dbPromise
 const writing=new Set()
 let lastLabel
 const note=text=>get('zipStatus').textContent=text
 function storage(action){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open('bikelogger-folder',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('settings')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=req.onblocked=()=>reject(req.error||Error('保存先の設定を開けません'))
  }).catch(e=>{dbPromise=null;throw e})
  return dbPromise.then(db=>new Promise((resolve,reject)=>{
   const tx=db.transaction('settings',action?'readwrite':'readonly'),s=tx.objectStore('settings')
   tx.onerror=tx.onabort=()=>reject(tx.error)
   const request=action?action(s):s.get('folder')
   tx.oncomplete=()=>resolve(request.result)
  }))
 }
 function sync(){
  const locked=!!phase||editing||writing.size>0
  enabled.disabled=locked
  pick.disabled=reset.disabled=grant.disabled=locked||loading
  pick.hidden=!supported
  reset.hidden=!folder
  grant.hidden=!folder||permission
  const label=loading?'確認中…':!folder?'ブラウザ内保存／ZIP出力':folder.name+(permission?'（自動保存）':'（再許可が必要）')
  if(lastLabel!==label){lastLabel=label;get('zipLabel').textContent=label}
 }
 const ready=(async()=>{
  if(!supported){note('フォルダ指定に非対応です。LogViewerの「ZIP」で取り出せます。');return}
  try{
   folder=await storage()
   if(folder)permission=await folder.queryPermission(mode)==='granted'
  }catch{note('保存先を確認できません。ブラウザ内に保存します。')}
  finally{loading=false;sync()}
 })()
 async function change(action){
  if(phase||editing||writing.size||loading)return
  editing=true;sync()
  try{
   if(action==='reset'){
    await storage(s=>s.delete('folder'));folder=null;permission=false;note('標準のブラウザ内保存に戻しました。')
   }else{
    const next=action==='grant'?folder:await window.showDirectoryPicker({id:'bikelogger',...mode})
    // The directory picker may already have granted read/write access.
    if(await next.queryPermission(mode)!=='granted'&&await next.requestPermission(mode)!=='granted')throw Error()
    let retained=true
    if(next!==folder){
     try{await storage(s=>s.put(next,'folder'))}
     catch{
      // Do not silently revert to an old destination on the next launch.
      if(folder)throw Error()
      retained=false
     }
    }
    folder=next;permission=true
    note(retained?'STOP時にZIPを保存します。ブラウザ内にも残ります。':'保存先は今回の起動中のみ有効です。')
   }
  }catch(e){if(e?.name!=='AbortError')note('保存先を変更できません。フォルダと書き込み許可を確認してください。')}
  finally{editing=false;sync()}
 }
 pick.onclick=()=>change('pick')
 reset.onclick=()=>change('reset')
 grant.onclick=()=>change('grant')
 enabled.checked=true
 try{enabled.checked=localStorage.getItem('blOverwrite')!=='false'}catch{}
 enabled.onchange=()=>{try{localStorage.setItem('blOverwrite',String(enabled.checked))}catch{}sync();if(typeof uiSync==='function')uiSync()}
 function filename(x){
  const d=new Date(x.id),two=n=>String(n).padStart(2,'0')
  return 'BL'+[d.getFullYear()%100,d.getMonth()+1,d.getDate()].map(two).join('')+'_'+
   [d.getHours(),d.getMinutes(),d.getSeconds()].map(two).join('')+'_'+(x.vehicle==='car'?'CAR':'BIKE')
 }
 async function write(dir,base,blob){
  for(let n=0;n<100;n++){
   const name=base+(n?'_'+n:'')+'.zip'
   try{await dir.getFileHandle(name);continue}
   catch(e){if(e.name!=='NotFoundError')throw e}
   const file=await dir.getFileHandle(name,{create:true})
   const stream=await file.createWritable({mode:'exclusive'})
   try{
    if((await file.getFile()).size)throw Error('同名ファイルがあります')
    await stream.write(blob);await stream.close()
   }catch(e){try{await stream.abort()}catch{}throw e}
   const copy=await file.getFile()
   if(copy.size!==blob.size)throw Error('ZIPサイズ不一致')
   for(let i=0;i<blob.size;i+=65536){
    const bytes=async b=>new Uint8Array(await b.slice(i,i+65536).arrayBuffer())
    const [a,b]=await Promise.all([bytes(blob),bytes(copy)])
    if(a.length!==b.length||a.some((v,k)=>v!==b[k]))throw Error('ZIPの検証に失敗しました')
   }
   return name
  }
  throw Error('同名ファイルが多すぎます')
 }
 // Reserve the destination before async chunk flushing, including during startup restore.
 function reserve(x,automatic=false){
  if(!supported||(!folder&&!loading)||writing.has(x.id))return null
  writing.add(x.id);sync()
  // Only the folder controls in Settings can request access.
  const access=(async()=>{
   try{
    await ready
    if(!folder)return null
    permission=await folder.queryPermission(mode)==='granted'
    return permission
   }catch{permission=false;return false}
  })()
  return async make=>{
   try{
    const allowed=await access
    if(allowed===null)return null
    if(!allowed){
     note('保存先を確認できません。ブラウザ内に保存します。')
     // With no folder permission, use the ordinary internal rotation policy.
     return automatic?null:false
    }
    const dir=folder,base=filename(x)
    note('ZIP保存中…')
    const {blob}=await make()
    const save=async()=>{
     const name=await write(dir,base,blob)
     if(automatic&&x.overwrite){
      try{
       const key='latestZip:'+dir.name
       const previous=await storage(s=>s.get(key))
       const file=await dir.getFileHandle(name),copy=await file.getFile()
       await storage(s=>s.put({file,name,size:copy.size,mtime:copy.lastModified},key))
       if(previous&&previous.name!==name){
        const old=await dir.getFileHandle(previous.name)
        if(await old.isSameEntry(previous.file)){
         const check=await old.getFile()
         if(check.size===previous.size&&check.lastModified===previous.mtime)await dir.removeEntry(previous.name)
        }
       }
      }catch{/* Never delete an unidentifiable or changed archive. */}
     }
     return name
    }
    const name=navigator.locks?await navigator.locks.request('bikelogger-zip',save):await save()
    note('保存完了　'+name)
    return true
   }catch(e){
    if(e?.name==='NotAllowedError')permission=false
    note('フォルダ保存に失敗しました。許可と空き容量を確認し、LogViewerから再保存してください。')
    return false
   }finally{writing.delete(x.id);sync()}
  }
 }
 sync()
 return {sync,reserve,ready,filename,get overwrite(){return enabled.checked},get busy(){return editing||writing.size>0},
  get writable(){return !!folder&&permission},writing:id=>writing.has(id)}
})()
