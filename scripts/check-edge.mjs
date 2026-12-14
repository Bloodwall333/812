const origin='https://812-edge.kenedyreichskonkordat.workers.dev';
const checks=[
 ['/health',d=>d.ok===true&&d.service==='812-edge'&&d.kv===true],
 ['/flags',d=>['cinema','dev','kit_v2','calistenia','busca_universal'].every(k=>d.flags?.[k]===true)],
 ['/tmdb/trending',d=>Array.isArray(d.results)&&d.results.some(x=>Number(x.id)>0&&x.title)],
 ['/yt/trending',d=>Array.isArray(d.items)&&d.items.some(x=>/^[\w-]{11}$/.test(x.id)&&x.snippet?.title)]
];
await Promise.all(checks.map(async ([path,accept])=>{
 let status='offline';
 for(let n=0;n<3;n++){
  try{
   const r=await fetch(origin+path,{headers:{Origin:'https://localhost'},redirect:'error',signal:AbortSignal.timeout(15000)});
   status=r.status;
   if(r.ok&&r.headers.get('access-control-allow-origin')==='https://localhost'&&accept(await r.json())){console.log(path,'OK');return}
  }catch{}
  if(n<2)await new Promise(resolve=>setTimeout(resolve,3000))
 }
 console.error('::error::812-edge '+path+' falhou ('+status+'). Publicação suspensa.');
 process.exitCode=1
}));
