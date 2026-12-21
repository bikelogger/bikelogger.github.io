// BIKE-only translation of BikeLoggerPassiveCurveRadius.kt at 790b8e82.
// The estimate is a display/voice consumer; no feedback to BANK or GPS.
(function(root){
 'use strict'
 const rad=Math.PI/180
 const tiesEven=x=>{const i=Math.floor(x);return x-i===.5?i+(i%2):Math.round(x)}
 class PassiveRadius{
  constructor(){this.reset()}
  reset(){this.smoothed=null;this.consistent=0;this.missing=0}
  static raw(speed,bank,accuracy){
   if(!Number.isFinite(speed)||speed<15||!Number.isFinite(accuracy)||accuracy>25||!Number.isFinite(bank)||Math.abs(bank)<6||Math.abs(bank)>52)return null
   const r=(speed/3.6)**2/(9.80665*Math.abs(Math.tan(bank*rad)))
   return r>=12&&r<=700?r:null
  }
  static sign(r){const step=r>=100?10:r>=20?5:1;return Math.max(1,tiesEven(r/step)*step)}
  observe(speed,bank,accuracy){
   const r=PassiveRadius.raw(speed,bank,accuracy)
   if(r==null){if(++this.missing>=2)this.reset();return null}
   this.missing=0
   if(this.smoothed==null||r/this.smoothed<.55||r/this.smoothed>1.8){this.smoothed=r;this.consistent=1}
   else{this.smoothed=.6*this.smoothed+.4*r;this.consistent=Math.min(10,this.consistent+1)}
   return this.consistent>=2?PassiveRadius.sign(this.smoothed):null
  }
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=PassiveRadius;else root.PassiveRadius=PassiveRadius
})(typeof globalThis!=='undefined'?globalThis:this)
