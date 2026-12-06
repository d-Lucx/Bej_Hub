import {createRoot} from 'react-dom/client';
import ProjectBoard from '../../app/hogwarts/project-board';
import type {ProjectState,ProjectTask} from '../../src/hogwarts/project-contracts';

function task(id:string,title:string,separateQa=false):ProjectTask{
 return {id,title,brief:'Synthetic browser verification.',acceptance:'Verify project isolation.',
  status:separateQa?'awaiting_qa':'planned',development:separateQa?[{
   revision:1,session:'synthetic-development',evidence:'Fixture only.',recordedAt:'2026-01-01T00:00:00Z'
  }]:[],reviews:[]};
}

const duplicate='d'.repeat(24),alpha='a'.repeat(24),beta='b'.repeat(24),empty='e'.repeat(24);
const seed:ProjectState={version:1,revision:1,projects:[
 {id:alpha,name:'Alpha',repository:'Synthetic Alpha',memoryScope:'project:alpha',tasks:[
  task(duplicate,'Shared title'),...Array.from({length:12},(_,index)=>task((index+1).toString(16).padStart(24,'0'),`Alpha brief ${index+1}`))
 ]},
 {id:beta,name:'Beta',repository:'Synthetic Beta',memoryScope:'project:beta',tasks:[task(duplicate,'Shared title',true)]},
 {id:empty,name:'Empty',repository:'Synthetic Empty',memoryScope:'project:empty',tasks:[]}
]};
const preview=new URLSearchParams(location.search).has('preview');
let current=structuredClone(seed);
let malformedSave=false;
const requests:{method:string;path:string}[]=[];
Object.assign(window,{qaFixture:{requests,removeBeta(){
 current={...current,revision:current.revision+1,projects:current.projects.filter(project=>project.id!==beta)};
},setIdentityScenario(scenario:'duplicate-project'|'duplicate-brief'|'restore'|'malformed-save'){
 current=structuredClone(seed);
 malformedSave=scenario==='malformed-save';
 if(scenario==='duplicate-project')current.projects.push({...current.projects[0],name:'Duplicate Alpha'});
 if(scenario==='duplicate-brief')current.projects[0].tasks.push(task(duplicate,'Duplicate Alpha brief'));
}}});

globalThis.fetch=async(input,options)=>{
 const url=new URL(input instanceof Request?input.url:String(input),location.href);
 const method=options?.method??(input instanceof Request?input.method:'GET');
 requests.push({method,path:url.pathname});
 if(url.origin===location.origin&&url.pathname==='/api/hogwarts/projects'){
  if(method==='GET')return Response.json({state:structuredClone(current)});
  if(method==='POST'&&malformedSave){
   const state=structuredClone(current);
   state.projects[0].tasks.push(task(duplicate,'Duplicate saved brief'));
   return Response.json({state,replayed:false});
  }
 }
 return Response.json({error:'Synthetic fixture endpoint unavailable.'},{status:404});
};

createRoot(document.getElementById('fixture')!).render(<ProjectBoard preview={preview}/>);
