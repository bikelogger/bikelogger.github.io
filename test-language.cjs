'use strict'
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const {resolve,langs}=vm.runInNewContext(['translations.js','locale.js'].map(p=>fs.readFileSync(p,'utf8')).join('\n;')+';({resolve:BikeLanguage.resolve,langs:BikeWords.langs})',{})
assert.equal(Object.keys(langs).length,24)
assert.equal(resolve('設定').text,'設定')
assert.equal(resolve('設定','en-US').text,'Settings')
assert.equal(resolve('とまれ','en-US').text,'Stop')
assert.match(resolve('50メートル先を左','en-US').text,/50.*left/i)
for(const code of Object.keys(langs)){
 const s=resolve('最大バンク角、23度',code)
 assert.match(s.text,/23/)
 assert.doesNotMatch(s.text,/undefined|\{/)
}
