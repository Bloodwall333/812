import {describe,it,expect,vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SearchField,DesignState} from '../../src/components/DesignSystem';
describe('shared design components',()=>{
 it('renders accessible input and clear action',()=>{const html=renderToStaticMarkup(createElement(SearchField,{label:'Buscar',value:'teste',onChange:vi.fn()}));expect(html).toContain('aria-label="Buscar"');expect(html).toContain('aria-label="Limpar busca"');});
 it('renders loading, empty, error and offline states',()=>{for(const kind of ['loading','empty','error','offline'] as const){const html=renderToStaticMarkup(createElement(DesignState,{kind,action:vi.fn()}));expect(html).toContain(kind==='error'?'role="alert"':'role="status"');if(kind==='error'||kind==='offline')expect(html).toContain('Tentar de novo');}});
});
