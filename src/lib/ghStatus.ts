const labels:Record<string,string>={queued:'Na fila',in_progress:'Em andamento',waiting:'Aguardando',pending:'Aguardando',requested:'Aguardando',success:'Passou',failure:'Falhou',cancelled:'Cancelada',skipped:'Ignorada',timed_out:'Tempo esgotado',action_required:'Precisa de ação',neutral:'Concluída',startup_failure:'Falha ao iniciar'};
export function ghStatus(status?:string,conclusion?:string){
 const state=status==='completed'?conclusion:status;
 const label=state&&Object.hasOwn(labels,state)?labels[state]:'Desconhecido';
 const tone=state==='success'?'success':['failure','timed_out','startup_failure'].includes(state||'')?'error':['queued','in_progress','waiting','pending','requested','action_required'].includes(state||'')?'warning':'neutral';
 return {label,tone};
}
