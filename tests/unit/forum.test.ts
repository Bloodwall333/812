import { expect, it } from 'vitest';
import { forumClips } from '../../src/lib/clips';

it('uses unique supported public media and skips unrelated links', () => {
  const media = forumClips([
    '<iframe data-src="https://www.youtube.com/embed/abcdefghijk"></iframe>',
    '<a href="https://youtu.be/abcdefghijk">',
    '<a href="https://www.instagram.com/reel/Example1/">',
    '<a href="https://www.tiktok.com/@creator/video/123456789012">',
    '<a href="https://notyoutube.com/embed/00000000000">',
    '<script src="https://example.org/tracker"></script>'
  ].join(''), 'Thread');
  expect(media.map(c => c.key)).toEqual(['yt:abcdefghijk','ig:Example1','tt:123456789012']);
});
