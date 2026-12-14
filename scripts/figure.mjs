import {Document,NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import {SphereGeometry,Quaternion,Euler} from 'three';
import {statSync} from 'node:fs';
await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const doc=new Document(),scene=doc.createScene('812'),buffer=doc.createBuffer();
const node=(parent,name,x=0,y=0,z=0)=>{const n=doc.createNode(name).setTranslation([x,y,z]);parent.addChild(n);return n};
const g=new SphereGeometry(1,20,14);
const attr=(type,data)=>doc.createAccessor().setType(type).setArray(data).setBuffer(buffer);
const mesh=doc.createMesh('form').addPrimitive(doc.createPrimitive().setAttribute('POSITION',attr('VEC3',g.attributes.position.array)).setAttribute('NORMAL',attr('VEC3',g.attributes.normal.array)).setIndices(attr('SCALAR',g.index.array)));
let i=0;
function part(parent,x,y,z,w,h,d,rz=0,material='skin'){
 return node(parent,material+(i++),x,y,z).setMesh(mesh).setScale([w,h,d]).setRotation(new Quaternion().setFromEuler(new Euler(0,0,rz)).toArray())
}
const root=node(scene,'pelvis'),torso=node(root,'torso');
part(root,0,.015,0,.162,.135,.125,0,'shorts');
part(torso,0,.23,0,.147,.228,.108);
part(torso,0,.41,-.01,.222,.194,.133);
part(torso,0,.578,0,.083,.125,.082);
const head=node(torso,'head',0,.71,.017);
part(head,0,.01,0,.107,.142,.113,0,'mask');
part(head,0,-.055,.018,.087,.096,.096,0,'mask');
for(const s of [-1,1]){
 const id=s===1?'R':'L';
 part(head,s*.047,.006,.105,.031,.009,.009,s*.26,'eye');
 part(torso,s*.093,.435,.087,.117,.085,.066,s*.08);
 part(torso,s*.133,.396,-.055,.083,.166,.076,-s*.32);
 part(torso,s*.099,.535,-.023,.153,.058,.091,-s*.27);
 for(let a=0;a<3;a++)part(torso,s*.045,.315-a*.073,.087,.049,.045,.032,s*.06);
 const arm=node(torso,'arm'+id,s*.235,.475,0);
 part(arm,0,0,0,.095,.106,.1);
 part(arm,0,-.151,0,.069,.187,.072);
 part(arm,0,-.15,.042,.057,.122,.053);
 part(arm,0,-.152,-.046,.052,.137,.047);
 const fore=node(arm,'fore'+id,0,-.303);
 part(fore,0,-.129,0,.054,.169,.06);
 part(fore,0,-.074,.006,.064,.108,.063);
 const palm=node(fore,'hand'+id,0,-.306,0);part(palm,0,-.009,.012,.039,.069,.05);
 part(palm,-s*.029,.003,.041,.017,.039,.022);
 const leg=node(root,'leg'+id,s*.092,0);
 part(leg,0,-.074,0,.099,.161,.117,0,'shorts');
 part(leg,0,-.232,0,.088,.233,.098);
 part(leg,s*.025,-.202,.034,.068,.191,.08);
 const shin=node(leg,'shin'+id,0,-.423);part(shin,0,0,.02,.063,.072,.065);
 part(shin,0,-.205,-.008,.05,.235,.06);part(shin,0,-.134,-.035,.065,.15,.068);
 const foot=node(shin,'foot'+id,0,-.417);part(foot,0,-.022,.048,.057,.05,.125,0,'shorts')
}
await doc.transform(meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write('public/athlete.glb',doc);
if(statSync('public/athlete.glb').size>2500000)throw Error('Modelo excedeu 2,5 MB');
