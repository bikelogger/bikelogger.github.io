'use strict'
async function readBikeCourse(file,editor=false){
   if(file.size>(editor?8388608:65536))throw Error()
   const course=JSON.parse(await file.text())
   const p=course.plan
   if(course.format!=='BikeLogger.Course'||course.version!==1||typeof course.title!=='string'||!course.title.trim()||
      !Array.isArray(p.via)||(!editor&&p.via.length>9)||![...p.via,p.goal,...(editor&&course.previewStart!=null?[course.previewStart]:[])].every(x=>NavCore.valid(x)&&typeof x.name==='string'&&typeof x.address==='string')||
      typeof p.mode!=='string'||!Object.hasOwn(NavCore.modes,p.mode)||!['tolls','living','ferries'].every(k=>typeof p.conditions?.[k]==='boolean'))throw Error()
   return course
}
