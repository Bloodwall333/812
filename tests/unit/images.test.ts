import {describe,it,expect} from 'vitest';
import {imageSources,rememberDirectFailure,directFailed,imageKind} from '../../src/lib/images';
import {imageURL} from '../../workers/edge/src/images.js';
describe('imagens',()=>{
 it('usa CDN, proxy e largura reserva',()=>{
  const s=imageSources('tmdb','/example.jpg','w780',100);
  expect(s).toHaveLength(4);
  expect(s[0]).toContain('/t/p/w780/');
  expect(s[1]).toContain('/imgs/tmdb/w780/');
  expect(s[2]).toContain('/t/p/w500/');
 });
 it('prioriza proxy por 24 horas',()=>{
  rememberDirectFailure('tmdb',1000);
  expect(directFailed('tmdb',1001)).toBe(true);
  expect(imageSources('tmdb','/example.jpg','w342',1001)[0]).toContain('/imgs/');
  expect(directFailed('tmdb',86401000)).toBe(false);
 });
 it('valida formatos e origens',()=>{
  expect(imageSources('tmdb','/../test.jpg')).toEqual([]);
  expect(imageURL(new URL('https://example.com/imgs/tmdb/w1280/example.avif'))).toContain('/w1280/');
  expect(imageURL(new URL('https://example.com/imgs/tmdb/w185/example.jpg?x=1'))).toBeNull();
  expect(imageKind('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg').kind).toBe('yt');
 });
});
