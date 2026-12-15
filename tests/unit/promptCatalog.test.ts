import {it,expect} from 'vitest';
import {promptCatalog,categories,promptVariables,fillPrompt,normalizePrompt} from '../../src/data/promptCatalog';
it('mantém biblioteca curada, atribuída e sem IDs duplicados',()=>{
 expect(promptCatalog.length).toBeGreaterThanOrEqual(60);
 expect(new Set(promptCatalog.map(p=>p.id)).size).toBe(promptCatalog.length);
 for(const p of promptCatalog){
  expect(categories).toContain(p.category);
  expect(p.source.license).toBe('CC0-1.0');
  expect(p.source.repo).toBe('f/prompts.chat');
  expect(p.source.author).not.toBe('');
  expect(p.body.length).toBeLessThanOrEqual(20000);
 }
});
it('normaliza pesquisa e preenche variáveis sem interpretar código',()=>{
 expect(normalizePrompt('Revisão')).toBe('revisao');
 expect(promptVariables('{{tema}} {{tema}} {{prazo}}')).toEqual(['tema','prazo']);
 expect(fillPrompt('{{tema}} {{prazo}}',{tema:'{{prazo}}'})).toBe('{{prazo}} {{prazo}}');
});
