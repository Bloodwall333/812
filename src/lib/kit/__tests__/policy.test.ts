import {expect,it} from 'vitest';
import {registry} from '../registry';
import {totp} from '../extra';
import {detect} from '../detect';
it('mantém um catálogo enxuto, sem consultas invasivas',()=>{
 expect(registry.length).toBeGreaterThanOrEqual(35);expect(registry.length).toBeLessThanOrEqual(45);
 expect(new Set(registry.map(t=>t.id)).size).toBe(registry.length);
 for(const t of registry)expect([t.id,t.titulo,t.descricao].join(' ').normalize('NFD').replace(/\p{M}/gu,'')).not.toMatch(/cpf|holehe|phoneinfoga|breach|vazad|leak|dossie|rastre|localizar pessoa/i)
});
it('reconhece entrada sem enviar conteúdo',()=>{for(const [s,t] of Object.entries({'café.br':'dominio','127.0.0.1':'ipv4','256.1.1.1':'texto','2001:db8::1':'ipv6','exemplo.com/arquivo':'url','@exemplo':'usuario','a@b.br':'email','T2zDoQ==':'base64'}))expect(detect(s)).toBe(t)});
it('RFC 6238',async()=>expect(await totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',59000,8)).toBe('94287082'));
