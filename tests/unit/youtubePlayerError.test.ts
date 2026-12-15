import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Exercise the actual shipped HTML callbacks against a deterministic IFrame
// event fixture. This is not a substitute for the live Android playback gate.
describe('Estado de erro do player oficial',()=>{
 it.each([101,150,153])('preserva o erro %i mesmo após eventos tardios',code=>{
  const html=readFileSync('android/app/src/main/assets/youtube/player.html','utf8');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  expect(script).toBeTruthy();
  const elements=new Map<string,any>();
  const make=()=>({textContent:'',innerHTML:'',hidden:true,disabled:false,value:'',style:{},setAttribute(){},replaceChildren(){},append(){},getBoundingClientRect(){return {width:400,height:225,top:0,left:0,right:400,bottom:225}}});
  const get=(id:string)=>{if(!elements.has(id))elements.set(id,make());return elements.get(id)};
  let events:any;
  let plays=0,pauses=0;
  const window:any={addEventListener(){}};
  const YT={PlayerState:{PLAYING:1,PAUSED:2,BUFFERING:3,ENDED:0},Player:class {
   constructor(_id:string,options:any){events=options.events}
   playVideo(){plays++}pauseVideo(){pauses++}getPlaybackRate(){return 1}getAvailablePlaybackRates(){return [1]}getDuration(){return 20}getCurrentTime(){return 0}
  }};
  runInNewContext(script!.replaceAll('__VIDEO_ID__','M7lc1UVf-VE').replaceAll('__FAVORITE__','false').replaceAll('__PIP_AVAILABLE__','false'),{
   window,YT,document:{getElementById:get,querySelector:()=>get('title'),querySelectorAll:()=>[],createElement:make,addEventListener(){},hidden:false},
   localStorage:{getItem:()=>null},setInterval(){},setTimeout(){},fetch:async()=>{throw Error('fixture offline')},AbortSignal,URL,innerHeight:800,innerWidth:400
  });
  window.onYouTubeIframeAPIReady();
  events.onReady();
  expect(get('state').textContent).toBe('Pronto para reproduzir');
  get('toggle').onclick();
  expect(plays).toBe(1);
  expect(get('state').textContent).toBe('Solicitando reprodução…');
  events.onStateChange({data:1});
  expect(get('state').textContent).toBe('Reproduzindo');
  expect(window.playerSnapshot().playing).toBe(true);
  get('toggle').onclick();
  expect(pauses).toBe(1);
  events.onError({data:code});
  const expected='Reprodução indisponível (código '+code+')';
  expect(get('state').textContent).toBe(expected);
  expect(get('toggle').disabled).toBe(true);
  expect(get('external').hidden).toBe(code===153);
  events.onStateChange({data:2});
  events.onAutoplayBlocked();
  events.onStateChange({data:1});
  expect(get('state').textContent).toBe(expected);
  expect(window.playerSnapshot().playing).toBe(false);
  get('toggle').onclick();
  expect(plays).toBe(1);
 });
});
