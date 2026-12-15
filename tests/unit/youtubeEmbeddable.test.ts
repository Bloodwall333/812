import {it,expect} from 'vitest';
import {canEmbedVideo,type Video} from '../../src/lib/catalogue';
it('exclui vídeos explicitamente não incorporáveis e preserva os de status desconhecido',()=>{
 const video={id:'M7lc1UVf-VE',snippet:{channelId:'',title:'Teste',channelTitle:'',description:''},contentDetails:{duration:'PT1M'}} satisfies Video;
 expect(canEmbedVideo(video)).toBe(true);
 expect(canEmbedVideo({...video,status:{embeddable:true}})).toBe(true);
 expect(canEmbedVideo({...video,status:{embeddable:false}})).toBe(false);
});
