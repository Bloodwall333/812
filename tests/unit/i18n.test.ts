import { LANGUAGE_KEY } from '../../src/lib/languageKey';
import { describe, expect, it, vi, afterEach } from 'vitest';
afterEach(()=>vi.unstubAllGlobals());
describe('i18n',()=>{
 it('legacy English is reset, explicit new English is preserved',async()=>{vi.resetModules();const data=new Map([['misanthropy.lang','en']]);vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)});const m=await import('../../src/lib/i18n');expect(m.LOC).toBe('pt-BR');expect(data.get('misanthropy.lang')).toBe('pt');expect(m.langPref()).toBe('pt');});
 it('English explicit preference translates text and templates',async()=>{
  vi.resetModules();vi.stubGlobal('localStorage',{getItem:(k:string)=>k===LANGUAGE_KEY?'en':null});
  const {tr,t,LOC}=await import('../../src/lib/i18n');
  expect(LOC).toBe('en-US');expect(tr('Comentários')).toBe('Comments');expect(tr(' Tentar de novo')).toBe(' Try again');expect(tr('Apagar nota?')).toBe('Delete note?');expect(tr('3 dias')).toBe('3 days');expect(tr('222 mil visualizações · há 1 dia')).toBe('222K views · 1 day ago');expect(t('Faltam {0} ml para a meta de hoje.',750)).toBe('750 ml left to hit today’s goal.');expect(tr('meu dia foi bom')).toBe('meu dia foi bom');expect(tr('Não consegui salvar: disco cheio')).toBe("Couldn't save: disco cheio");
 });
 it('Portuguese is the default',async()=>{vi.resetModules();vi.stubGlobal('localStorage',{getItem:()=>null,setItem:vi.fn()});const m=await import('../../src/lib/i18n');expect(m.LOC).toBe('pt-BR');expect(m.tr('Comentários')).toBe('Comentários');});
});
