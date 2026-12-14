export function detect(text:string){
 const x=text.trim();
 if(/^[\w-]+\.[\w-]+\.[\w-]*$/.test(x)&&x.startsWith('eyJ'))return 'jwt';
 if(/^@[-.\w]{1,60}$/.test(x))return 'usuario';
 if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))return 'email';
 if(/^[0-9a-f]+$/i.test(x)){if(x.length===32)return 'md5';if(x.length===40)return 'sha1';if(x.length===64)return 'sha256'}
 if(/^\d+(\.\d+){3}$/.test(x))return x.split('.').every(n=>String(+n)===n&&+n<=255)?'ipv4':'texto';
 try{if(x.includes(':')&&!x.includes('/')&&new URL('https://['+x.replace(/^\[|\]$/g,'')+']/').hostname.startsWith('['))return 'ipv6'}catch{}
 try{const u=new URL(/^https?:\/\//i.test(x)?x:'https://'+x);if(u.hostname.includes('.')&&!u.username&&!u.password&&!/\s/.test(x)&&u.hostname.split('.').every(p=>/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(p)))return /[/:?#]/.test(x)?'url':'dominio'}catch{}
 if(x.length>=8&&x.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(x))return 'base64';
 return 'texto';
}
