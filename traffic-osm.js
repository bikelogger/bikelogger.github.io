// Local on-demand OSM data outside Japan; no bulk download or server proxy.
(function(root){
'use strict'
const C=typeof module!=='undefined'&&module.exports?require('./traffic-core.js'):root.TrafficCore
const maxspeed=t=>{
 if(!t||Object.keys(t).some(k=>k.startsWith('maxspeed:')))return null
 const m=String(t.maxspeed||'').match(/^(\d{1,3})(?:\s*(km\/h|mph))?$/i)
 return m?Math.round(+m[1]*(m[2]?.toLowerCase()==='mph'?1.609344:1)):null
}
function query(p,r=2000){
 if(!C.valid(p)||!Number.isFinite(r)||r<1||r>2000)throw Error('範囲が不正です')
 const s=r+','+p.lat.toFixed(6)+','+p.lon.toFixed(6)
 return '[out:json][timeout:15];(way(around:'+s+')["highway"]["maxspeed"];node(around:'+s+')["highway"="stop"];node(around:'+s+')["railway"="level_crossing"];)->.a;(.a;way(bn.a)["highway"];);out geom;'
}
function index(elements,p){
 const out=new C.Index(),ways=[],nodes=new Map(),members=new Map()
 if(!Array.isArray(elements)||elements.length>50000)throw Error('OSMデータが多すぎます')
 for(const x of elements){
  if(x.type==='node'&&C.valid(x)&&C.distance(p,x)<=2000)nodes.set(x.id,x)
  if(x.type!=='way'||!x.tags?.highway||!Array.isArray(x.geometry)||!Array.isArray(x.nodes)||x.nodes.length!==x.geometry.length)continue
  const pts=x.geometry;if(!pts.every(C.valid))continue
  const speed=maxspeed(x.tags)
  for(let i=1;i<pts.length;i++)if(speed!=null&&C.distance(p,pts[i-1])<=2000&&C.distance(p,pts[i])<=2000)out.line(pts[i-1],pts[i],speed)
  ways.push(x);for(const id of x.nodes)members.set(id,(members.get(id)||0)+1)
 }
 const bearing=(a,b)=>((Math.atan2((b.lon-a.lon)*Math.cos(a.lat*Math.PI/180),b.lat-a.lat)*180/Math.PI)%360+360)%360
 for(const [id,node] of nodes){
  const rail=node.tags?.railway==='level_crossing',stop=node.tags?.highway==='stop',direction=node.tags?.direction
  if(!rail&&(!stop||!['forward','backward'].includes(direction)))continue
  const matches=ways.filter(w=>w.nodes.includes(id))
  // A direction tag is relative to its containing road; ambiguity means
  // there is no trustworthy stop orientation.
  if(!rail&&matches.length!==1)continue
  if(!matches.length)continue
  if(rail)out.stop(node,-1)
  for(const w of matches){
   const i=w.nodes.indexOf(id);if(i<0)continue
   const steps=rail?[-1,1]:[direction==='forward'?-1:1]
   for(const step of steps){
    const j=i+step;if(j<0||j>=w.geometry.length)continue
    if(!rail){const h=Math.round(bearing(w.geometry[j],node));out.stop(node,h)}
    const row=[node];for(let k=j;k>=0&&k<w.geometry.length&&row.length<255;k+=step){const q=w.geometry[k];if(C.distance(node,q)>125)break;row.push(q);if(members.get(w.nodes[k])>1)break}
    if(row.length>=2)out.approach(row)
   }
  }
 }return out
}
const api={query,index,maxspeed}
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TrafficOSM=api
})(typeof globalThis!=='undefined'?globalThis:this)
