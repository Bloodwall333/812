import {defineWorkersConfig} from '@cloudflare/vitest-pool-workers/config';
export default defineWorkersConfig({test:{poolOptions:{workers:{miniflare:{compatibilityDate:'2025-12-01',kvNamespaces:['EDGE_KV']}}}}});
