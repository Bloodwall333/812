export type GlassLevel='auto'|'blur'|'solid';
export type GlassConfig={level:GlassLevel;blur:number;tint:number;light:number;strength:number;chroma:number;zoom:number};
const KEY='misanthropy.glass.v1';
export const DEFAULT_GLASS:GlassConfig={level:'auto',blur:16,tint:82,light:135,strength:46,chroma:6,zoom:1.22};
const n=(x:unknown,min:number,max:number,d:number)=>typeof x==='number'&&Number.isFinite(x)?Math.max(min,Math.min(max,x)):d;
export function sanitizeGlass(x:unknown):GlassConfig{
 const v=(x&&typeof x==='object'?x:{}) as Partial<GlassConfig>;
 return {level:v.level==='blur'||v.level==='solid'?v.level:'auto',blur:n(v.blur,0,24,16),tint:n(v.tint,65,100,82),light:n(v.light,0,360,135),strength:n(v.strength,0,48,46),chroma:n(v.chroma,0,8,6),zoom:n(v.zoom,1,1.22,1.22)};
}
export function readGlass():GlassConfig{
 try{
  const raw=localStorage.getItem(KEY);
  if(raw){try{return sanitizeGlass(JSON.parse(raw));}catch{/* legacy recovery */}}
  // The legacy setting is read only here, never restored to the typed app store.
  for(const key of ['812.state.v1','812.state.v1.bak']){
   try{const previous=JSON.parse(localStorage.getItem(key)||'null');const legacy=previous?.settings?.glass;
    if(legacy==='max'||legacy==='balanced')return {...DEFAULT_GLASS,level:legacy==='balanced'?'solid':'auto'};
   }catch{/* try next readable snapshot */}
  }
 }catch{/* storage unavailable */}
 return {...DEFAULT_GLASS};
}
export function applyGlass(x:GlassConfig){const v=sanitizeGlass(x),r=document.documentElement;r.dataset.glassLevel=v.level;r.dataset.blur=v.level==='solid'?'off':'on';r.dataset.glassStrength=String(v.strength);r.dataset.glassChroma=String(v.chroma/100);r.dataset.glassZoom=String(v.zoom);r.style.setProperty('--ds-blur',v.blur+'px');r.style.setProperty('--ds-tint',String(v.tint/100));r.style.setProperty('--ds-light',v.light+'deg');window.dispatchEvent(new Event('glasschange'));}
export function saveGlass(v:GlassConfig){applyGlass(v);try{localStorage.setItem(KEY,JSON.stringify(sanitizeGlass(v)));}catch{/* session-only */}}
export function coverAccent(seed:string){const colors=['#526179','#57536f','#647465','#78645a','#646c75','#655b70'];let h=0;for(const c of seed)h=(Math.imul(h,31)+c.codePointAt(0)!)>>>0;return colors[h%colors.length];}

export function installDesignVisibility(){const sync=()=>{document.documentElement.toggleAttribute('data-page-hidden',document.hidden);};sync();document.addEventListener('visibilitychange',sync);}
