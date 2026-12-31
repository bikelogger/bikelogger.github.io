const prefix='bike-logger-web:'+self.registration.scope
const APP_VERSION='0.2.82'
const nameOfCache=prefix+APP_VERSION
const files=['index.html','attitude.js','android-bank.js','android-session.js','scenery.js','ui.js','ui.css','tire-outline.js','detail-store.js','pako-inflate.js','ride-zip.js','ride.js','log-folder.js','offline.js','app.webmanifest','icon-web-192-v2.png','icon-web-512-v2.png','icon-web-maskable-512-v2.png','apple-touch-icon-v2.png','bank-voice.js','weather.js','translations.js','locale.js','radio.js','voice.js','opening.js','opening.webp','opening-landscape.webp','opening-bike.webp','opening-engine.mp3','radius.js','map.js','rain.js','map-ui.js','replay-graph.js','map-bike-0.webp','map-bike-1.webp','map-bike-2.webp','map-car-0.webp','map-car-1.webp','map-car-2.webp','route-curves.js','nav-core.js','curve-ui.js','junction.js','traffic-core.js','traffic-osm.js','traffic-japan.js','traffic-ui.js','course.html','course-view.js','course-file.js','nav-ui.js','replay-nav.js','log-import.js']
const urls=files.map(file=>new URL(file,self.registration.scope).href)
// Fetch a coherent release even when an HTTP cache still holds the old URLs.
// A partial install must leave the previous offline app usable.
const asset=url=>url+'?bl='+APP_VERSION
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(nameOfCache)
  await cache.addAll(urls.map(url=>new Request(asset(url),{cache:'reload'})))
  const [html,script]=await Promise.all(['index.html','ride.js'].map(async file=>{
    const res=await cache.match(asset(new URL(file,self.registration.scope).href))
    return res.text()
  }))
  if(!html.includes('Web '+APP_VERSION+'<')||!script.includes("APP_VERSION='"+APP_VERSION+"'")){
    throw Error('Incomplete BikeLogger release')
  }
  // Pages decide when it is safe to reload. No action is required to activate.
  await self.skipWaiting()
})()))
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
    caches.open(nameOfCache).then(async cache=>(await cache.match(asset(target)))||fetch(event.request))
  )
})

// A waiting worker can be activated by the idle app or the manual update page.
// Other open tabs are never reloaded by the worker; logs are not touched.
self.addEventListener('message',event=>{
  if(event.data?.type==='BIKELOGGER_VERSION')event.ports?.[0]?.postMessage({version:APP_VERSION})
  if(event.data?.type==='BIKELOGGER_ACTIVATE_UPDATE'){
    event.waitUntil(self.skipWaiting())
  }
})

