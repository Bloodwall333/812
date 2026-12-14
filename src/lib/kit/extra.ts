import {edge,EDGE_URL} from '../edge';
import {vault} from '../localRecords';
import type {Tool,ToolResult} from './registry';
type Values=Record<string,string|number>;
export const result=(values:Values):ToolResult=>({secoes:[{titulo:'Resultado',itens:Object.entries(values).map(([rotulo,valor])=>({rotulo,valor:String(valor)}))}]});
const tool=(id:string,categoria:Tool['categoria'],titulo:string,descricao:string,exemplo:string,fn:(s:string,signal:AbortSignal)=>Promise<Values>|Values,viaEdge=false,sensitive=false):Tool=>({id,categoria,titulo,descricao,exemplo,entrada:'texto',icone:'Wrench',offline:!viaEdge,viaEdge,sensitive,async run(s,signal){signal.throwIfAborted();const values=await fn(s,signal);signal.throwIfAborted();return result(values)}});
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('');
export async function hashes(buf:ArrayBuffer){
 const {md5}=await import('@noble/hashes/legacy.js');
 return {MD5:hex(md5(new Uint8Array(buf)).slice().buffer),...Object.fromEntries(await Promise.all(['SHA-1','SHA-256','SHA-512'].map(async alg=>[alg,hex(await crypto.subtle.digest(alg,buf))])))}
}
const dict='abacate abelha abrigo aceno acordo alface aluno areia arroz asa azul bala barco bico bola brisa cabana café caixa campo canto casa céu chave chuva cidade copo coruja dado dança doce dia escola folha flor fogão fonte fruta gato gelo ilha jardim janela lago livro lua mar mesa montanha noite nuvem ouro papel pedra pera peixe porta praia rio roda sol terra trem vela'.split(' ');
export function phrase(){
 const words:string[]=[];while(words.length<12){const b=crypto.getRandomValues(new Uint8Array(1))[0];if(b<256-256%dict.length)words.push(dict[b%dict.length])}
 return {Frase:words.join('-'),Entropia:(12*Math.log2(dict.length)).toFixed(1)+' bits'}
}
export async function totp(secret:string,at=Date.now(),digits=6){
 const s=secret.toUpperCase().replace(/\s|=+$/g,'');
 if(!/^[A-Z2-7]{16,128}$/.test(s))throw Error('Use um segredo Base32 válido.');
 const bits=[...s].map(x=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(x).toString(2).padStart(5,'0')).join('');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(bits.match(/.{8}/g)!,b=>parseInt(b,2)),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const t=new DataView(new ArrayBuffer(8));t.setBigUint64(0,BigInt(Math.floor(at/30000)));
 const mac=new DataView(await crypto.subtle.sign('HMAC',key,t));
 return String((mac.getUint32(mac.getUint8(19)&15)&0x7fffffff)%10**digits).padStart(digits,'0')
}
export async function accessOTP(input:string){
 if(input==='remover'){await vault.remove('totp');return {Estado:'Removido'} as Values}
 let s=input.trim();
 if(s.startsWith('otpauth://')){
  const u=new URL(s),q=u.searchParams;
  if(u.host!=='totp'||(q.get('algorithm')||'SHA1').toUpperCase()!=='SHA1'||(q.get('digits')||'6')!=='6'||(q.get('period')||'30')!=='30')throw Error('Compatível com TOTP SHA1 de 6 dígitos e 30 segundos.');
  s=q.get('secret')||''
 }
 if(!s)s=await vault.get('totp')||'';
 const code=await totp(s);
 if(input.trim())await vault.set('totp',s);
 return {Código:code,Segundos:30-Math.floor(Date.now()/1000)%30} as Values
}
export const extras:Tool[]=[
 tool('hashes','seguranca','Hashes de texto','MD5, SHA-1, SHA-256 e SHA-512','812',s=>hashes(new TextEncoder().encode(s).buffer),false,true),
 tool('passphrase','seguranca','Frase-senha','12 palavras aleatórias e entropia','',phrase,false,true),
 tool('totp','seguranca','Código TOTP','Um segredo no cofre Android. Substitui o anterior ao salvar. Digite remover para apagar. Sem backup.','',accessOTP,false,true),
 tool('check-password','seguranca','Verificar minha senha','Só os 5 primeiros caracteres do SHA-1 saem do aparelho. A senha fica aqui.','',async(s,signal)=>{
  if(!s)throw Error('Digite sua senha.');
  const hash=hex(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(s))).toUpperCase();
  const r=await fetch('https://api.pwnedpasswords.com/range/'+hash.slice(0,5),{headers:{'Add-Padding':'true'},signal,credentials:'omit',redirect:'error'});
  if(!r.ok)throw Error('Serviço indisponível.');
  const matches=(await r.text()).split(/\r?\n/).find(x=>x.startsWith(hash.slice(5)+':'));
  return {Ocorrências:Number(matches?.split(':')[1]||0),Fonte:'Pwned Passwords'}
 },false,true),
 tool('github','osint','GitHub público','Dados públicos da conta, sem e-mail ou endereço.','octocat',async(s,signal)=>{
  const u=s.trim().replace(/^@/,'');if(!/^[\w-]{1,39}$/.test(u))throw Error('Informe o usuário GitHub.');
  const x=await edge<{login:string;created_at:string;followers:number;public_repos:number}>('/social/github?user='+u,signal);
  return {Conta:x.login,Desde:x.created_at,Seguidores:x.followers,Repositórios:x.public_repos}
 },true),
 tool('date-id','osint','Data estimada pelo ID','X, Discord ou TikTok e um ID numérico','X 1346889436626259968',s=>{
  const [service,id]=s.toLowerCase().split(/\s+/);
  if(!/^\d{1,21}$/.test(id)||!['x','discord','tiktok'].includes(service))throw Error('Use serviço e ID numérico.');
  const stamp=service==='tiktok'?Number(BigInt(id)>>32n)*1000:Number(BigInt(id)>>22n)+(service==='x'?1288834974657:1420070400000);
  return {'Data estimada pelo ID':stamp>=Date.UTC(2016,0)&&stamp<=Date.now()?new Date(stamp).toISOString():'Não dá para estimar'}
 }),
 tool('rates','utilidade','Câmbio em reais','Últimos 30 pregões de USD, EUR ou GBP','USD',async(s,signal)=>{
  const data=await edge<{bid:string;timestamp:string}[]>('/rates?from='+encodeURIComponent(s.toUpperCase()),signal);
  return Object.fromEntries(data.map(d=>[new Date(+d.timestamp*1000).toLocaleDateString('pt-BR'),Number(d.bid).toFixed(4)]))
 },true),
 tool('speed','rede','Teste de conexão','Amostra de 64 KiB em cada direção pelo 812-edge','',async(_,signal)=>{
  const start=performance.now();await edge('/health',signal);const t=performance.now();
  const buf=await (await fetch(EDGE_URL+'/speed',{signal})).arrayBuffer();const up=performance.now();
  if(buf.byteLength!==65536)throw Error('Amostra incompleta.');
  const r=await fetch(EDGE_URL+'/speed',{method:'POST',body:new Blob([buf],{type:'text/plain'}),signal});
  if(!r.ok||(await r.json()).bytes!==65536)throw Error('Envio incompleto.');
  return {Latência:Math.round(t-start)+' ms',Download:(524.288/(up-t)).toFixed(2)+' Mbps',Upload:(524.288/(performance.now()-up)).toFixed(2)+' Mbps'}
 },true),
 tool('units','utilidade','Converter unidades','Valor, origem e destino. km, mi, m, kg, lb, g, l, ml, C, F, km/h, m/s, MiB, B','5 km mi',s=>{
  const [v,a,b]=s.trim().toLowerCase().split(/\s+/);
  const groups:Record<string,number>[]=[{km:1000,m:1,mi:1609.344},{kg:1000,g:1,lb:453.59237},{l:1000,ml:1},{c:1,f:1},{'km/h':1,'m/s':3.6},{mib:1048576,b:1}];
  const g=groups.find(x=>Object.hasOwn(x,a)&&Object.hasOwn(x,b));
  if(!g||!Number.isFinite(+v))throw Error('Confira as unidades.');
  return {Resultado:a==='c'&&b==='f'?+v*1.8+32:a==='f'&&b==='c'?(+v-32)/1.8:+v*g[a]/g[b],Unidade:b}
 })
];
