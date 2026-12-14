import { describe, expect, it, vi } from 'vitest';

describe('i18n (English)', async () => {
  vi.stubGlobal('localStorage', { getItem: () => 'en', setItem: () => {}, removeItem: () => {} });
  const { tr, t } = await import('../../src/lib/i18n');
  it('translates exact text, templates and parts', () => {
    expect(tr('Comentários')).toBe('Comments');
    expect(tr(' Tentar de novo')).toBe(' Try again');
    expect(tr('Apagar nota?')).toBe('Delete note?');
    expect(tr('3 dias')).toBe('3 days');
    expect(tr('222 mil visualizações · há 1 dia')).toBe('222K views · 1 day ago');
    expect(t('Faltam {0} ml para a meta de hoje.', 750)).toBe('750 ml left to hit today’s goal.');
    expect(tr('Bom dia')).toBe('Good morning');
    expect(tr('meu dia foi bom')).toBe('meu dia foi bom');
    expect(tr('Não consegui salvar: disco cheio')).toBe("Couldn't save: disco cheio");
  });
});

 it('defaults to Portuguese without a saved preference', async()=>{vi.resetModules();vi.stubGlobal('localStorage',{getItem:()=>null});const m=await import('../../src/lib/i18n');expect(m.LOC).toBe('pt-BR');expect(m.tr('Comentários')).toBe('Comentários');vi.unstubAllGlobals();});
