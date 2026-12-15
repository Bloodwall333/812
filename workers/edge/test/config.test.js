import {it,expect} from 'vitest';
import config from '../../../config/edge.json';
import toml from '../wrangler.toml?raw';
it('usa a conta e o KV do aplicativo',()=>{
 expect(toml).toContain('account_id = "'+config.accountId+'"');
 expect(toml).toContain('\nid = "'+config.kvId+'"');
});
