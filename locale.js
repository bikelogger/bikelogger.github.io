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
  const entry=Object.hasOwn(table,text)?table[text]:null
  if(entry?.[lang])return {text:entry[lang],lang}
  const key=lang==='zh-TW'?lang:lang.split('-')[0],terms=words[key]||words.en
  const fill=(i,n,other={})=>({text:(terms[i]||words.en[i]).replace(/\{(\w+)\}/g,(_,k)=>k==='n'?n:other[k]),lang:terms[i]?lang:'en-US'})
  const dir=x=>terms[/右|みぎ/.test(x)?1:/左|ひだり/.test(x)?0:2]
  let m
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
  const s=resolve(text),u=new window.SpeechSynthesisUtterance(s.text)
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
   if(node.nodeType!==1||node.matches('script,style,svg,canvas,textarea,#language,#viewerFile,#navResults,#navPlace,#zipLabel,#navAddress'))return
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
     if(change.target.parentElement?.closest('svg,canvas,#viewerFile,#zipLabel,#navResults,#navPlace,#navAddress'))continue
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
 return {resolve,speech,init}
})()
if(typeof document!=='undefined'&&typeof MutationObserver!=='undefined')BikeLanguage.init()
