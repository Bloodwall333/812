import {it,expect} from 'vitest';
import {youtubeVideoId,youtubeEmbedUrl} from '../../src/lib/youtubeLinks';
it('reconhece links de vídeo somente em hosts oficiais',()=>{
 const id='abcdefghijk';
 for(const url of ['https://www.youtube.com/watch?v='+id,'https://youtu.be/'+id,'https://m.youtube.com/shorts/'+id,'https://music.youtube.com/watch?v='+id,'https://www.youtube-nocookie.com/embed/'+id])expect(youtubeVideoId(url)).toBe(id);
 for(const url of ['https://youtube.com.evil.test/watch?v='+id,'https://youtube.com@evil.test/watch?v='+id,'https://www.youtube.com/watch?v=invalid','http://youtube.com/watch?v='+id,'https://youtu.be/'+id+'/extra'])expect(youtubeVideoId(url)).toBeNull();
 expect(youtubeEmbedUrl(id)).toContain('youtube-nocookie.com/embed/'+id);
 expect(youtubeEmbedUrl('invalid')).toBe('');
});
