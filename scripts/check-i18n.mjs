import ts from 'typescript';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
export const forbidden=/\b(?:Home|Water|today|Training|Streak|days|Protocols|Unable|load|Search|History|Try again|Loading|Settings|Error|Save changes|Sign in|Sign out|Go back|No results found|Retry|Cancel|Delete|Next|Previous)\b/i;
const allowed=new Set(['Void','Intelligence','YouTube','GitHub','TMDB','JustWatch','Dev','Cinema','ml','L','kg','km','PDF','OSINT']);
const props=new Set(['title','label','placeholder','aria-label','alt','description','actionLabel']);
function scan(path){
 const file=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true);
 function check(node){
  const s=node.text.trim();
  if(!allowed.has(s)&&forbidden.test(s)){
   const {line}=file.getLineAndCharacterOfPosition(node.getStart());
   console.error(path+':'+(line+1)+' — '+s);
   process.exitCode=1;
  }
 }
 function visible(n){
  if(!n)return;
  if(ts.isStringLiteralLike(n)||ts.isJsxText(n))check(n);
  else if(ts.isJsxExpression(n))visible(n.expression);
  else if(ts.isParenthesizedExpression(n))visible(n.expression);
  else if(ts.isConditionalExpression(n)){visible(n.whenTrue);visible(n.whenFalse)}
  else if(ts.isTemplateExpression(n)){check(n.head);for(const part of n.templateSpans)check(part.literal)}
  else if(ts.isBinaryExpression(n)){if(n.operatorToken.kind!==ts.SyntaxKind.AmpersandAmpersandToken)visible(n.left);visible(n.right)}
 }
 function visit(n){
  if(ts.isJsxAttribute(n)&&props.has(n.name.getText(file)))visible(n.initializer);
  if(ts.isJsxText(n)||(ts.isJsxExpression(n)&&!ts.isJsxAttribute(n.parent)))visible(n);
  if(ts.isPropertyAssignment(n)&&['nome','name','status','title','label','description'].includes(n.name.getText(file)))visible(n.initializer);
  if(ts.isArrayLiteralExpression(n)&&n.elements.length>2&&['reps','s'].includes(n.elements[1].text))visible(n.elements[0]);
  ts.forEachChild(n,visit);
 }
 visit(file);
}
function walk(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory())walk(path);
  else if(/\.[jt]sx$/.test(path)||/^src\/(lib\/calistenia|data)\/.*\.ts$/.test(path))scan(path);
 }
}
walk('src');
