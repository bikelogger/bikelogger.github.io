// Voice-only translation of BikeLoggerBankSectionVoice.kt at 790b8e82.
// Integer monotonic milliseconds; Web bank is right-positive (native left-positive).
(function(root){
 'use strict'
 const abs=Math.abs,rad=Math.PI/180,between=(x,a,b)=>x>=a&&x<=b
 class BankSectionVoice{
  constructor(){this.reset()}
  reset(){this.gps=null;this.lastPair=null;this.invalidate()}
  invalidate(){this.raw=[];this.samples=[];this.pairs=[];this.rawSum=0;this.lastBank=null;this.warm=null;this.straights=0;this.armed=false;this.bend=null;this.sectionMax=null}
  onGps(ms,speed,course,quality){
   ms=Math.round(ms)
   if(!quality||!Number.isFinite(speed)||speed<15/3.6||!Number.isFinite(course)||!between(course,0,360)){this.reset();return null}
   const next={ms,speed,course},before=this.gps
   if(before&&ms<=before.ms)return null
   this.gps=next;this.lastPair=null
   if(before){
    const seconds=(ms-before.ms)/1000
    if(!between(seconds,.4,2)){this.invalidate();return null}
    const p={a:before,b:next,seconds,delta:(course-before.course+540)%360-180,speed:(speed+before.speed)/2}
    this.lastPair=p;this.pairs.push(p);if(this.pairs.length>3)this.pairs.shift()
   }
   return this.process()
  }
  onBank(ms,angle,trusted){
   ms=Math.round(ms)
   if(!trusted||!Number.isFinite(angle)||abs(angle)>52||!this.gps||!between(ms-this.gps.ms,-250,2000)){this.invalidate();return null}
   if(this.lastBank!=null&&ms<=this.lastBank)return null
   if(this.lastBank!=null&&ms-this.lastBank>300)this.invalidate()
   if(this.lastBank!=null&&ms-this.lastBank<50)return null
   this.lastBank=ms;if(this.warm==null)this.warm=ms
   this.raw.push({ms,angle});this.rawSum+=angle
   while(this.raw.length>1&&ms-this.raw[0].ms>500)this.rawSum-=this.raw.shift().angle
   if(ms-this.warm<500)return null
   angle=this.rawSum/this.raw.length
   const sign=angle>5?1:angle< -5?-1:0,prev=this.bend
   if(prev&&ms-prev.start>10000){this.invalidate();return null}
   if(prev&&prev.sign!==sign){if(prev.qualified&&prev.max>(this.sectionMax?.max??0))this.sectionMax=prev;this.bend=null}
   if(this.armed&&sign&&!this.bend)this.bend={start:ms,sign,max:0,above:null,qualified:false,expected:0,observed:0,contradiction:false}
   if(this.bend){const b=this.bend;b.max=Math.max(b.max,abs(angle));if(abs(angle)>=10){if(b.above==null)b.above=ms;if(ms-b.above>=500)b.qualified=true}else b.above=null}
   this.samples.push({ms,angle,bend:this.bend})
   while(this.samples.length>2&&ms-this.samples[0].ms>7000)this.samples.shift()
   return this.process()
  }
  corroboratesRadius(radius,angle){
   const p=this.lastPair
   if(!p||radius<=0||!Number.isFinite(angle)||abs(angle)<6||abs(angle)>52||abs(p.delta)<5||p.delta*angle<=0)return false
   const gpsRadius=p.speed*p.seconds/(abs(p.delta)*rad)
   return between(gpsRadius/radius,1/1.5,1.5)
  }
  straightNow(ms){const s=this.samples.at(-1),g=this.gps;return !!(s&&g&&this.armed&&this.straights>=2&&!this.bend&&abs(s.angle)<=5&&between(ms-s.ms,0,350)&&between(ms-g.ms,0,2000))}
  process(){let result=null;const last=this.samples.at(-1);if(!last)return null
   while(this.pairs.length&&this.pairs[0].b.ms<=last.ms){const value=this.evaluate(this.pairs.shift());if(value!=null)result=value}
   return result
  }
  evaluate(p){
   const list=this.samples
   if(list.length<2||list[0].ms>p.a.ms||list.at(-1).ms<p.b.ms){this.straights=0;return null}
   let coverage=0,straight=true,expected=0;const contributions=new Map()
   for(let i=0;i<list.length-1;i++){
    const a=list[i],b=list[i+1],start=Math.max(a.ms,p.a.ms),finish=Math.min(b.ms,p.b.ms)
    if(finish<=start)continue
    if(b.ms-a.ms>300){this.straights=0;return null}
    coverage+=finish-start
    if(abs(a.angle)>5||abs(b.angle)>5)straight=false
    const f=.5*((start-a.ms)+(finish-a.ms))/(b.ms-a.ms),angle=a.angle+(b.angle-a.angle)*f
    const frac=.5*((start-p.a.ms)+(finish-p.a.ms))/(p.b.ms-p.a.ms),speed=p.a.speed+(p.b.speed-p.a.speed)*frac
    const change=9.80665*Math.tan(angle*rad)/speed/rad*(finish-start)/1000
    expected+=change;const owner=f<.5?a.bend:b.bend
    if(owner)contributions.set(owner,(contributions.get(owner)||0)+change)
   }
   if(coverage!==p.b.ms-p.a.ms){this.straights=0;return null}
   let dominant=null,total=0
   for(const entry of contributions){total+=abs(entry[1]);if(!dominant||abs(entry[1])>abs(dominant[1]))dominant=entry}
   if(dominant&&total>0&&abs(dominant[1])>=.8*total&&abs(expected)>=1&&dominant[1]*expected>0){
    const target=dominant[0];target.expected+=expected;target.observed+=p.delta
    if(abs(expected)>=5&&abs(p.delta)>=5&&expected*p.delta<0)target.contradiction=true
   }
   this.straights=straight&&abs(p.delta)<=5?Math.min(this.straights+1,2):0
   if(this.straights<2||this.bend||abs(list.at(-1).angle)>5)return null
   const w=this.sectionMax;this.sectionMax=null;this.armed=true
   return w&&!w.contradiction&&abs(w.expected)>=5&&abs(w.observed)>=5&&w.expected*w.observed>0&&between(abs(w.expected/w.observed),1/1.5,1.5)?Math.round(w.max):null
  }
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=BankSectionVoice;else root.BankSectionVoice=BankSectionVoice
})(typeof globalThis!=='undefined'?globalThis:this)
