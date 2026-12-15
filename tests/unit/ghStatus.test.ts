import {describe,it,expect} from 'vitest';
import {ghStatus} from '../../src/lib/ghStatus';
describe('Estados do GitHub',()=>{
 it('traduz estados e conclusões',()=>{
  for(const [s,t] of Object.entries({queued:'Na fila',in_progress:'Em andamento',waiting:'Aguardando',pending:'Aguardando',requested:'Aguardando',success:'Passou',failure:'Falhou',cancelled:'Cancelada',skipped:'Ignorada',timed_out:'Tempo esgotado',action_required:'Precisa de ação',neutral:'Concluída',startup_failure:'Falha ao iniciar'}))expect(ghStatus(s).label).toBe(t);
  expect(ghStatus('completed','success').label).toBe('Passou');
  expect(ghStatus('other').label).toBe('Desconhecido');
 });
});
