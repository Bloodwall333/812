import {describe,it,expect,afterEach,vi} from 'vitest';
import {pickRelease,updateChannel,setUpdateChannel,offerable,fetchLatest,REPO} from '../../src/lib/updater';
import {http} from '../../src/lib/native';
vi.mock('../../src/lib/native',()=>({isNative:false,http:vi.fn()}));
function release(n:number,extra:Record<string,unknown>={}){
 const name='Misanthropy-v1.0.'+n+'.apk',base='https://github.com/'+REPO+'/releases/download/v1.0.'+n+'/';
 return {tag_name:'v1.0.'+n,html_url:base,assets:[{name,browser_download_url:base+name,size:1024},{name:name+'.sha256',browser_download_url:base+name+'.sha256',size:100}],...extra};
}
afterEach(()=>{localStorage.clear();vi.clearAllMocks();});
describe('update channels',()=>{
 it('stable rejects beta and drafts',()=>{expect(pickRelease([release(51,{prerelease:true}),release(52,{draft:true}),release(49)],'stable')?.build).toBe(49);});
 it('beta chooses highest valid release regardless of order',()=>{expect(pickRelease([release(50),release(58,{tag_name:'v1.0.58-beta'}),release(53,{prerelease:true}),release(59,{assets:[]}),release(60,{draft:true}),release(51)],'beta')?.build).toBe(53);});
 it('empty, malformed and foreign APK urls are rejected',()=>{expect(pickRelease([], 'beta')).toBeNull();expect(pickRelease(null,'beta')).toBeNull();expect(pickRelease([release(2,{assets:[{name:'x.apk',browser_download_url:'https://example.org/x.apk',size:20}]})],'beta')).toBeNull();});
 it('defaults to beta on a fresh install and preserves explicit stable selection',()=>{localStorage.removeItem('812.update.channel');expect(updateChannel()).toBe('beta');setUpdateChannel('stable');expect(updateChannel()).toBe('stable');setUpdateChannel('beta');expect(updateChannel()).toBe('beta');});
 it('invalid preference defaults to stable',()=>{localStorage.setItem('812.update.channel','unknown');expect(updateChannel()).toBe('stable');});
 it('never offers an equal or lower build',()=>{const r=pickRelease([release(50)],'stable');expect(offerable(r,{build:50},true)).toBeNull();expect(offerable(r,{build:51},true)).toBeNull();expect(offerable(r,{build:49},true)?.build).toBe(50);});
 it('fetches the correct endpoint with mocked HTTP',async()=>{vi.mocked(http).mockResolvedValueOnce({status:200,data:release(49)} as Awaited<ReturnType<typeof http>>);expect((await fetchLatest('stable'))?.build).toBe(49);expect(vi.mocked(http).mock.calls[0][0]).toMatch(/\/latest$/);vi.mocked(http).mockResolvedValueOnce({status:200,data:[release(50,{prerelease:true})]} as Awaited<ReturnType<typeof http>>);expect((await fetchLatest('beta'))?.build).toBe(50);expect(vi.mocked(http).mock.calls[1][0]).toMatch(/releases\?per_page=15$/);});
});
