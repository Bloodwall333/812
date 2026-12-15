// Run after the web build with node scripts/test-square-bridge.mjs. Capacitor calls are simulated.
import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
const server=await preview({preview:{port:4195,strictPort:true}});
const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM});
try{
const p=await b.newPage({viewport:{width:360,height:740},locale:'pt-BR'});
p.setDefaultTimeout(5000);
await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
await p.addInitScript(()=>{
  localStorage.setItem('812.update.news','1.0.59');
  window.androidBridge={};window.calls=0;
  window.Capacitor={PluginHeaders:[
    {name:'SquareMusic',methods:[{name:'open',rtype:'promise'}]},
    {name:'App',methods:[{name:'getInfo',rtype:'promise'},{name:'getLaunchUrl',rtype:'promise'},{name:'addListener',rtype:'callback'}]}
  ],nativeCallback:()=>1,nativePromise:async (plugin,method)=>{
    if(plugin==='SquareMusic'&&method==='open'){
      window.calls++;
      if(window.calls===2)throw Error('test');
    }
    if(method==='getInfo')return {version:'1.0.59',build:'59'};
    return {};
  }};
});
let web=false;
p.on('request',r=>{if(/\/Music-.*js/.test(r.url()))web=true});
await p.goto('http://localhost:4195/');
await p.getByRole('button',{name:'Abrir Casa'}).click({position:{x:24,y:200}});
await p.waitForTimeout(700);
const tab=p.getByRole('tab',{name:'Música',exact:true});
for(let i=1;i<=3;i++){
 await tab.click();
 await p.waitForTimeout(400); assert.equal(await tab.getAttribute("aria-selected"),"false");
 assert.equal(await p.evaluate(()=>window.calls),i);
 assert.equal(await p.locator('.mu,.mu-mini,#pane-music').count(),0);
 assert.equal(web,false);
 if(i===2)await p.getByText('Não foi possível abrir Música. Tente novamente.').waitFor();
}
console.log('OK: one SquareMusic.open per tap; no web music bundle, pane or mini player; error + retry');
}finally{await b.close();await server.close()}
