import {it,expect} from 'vitest';
import {routeGroup,recordEdgeRequest,getUsageSnapshot} from '../../src/lib/usageMetrics';
it('agrega por categoria sem preservar consultas, URLs ou identificadores',()=>{
 const now=Date.parse('2026-11-20T12:00:00Z');
 expect(routeGroup('/gh/repo?full=private/example')).toBe('GitHub');
 recordEdgeRequest('/gh/repo?full=private/example',200,100,now);
 recordEdgeRequest('/yt/search?q=private',429,50,now);
 const s=getUsageSnapshot(now);
 expect(s.total).toBe(2);expect(s.success).toBe(1);expect(s.failed).toBe(1);expect(s.latencySum).toBe(150);
 expect(s.routes.GitHub.total).toBe(1);
 expect(JSON.stringify(s)).not.toContain('private');
 expect(getUsageSnapshot(now+86400000).total).toBe(0);
});
