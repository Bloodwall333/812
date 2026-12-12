import { describe, expect, it } from 'vitest';
import { relevant } from '../../src/lib/search';

describe('relevant', () => {
  it('keeps results that mention the query terms, ignoring accents and operators', () => {
    expect(relevant('minoxidil barba', { title: 'Minoxidil na barba: 6 meses', snippet: '', url: '' })).toBe(true);
    expect(relevant('tretinoína', { title: 'Tretinoina results', snippet: '', url: '' })).toBe(true);
    expect(relevant('minoxidil site:reddit.com', { title: 'Best pizza in town', snippet: 'cheese', url: 'https://x.com' })).toBe(false);
  });
});

describe('expand', () => {
  it('translates portuguese looksmax queries to the english the communities use', async () => {
    const { expand } = await import('../../src/lib/search');
    const x = expand('secar rosto e gordura');
    expect(x.en).toBe('lose face fat body');
    expect(x.all).toContain('secar rosto e gordura');
    expect(x.all).toContain('body fat');
    expect(expand('queda de cabelo finasterida').en).toBe('hair loss finasteride');
    expect(expand('minoxidil').web).toEqual(['minoxidil']);
  });
});
