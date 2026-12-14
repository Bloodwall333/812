import {useState,useRef,useEffect} from 'react';
import {counter,modes} from '../lib/calistenia/contador';
export default function PoseCamera({onCount}:{onCount?:(n:number)=>void}){
 const [mode,set]=useState(0),[active,run]=useState(false),[front,flip]=useState(true),[hint,notify]=useState(''),[count,show]=useState(0);
 const v=useRef<HTMLVideoElement>(null),overlay=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!active)return;
  let disposed=false,raf=0,stream:MediaStream|undefined,model:import('@mediapipe/tasks-vision').PoseLandmarker|undefined;
  const stop=()=>{disposed=true;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());model?.close();model=undefined};
  const leave=()=>{if(document.hidden){stop();run(false)}};
  document.addEventListener('visibilitychange',leave);
  async function start(){
   const video=v.current!,canvas=overlay.current!,ctx=canvas.getContext('2d')!;
   const {PoseLandmarker}=await import('@mediapipe/tasks-vision');
   if(disposed)return;
   const make=(delegate:'CPU'|'GPU')=>PoseLandmarker.createFromOptions({wasmLoaderPath:'/pose/vision_wasm_internal.js',wasmBinaryPath:'/pose/vision_wasm_internal.wasm'},{baseOptions:{modelAssetPath:'/pose/lite.task',delegate},runningMode:'VIDEO',numPoses:1});
   model=await make('GPU').catch(()=>make('CPU'));
   if(disposed)return stop();
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:front?'user':'environment',width:{ideal:640},height:{ideal:480}},audio:false});
   if(disposed)return stop();
   video.srcObject=stream;await video.play();
   const update=counter(mode);let last=-1,frames=0,since=performance.now(),fps=0;
   function tick(now:number){
    if(disposed)return;
    try{
     if(video.readyState>=2&&video.currentTime!==last){
      last=video.currentTime;
      const points=model!.detectForVideo(video,now).landmarks[0]||[];
      canvas.width=video.videoWidth;canvas.height=video.videoHeight;ctx.lineWidth=4;ctx.strokeStyle='white';
      const scaled=points.map(p=>({...p,x:p.x*canvas.width,y:p.y*canvas.height}));
      for(const {start,end} of PoseLandmarker.POSE_CONNECTIONS){
       const a=scaled[start],b=scaled[end];if(!a||!b||a.visibility<.6||b.visibility<.6)continue;
       ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
      }
      const state=update(scaled,now);frames++;
      if(now-since>1000){fps=Math.round(frames*1000/(now-since));frames=0;since=now}
      notify(state.hint+' · '+fps+' FPS');show(state.count);
     }
     raf=requestAnimationFrame(tick)
    }catch{stop();run(false);notify('Leitura interrompida. Use o registro manual.')}
   }
   raf=requestAnimationFrame(tick)
  }
  notify('Carregando modelo local…');show(0);
  start().catch(()=>{if(!disposed){notify('Câmera ou modelo indisponível. Confira a permissão.');run(false)}stop()});
  return()=>{document.removeEventListener('visibilitychange',leave);stop()}
 },[active,mode,front]);
 return <div className="card"><h3>Contador local</h3><p>Nenhum quadro é salvo ou enviado. Posicione o celular de lado, a cerca de 2 m, com o corpo inteiro visível.</p>
 <select className="field" disabled={active} value={mode} onChange={e=>set(+e.target.value)}>{modes.map((m,i)=><option key={m} value={i}>{m}</option>)}</select>
 <button className="pill" disabled={active} onClick={()=>flip(!front)}>{front?'Frontal':'Traseira'}</button>
 <button className="pill on" onClick={()=>run(!active)}>{active?'Parar':'Abrir câmera'}</button>
 {active&&<div style={{position:'relative'}}><video ref={v} muted playsInline style={{width:'100%',display:'block'}}/><canvas ref={overlay} style={{position:'absolute',inset:0,width:'100%',height:'100%'}}/><strong className="glass" style={{position:'absolute',left:8,top:8,fontSize:38,padding:8}}>{count}{mode>=5?'s':''}</strong></div>}
 <p>{hint}</p>{onCount&&count>0&&<button className="pill" onClick={()=>{run(false);onCount(count)}}>Usar {count}</button>}</div>
}
