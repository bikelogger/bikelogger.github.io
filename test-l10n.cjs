'use strict'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=p=>fs.readFileSync(__dirname+'/'+p,'utf8')
const packed=read('translations.js')
assert.equal(require('./build-locales.cjs'),packed)
const code=vm.createScript(packed+read('locale.js')+'\n;BikeLanguage')
const files=fs.readdirSync(__dirname+'/locales').filter(x=>x.endsWith('.json'))
const modes=read('index.html').split('id="navMode"')[1].split('</select>')[0]
const choices=[...modes.matchAll(/<option (?!disabled)[^>]*>([^<]+)/g)].map(x=>x[1])
assert.equal(choices.length,7)
let cases=0
for(const file of files){
 const tag=file.slice(0,-5),d=JSON.parse(read('locales/'+file))
 const L=code.runInNewContext({localStorage:{getItem:()=>tag},window:{SpeechSynthesisUtterance:class{constructor(text){this.text=text}}}})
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
 if(['fr-FR','ko-KR'].includes(tag)){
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
