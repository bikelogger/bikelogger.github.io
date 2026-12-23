// Views and settings for the native separate R roadbook. No sensor changes.
'use strict'
const CurveUI=(()=>{
 const el=id=>document.getElementById(id),get=(k,d)=>{try{return JSON.parse(localStorage.getItem('blcurve:'+k))??d}catch{return d}},save=(k,v)=>{try{localStorage.setItem('blcurve:'+k,JSON.stringify(v))}catch{}}
 let params=RouteCurves.config(get('params',{}))
 const brake=el('brakeGuideEnabled'),dialog=el('curveParams')
 brake.checked=get('brake',false)===true;brake.onchange=()=>{save('brake',brake.checked);if(typeof NavUI!=='undefined')NavUI.refreshCurveSettings()}
 let learn=get('learn',null)
 if(typeof learn!=='boolean'){
  try{learn=localStorage.getItem('bltraffic:learn')!=='false'}catch{learn=true}
 }
 const speedToggle=el('curveSpeedVoice')
 const speedEnabled={bike:get('speedBike',false)===true,car:get('speedCar',false)===true}
 speedToggle.onchange=()=>{speedEnabled[vehicle]=speedToggle.checked;save(vehicle==='car'?'speedCar':'speedBike',speedToggle.checked)}
 function syncSpeed(){
  speedToggle.checked=speedEnabled[vehicle];speedToggle.disabled=!!phase
 }
 function settings(mode=vehicle){return {...params,bank:mode==='car'?20:params.bank,decelG:mode==='car' ? .20 : params.decelG,speedVoice:devEnabled&&!!speedEnabled[mode],display:el('radiusDisplayEnabled').checked,voice:el('radiusVoiceEnabled').checked,brake:mode!=='car'&&brake.checked}}
 el('curveParamsOpen').onclick=()=>{
  if(phase)return
  for(const [id,k] of [['curveBank','bank'],['curveDecel','decelG'],['curveReaction','reaction'],['curveReserve','reserve']])el(id).value=params[k]
  el('trafficLearn').checked=learn
  el('curveParamsError').textContent='';dialog.showModal()
 }
 el('curveParamsCancel').onclick=()=>dialog.close()
 el('curveParamsApply').onclick=()=>{
  if(phase)return
  const values=['curveBank','curveDecel','curveReaction','curveReserve'].map(id=>el(id).value.trim()===''?NaN:+el(id).value)
  if(!values.every(Number.isFinite)){el('curveParamsError').textContent='数値を確認してください';return}
  learn=el('trafficLearn').checked;save('learn',learn)
  el('learnResult').textContent=''
  params=RouteCurves.config({bank:values[0],decelG:values[1],reaction:values[2],reserve:values[3]});save('params',params);dialog.close()
 }
 class Card{
  constructor(host,canvas){this.host=el(host);this.canvas=el(canvas);this.ctx=this.canvas.getContext('2d');this.data=null;this.scheduled=false
   if(typeof ResizeObserver==='function')new ResizeObserver(()=>this.schedule()).observe(this.canvas)
  }
  set(d){const before=this.data;this.data=d?.visible&&d.shape?.length>=2?d:null;this.host.hidden=!this.data;if(this.data&&this.data!==before)this.schedule()}
  schedule(){if(this.scheduled||this.host.hidden)return;this.scheduled=true;requestAnimationFrame(()=>{this.scheduled=false;if(this.data&&!this.host.hidden)this.draw()})}
  draw(){
   const d=this.data,{width:w,height:h}=(typeof driveRect==='function'&&this.canvas.closest?.('#app,#viewer')?driveRect(this.canvas):this.canvas.getBoundingClientRect());if(!d||w<1||h<1)return
   const r=Math.min(window.devicePixelRatio||1,2),c=this.ctx
   if(this.canvas.width!==Math.round(w*r)||this.canvas.height!==Math.round(h*r)){this.canvas.width=Math.round(w*r);this.canvas.height=Math.round(h*r)}
   c.setTransform(r,0,0,r,0,0);c.clearRect(0,0,w,h)
   const font=Math.max(12,Math.min(w>=265?42:w>=220?37:32,h*.25,w*.19)),showDistance=d.distance>0
   const pad=Math.min(8,h*.06),bottom=showDistance?Math.min(61,h*.31):pad,areaH=Math.max(1,h-pad-bottom)
   const side=Math.min(w-2*pad,areaH),ox=(w-side)/2,oy=pad+(areaH-side)/2
   const xy=p=>[ox+p[0]*side,oy+p[1]*side]
   c.lineCap='round';c.lineJoin='round'
   for(const [color,width] of [['#9dafb8',17],['#1767be',7]]){
    c.strokeStyle=color;c.lineWidth=Math.max(2,Math.min(width,side*width/160));c.beginPath();d.shape.forEach((p,i)=>{const [x,y]=xy(p);i?c.lineTo(x,y):c.moveTo(x,y)});c.stroke()
   }
   let best=Math.floor(d.shape.length/2),score=-1
   for(let i=2;i<d.shape.length-2;i++){const a=d.shape[i-2],b=d.shape[i],z=d.shape[i+2],ax=b[0]-a[0],ay=b[1]-a[1],bx=z[0]-b[0],by=z[1]-b[1],v=Math.abs(ax*by-ay*bx)/(Math.hypot(ax,ay)*Math.hypot(bx,by)+1e-7);if(v>score){score=v;best=i}}
   const [x,y]=xy(d.shape[best])
   function label(txt,left,top,size,color,alpha=.75){
    c.font='900 '+size+'px system-ui';const width=Math.min(w-4,c.measureText(txt)?.width+10||txt.length*size*.65+10),height=size*1.17
    const xx=Math.max(2,Math.min(w-width-2,left)),yy=Math.max(2,Math.min(h-height-2,top))
    c.fillStyle='rgba(255,255,255,'+alpha+')';c.fillRect(xx,yy,width,height);c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(txt,xx+width/2,yy+height/2)
   }
   const value=d.radius+'R',labelW=value.length*font*.67+10
   label(value,d.shape[best][0]<.51?x+8:x-labelW-8,Math.min(y+5,h-bottom-font*1.2-2),font,'#264c21')
   if(showDistance){const txt=d.distance+'m';label(txt,(w-txt.length*font*.65-10)/2,h-bottom+2,font,'#173e6e',.50)}
   if(d.brakeDistance>0)label('B '+d.brakeDistance+'m',5,5,Math.max(11,font*.75),'#87500a')
  }
 }
 const live=new Card('curveCard','curveCanvas'),viewer=new Card('replayCurve','replayCurveCanvas')
 function liveFrame(d){live.set(d)}
 function replayFrame(d){viewer.set(d)}
 function learnedStyle(result){
  if(!result)return
  const {bank,decelG}=result
  params=RouteCurves.config({...params,bank:bank??params.bank,decelG:decelG??params.decelG});save('params',params)
  el('learnResult').textContent='学習結果（次回から適用） '+[bank!=null?bank.toFixed(1)+'°':'',decelG!=null?decelG.toFixed(3)+'G':''].join(' ').trim()
 }
 return {settings,get learn(){return learn},syncSpeed,learnedStyle,liveFrame,replayFrame,live,viewer}
})()
