'use strict';
// Android opening: animate immediately; never require an extra user action.
// Browser autoplay restrictions must not prevent using the logger.
(()=>{
 const opening=document.getElementById('opening'),engine=document.getElementById('openingEngine')
 if(!opening||!engine)return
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
