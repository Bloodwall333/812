import {describe,it,expect,vi,afterEach} from 'vitest';
import * as M from '../../src/lib/music';
import {callbackCode} from '../../src/lib/googleAccount';

describe('Google callback',()=>{
  const target='app812://auth/google';
  it('accepts a recent, unambiguous code only on the exact route',()=>{
    expect(callbackCode(target+'?code=ok',1,2)).toBe('ok');
    for(const url of ['app812://auth/google2?code=x',target+'?error=x&code=y',target+'?code=1&code=2',target+'?code=x#token']) {
      expect(callbackCode(url,1,2)).toBeNull();
    }
  });
  it('rejects expired and unsolicited callbacks',()=>{
    for(const time of [0,NaN,1,700002]) expect(callbackCode(target+'?code=x',time,700001)).toBeNull();
  });
});
describe('Music controls',()=>{
  afterEach(()=>{ M.setSleep(0); vi.useRealTimers(); localStorage.clear(); });
  it('cancels an older timer and clears on expiry',()=>{
    vi.useFakeTimers();
    M.setSleep(10); M.setSleep(15);
    vi.advanceTimersByTime(600000);
    expect(M.playerState().sleep).toBe(15);
    vi.advanceTimersByTime(300000);
    expect(M.playerState().sleep).toBe(0);
  });
  it('keeps bookmarks separate and supports time zero',()=>{
    M.bookmark('a',11); M.bookmark('b',0);
    expect(M.bookmark('a')).toBe(11);
    expect(M.bookmark('b')).toBe(0);
    expect(M.bookmark('c')).toBeNull();
  });
  it('deletes a single query or all queries',()=>{
    localStorage.setItem('misanthropy.music.recentq','["one","two"]');
    M.forgetSearch('one'); expect(M.recentQueries()).toEqual(['two']);
    M.forgetSearch(); expect(M.recentQueries()).toEqual([]);
  });
  it('persists options independently',()=>{
    M.changePreference('compact',true); M.changePreference('privateSearch',true);
    expect(M.preferences()).toMatchObject({compact:true,privateSearch:true,autoplay:true});
  });
});

describe('isolation of the current queue',()=>{
  it('mixes only upcoming tracks and preserves the current item when clearing',()=>{
    const state=M.playerState();
    const tracks=['first','playing','third','last'].map(id=>({id,title:id,artist:'Test',artistId:'artist',duration:60}));
    state.queue=tracks; state.index=1;
    M.mixUpcoming();
    expect(M.playerState().queue.slice(0,2)).toEqual(tracks.slice(0,2));
    expect(new Set(M.playerState().queue)).toEqual(new Set(tracks));
    M.clearUpcoming();
    expect(M.playerState().queue).toEqual(tracks.slice(0,2));
    expect(M.current()?.id).toBe('playing');
    M.stopAll();
  });
});
