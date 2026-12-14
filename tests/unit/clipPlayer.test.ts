import {expect,it} from 'vitest';
import {embedUrl,parseLink,socialHits} from '../../src/lib/clips';

it('retains videos even when thumbnails are not supplied, without duplicates',()=>{
  const url='https://www.tiktok.com/@creator/video/123456789012';
  const items=socialHits([{url,title:'A'},{url:url+'?lang=en',title:'A'}],'tt','tiktok');
  expect(items).toHaveLength(1);
  expect(items[0].url).toBe(url);
  const manual=new URL(embedUrl(items[0],true,true));
  expect(manual.pathname).toBe('/player/v1/123456789012');
  expect(manual.searchParams.get('controls')).toBe('1');
  expect(manual.searchParams.get('autoplay')).toBe('0');
});

it('embeds Instagram posts and reels in their own paths',()=>{
  for(const kind of ['p','reel','reels']){
    const items=socialHits([{url:'https://www.instagram.com/'+kind+'/ABC_123/?a=b',title:'Reel'}],'ig','instagram');
    expect(embedUrl(items[0],true)).toBe('https://www.instagram.com/'+(kind==='p'?'p':'reel')+'/ABC_123/embed/');
  }
});

it('rejects lookalike player hostnames',()=>{
  expect(parseLink('https://fakeinstagram.com/reel/abc123/')).toBeNull();
  expect(parseLink('https://faketiktok.com/@creator/video/123456789012')).toBeNull();
});
