import {extras} from './extra';
import {fileTools} from './files';
export type Category = 'osint' | 'rede' | 'seguranca' | 'utilidade';
export type ToolInput = 'texto' | 'dominio' | 'ip' | 'url' | 'usuario' | 'imagem' | 'arquivo' | 'nenhuma';
export interface ToolResult { secoes: {titulo:string; itens:{rotulo:string;valor:string}[]}[]; avisos?:string[]; fonte?:string }
export interface Tool { id:string; categoria:Category; titulo:string; descricao:string; icone:string; entrada:ToolInput; exemplo:string; offline:boolean; viaEdge:boolean; sensitive?:boolean; run(input:string,signal:AbortSignal):Promise<ToolResult> }
const result=(v:Record<string,string|number>):ToolResult=>({secoes:[{titulo:'Resultado',itens:Object.entries(v).map(([rotulo,valor])=>({rotulo,valor:String(valor)}))}]});
function nums(s:string,n:number){const a=s.trim().split(/[;\s]+/).map(Number);if(a.length!==n||a.some(x=>!Number.isFinite(x)))throw Error('Informe '+n+' números separados por espaço.');return a;}
function text(s:string){if(!s.trim())throw Error('Preencha o campo.');if(s.length>100000)throw Error('Entrada muito longa.');return s;}
function url(s:string){const u=new URL(s.includes('://')?s:'https://'+s);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('URL inválida.');return u;}
function b64(s:string){return btoa(Array.from(new TextEncoder().encode(s),x=>String.fromCharCode(x)).join(''));}
function unb64(s:string){const v=s.trim().replace(/-/g,'+').replace(/_/g,'/');return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(v),x=>x.charCodeAt(0)));}
function random(n:number,alphabet:string){if(!Number.isInteger(n)||n<12||n>128)throw Error('Escolha de 12 a 128 caracteres.');let out='';const cap=256-256%alphabet.length;while(out.length<n){for(const b of crypto.getRandomValues(new Uint8Array(128))){if(b<cap&&out.length<n)out+=alphabet[b%alphabet.length];}}return out;}
type Runner=(s:string)=>Record<string,string|number>|Promise<Record<string,string|number>>;
function tool(id:string,categoria:Category,titulo:string,descricao:string,exemplo:string,run:Runner,sensitive=false):Tool{return{id,categoria,titulo,descricao,exemplo,icone:'Wrench',entrada:'texto',offline:true,viaEdge:false,sensitive,async run(input,signal){signal.throwIfAborted();const r=await run(input);signal.throwIfAborted();return result(r);}};}
const utility=(id:string,titulo:string,descricao:string,exemplo:string,run:Runner)=>tool(id,'utilidade',titulo,descricao,exemplo,run);
const security=(id:string,titulo:string,descricao:string,exemplo:string,run:Runner,sensitive=false)=>tool(id,'seguranca',titulo,descricao,exemplo,run,sensitive);
export const registry:Tool[]=[...extras,...fileTools,
 security('password','Gerador de senha','Aleatoriedade criptográfica','24',s=>({Entropia:(Number(s)*Math.log2(71)).toFixed(1)+' bits',Senha:random(Number(s),'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*-_'),Aviso:'Não compartilhe a senha.'}),true),
 security('jwt','Ler JWT','Decodifica localmente; não valida assinatura','',s=>{const p=s.split('.');if(p.length!==3)throw Error('JWT inválido');return{Cabeçalho:JSON.stringify(JSON.parse(unb64(p[0])),null,2),Conteúdo:JSON.stringify(JSON.parse(unb64(p[1])),null,2),Aviso:'Assinatura não verificada'};},true),
 security('base64-encode','Base64 — codificar','Codificação UTF-8 local','Olá',s=>({Resultado:b64(text(s))}),true),
 security('base64-decode','Base64 — decodificar','Decodificação UTF-8 local','T2zDoQ==',s=>({Resultado:unb64(text(s))}),true),
 security('url-encode','URL — codificar','Escapa caracteres de parâmetros','olá mundo',s=>({Resultado:encodeURIComponent(text(s))}),true),
 security('url-decode','URL — decodificar','Decodifica parâmetros','ol%C3%A1',s=>({Resultado:decodeURIComponent(text(s))}),true),
 security('uuid','UUID v4','Identificador aleatório local','',()=>({UUID:crypto.randomUUID()})),
 tool('url-inspect','rede','Analisar URL','Examina apenas o texto do endereço, sem abrir o site','https://example.com/a?x=1',s=>{const u=url(s);return{Protocolo:u.protocol,Host:u.hostname,Porta:u.port||'padrão',Caminho:u.pathname,Parâmetros:String(u.searchParams.size)};}),
 tool('domain-idn','rede','Normalizar domínio','Exibe o domínio ASCII para conferir grafias','exemplo.com',s=>({Domínio:url(s).hostname})),
 tool('header-check','seguranca','Revisar cabeçalhos','Analisa cabeçalhos fornecidos pelo dono do site, sem requisições','Content-Security-Policy: default-src self',s=>{const h=new Set(s.split('\n').map(x=>x.split(':')[0].trim().toLowerCase()));return Object.fromEntries(['strict-transport-security','content-security-policy','x-content-type-options','referrer-policy','permissions-policy'].map(x=>[x,h.has(x)?'Presente (valor não validado)':'Não informado']));}),
 utility('json-format','Formatar JSON','Valida e organiza documentos JSON','{"a":1}',s=>({JSON:JSON.stringify(JSON.parse(text(s)),null,2)})),
 utility('json-minify','Compactar JSON','Remove espaços de um documento JSON','{"a": 1}',s=>({JSON:JSON.stringify(JSON.parse(text(s)))})),
 utility('percent','Porcentagem','Percentual de um valor','15 200',s=>{const [p,v]=nums(s,2);return{Resultado:p*v/100};}),
 utility('percent-change','Variação percentual','Diferença relativa entre valores','100 125',s=>{const [a,b]=nums(s,2);if(!a)throw Error('O valor inicial não pode ser zero.');return{Percentual:(b-a)/a*100};}),
 utility('rule-three','Regra de três','Proporção direta','2 10 5',s=>{const [a,b,c]=nums(s,3);if(!a)throw Error('Divisor zero.');return{Resultado:b*c/a};}),
 utility('compound','Juros compostos','Capital, taxa mensal % e meses','1000 1 12',s=>{const [p,r,n]=nums(s,3);if(p<0||r<0||n<0||n>1200)throw Error('Valores fora do limite.');const total=p*(1+r/100)**n;if(!Number.isFinite(total))throw Error('Resultado grande demais.');return{Montante:total.toFixed(2),Juros:(total-p).toFixed(2)};}),
 utility('split','Dividir conta','Total e número de pessoas','150 3',s=>{const [a,b]=nums(s,2);if(a<0||b<1||!Number.isInteger(b))throw Error('Valores inválidos.');return{Pessoa:(a/b).toFixed(2)};}),
 utility('discount','Desconto','Preço e percentual de desconto','100 20',s=>{const [a,b]=nums(s,2);if(a<0||b<0||b>100)throw Error('Valores inválidos.');return{Final:(a*(1-b/100)).toFixed(2)};}),
 utility('unix-date','Unix → data','Converte timestamp em segundos','1700000000',s=>({UTC:new Date(nums(s,1)[0]*1000).toISOString()})),
 utility('date-unix','Data → Unix','Converte data ISO em segundos UTC','2026-12-14T12:00:00Z',s=>{if(!/Z$|[+-]\d\d:\d\d$/.test(s))throw Error('Informe o fuso horário na data ISO.');const t=Date.parse(s);if(!Number.isFinite(t))throw Error('Data inválida.');return{Unix:Math.floor(t/1000)};}),
 utility('device','Informações locais','Idioma, tela e versão do navegador','',()=>({Idioma:navigator.language,Tela:screen.width+' × '+screen.height,Navegador:navigator.userAgent})),
];
export function findKit(query:string,category:Category|'todas'='todas'){const q=query.trim().toLocaleLowerCase('pt-BR');return registry.filter(t=>(category==='todas'||category===t.categoria)&&[t.titulo,t.descricao,t.id].join(' ').toLocaleLowerCase('pt-BR').includes(q));}
