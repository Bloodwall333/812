import type { Research } from './intelligence';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

// PDF 1.4, standard Helvetica / WinAnsi, ASCII hex strings and byte-exact xref.
const hex=(s:string)=>Array.from(s.normalize('NFC')).map(c=>{const n=c.charCodeAt(0);return (n>=32&&n<=255?n:45).toString(16).padStart(2,'0');}).join('');
const wrap=(s:string,max=72):string[]=>{
 const words=s.replace(/\s+/g,' ').trim().split(' ');const out:string[]=[];let line='';
 for(let word of words){if(word.length>max){if(line){out.push(line);line='';}while(word.length>max){out.push(word.slice(0,max));word=word.slice(max);}}if(line&&line.length+word.length+1>max){out.push(line);line='';}line+=(line?' ':'')+word;}
 if(line)out.push(line);return out.length?out:[''];
};
export function makeReport(r:Research,notes=''):string{
 const lines=['MISANTHROPY / INTELLIGENCE','RELATÓRIO DOCUMENTAL','',...wrap('Tema: '+r.query),...wrap('Consulta UTC: '+r.retrievedAt),
 'Datas correspondem à publicação registrada, não a eventos comprovados.','Metadados e resumos não equivalem a verificação independente.','', 'FONTES CONSULTADAS',
 ...r.statuses.flatMap(s=>wrap(s.source+': '+(s.state==='ok'?s.count+' registros retornados':'indisponível '+(s.detail||'')))),'','CRONOLOGIA (mais recentes primeiro)'];
 for(const [i,e] of r.items.entries()){
  lines.push('',...wrap((i+1)+'. '+e.title),...wrap('Publicação: '+(e.date||'não informada')),...wrap(e.summary||'Resumo não disponibilizado.'));
  for(const ref of e.references)lines.push(...wrap(ref.source+': '+ref.url));
 }
 if(!r.items.length)lines.push('Nenhum registro disponível para esta consulta.');
 lines.push('','NOTAS DO PESQUISADOR',...wrap(notes||'Sem notas.'));
 const pages:string[][]=[];for(let i=0;i<lines.length;i+=46)pages.push(lines.slice(i,i+46));
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
 const kids:number[]=[];
 for(const [i,page] of pages.entries()){
  const pid=objects.length+1,sid=pid+1;kids.push(pid);
  const stream='0.08 0.08 0.08 rg 0 808 595 34 re f\nBT /F1 10 Tf 1 1 1 rg 46 820 Td <'+hex('MISANTHROPY  /  INTELLIGENCE')+'> Tj ET\n0 0 0 rg BT /F1 10 Tf 46 784 Td 15 TL\n'+page.map((line,j)=>(j?'T* ':'')+'<'+hex(line)+'> Tj').join('\n')+'\nET\n0.65 0.65 0.65 RG 46 49 m 549 49 l S\nBT /F1 9 Tf 46 35 Td <'+hex('Intelligence | '+(i+1)+' / '+pages.length)+'> Tj ET\n';
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+sid+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 objects[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(i=>i+' 0 R').join(' ')+'] >>';
 let pdf='%PDF-1.4\n';const offsets=[0];
 for(const [i,o] of objects.entries()){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';}
 const start=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return pdf;
}
export async function exportReport(r:Research,notes:string):Promise<string>{
 const pdf=makeReport(r,notes),name='Intelligence-'+Date.now()+'.pdf';
 if(Capacitor.isNativePlatform()){
  const data=btoa(pdf);
  try {await Filesystem.writeFile({path:name,data,directory:Directory.Documents});return 'Salvo em Documentos: '+name;}
  catch {const f=await Filesystem.writeFile({path:name,data,directory:Directory.Cache});await Share.share({title:'Relatório Intelligence',files:[f.uri],dialogTitle:'Salvar PDF'});return 'PDF preparado: '+name;}
 }
 const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);return name;
}
