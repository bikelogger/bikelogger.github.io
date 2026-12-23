'use strict';
// Android opening: animate immediately; never require an extra user action.
// Browser autoplay restrictions must not prevent using the logger.
(()=>{
 const opening=document.getElementById('opening'),engine=document.getElementById('openingEngine')
 if(!opening||!engine)return
 // Do not play a second opening when this same tab just installed an update.
 let updated=false
 try{
  updated=sessionStorage.getItem('bike-update-launch')===APP_VERSION
  sessionStorage.removeItem('bike-update-launch')
 }catch{}
 if(updated){if(typeof RideMap!=='undefined')RideMap.resumeIdle();return}
 let finished=false
 function finish(){if(finished)return;finished=true;engine.pause();opening.close();if(typeof RideMap!=='undefined')RideMap.resumeIdle()}
 opening.addEventListener('cancel',e=>e.preventDefault())
 opening.showModal()
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  opening.classList.add('openingRun');setTimeout(finish,2954)
  if(!Voice.enabled||Voice.volume===0)return
  try{
   engine.volume=Math.min(.6,Voice.volume*.6)
   Promise.resolve(engine.play()).then(()=>{if(finished)engine.pause()},()=>{})
  }catch{}
 }))
})()
