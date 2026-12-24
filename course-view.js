'use strict';
(()=>{
 const el=id=>document.getElementById(id),text=(id,value)=>{el(id).textContent=value}
 let course,origin,pins=[],route,task,serial=0
 const view=new BikeMap.View({canvas:el('map'),status:el('tiles'),credits:el('credit'),active:()=>!el('sheet').hidden,headingUp:false,
  onLongPress:p=>{if(NavCore.valid(p)){origin={lat:p.lat,lon:p.lon,name:'出発地',address:''};refresh()}}})
 const coords=p=>p.lat.toFixed(5)+', '+p.lon.toFixed(5)
 const label=p=>['地点','地図で指定した地点','地図で選択した地点'].includes(p.name)?p.address||coords(p):p.name
 const fit=()=>view.fit(pins.concat(route?.points||[]))
 const mode=()=>NavCore.modeForVehicle(course.plan.mode,el('vehicle').value)
 function lines(){
  el('list').replaceChildren()
  pins.forEach((p,i)=>{
   const btn=document.createElement('button'),n=document.createElement('i'),box=document.createElement('div')
   n.textContent=p.label;n.style.background=p.color;box.textContent=label(p)
   const details=[p.address,coords(p)].filter((v,k,a)=>v&&v!==box.textContent&&a.indexOf(v)===k)
   if(route&&i){
    const end=route.roadStops[i-1].shapeIndex,start=i===1?0:route.roadStops[i-2].shapeIndex
    details.push('前の地点から約 '+((route.distances[end]-route.distances[start])/1000).toFixed(1)+' km')
   }
   for(const value of details){const small=document.createElement('small');small.textContent=value;box.append(small)}
   btn.className='stop';btn.append(n,box);btn.onclick=()=>view.fit([p]);el('list').append(btn)
  })
 }
 function refresh(){
  task?.abort();task=null;route=null
  const {via,goal,conditions}=course.plan
  pins=via.map((p,i)=>({...p,label:String(i+1),color:'#1864a4'}))
  pins.push({...goal,label:'G',color:'#bd2544'})
  if(origin)pins.unshift({...origin,label:'S',color:'#067564'})
  el('clear').hidden=!origin;el('route').disabled=pins.length<2
  const opts=mode()==='short'?[]:['tolls','living','ferries'].flatMap((k,i)=>conditions[k]?[['有料道路回避','生活道路回避','フェリー回避'][i]]:[])
  text('meta',['経由地 '+via.length+' か所',NavCore.modes[mode()][0],...opts].join('　／　'))
  text('summary',origin?'出発地からゴールまで':via.length?'第1経由地からゴールまで':'ゴールのみ。出発地を指定すると計算できます。')
  lines();view.setPlan([],pins);fit()
 }
 el('route').onclick=async()=>{
  if(task||pins.length<2)return
  const controller=task=new AbortController()
  el('route').disabled=true;text('summary','計算中…')
  try{
   const result=await NavCore.calculate(pins,mode(),course.plan.conditions,null,controller.signal,el('vehicle').value)
   if(controller!==task)return
   route=result
   text('summary',(origin?'S':'1')+' → G　'+route.km.toFixed(1)+' km　約'+Math.ceil(route.seconds/60)+'分'+(route.hasFerry?'（フェリーあり）':''))
   lines();view.setPlan(route.points,pins);fit()
  }catch{if(controller===task){route=null;view.setPlan([],pins);lines();text('summary','道路ルートを取得できません。地点のみ表示しています。')}}
  finally{if(controller===task){task=null;el('route').disabled=false}}
 }
 el('vehicle').onchange=refresh
 el('clear').onclick=()=>{origin=null;refresh()}
 el('fit').onclick=fit
 el('plus').onclick=()=>view.setZoom(view.zoom+1)
 el('minus').onclick=()=>view.setZoom(view.zoom-1)
 el('print').onclick=()=>window.print()
 el('csv').onclick=()=>{
  const quote=value=>'"'+String(value).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"'
  const rows=[['順番','地点名','住所','緯度','経度'],...pins.map(p=>[p.label,label(p),p.address,p.lat,p.lon])]
  const csv=rows.map(row=>row.map(v=>typeof v==='number'?v:quote(v)).join(',')).join('\r\n')
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  a.download=course.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+'.csv';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 async function load(file){
  if(!file)return
  const id=++serial
  let data
  try{data=await readBikeCourse(file)}catch{if(id===serial)text('error','読み込めません。BikeLoggerで書き出したコースのJSONファイルを選んでください。');return}
  if(id!==serial)return
  course=data;origin=null;text('error','');text('name',data.title)
  el('empty').hidden=true;el('sheet').hidden=false;refresh()
 }
 el('pick').onclick=el('open').onclick=()=>el('file').click()
 el('file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
 window.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag')})
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')})
 window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');load(e.dataTransfer.files[0])})
 el('demo').onclick=()=>{
  const point=(name,lat,lon)=>({name,lat,lon,address:''})
  load(new Blob([JSON.stringify({format:'BikeLogger.Course',version:1,title:'浜名湖周辺（サンプル）',plan:{
   via:[point('弁天島周辺',34.689,137.604),point('舘山寺周辺',34.766,137.617)],
   goal:point('三ヶ日周辺',34.803,137.551),mode:'normal',conditions:{tolls:false,ferries:false,living:false}
  }})]))
 }
})()
