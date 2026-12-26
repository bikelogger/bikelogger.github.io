'use strict'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=p=>fs.readFileSync(__dirname+'/'+p,'utf8')
const packed=read('translations.js')
assert.equal(require('./build-locales.cjs'),packed)
const code=vm.createScript(packed+read('locale.js')+'\n;BikeLanguage')
const shipped=vm.runInNewContext(packed+';BikeWords')
const tags=Object.keys(shipped.langs)
assert.deepEqual(tags,["ja-JP", "en-US", "ko-KR", "zh-TW", "fr-FR", "de-DE", "es-419"])
const files=tags.map(tag=>tag+'.json')
for(const [saved,browser,expected] of [
 ['en-IN','fr','en-US'],['en-GB','ja','en-US'],['zh-CN','en','zh-TW'],
 ['th-TH','de-AT','de-DE'],[null,'zh-Hans','zh-TW'],[null,'ko','ko-KR'],
 [null,'hi','en-US'],[null,'es-ES','es-419'],[null,'fr-CA','fr-FR']
]){
 const lang=code.runInNewContext({navigator:{language:browser},localStorage:{getItem:()=>saved}})
 assert.equal(lang.resolve('記録を開始しました。').lang,expected)
}
const modes=read('index.html').split('id="navMode"')[1].split('</select>')[0]
const choices=[...modes.matchAll(/<option (?!disabled)[^>]*>([^<]+)/g)].map(x=>x[1])
assert.equal(choices.length,7)
let cases=0
for(const file of files){
 const tag=file.slice(0,-5),d=JSON.parse(read('locales/'+file))
 const L=code.runInNewContext({localStorage:{getItem:()=>tag},window:{SpeechSynthesisUtterance:class{constructor(text){this.text=text}}}})
 for(const section of ['table','words','weather','patterns']){
  for(const [k,v] of Object.entries(d[section]))assert.ok(v?.trim(),tag+' '+k)
 }
 for(const key of [...choices,'記録を開始しました。','出発時の天気と雨の予報を案内']){
  const u=L.speech(key)
  assert.equal(u.lang,tag,key)
  assert.equal(u.text,d.table[key],tag+key)
 }
 for(const sky of Object.keys(d.weather).slice(0,8)){
  for(const tail of ['夕方まで、15時ごろには雨の可能性があります。','今夜、深夜には雨の可能性があります。','夕方まで、にわか雨の可能性があります。','今夜、雨の可能性は低い予報です。']){
   const dry=tail.includes('低い')
   const msg='現在地付近の予報は'+sky+'です。気温は約-3度。この先12時間の予想最高気温は約11度、最低気温は約-5度です。'+tail+(dry?'':'各時間帯の降水確率は最大72パーセントです。')
   const u=L.speech(msg)
   assert.equal(u.lang,tag)
   assert.equal(L.resolve(msg).text,u.text)
   for(const v of [d.weather[sky],'-3','11','-5',d.weather[tail.split('、')[0]]])assert.ok(u.text.includes(v),u.text)
   assert.equal(u.text.includes('72'),!dry)
   assert.doesNotMatch(u.text,/undefined|null|[{}]/)
   if(tag!=='ja-JP')assert.doesNotMatch(u.text,/[ぁ-ヿ]/)
   cases++
  }
 }
 if(tag!=='ja-JP'){
  for(const key of ['次の交差点を左','40キロ規制です','経由地 3','道路 3.2 km / 約5分'])assert.equal(L.resolve(key).lang,tag)
 }
}
console.log(files.length,'locales,',cases,'forecasts OK')
// Switch the same DOM nodes through every locale and back to Japanese.
const menu={add(){}},mode={setAttribute(){}}
const nodes=[...choices,'記録を開始しました。'].map(data=>({nodeType:3,data}))
const document={documentElement:{},body:{nodeType:1,matches:()=>false,childNodes:nodes},
 getElementById:id=>({language:menu,navMode:mode})[id]}
vm.runInNewContext(packed+read('locale.js'),{document,window:{addEventListener(){}},
 Option:class{},MutationObserver:class{disconnect(){} observe(){}}})
for(const file of [...files,'ja-JP.json']){
 menu.value=file.slice(0,-5)
 menu.onchange()
 const table=JSON.parse(read('locales/'+file)).table
 assert.deepEqual(nodes.map(x=>x.data),[...choices,'記録を開始しました。'].map(key=>table[key]),file)
}
console.log('Language switching OK')
for(const tag of tags){
 const L=code.runInNewContext({localStorage:{getItem:()=>tag}})
 const d=JSON.parse(read('locales/'+tag+'.json'))
 assert.equal(L.routeLanguage,d.routeLanguage)
 for(const key in d.table){
  if(tag!=='ja-JP'&&key==='案内言語')continue
  assert.equal(L.resolve(key).text,d.table[key],tag+' '+key)
 }
 const info=d.table[Object.keys(d.table).find(k=>k.startsWith('モーション・GPSの取得'))]
 for(const id of ['Open-Meteo','Photon','Overpass','Valhalla','GitHub','OpenStreetMap','LogViewer','ZIP','CSV','STOP'])assert.ok(info.includes(id),tag+' '+id)
 for(const label of ['バージョン 0.2.71','保存完了　ride.zip','経由地 2','一時停止 45m','50m先、次の交差点を右','最大バンク角、32度']){
  const msg=L.resolve(label)
  assert.equal(msg.lang,tag)
  assert.doesNotMatch(msg.text,/undefined|null|[{}]/)
  assert.deepEqual(msg.text.match(/[0-9]+/g),label.match(/[0-9]+/g))
 }
}
console.log('Full dictionary and dynamic labels OK')
