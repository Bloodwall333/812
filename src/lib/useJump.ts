import {useEffect,useRef} from 'react';
export function useJump(active:boolean,name:string,open:(id:string)=>void){
 const cb=useRef(open);cb.current=open;
 useEffect(()=>{
  if(!active)return;
  const jump=()=>{const key='812.'+name,id=sessionStorage.getItem(key);if(id){sessionStorage.removeItem(key);cb.current(id)}};
  jump();window.addEventListener('812:jump',jump);
  return()=>window.removeEventListener('812:jump',jump)
 },[active,name])
}
