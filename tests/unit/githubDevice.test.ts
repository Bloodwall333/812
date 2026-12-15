import {it,expect} from 'vitest';
import {repoPath,filePath,validToken} from '../../src/lib/githubDevice';
it('restringe caminhos e formato de credencial',()=>{
 expect(repoPath('owner/repo')).toBe('/repos/owner/repo');
 for(const x of ['../repo','owner/..','owner/a?x=1','https://example.com'])expect(()=>repoPath(x)).toThrow();
 expect(filePath('src/olá.ts')).toBe('src/ol%C3%A1.ts');
 expect(()=>filePath('../x')).toThrow();
 expect(validToken('ghp_example')).toBe(false);
});
