import {describe,it,expect} from 'vitest';
import {canonical,combine,picks,backends,matches} from '../../src/lib/musicBackend';
describe('catálogo de música',()=>{
 it('normaliza acento, repetição de consoante e ordem',()=>{
  for(const q of ['gorila roxo Matue','MATUÊ gorilla roxo','gorilla roxo']) {
   expect(canonical(q)).toBe('Gorilla Roxo Matuê');
   expect(picks(q).map(t=>t.provider)).toEqual(['Spotify','YouTube']);
  }
  expect(picks('outra música')).toHaveLength(0);
  expect(matches('matue',picks('roxo')[0])).toBe(true);
 });
 it('mantém fontes alternativas e deduplica o mesmo vídeo',()=>{
  const rows=picks('roxo');
  expect(combine([...rows,...rows],'roxo')).toHaveLength(2);
 });
 it('valida link do Spotify',async()=>{
  expect(await backends.Spotify.search('https://open.spotify.com/track/0bV0LtjtZH76gD0ujPYS3n')).toHaveLength(1);
  expect(await backends.Spotify.search('https://example.com/track/0bV0LtjtZH76gD0ujPYS3n')).toHaveLength(0);
 });
});
