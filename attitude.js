'use strict'
// Tilt-only 3-D attitude. A unit gravity vector has the same roll/pitch
// information as a quaternion; heading is deliberately not estimated here.
const Tilt = (() => {
 const rad=Math.PI/180, G=9.80665
 const norm=v=>Math.hypot(v.x,v.y,v.z)
 const unit=v=>{const n=norm(v);return {x:v.x/n,y:v.y/n,z:v.z/n}}
 const angle=v=>Math.atan2(-v.x,Math.hypot(v.y,v.z))/rad
 const clamp01=x=>Math.max(0,Math.min(1,x))
 // DeviceMotionEvent.rotationRate (not DeviceOrientationEvent angles):
 // alpha = X, beta = Y, gamma = Z in deployed browsers/current W3C spec.
 const rates=(rot,q)=>{
  let x=rot.alpha,y=rot.beta
  if(q===1)[x,y]=[-y,x]
  else if(q===2)[x,y]=[-x,-y]
  else if(q===3)[x,y]=[y,-x]
  return {x,y,z:rot.gamma}
 }
 function create(gravity,bias={x:0,y:0,z:0}){
  const g=unit(gravity)
  return {g,base:angle(g),bias:{...bias},rest:0,gain:0,mode:'cal'}
 }
 // Exact Rodrigues rotation by the negative body-frame increment.
 // A world-fixed gravity vector rotates oppositely to the device.
 function predict(g,w,dt){
  const n=norm(w),theta=-n*dt*rad
  if(n<1e-9||dt<=0)return {...g}
  const x=w.x/n,y=w.y/n,z=w.z/n,c=Math.cos(theta),s=Math.sin(theta)
  const dot=x*g.x+y*g.y+z*g.z,k=(1-c)*dot
  return unit({x:c*g.x+s*(y*g.z-z*g.y)+k*x,
   y:c*g.y+s*(z*g.x-x*g.z)+k*y,z:c*g.z+s*(x*g.y-y*g.x)+k*z})
 }
 function step(state,a,w,dt,speed,allowUnknownRest=false){
  const rate={x:w.x-state.bias.x,y:w.y-state.bias.y,z:w.z-state.bias.z}
  const gyroNorm=norm(rate),accError=Math.abs(norm(a)-G)
  const predicted=predict(state.g,rate,dt)
  const integrated=angle(predicted)-state.base
  const known=Number.isFinite(speed),slow=known&&speed<7
  const stopped=known?speed<3:allowUnknownRest
  state.rest=stopped&&gyroNorm<2.5&&accError<.45?state.rest+dt:0
  let gain=0,mode='gyro'
  if(state.rest>=.35){
   gain=1-Math.exp(-dt/.30);mode='rest'
  }else if(slow){
   // Walking-speed correction is weak and rejected on large acceleration.
   // Do not use apparent gravity during normal-speed vehicle cornering.
   gain=(1-Math.exp(-dt/.8))*clamp01(1-accError/2.5)*(gyroNorm<4?1:.4)
   if(gain>0)mode='slow'
  }
  if(gain>0){
   const measured=unit(a)
   const v={x:predicted.x*(1-gain)+measured.x*gain,
    y:predicted.y*(1-gain)+measured.y*gain,z:predicted.z*(1-gain)+measured.z*gain}
   state.g=norm(v)>1e-6?unit(v):predicted
  }else state.g=predicted
  // Bias is learned during start calibration; trim it only during a
  // sustained rest with a fresh low-speed GPS fix.
  if(known&&speed<1&&state.rest>1){
   const k=1-Math.exp(-dt/8)
   for(const axis of ['x','y','z'])state.bias[axis]+=(w[axis]-state.bias[axis])*k
  }
  state.gain=gain;state.mode=mode
  const bank=angle(state.g)-state.base
  return {bank,integrated,correction:bank-integrated}
 }
 return {rates,angle,create,step,predict}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=Tilt
