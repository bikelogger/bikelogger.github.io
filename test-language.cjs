'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const {resolve,langs}=vm.runInNewContext(['translations.js','locale.js'].map(p=>fs.readFileSync(p,'utf8')).join('\n;')+';({resolve:BikeLanguage.resolve,langs:BikeWords.langs})',{})
assert.equal(Object.keys(langs).length,24)
assert.equal(resolve('設定').text,'Settings')
assert.equal(resolve('設定','en-US').text,'Settings')
assert.equal(resolve('とまれ','en-US').text,'Stop')
assert.match(resolve('50メートル先を左','en-US').text,/50.*left/i)
for(const code of Object.keys(langs)){
 const s=resolve('最大バンク角、23度',code)
 assert.match(s.text,/23/)
 assert.doesNotMatch(s.text,/undefined|\{/)
}

const source=['translations.js','locale.js'].map(p=>fs.readFileSync(p,'utf8')).join('\n;')
function detected(languages,language,saved){
 const api=vm.runInNewContext(source+';BikeLanguage',{navigator:{languages,language},localStorage:{getItem(){return saved}}})
 return api.resolve('左').lang
}
for(const code of Object.keys(langs))assert.equal(detected([code]),code)
assert.equal(detected(['ru-RU','ja']), 'ja-JP')
assert.equal(detected(['fr-CA','ja-JP']), 'fr-FR')
assert.equal(detected(['ru-RU','pl-PL']), 'en-US')
assert.equal(detected(['de-DE'],'de-DE','ja-JP'), 'ja-JP')
assert.equal(detected(['en-gb'],'fr-FR','invalid'), 'en-GB')
assert.equal(detected([],'ko-KR'), 'ko-KR')
assert.equal(detected(['zh-Hant-HK']), 'zh-TW')
assert.equal(detected(['zh-Hans-SG']), 'zh-CN')
assert.equal(detected(['pt-PT']), 'pt-BR')
assert.equal(detected(['en-IN-u-nu-latn']), 'en-IN')
assert.equal(detected(['xx',null,'bad tag']), 'en-US')

// The native-language names in the picker are intentionally excluded.
const settingsHtml=fs.readFileSync('index.html','utf8')
for(const dialog of ['preferences','curveParams','privacy']){
 const fragment=settingsHtml.split('<dialog id="'+dialog+'"')[1].split('</dialog>')[0]
 for(const node of fragment.split(/<[^>]*>/)){
  const label=node.trim()
  if(/[ぁ-ヿ一-鿿]/.test(label))assert.doesNotMatch(resolve(label,'en-US').text,/[ぁ-ヿ一-鿿]/,label)
 }
}
for(const text of ['ブラウザ内保存／ZIP出力','圏外起動の準備完了','現在地付近の予報は晴れ時々曇りです。気温は約9度。今夜、雨の可能性は低い予報です。']){
 assert.doesNotMatch(resolve(text,'en-GB').text,/[ぁ-ヿ一-鿿]/)
 assert.equal(resolve(text,'ja-JP').text,text)
}

for(const tag of ['en-US','en-GB']){
 const api=vm.runInNewContext(source+';BikeLanguage',{navigator:{language:tag},window:{SpeechSynthesisUtterance:class{constructor(text){this.text=text}}}})
 assert.equal(api.routeLanguage,'en-US')
 for(const [input,pattern] of [['40キロ規制です',/Speed limit.*40/],['参考、50キロ規制です',/Advisory.*50/],['次の交差点、左',/left at the next/],['次の右折まで、あと2.5キロメートル',/2.5.*right/],['100m先、次の交差点を右折',/100.*right/],['50m先、Enter the roundabout',/50.*roundabout/],['100メートル先をひだり',/100.*left/],['この先、踏切です',/crossing/],['目的地に到着しました',/destination/],['ルートを外れました',/route/],['ルートに戻りました',/route/],['環状交差点に入る',/junction diagram/]]){
  const u=api.speech(input)
  assert.match(u.lang,/^en-/);assert.match(u.text,pattern,input);assert.doesNotMatch(u.text,/[ぁ-ヿ一-鿿]/)
 }
}
