import config from '../../config/edge.json' with {type:'json'};
import {execFileSync} from 'node:child_process';
const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+config.accountId+'/storage/kv/namespaces/'+config.kvId+'/values/flags',{headers:{Authorization:'Bearer '+process.env.CLOUDFLARE_API_TOKEN}});
if(r.status===404&&(await r.json()).errors?.[0]?.code===10009)execFileSync('npx',['wrangler','kv','key','put','--remote','--binding','EDGE_KV','flags','{"cinema":true}']);
else if(!r.ok)throw Error('Falha ao verificar flags');
