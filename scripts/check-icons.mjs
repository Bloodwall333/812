import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const pkg=JSON.parse(readFileSync('node_modules/@phosphor-icons/react/package.json','utf8'));
const pattern=pkg.exports?.['./*']?.import;
if(typeof pattern!=='string'||!pattern.includes('*'))throw Error('Exportação Phosphor não reconhecida');
const errors=[];let imports=0;
function walk(dir){
 for(const e of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,e.name);
  if(e.isDirectory()){walk(path);continue;}
  if(!/\.[jt]sx?$/.test(path))continue;
  const s=readFileSync(path,'utf8');
  if(/(?:from\s*|import\s*\()\s*['"]lucide-react['"]/.test(s))errors.push(path+': importação Lucide residual');
  for(const m of s.matchAll(/from\s*['"]@phosphor-icons\/react\/([A-Za-z][A-Za-z0-9]*)['"]/g)){
   imports++;
   const name=m[1],target=join('node_modules/@phosphor-icons/react',pattern.replace('*',name));
   if(!existsSync(target))errors.push(path+': ícone '+name+' não existe em '+target);
  }
 }
}
walk('src');
if(errors.length){console.error(errors.join('\n'));process.exit(1);}
console.log('Phosphor '+pkg.version+': '+imports+' imports verificados; nenhuma importação Lucide.');
