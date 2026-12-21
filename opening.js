'use strict';
// Exact Android opening illustration, motorcycle sprite and engine audio.
// Browsers may require a user gesture before playing the engine MP3.
(()=>{
 const opening=document.getElementById('opening'),engine=document.getElementById('openingEngine'),tap=document.getElementById('openingTap')
 if(!opening||!engine||!tap)return
 let begun=false,finished=false
 const play=()=>{engine.volume=Math.min(.6,Voice.volume*.6);return engine.play()}
 function finish(){if(finished)return;finished=true;engine.pause();opening.close()}
 function animate(){
  if(begun||finished)return;begun=true;tap.hidden=true;opening.classList.add('openingRun');setTimeout(finish,2954)
 }
 opening.addEventListener('cancel',e=>e.preventDefault())
 opening.showModal()
 tap.onclick=()=>{try{Promise.resolve(play()).catch(()=>{})}catch{};animate()}
 // Wait for the actual opening to be painted before starting the 2954 ms.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!Voice.enabled||Voice.volume===0){animate();return}
  try{Promise.resolve(play()).then(animate,error=>{
    if(error?.name==='NotAllowedError'){tap.hidden=false;tap.focus()}else animate()
  })}catch{animate()}
 }))
})()
