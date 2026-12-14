import {useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import poses from '../data/poses/atlas.json';
const atlas:Record<string,number[][]>=poses;
export function poseFor(id:string){
 if(id in atlas)return id;
 if(/^flag/.test(id))return 'flag-3';
 if(/^hand/.test(id))return 'hand-2';
 if(/Pull|Chin|^bar/.test(id))return 'pull';
 if(/Dip/.test(id))return 'dip';
 if(/Push|planche|Plank/.test(id))return 'push';
 if(/Squat|^legs/.test(id))return 'squat';
 if(/^core/.test(id))return 'core-3';
 return 'rest'
}
export default function Figure({id,photo,compact=false}:{id:string;photo?:string;compact?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),[error,fail]=useState(false);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  let r:T.WebGLRenderer;try{r=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true})}catch{fail(true);return}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.01,20),key=poseFor(id),frames=atlas[key];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ramp=new T.DataTexture(new Uint8Array([35,90,168,255]),4,1,T.RedFormat);ramp.needsUpdate=true;
  const toon=new T.MeshToonMaterial({color:0x525964,gradientMap:ramp}),black=new T.MeshToonMaterial({color:0x101117,gradientMap:ramp}),light=new T.MeshStandardMaterial({emissive:0xf6faff,emissiveIntensity:3}),ink=new T.MeshBasicMaterial({color:0x090a0f,side:T.BackSide});
  const keyLight=new T.DirectionalLight(0xffffff,2.4),rim=new T.DirectionalLight(0xbed7ff,3);
  keyLight.position.set(3,5,4);rim.position.set(-2,2,-3);scene.add(keyLight,rim,new T.HemisphereLight(0xffffff,0x333543,.75));
  let raf=0,visible=true,disposed=false,drag=false,last=0,zoom=1,angle=key==='rest'||key==='win'||key==='flag-3'?.35:1.04,turn=angle;
  const start=(e:PointerEvent)=>{el.setPointerCapture(e.pointerId);drag=true},move=(e:PointerEvent)=>{if(drag){turn+=e.movementX*.012;zoom=T.MathUtils.clamp(zoom+e.movementY*.002,.82,1.2);last=performance.now()}},end=()=>{drag=false;last=performance.now()};
  el.onpointerdown=start;el.onpointermove=move;el.onpointerup=end;el.onpointercancel=end;
  const resize=new ResizeObserver(()=>{if(el.clientWidth&&el.clientHeight){r.setPixelRatio(Math.min(devicePixelRatio,2));r.setSize(el.clientWidth,el.clientHeight,false);camera.aspect=el.clientWidth/el.clientHeight;camera.updateProjectionMatrix()}});
  resize.observe(el);
  let draw:((n:number)=>void)|undefined;
  const run=()=>{cancelAnimationFrame(raf);if(visible&&!document.hidden&&!disposed&&draw)raf=requestAnimationFrame(draw)};
  const io=new IntersectionObserver(([o])=>{visible=o.isIntersecting;run()});io.observe(el);document.addEventListener('visibilitychange',run);
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.loadAsync('/athlete.glb').then(({scene:model})=>{
   if(disposed)return;
   const all:T.Mesh[]=[];model.traverse(o=>{if(o instanceof T.Mesh)all.push(o)});
   for(const mesh of all){
    mesh.material=mesh.name.startsWith('eye')?light:mesh.name.startsWith('skin')?toon:black;
    if(mesh.material!==light){const edge=new T.Mesh(mesh.geometry,ink);edge.scale.setScalar(1.025);mesh.add(edge)}
   }
   const joint=(s:string)=>model.getObjectByName(s)!;
   const root=joint('pelvis');scene.add(model);
   const rod=(len:number)=>new T.Mesh(new T.CylinderGeometry(.019,.019,len,14),new T.MeshStandardMaterial({color:0x7f848b,metalness:.5,roughness:.4}));
   const bar=rod(1.45);bar.rotation.z=Math.PI/2;
   const rails=[rod(.9),rod(.9)];rails.forEach(o=>o.rotation.x=Math.PI/2);
   if(/^(front|back|pull|bar|flag)/.test(key))scene.add(bar);
   if(/^(dip|core-[01])/.test(key))scene.add(...rails);
   const dust=new T.BufferGeometry();dust.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:240},(_,i)=>Math.sin(i*241.57)*1.65),3));
   const particles=new T.Points(dust,new T.PointsMaterial({size:.009,color:0xd9e5fa,transparent:true,opacity:.52}));scene.add(particles);
   const rad=Math.PI/180,bounds=new T.Box3(),center=new T.Vector3(),size=new T.Vector3(),hands=[new T.Vector3(),new T.Vector3()];
   let prior=-1;
   draw=now=>{
    const t=reduced?0:((1-Math.cos(now/(frames.length===4?950:490)))/2)*(frames.length-1);
    if(t!==prior){
     prior=t;
     const a=frames[Math.floor(t)],b=frames[Math.ceil(t)];
     const [rootRot,spine,arm,fore,leg,shin,spread,lift,otherLeg,otherShin]=a.map((x,i)=>T.MathUtils.lerp(x,b[i],t%1)*rad);
     root.rotation.set(rootRot,0,key==='flag-3'?Math.PI/2:0);joint('torso').rotation.x=spine;
     for(const s of [-1,1]){const side=s===1?'R':'L';
      joint('arm'+side).rotation.set(arm,0,s*lift);joint('fore'+side).rotation.x=fore;
      joint('leg'+side).rotation.set(s>0?otherLeg??leg:leg,0,s*spread);joint('shin'+side).rotation.x=s>0?otherShin??shin:shin
     }
     model.position.y=0;bounds.setFromObject(model,true);
     model.position.y=-bounds.min.y;bounds.getCenter(center);center.y+=model.position.y;bounds.getSize(size);
     for(let i=0;i<2;i++){joint(i?'handR':'handL').getWorldPosition(hands[i]);rails[i].position.copy(hands[i])}
     bar.position.copy(hands[0]).lerp(hands[1],.5);if(key==='flag-3')bar.rotation.z=0;
    }
    if(!drag&&now-last>3000){turn+=(angle-turn)*.08;zoom+=(1-zoom)*.08}
    const dist=Math.max(1.86,size.y,size.z/Math.max(.6,camera.aspect))*1.86*zoom;
    camera.position.set(center.x+Math.sin(turn)*dist,center.y+.18,center.z+Math.cos(turn)*dist);camera.lookAt(center);
    if(!reduced)particles.rotation.y=now*.00006;
    r.render(scene,camera);el.dataset.pose=key;run()
   };run()
  }).catch(()=>{if(!disposed)fail(true)});
  return()=>{disposed=true;cancelAnimationFrame(raf);io.disconnect();resize.disconnect();document.removeEventListener('visibilitychange',run);el.onpointerdown=el.onpointerup=el.onpointermove=el.onpointercancel=null;scene.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){o.geometry.dispose();o.material.dispose()}});ramp.dispose();r.dispose()}
 },[id]);
 return error?(photo?<img style={{width:'100%',maxHeight:210,objectFit:'contain'}} alt="Demonstração" src={photo}/>:<small>Visualização 3D indisponível.</small>):<canvas ref={canvas} aria-label="Modelo tridimensional" style={{width:'100%',height:compact?190:300,display:'block',touchAction:'pan-y',borderRadius:22,background:'radial-gradient(ellipse at 55% 42%, #3d424c, #101115 70%)'}}/>
}
