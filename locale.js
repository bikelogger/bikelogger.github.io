'use strict'
const BikeLanguage=(()=>{
 const {langs,words,table}=BikeWords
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
   const base=parts[0]==='tl'?'fil':parts[0]==='in'?'id':parts[0]
   if(base==='zh')return parts.includes('hant')||(!parts.includes('hans')&&parts.some(x=>['tw','hk','mo'].includes(x)))?'zh-TW':'zh-CN'
   const match=codes.find(code=>code.split('-')[0]===base)
   if(match)return match
  }
  return 'en-US'
 }
 let manual=null
 try{const saved=localStorage.getItem('blLanguage');if(Object.hasOwn(langs,saved))manual=saved}catch{}
 let tag=manual||systemDefault()
 function resolve(text,lang=tag){
  const original={text,lang:'ja-JP'}
  if(lang==='ja-JP'||typeof text!=='string')return original
  const lookup=text==='案内言語'?'言語':text
  const entry=Object.hasOwn(table,lookup)?table[lookup]:null
  const english=value=>({text:value,lang:'en-US'})
  if(/^バージョン [\d.]+$/.test(text))return english(text.replace('バージョン','Version'))
  if(/^\d{4}年\d+月分$/.test(text))return english(text.replace('年','/').replace('月分',''))
  if(/（自動保存）$|（再許可が必要）$/.test(text))return english(text.replace('（自動保存）',' (auto-save)').replace('（再許可が必要）',' (permission needed)'))
  if(text.startsWith('読込失敗：'))return english('Could not import traffic data. Check the file.')
  if(text.startsWith('直近の走行・一時停止　'))return english(text.replace('直近の走行・一時停止　半径250mの収録方向数（最大）','Last ride: stop approaches within 250 m (max) ').replace('進路一致','matches ').replace('回（GPS更新単位）',' GPS fixes').replace('発声開始 ','voice alerts ').replace('回',''))
  if(text.startsWith('保存完了　'))return english(text.replace('保存完了　','Saved: '))
  if(text.startsWith('学習結果（次回から適用）'))return english(text.replace('学習結果（次回から適用）','Learned for next ride:'))
  if(text.startsWith('音声案内：'))return english('Check your device speech settings.')
  if(/^(現在地付近の予報は|気温は約|この先12時間の予想|夕方まで、|今夜、)/.test(text)){
   const sky={'晴れ':'clear','晴れ時々曇り':'partly cloudy','曇り':'cloudy','霧':'fog','霧雨':'drizzle','雨':'rain','雪':'snow','雷雨':'thunderstorms'}
   return english(text.replace(/現在地付近の予報は(.+?)です。/,(_,k)=>'Local forecast: '+sky[k]+'. ')
    .replace(/気温は約(-?\d+)度。/,'About $1°C. ')
    .replace(/この先12時間の予想最高気温は約(-?\d+)度、最低気温は約(-?\d+)度です。/,'Next 12 hours: high $1°C, low $2°C. ')
    .replace('夕方まで、','Until evening: ').replace('今夜、','Tonight: ')
    .replace(/(\d+)時ごろには雨の可能性があります。/,'rain possible around $1:00. ')
    .replace('深夜には雨の可能性があります。','rain possible around midnight. ')
    .replace('にわか雨の可能性があります。','showers possible. ').replace('雨の可能性は低い予報です。','rain unlikely.')
    .replace(/各時間帯の降水確率は最大(\d+)パーセントです。/,'Peak rain probability $1%.'))
  }
  if(entry?.[lang])return {text:entry[lang],lang}
  const key=lang==='zh-TW'?lang:lang.split('-')[0],terms=words[key]||words.en
  const fill=(i,n,other={})=>({text:(terms[i]||words.en[i]).replace(/\{(\w+)\}/g,(_,k)=>k==='n'?n:other[k]),lang:terms[i]?lang:'en-US'})
  const en=value=>({text:value,lang:key==='en'?lang:'en-US'})
  const labels={'案内完了':'Guidance complete','計測は継続中':'Recording continues','参考速度':'Advisory speed','制限速度':'Speed limit','次の目的地を計算中':'Calculating next leg','経由地を通過':'Waypoint reached','一時停止に注意':'Stop ahead'}
  if(Object.hasOwn(labels,text))return en(labels[text])
  const dir=x=>terms[/右|みぎ/.test(x)?1:/左|ひだり/.test(x)?0:2]
  let m
  if((m=/^(参考、)?(\d+)キロ規制です$/.exec(text)))return en((m[1]?'Advisory speed':'Speed limit')+', '+m[2]+' kilometers per hour.')
  if((m=/^次の(左折|右折|直進)まで、あと([\d.]+)キロメートル$/.exec(text)))return en('In '+m[2]+' kilometers, '+({'左折':'turn left','右折':'turn right','直進':'go straight'})[m[1]]+'.')
  if((m=/^次の交差点[をで、\s]*(左|右|ひだり|みぎ|直進)(?:折)?(?:です)?。?$/.exec(text)))return en((/直進/.test(m[1])?'Go straight':/左|ひだり/.test(m[1])?'Turn left':'Turn right')+' at the next intersection.')
  if((m=/^残り (\S+)\s+到着 (\S+)$/.exec(text)))return en(m[1]+' left\nETA '+m[2])
  if((m=/^一時停止 (\d+)m$/.exec(text)))return en('Stop in '+m[1]+' m')
  if((m=/^([\d.]+)(km|m)先、(.+)$/.exec(text))){
   const cue=resolve(m[3],lang)
   return en('In '+m[1]+(m[2]==='km'?' kilometers, ':' meters, ')+(cue.lang==='ja-JP'&&/[ぁ-ヿ一-鿿]/.test(m[3])?'check the junction diagram.':cue.text))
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
  if(tag.startsWith('en-')&&(s.lang==='ja-JP'||/[ぁ-ヿ一-鿿]/.test(s.text))){
   s={lang:tag,text:/[ぁ-ヿ一-鿿]/.test(s.text)?'Check the junction diagram.':s.text}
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
  const original=new WeakMap()
  let observer
  function translate(node){
   if(node.nodeType===3){
    const old=original.get(node),raw=old?.shown===node.data?old.raw:node.data
    if(!/[ぁ-ヿ一-鿿]/.test(raw))return
    const key=raw.trim().replace(/^[▶▷Ⅱ⏸]\s*/,'')
    const shown=raw.replace(key,()=>resolve(key).text)
    if(shown!==node.data){original.set(node,{shown,raw});node.data=shown}
    return
   }
   if(node.nodeType!==1||node.matches('script,style,svg,canvas,textarea,#language,#viewerFile,#navResults,#navPlace,#navAddress'))return
   for(const child of node.childNodes)translate(child)
  }
  function update(){
   const preferred=systemDefault()
   tag=manual||preferred
   auto.textContent='Auto · '+langs[preferred]
   menu.value=manual||'auto';document.documentElement.lang=tag
   observer?.disconnect()
   translate(document.body)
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
 return {resolve,speech,init,get routeLanguage(){return tag.startsWith('en-')?'en-US':'ja-JP'}}
})()
if(typeof document!=='undefined'&&typeof MutationObserver!=='undefined')BikeLanguage.init()
