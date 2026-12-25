'use strict'
const BikeLanguage=(()=>{
 const {langs,words,table,dynamic}=BikeWords
 // Follow the ordered browser preferences until the rider chooses a language.
 function systemDefault(){
  const browser=typeof navigator==='undefined'?{}:navigator
  const codes=Object.keys(langs)
  for(const raw of [...(browser.languages||[]),browser.language]){
   if(typeof raw!=='string'||!raw.trim())continue
   let parts=raw.trim().replaceAll('_','-').toLowerCase().split('-')
   try{
    if(typeof Intl.Locale==='function')parts=new Intl.Locale(parts.join('-')).baseName.toLowerCase().split('-')
   }catch{continue}
   const exact=codes.find(code=>code.toLowerCase()===parts.join('-'))
   if(exact)return exact
   const base=parts[0]
   if(base==='zh'&&Object.hasOwn(langs,'zh-TW'))return 'zh-TW'
   const match=codes.find(code=>code.split('-')[0]===base)
   if(match)return match
  }
  return 'en-US'
 }
 let manual=null
 try{const saved=localStorage.getItem('blLanguage');if(Object.hasOwn(langs,saved))manual=saved
  else if(saved==='en-IN'||saved==='en-GB')manual='en-US'
  else if(saved==='zh-CN')manual='zh-TW'}catch{}
 let tag=manual||systemDefault()
 function resolve(text,lang=tag){
  const original={text,lang:'ja-JP'}
  if(lang==='ja-JP'||typeof text!=='string')return original
  const lookup=text==='案内言語'?'言語':text
  const entry=Object.hasOwn(table,lookup)?table[lookup]:null
  if(text.startsWith('音声案内：')&&table['音声案内：']?.[lang])return {text:table['音声案内：'][lang],lang}
  if(entry?.[lang])return {text:entry[lang],lang}
  const local=key=>table[key]?.[lang]||key
  const result=text=>({text,lang})
  if(/^バージョン [\d.]+$/.test(text))return result(local('バージョン')+text.slice(5))
  if(/^\d{4}年\d+月分$/.test(text))return result(text.replace('年','/').replace('月分',''))
  if(/^\d+ 件$/.test(text))return result(text.replace('件',local('件')))
  for(const suffix of ['（自動保存）','（再許可が必要）']){
   if(text.endsWith(suffix))return result(text.slice(0,-suffix.length)+local(suffix))
  }
  if(text.startsWith('読込失敗：'))return result(local('読込失敗：')+text.slice(5))
  if(text.startsWith('直近の走行・一時停止　')){
   let msg=text
   for(const part of ['直近の走行・一時停止　半径250mの収録方向数（最大）','進路一致','回（GPS更新単位）','発声開始','回'])msg=msg.replace(part,local(part))
   return result(msg)
  }
  if(text.startsWith('保存完了　'))return result(local('保存完了')+' '+text.slice(5))
  if(text.startsWith('学習結果（次回から適用）'))return result(text.replace('学習結果（次回から適用）',local('学習結果（次回から適用）')))
  const terms=words[lang]||words['en-US']
  const fill=(i,n,other={})=>({text:terms[i].replace(/\{(\w+)\}/g,(_,k)=>k==='n'?n:other[k]),lang})
  const idx=x=>/右|みぎ/.test(x)?1:/左|ひだり/.test(x)?0:2
  const dir=x=>terms[idx(x)]
  if(/^(現在地付近の予報は|気温は約|この先12時間の予想|夕方まで、|今夜、)/.test(text)){
   const w=BikeWords.weather[lang]||BikeWords.weather['en-US']
   const period=text.includes('今夜、')?w.night:w.evening
   const sentence=(key,values={})=>w[key].replace(/\{(\w+)\}/g,(_,k)=>k==='period'?period:values[k])+' '
   const forecast=text.replace(/現在地付近の予報は(.+?)です。/,(_,sky)=>sentence('forecast',{sky:w.sky[BikeWords.weather['ja-JP'].sky.indexOf(sky)]}))
    .replace(/気温は約(-?\d+)度。/,(_,n)=>sentence('temp',{n}))
    .replace(/この先12時間の予想最高気温は約(-?\d+)度、最低気温は約(-?\d+)度です。/,(_,high,low)=>sentence('highLow',{high,low}))
    .replace(/(夕方まで|今夜)、/,'')
    .replace(/(\d+)時ごろには雨の可能性があります。/,(_,n)=>sentence('rain',{n}))
    .replace('深夜には雨の可能性があります。',()=>sentence('midnight'))
    .replace('にわか雨の可能性があります。',()=>sentence('showers'))
    .replace('雨の可能性は低い予報です。',()=>sentence('dry'))
    .replace(/各時間帯の降水確率は最大(\d+)パーセントです。/,(_,n)=>sentence('peak',{n}))
   return {text:forecast.trim(),lang:BikeWords.weather[lang]?lang:'en-US'}
  }
  // Read only the slots required by this message. A missing slot
  // falls back to English without changing the language of other cues.
  let fallback=false
  const patterns=new Proxy(dynamic[lang]?.patterns||{},{
   get(source,key){
    if(key==='decimal')return source.decimal
    const value=source[key]
    if(value && (!Array.isArray(value)||value.every(Boolean)))return value
    fallback=true
    return dynamic['en-US'].patterns[key]
   }
  })
  const out=value=>({text:value,lang:fallback?'en-US':lang})
  const fmt=(key,n,values={})=>patterns[key].replace(/\{(\w+)\}/g,(_,k)=>k==='n'?n:values[k])
  const num=x=>x.replace('.',patterns.decimal||'.')
  let m
  if((m=/^メモリ地点(?:　(.*))?$/.exec(text)))return out(fmt('history',0,{address:m[1]||''}).replace(/ · $/,''))
  if((m=/^保存ルート・経由地 (\d+)件$/.exec(text)))return out(fmt('saved',m[1]))
  if((m=/^経由地 (\d+)$/.exec(text)))return out(fmt('via',m[1]))
  if((m=/^([★↻G\d○]+)\s+(地図で指定した地点|地図で選択した地点|地点)$/.exec(text)))return out(m[1]+' '+resolve(m[2],lang).text)
  if((m=/^地点を順にタップ。(最後に選んだ地点がG。)?選ばなかった地点は除外。 (.+)$/.exec(text)))return out(patterns.order+' '+(m[1]?patterns.last+' ':'')+m[2])
  if((m=/^(?:道路 )?([\d.]+) km \/ 約(\d+)分(.*)$/.exec(text)))return out(fmt('summary',num(m[1]),{min:m[2]})+(m[3]?' / '+patterns.ferry:''))
  if((m=/^(参考、)?(\d+)キロ規制です$/.exec(text)))return out(fmt(m[1]?'reference':'limit',m[2]))
  if((m=/^次の(左折|右折|直進)まで、あと([\d.]+)キロメートル$/.exec(text)))return out(fmt('km',num(m[2]),{dir:patterns.directions[idx(m[1])]}))
  if((m=/^次の交差点[をで、\s]*(左|右|ひだり|みぎ|直進)(?:折)?(?:です)?。?$/.exec(text)))return out(fmt('next',0,{dir:patterns.directions[idx(m[1])]}))
  if((m=/^残り (\S+)\s+到着 (\S+)$/.exec(text)))return out(fmt('remaining',num(m[1]),{eta:m[2]}))
  if((m=/^一時停止 (\d+)m$/.exec(text)))return out(fmt('stop',m[1]))
  if((m=/^([\d.]+)(km|m)先、(.+)$/.exec(text))){
   const cue=resolve(m[3],lang)
   return out(fmt('distance',num(m[1]),{unit:patterns.units[+(m[2]==='km')],cue:/[ぁ-ヿ一-鿿]/.test(cue.text)?patterns.check:cue.text}))
  }
  if(/^(左|右|直進|ひだり|みぎ|まっすぐ)$/.test(text))return {text:dir(text),lang}
  if((m=/^約1キロメートル先、(.+?)です$/.exec(text)))return fill(6,1,{dir:dir(m[1])})
  if((m=/^(\d+)メートル先[を、](ひだり|みぎ|まっすぐ|左|右|直進)(?:です)?(?:。続いて(\d+)メートル、(左|右|直進)方向)?$/.exec(text))){
   const s=fill(3,m[1],{dir:dir(m[2])})
   if(m[3])s.text+=' '+fill(3,m[3],{dir:dir(m[4])}).text
   return s
  }
  if((m=/^([左右])カーブ、(\d+)アール$/.exec(text)))return fill(4,m[2],{side:dir(m[1])})
  for(const [re,i] of [[/^ビー、(\d+)メートル$/,5],[/^次のカーブ、(\d+)キロ$/,7],[/^(\d+)メートル$/,8],[/^(\d+)アール$/,9],[/^最大バンク角、(\d+)度$/,10]]){
   if((m=re.exec(text)))return fill(i,m[1])
  }
  if(entry?.['en-US'])return {text:entry['en-US'],lang:'en-US'}
  return original
 }
 function speech(text,synth){
  let s=resolve(text)
  // An old cached route can still contain Japanese provider instructions.
  if(tag.startsWith('en-')&&s.lang==='ja-JP'){
   s={lang:tag,text:/[ぁ-ヿ一-鿿]/.test(s.text)?dynamic['en-US'].patterns.check:s.text}
  }
  if(!tag.startsWith('en-')&&tag!=='ja-JP'&&dynamic[tag]?.patterns.unavailable&&s.lang!==tag){
   s={lang:tag,text:s.lang==='en-US'?dynamic[tag].patterns.unavailable:/[ぁ-ヿ一-鿿]/.test(s.text)?dynamic[tag].patterns.check:s.text}
  }
  const u=new window.SpeechSynthesisUtterance(s.text)
  u.lang=s.lang
  const voices=synth?.getVoices?.()||[],match=v=>v.lang.toLowerCase()===s.lang.toLowerCase()
  const voice=voices.find(v=>match(v)&&v.localService)||voices.find(match)||voices.find(v=>v.lang.split('-')[0]===s.lang.split('-')[0])
  if(voice)u.voice=voice
  return u
 }
 function init(){
  const menu=document.getElementById('language')
  const auto=new Option("Auto","auto")
  menu.add(auto)
  for(const [code,name] of Object.entries(langs))menu.add(new Option(name,code))
  const original=new WeakMap(),labels=new WeakMap()
  let observer
  function translate(node){
   if(node.nodeType===3){
    const old=original.get(node),raw=old?.shown===node.data?old.raw:node.data
    if(!/[ぁ-ヿ一-鿿]/.test(raw)&&!Object.hasOwn(table,raw.trim()))return
    const key=raw.trim().replace(/^[▶▷Ⅱ⏸]\s*/,'')
    const shown=raw.replace(key,()=>resolve(key).text)
    if(shown!==node.data){original.set(node,{shown,raw});node.data=shown}
    return
   }
   if(node.nodeType!==1||node.matches('script,style,svg,canvas,textarea,#language,#viewerFile,#navResults,#navPlace,#navAddress'))return
   const label=node.getAttribute?.('aria-label')
   if(label){
    const old=labels.get(node),raw=old?.shown===label?old.raw:label
    const shown=resolve(raw).text
    if(shown!==label){labels.set(node,{raw,shown});node.setAttribute('aria-label',shown)}
   }
   for(const child of node.childNodes)translate(child)
  }
  function update(){
   const preferred=systemDefault()
   tag=manual||preferred
   auto.textContent='Auto · '+langs[preferred]
   menu.value=manual||'auto';document.documentElement.lang=tag
   observer?.disconnect()
   translate(document.body)
   const query=document.getElementById('navQuery')
   if(query)query.placeholder=resolve('地名・施設名・住所').text
   if(tag==='ja-JP')return
   observer=new MutationObserver(changes=>{
    for(const change of changes){
     if(change.target.parentElement?.closest('svg,canvas,#viewerFile,#navResults,#navPlace,#navAddress'))continue
     if(change.type==='characterData')translate(change.target)
     else for(const child of change.addedNodes)translate(child)
    }
   })
   observer.observe(document.body,{childList:true,characterData:true,subtree:true})
  }
  menu.onchange=()=>{
   manual=Object.hasOwn(langs,menu.value)?menu.value:null
   try{if(manual)localStorage.setItem('blLanguage',manual);else localStorage.removeItem('blLanguage')}catch{}
   update()
  }
  window.addEventListener('languagechange',update)
  update()
 }
 return {resolve,speech,init,get routeLanguage(){return BikeWords.routes[tag]||'en-US'}}
})()
if(typeof document!=='undefined'&&typeof MutationObserver!=='undefined')BikeLanguage.init()
