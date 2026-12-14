import {expect,it} from 'vitest';
import {details,duration,picture,seconds,videoURL} from '../../src/lib/catalogue';
it('aplica preferências BR e limita destinos',()=>{
 const d=details({id:550,images:{logos:[{file_path:'/en.png',iso_639_1:'en',vote_average:9},{file_path:'/pt.png',iso_639_1:'pt',vote_average:6}]},release_dates:{results:[{iso_3166_1:'BR',release_dates:[{certification:''},{certification:'18'}]}]},'watch/providers':{results:{BR:{link:'https://www.themoviedb.org.fake/watch'}}}});
 expect(d.logo).toContain('/pt.png');expect(d.rating).toBe('18');expect(d.link).toBe('');expect(videoURL('https://x')).toBe('');expect(picture('//x.org/a.jpg')).toBeUndefined();expect(duration(seconds('PT1H3M1S'))).toBe('1:03:01');
});
