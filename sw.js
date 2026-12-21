const prefix='bike-logger-web:'+self.registration.scope
const nameOfCache=prefix+'0.2.3'
const files=['index.html','attitude.js','android-bank.js','android-session.js','ui.js','ui.css','tire-outline.js','detail-store.js','ride.js','offline.js','app.webmanifest','bank-voice.js','voice.js','opening.js','opening.webp','opening-landscape.webp','opening-bike.webp','opening-engine.mp3','radius.js','map.js','map-ui.js','replay-graph.js','map-bike-0.webp','map-bike-1.webp']
const urls=files.map(file=>new URL(file,self.registration.scope).href)
self.addEventListener('install',event=>event.waitUntil(
  caches.open(nameOfCache).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'}))))
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith(prefix)&&key!==nameOfCache)await caches.delete(key)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  url.search=''
  const target=url.href===self.registration.scope?urls[0]:url.href
  if(urls.includes(target))event.respondWith(
    caches.open(nameOfCache).then(async cache=>(await cache.match(target))||fetch(event.request))
  )
})
