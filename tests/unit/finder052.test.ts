import {it,expect} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {score,fold,findLocal,indexAll} from '../../src/lib/finder';
import {createRepository} from '../../src/lib/localRecords';
import {readFileSync} from 'node:fs';

const fixture=['Puxada','Flexão de braço','Exercício','Anotação','Ciência','Séries','Relógio','Segurança','Autenticação','Rotina','Código','Treinos','Descanso','Histórico','Repositórios','Configurações','Músculos','Tríceps','Bíceps','Calistenia','Criptografia','Música','Contagem','Capítulos','Vídeos','Duração','Cinema','Movimentos','Barra fixa','Conversão'];
it.each(fixture)('prioriza título e aceita acentos em %s',title=>{
 const q=fold(title),d={title,body:'',tags:''};
 expect(score(d,q)).toBeGreaterThan(score({title:'Outros',body:title,tags:title},q));
 expect(score(d,q)).toBe(1000);
 if(!q.includes(' '))expect(score(d,q.slice(0,1)+'z'+q.slice(2))).toBeGreaterThan(0);
});
it('atualiza conteúdo e remove registros apagados',async()=>{
 const r=createRepository('prompts');await r.put('p1',{title:'Gravitação',body:'Amostra'});
 await indexAll();expect((await findLocal('gravitaaco'))[0]?.id).toBe('Prompts:p1');
 await r.remove('p1');await indexAll();expect((await findLocal('gravitacao'))[0]?.id).toBeUndefined()
});
it.each(['fts4','fts5'])('consulta 10 mil registros em %s',engine=>{
 const db=new DatabaseSync(':memory:');
 try{
 const java=readFileSync('android/app/src/main/java/app/oitodoze/app812/LocalRecordsPlugin.java','utf8');
 const options=java.split('\n').find(l=>l.includes('(kind'+(engine==='fts5'?' UNINDEXED':',ref_id')+',')&&l.includes('prefix='))!;
 const cols=JSON.parse(options.slice(options.indexOf('"('),options.lastIndexOf('"')+1));
 db.exec('CREATE VIRTUAL TABLE search_idx USING '+engine+cols);
 const stmt=db.prepare('INSERT INTO search_idx(kind,ref_id,title,body,tags) VALUES(?,?,?,?,?)');
 db.exec('BEGIN');for(let i=0;i<10000;i++)stmt.run('Treinos',String(i),'Flexão '+i,'Barra e paralelas','Treino');db.exec('COMMIT');
 const sql=java.split('\n').find(l=>l.includes('SELECT ref_id,snippet(')&&l.includes(engine==='fts5'?'bm25':'matchinfo'))!.split('"')[1];
 const select=db.prepare(sql),times:number[]=[];
 for(let i=1000;i<1100;i++){
  const start=performance.now(),rows=select.all('flexao* '+i+'*');times.push(performance.now()-start);
  expect(rows[0]?.ref_id).toBe(String(i))
 }
 const p95=times.sort((a,b)=>a-b)[94];console.info(engine,'p95 ms',p95);expect(p95).toBeLessThan(50)
 }finally{db.close()}
});
