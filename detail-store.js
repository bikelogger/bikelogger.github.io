// Chunked, local-only diagnostic storage. The cap is on *unwritten* rows,
// not on the length of a ride. A full/failed buffer is explicitly reported.
(function(root){
 'use strict'
 const LIMIT=36000, BATCH=600
 let opening
 function database(){
  if(!opening) opening=new Promise((resolve,reject)=>{
   if(!root.indexedDB){reject(Error('IndexedDB unavailable'));return}
   const req=root.indexedDB.open('bikelogger-detail',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('chunks',{keyPath:['id','seq']})
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
   req.onblocked=()=>reject(Error('IndexedDB blocked'))
  }).catch(error=>{opening=null;throw error})
  return opening
 }
 async function transaction(mode,action){
  const db=await database()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('chunks',mode),request=action(tx.objectStore('chunks'))
   tx.oncomplete=()=>resolve(request?.result)
   tx.onabort=tx.onerror=()=>reject(tx.error||Error('Diagnostic storage transaction failed'))
  })
 }
 const range=id=>root.IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
 const driver={
  put:(id,seq,rows)=>transaction('readwrite',s=>s.put({id,seq,count:rows.length,text:rows.join('\r\n')+'\r\n'})),
  read:id=>transaction('readonly',s=>s.getAll(range(id))),
  remove:id=>transaction('readwrite',s=>s.delete(range(id)))
 }
 class Recorder{
  constructor(id,storage=root.indexedDB?driver:null){
   this.id=id;this.storage=storage;this.rows=[];this.count=0;this.persisted=0;this.dropped=0;this.seq=0;this.writing=null;this.error=storage?'':'端末に詳細ログを保存できません（メモリのみ）'
  }
  append(row){
   if(this.rows.length>=LIMIT){this.dropped++;return false}
   this.rows.push(row);this.count++
   if(this.rows.length>=BATCH&&!this.writing&&!this.error)this.flush()
   return true
  }
  async flush(){
   if(this.writing)return this.writing
   if(this.error||!this.rows.length)return
   this.writing=(async()=>{
    while(this.rows.length&&!this.error){
     const rows=this.rows.slice(0,BATCH)
     try{
      await this.storage.put(this.id,this.seq,rows)
      this.seq++;this.persisted+=rows.length;this.rows.splice(0,rows.length)
      try{this.onCommitted?.()}catch{}
     }catch(error){this.error='詳細ログの端末保存に失敗しました（未保存分はメモリのみ）'}
    }
   })()
   try{await this.writing}finally{this.writing=null}
  }
  async parts(){
   await this.flush()
   const chunks=this.persisted?await this.storage.read(this.id):[]
   return {parts:[...chunks.map(c=>c.text),...this.rows.map(s=>s+'\r\n')],count:chunks.reduce((n,c)=>n+c.count,0)+this.rows.length}
  }
  async remove(){
   await this.flush()
   if(this.storage)await this.storage.remove(this.id)
   this.rows=[]
  }
 }
 const api={Recorder,driver,LIMIT,BATCH}
 if(typeof module!=='undefined'&&module.exports)module.exports=api
 else root.DetailStore=api
})(typeof globalThis!=='undefined'?globalThis:this)
