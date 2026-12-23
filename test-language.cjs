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
