import { describe, expect, it } from 'vitest';
import { relevant } from '../../src/lib/search';

describe('relevant', () => {
  it('keeps results that mention the query terms, ignoring accents and operators', () => {
    expect(relevant('minoxidil barba', { title: 'Minoxidil na barba: 6 meses', snippet: '', url: '' })).toBe(true);
    expect(relevant('tretinoína', { title: 'Tretinoina results', snippet: '', url: '' })).toBe(true);
    expect(relevant('minoxidil site:reddit.com', { title: 'Best pizza in town', snippet: 'cheese', url: 'https://x.com' })).toBe(false);
  });
});
