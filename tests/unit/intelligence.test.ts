import { describe,it,expect } from 'vitest';
import { mergeEvidence, validateTopic, type Evidence } from '../../src/lib/intelligence';
import { makeReport } from '../../src/lib/intelligencePdf';
import { catalogue } from '../../src/lib/intelligenceCatalog';
const e:Evidence={title:'Energia solar',date:'2020',summary:'Teste',doi:'10.1234/test',references:[{source:'Crossref',url:'https://doi.org/10.1234/test'}]};
describe('Intelligence',()=>{
 it('deduplica DOI e preserva a proveniência',()=>{const rows=mergeEvidence([e,{...e,date:'2020-03-01',references:[{source:'DataCite',url:e.references[0].url}]}]);expect(rows).toHaveLength(1);expect(rows[0].references).toHaveLength(2);expect(rows[0].date).toBe('2020-03-01');});
 it('não aceita URLs, identificadores e sintaxe de operadores',()=>{expect(validateTopic('energia solar')).toBe('energia solar');expect(()=>validateTopic('https://example.org')).toThrow();expect(()=>validateTopic('CPF 12345678901')).toThrow();});
 it('gera PDF com offsets de xref válidos',()=>{const pdf=makeReport({query:'Energia solar',retrievedAt:'2026-12-14T00:00:00Z',items:[e],statuses:[]},'Observação');expect(pdf.startsWith('%PDF-1.4')).toBe(true);const n=Number(pdf.match(/startxref\n(\d+)/)?.[1]);expect(pdf.slice(n,n+4)).toBe('xref');expect(pdf).toContain('/Count 1');});
 it('catálogo preserva referências sem duplicar domínios',()=>{expect(catalogue.length).toBeGreaterThan(100);expect(new Set(catalogue.map(x=>x.host)).size).toBe(catalogue.length);});
});
