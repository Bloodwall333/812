import {hashes,result} from './extra';
import type {Tool} from './registry';
export type Output={data:Blob;name:string};
export const fileTools:Tool[]=[
 ['exif','Metadados da foto','Câmera, lente, data, software e localização local'],
 ['clean','Remover metadados','Gera outra imagem sem EXIF'],
 ['convert','Converter foto','WebP, JPEG ou PNG'],
 ['qr-read','Ler QR','Leitura local de uma imagem'],
 ['qr','Gerar QR','Texto ou endereço'],
 ['hash-file','Hashes de arquivo','Comparação opcional com um resumo conhecido'],
 ['pdf-join','Juntar PDFs','Selecione os PDFs na ordem desejada'],
 ['pdf-split','Extrair páginas','Primeira e última página, incluídas']
].map(([id,titulo,descricao])=>({id,titulo,descricao,offline:true,viaEdge:false,icone:'File',categoria:'utilidade',entrada:['qr-read','clean','exif','convert'].includes(id)?'imagem':'arquivo',sensitive:true,exemplo:id==='qr'?'https://example.com':id==='pdf-split'?'1 2':id==='convert'?'webp':'',async run(){throw Error('Use o seletor de arquivos.')}}));
export async function processFiles(id:string,input:string,files:File[],output:(o:Output)=>void){
 if(id==='qr'){
  if(!input||input.length>1200)throw Error('Use de 1 a 1.200 caracteres.');
  const url=await (await import('qrcode')).toDataURL(input,{width:480});
  output({name:'codigo.png',data:await (await fetch(url)).blob()});return result({Resultado:'QR gerado'})
 }
 if(!files.length||files.reduce((n,f)=>n+f.size,0)>32*1024*1024)throw Error('Selecione até 32 MiB de arquivos.');
 const file=files[0];
 if(id==='hash-file'){const values=await hashes(await file.arrayBuffer());return result({...values,...input?{Comparação:Object.values(values).includes(input.trim().toLowerCase())?'Igual':'Diferente'}:{}})}
 if(id==='exif'){
  const data=await (await import('exifr')).parse(file);
  if(!data)throw Error('Foto sem EXIF.');
  return result(Object.fromEntries(['Make','Model','LensModel','DateTimeOriginal','Software','ExifImageWidth','ExifImageHeight','latitude','longitude'].filter(k=>data[k]!=null).map(k=>[k,String(data[k])])))
 }
 if(id.startsWith('pdf-')){
  const {PDFDocument}=await import('pdf-lib'),pdf=await PDFDocument.create();
  for(const f of files){
   const source=await PDFDocument.load(await f.arrayBuffer());
   const [a,b]=input.trim().split(/\s+/).map(Number);
   if(id==='pdf-split'&&(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>b||b>source.getPageCount()))throw Error('Intervalo inválido.');
   const pages=source.getPageIndices();
   for(const page of await pdf.copyPages(source,id==='pdf-split'?pages.slice(a-1,b):pages))pdf.addPage(page);
  }
  output({name:'documento.pdf',data:new Blob([new Uint8Array(await pdf.save())],{type:'application/pdf'})});return result({Páginas:pdf.getPageCount()})
 }
 const bitmap=await createImageBitmap(file);
 if(bitmap.width*bitmap.height>24000000){bitmap.close();throw Error('Imagem maior que 24 MP.')}
 const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
 const ctx=c.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();
 if(id==='qr-read'){
  const code=(await import('jsqr')).default(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height);
  if(!code)throw Error('QR não encontrado.');
  return result({Texto:code.data})
 }
 const ext=id==='clean'?'png':input.toLowerCase();
 if(!['webp','jpeg','png'].includes(ext))throw Error('Informe webp, jpeg ou png.');
 const data=await new Promise<Blob>((ok,err)=>c.toBlob(v=>v?ok(v):err(Error('Conversão falhou')),'image/'+ext,.8));
 output({name:'imagem.'+ext,data});return result({Bytes:data.size,Formato:data.type})
}
