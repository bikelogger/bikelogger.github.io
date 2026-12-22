'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const read=p=>fs.readFileSync(p,'utf8')
const manifest=JSON.parse(read('app.webmanifest')),html=read('index.html')
assert.equal(manifest.name,'BikeLogger')
assert.equal(manifest.short_name,'BikeLogger')
assert.equal(manifest.start_url,'./')
assert.equal(manifest.scope,'./')
assert.equal(manifest.display,'standalone')
assert.match(html,/<title>BikeLogger<\/title>/)
assert.match(html,/<meta name="apple-mobile-web-app-title" content="BikeLogger">/)
const expected=[['icon-web-192-v2.png',192,'any'],['icon-web-512-v2.png',512,'any'],['icon-web-maskable-512-v2.png',512,'maskable']]
function png(file,size){
 const data=fs.readFileSync(file)
 assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 assert.equal(data.subarray(12,16).toString(),'IHDR')
 assert.equal(data.readUInt32BE(16),size)
 assert.equal(data.readUInt32BE(20),size)
}
for(const [file,size,purpose] of expected){
 assert.ok(manifest.icons.some(i=>i.src==='./'+file&&i.sizes===size+'x'+size&&i.type==='image/png'&&i.purpose===purpose))
 png(file,size)
}
png('apple-touch-icon-v2.png',180)
assert.match(html,/<link rel="apple-touch-icon" sizes="180x180" href="\.\/apple-touch-icon-v2\.png">/)
assert.match(html,/<link rel="icon" type="image\/png" sizes="192x192" href="\.\/icon-web-192-v2\.png">/)
const urls=vm.runInNewContext(read('sw.js')+'\nurls',{URL,self:{registration:{scope:'https://site.example/'},addEventListener(){}}})
for(const file of [...expected.map(x=>x[0]),'apple-touch-icon-v2.png','app.webmanifest'])assert.ok(urls.includes('https://site.example/'+file),file+' not pre-cached')
console.log('Web launcher manifest, PNG dimensions, icons, home-screen name, scope and offline cache passed')
