// Bounded, anonymous operational events. Nothing is sent over the network.
type Sample={at:number;area:string;code:number;ms:number};
let ring:Sample[]=[];
let unsaved=0;
const stats:Record<string,number>={};
self.onmessage=({data}:{data:Sample|{dump:number}|{restore:Sample[]}})=>{
 if('restore' in data){ring=data.restore.slice(-300);return}
 if('dump' in data){postMessage({id:data.dump,events:ring,session:stats});return}
 const key=data.area+'.'+data.code;
 stats[key]=(stats[key]||0)+1;
 ring.push(data);
 if(ring.length>300)ring.shift();
 if(++unsaved>=10||data.area==="stall"||data.code>=400){unsaved=0;postMessage({save:ring})}
};

// Schedule checks independently of rendering. Web Storage is available only to the main thread.
setInterval(()=>postMessage({maintenance:true}),300000);
