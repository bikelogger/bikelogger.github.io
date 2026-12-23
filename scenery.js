'use strict'
// BIKE travel display only. Independent of odometer, saved samples and navigation.
const BikeScenery=(()=>{
 let meters=0,previous=null,ride=null
 const mod=(n,m)=>(n%m+m)%m
 function advance(id,ms,kmh,visible){
  if(id!==ride){meters=0;previous=null;ride=id}
  if(visible&&previous!==null&&Number.isFinite(kmh)&&kmh>=3){
   meters+=kmh*Math.min(300,Math.max(0,ms-previous))/3600
  }
  previous=visible?ms:null
  return meters
 }
 // Roadside artwork in 385 x 210 reference units. All coordinates are numeric.
 function tile(n){
  const theme=mod(Math.floor(n/4),5),v=mod(13*n+5,7)
  const path=(color,d)=>'<path fill="var(--'+color+')" d="'+d+'"/>'
  const circle=(color,x,y,r)=>'<circle fill="var(--'+color+')" cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
  const grass=h=>'<path stroke="var(--green)" stroke-width="1.7" fill="none" d="M-4 '+(-.65*h)+'L0 0V-'+h+'M0 0l3.8 -'+(.7*h)+'"/>'
  const tree=h=>path('bark','M-1.3 0v-'+(.43*h)+'h2.6V0Z')+
   path('pine','M0 -'+h+'L'+(.37*h)+' -'+(.22*h)+'H-'+(.37*h)+'Z')+
   path('green','M0 -'+(.73*h)+'L'+(.42*h)+' -'+(.12*h)+'H-'+(.42*h)+'Z')
  let art=''
  switch(theme){
   case 0:
    art=grass(13+2*v)
    if(v%2===0)art+=path('green','M9.25 0v-16h1.5V0Z')+circle('flower',10,-16,3.6)+circle('roof',10,-16,1.4)
    break
   case 1:{
    const h=21+2*v
    art=v%3?path('wall','M-9 0V-'+h+'H9V0Z')+path('roof','M-12.24 -'+h+'l12.24 -7 12.24 7Z')+
     path('glass','M-4 -'+(.68*h)+'h8v6h-8Z'):path('bark','M-1 0v-36h11v2H1V0Z')+circle('lamp',10,-35,3.5)
    break
   }
   case 2:
    art=tree(35+2.5*v)
    if(v%2===0)art+='<g transform="translate(11 0)">'+tree(24)+'</g>'
    break
   case 3:
    art='<g opacity=".74">'+path('hill','M-19 0L0 -'+(28+3*v)+'L19 0Z')+'</g><g opacity=".58">'+path('pine','M1 0L17 -22L33 0Z')+'</g><ellipse cx="-5.5" cy="-2" rx="4.5" ry="2" fill="var(--wall)"/>'
    break
   case 4:
    art='<path stroke="var(--water)" stroke-width="1.7" opacity=".72" d="M-10 -6H12M-10 -12H12"/>'
    art+=v===2?path('wall','M-4 -1v-30h8v30Z')+path('roof','M-7 -31L0 -39L7 -31Z')+circle('flower',0,-27,2.8):'<g transform="translate(7 0)">'+grass(7)+'</g>'
  }
  if(mod(n,23)===9&&theme!==3)art+=circle('cat',14,-3,4)+circle('cat',14,-9,4)+path('cat','M9.3 -10l2 -5 2 5ZM14.7 -10l2 -5 2 5Z')
  return art
 }
 function draw(prefix,w,h,x,y,angle){
  if(w<=0||h<=0)return
  const svg=document.getElementById(prefix+'Sky'),clouds=document.getElementById(prefix+'Clouds'),road=document.getElementById(prefix+'Road')
  const scale=Math.max(.27,Math.min(1.35,w/385,h/210)),px=w/185,first=Math.floor(meters/38)
  const key=[first,w,h].join(':')
  const cw=Math.max(3,Math.min(w*.13,h*.20)),span=w+4*cw
  if(road.dataset.key!==key){
   svg.setAttribute('viewBox','0 0 '+w+' '+h)
   let tiles=''
   for(let i=-8;i<=8;i++)tiles+='<g transform="translate('+(i*38*px)+' 0) scale('+scale+')">'+tile(first+i)+'</g>'
   road.innerHTML=tiles
   clouds.innerHTML='<g><ellipse cx=".95" cy=".22" rx=".95" ry=".22"/><ellipse cx=".75" cy=".11" rx=".45" ry=".36"/></g>'.repeat(3)
   road.dataset.key=key
  }
  for(let i=0;i<3;i++){
   const left=mod(i*span/3-meters*w/1500,span)-2*cw
   clouds.children[i]?.setAttribute('transform','translate('+left+' '+(h*(.19+i*.1))+') scale('+cw+')')
  }
  road.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+') translate('+(-(meters%38)*px)+' '+(-1.2*scale)+')')
 }
 return {advance,draw,tile}
})()
