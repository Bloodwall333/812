import {describe,it,expect,vi} from 'vitest';
import {REGULAR_ICONS} from '../../src/components/dockRegular.js';
describe('Phosphor dock',()=>{
 it('switches regular and fill icons when selection changes',async()=>{
  // Exercise the compatibility path: happy-dom cannot paint SVG displacement maps.
  const supports=vi.spyOn(CSS,'supports').mockReturnValue(false);
  vi.resetModules();
  const {createDock}=await import('../../src/components/perfect.js');
  const host=document.createElement('div');document.body.appendChild(host);
  const d=createDock(host,[{label:'Início',icon:'house'},{label:'Notas',icon:'notebook'}],{onChange:()=>{}});
  try{
   const a=d.el.querySelectorAll<HTMLButtonElement>('button');
   const path=(i:number)=>a[i].querySelector('svg path')?.getAttribute('d');
   const regular=(name:'house'|'notebook')=>new DOMParser().parseFromString('<svg>'+REGULAR_ICONS[name]+'</svg>','image/svg+xml').querySelector('path')?.getAttribute('d');
   expect(a[0].getAttribute('aria-selected')).toBe('true');
   expect(path(1)).toBe(regular('notebook'));expect(path(0)).not.toBe(regular('house'));
   d.select(1);expect(a[1].getAttribute('aria-selected')).toBe('true');expect(path(0)).toBe(regular('house'));expect(path(1)).not.toBe(regular('notebook'));
   d.refresh();
  }finally{d.destroy();host.remove();supports.mockRestore();}
 });
});
