// Bounded, anonymous operational events. Nothing is sent over the network.
type Sample={kind?:string;tab?:string;longList?:boolean;source?:{file:string;fn:string;duration:number};at:number;area:string;code:number;ms:number};
let ring:Sample[]=[];
let unsaved=0;
const stats:Record<string,number>={};
self.onmessage=({data}:{data:Sample|{dump:number}|{restore:Sample[]}})=>{
 if('restore' in data){ring=data.restore.slice(-300);return}
 if('dump' in data){postMessage({id:data.dump,events:ring.map(({at,area,code,ms})=>({at,area,code,ms})),session:stats,
  edgeErrors:ring.filter(x=>x.area==='edge').map(({at,kind,code})=>({at,kind,status:code})),
  stalls:ring.filter(x=>x.area==='stall').map(({at,tab,ms,longList,source})=>({at,tab,ms,longList,source}))});return}
 const key=data.area+'.'+data.code;
 stats[key]=(stats[key]||0)+1;
 ring.push(data);
 if(ring.length>300)ring.shift();
 if(++unsaved>=10||data.area==="stall"||data.code>=400){unsaved=0;postMessage({save:ring})}
};

// Schedule checks independently of rendering. Web Storage is available only to the main thread.
setInterval(()=>postMessage({maintenance:true}),300000);
