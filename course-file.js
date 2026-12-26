'use strict'
async function readBikeCourse(file,editor=false){
   const limit=editor?8388608:65536
   if(file.size>limit+8192)throw Error()
   const zip=await file.slice(0,2).text()==='PK'
   const raw=zip?RideZip.extract(await file.arrayBuffer(),['course.json'])['course.json']:await file.text()
   if(!raw||new Blob([raw]).size>limit)throw Error()
   const course=JSON.parse(raw)
   const p=course.plan
   if(course.format!=='BikeLogger.Course'||course.version!==1||typeof course.title!=='string'||!course.title.trim()||
      !Array.isArray(p.via)||(!editor&&p.via.length>9)||![...p.via,p.goal,...(editor&&course.previewStart!=null?[course.previewStart]:[])].every(x=>NavCore.valid(x)&&typeof x.name==='string'&&typeof x.address==='string')||
      typeof p.mode!=='string'||!Object.hasOwn(NavCore.modes,p.mode)||!['tolls','living','ferries'].every(k=>typeof p.conditions?.[k]==='boolean'))throw Error()
   return course
}
