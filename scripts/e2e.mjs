import config from '../config/edge.json' with {type:'json'};
import { forbidden } from './check-i18n.mjs';
import { LANGUAGE_KEY } from '../src/lib/languageKey.ts';
// End-to-end smoke test of the built web app (dist/) in Chromium. Fails the CI build on any
// page error or broken core flow. Usage: npx vite build && node scripts/e2e.mjs
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
await mkdir('out',{recursive:true});

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4179/';
// fake mic so the voice-note flow runs headless
const browser = await chromium.launch({
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) failed++; };

async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'pt-BR', ...opts });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::|CORS|fetch/i.test(m.text())) errors.push(m.text()); });
  // no outside network in tests: every search provider fails fast instead of hanging
  await p.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  return p;
}
// the app opens on the launcher: pick a space card
async function enter(p, space = 'Casa') {
  // cards are stacked like recents: tap the strip of the back card that shows
  await p.getByRole('button', { name: 'Abrir ' + space }).click(space === 'Casa' ? { position: { x: 24, y: 200 } } : {});
  await p.waitForTimeout(700);
}
// Fixed dock plus the internal Mais sheet for secondary destinations.
async function nav(p, name, fab) {
  if (await p.locator('.chat-reveal').isVisible()) {
    await p.locator('.chat-reveal').click();
    await p.waitForTimeout(420);
  }
  const btn = p.locator('.tabbar').getByRole('tab', { name, exact: true });
  if(await btn.count()) await btn.click();
  else {
    await p.locator('.tabbar').getByRole('tab',{name:'Mais',exact:true}).click();
    await p.locator('[data-global-more]').getByRole('button',{name,exact:true}).click();
  }
  await p.waitForTimeout(350);
  if (fab) { await p.locator('.dock-fab').click(); await p.waitForTimeout(350); }
}

try {
  const upgrade=await page({locale:'en-US'});
  await upgrade.addInitScript(()=>{localStorage.setItem('misanthropy.lang','en');localStorage.setItem('812.language.explicit.v2','en')});
  await upgrade.goto(url);await upgrade.waitForTimeout(1300);await enter(upgrade);
  check('upgrade com inglês legado abre em português',await upgrade.evaluate(()=>document.documentElement.lang==='pt-BR'&&localStorage.getItem('misanthropy.lang')==='pt'));
  await upgrade.context().close();
  // 1. Tabs, water + undo, settings
  let p = await page({locale:'en-US'});
  await p.goto(url);
  await p.waitForTimeout(1300);
  check('quatro cartões, Intelligence substitui Termux e Cinema',await p.locator('.ln-card').count()===4 && await p.getByRole('button',{name:'Abrir Intelligence'}).isVisible() &&
    await p.getByRole('button',{name:'Abrir Termux'}).count()===0 && await p.getByRole('button',{name:'Abrir Vídeos'}).count()===0 && !(await p.locator('#pane-home').isVisible()));
  await enter(p);
  check('instalação limpa em português mesmo com dispositivo en-US',await p.evaluate(()=>document.documentElement.lang==='pt-BR')&&await p.getByText('Água hoje',{exact:true}).first().isVisible());
  check('data da Home em português',await p.locator('#pane-home .renaissance-subtitle').innerText()===await p.evaluate(()=>{const d=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});return d[0].toUpperCase()+d.slice(1)}));
  await p.getByRole('button', { name: /^Bebi 250 ml/ }).click();
  await p.waitForTimeout(250);
  check('Home sem FAB sobreposto e ação de água com alvo de 48px',await p.locator('.dock-fab').count()===0&&await p.getByRole('button',{name:/^Bebi 250 ml/}).evaluate(el=>el.getBoundingClientRect().height>=48));
  const trainingSwitch=p.getByRole('switch',{name:'Treinei hoje'});
  await trainingSwitch.scrollIntoViewIfNeeded();
  check('interruptor de treino acessível',await trainingSwitch.evaluate(el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}));
  check('água registra', (await p.locator('.hero-pct').innerText()) === '8%');
  await p.getByRole('button', { name: 'Desfazer' }).first().click();
  await p.waitForTimeout(250);
  check('desfazer funciona', (await p.locator('.hero-pct').innerText()) === '0%');
  for (const t of ['Treino', 'Chat', 'Painel', 'Ferramentas', 'OSINT', 'Arquivos', 'Estúdio', 'Looksmax', 'Notas', 'Perfil', 'Hoje']) {
    await nav(p, t);
    if (t === 'Ferramentas') check('Sem console', await p.getByRole('tab', { name: 'Console' }).count() === 0);
  }
  for(const name of ['Hoje','Treino','Looksmax','Notas','Painel','Perfil','Ferramentas','OSINT','Arquivos','Estúdio','Música']){
    await nav(p,name);
    const screen=p.locator('.app-pane[aria-hidden=false] .screen').first();
    await screen.waitFor({state:'visible'});
    const clearance=await screen.evaluate(el=>{
      el.scrollTop=el.scrollHeight;
      const style=getComputedStyle(el);
      const last=[...el.children].filter(c=>c instanceof HTMLElement&&c.getBoundingClientRect().height>0&&getComputedStyle(c).position!=='fixed'&&getComputedStyle(c).position!=='absolute').at(-1);
      return {padding:parseFloat(style.paddingBottom),lastBottom:last?.getBoundingClientRect().bottom??0,viewportBottom:el.getBoundingClientRect().bottom};
    });
    check('fim da aba livre da dock: '+name,clearance.padding>=90&&clearance.lastBottom<=clearance.viewportBottom-90+2,JSON.stringify(clearance));
    await screen.evaluate(el=>el.scrollTop=0);
    await p.waitForTimeout(450);
  }
  await nav(p,'Hoje');
  check('troca de abas sem erro', errors.length === 0, errors.join(' | '));

  // Interrupted navigation should settle on the last tab, with its lens aligned.
  await p.evaluate(() => {
    const tabs = document.querySelectorAll('.perfect-host [role=tab]');
    for (const i of [1,2,3,1,0]) tabs[i].click();
  });
  await p.waitForTimeout(550);
  check('dock e página sincronizadas após toques rápidos', await p.evaluate(() => {
    const rect = el => el.getBoundingClientRect();
    const tab = document.querySelector('.perfect-host [aria-selected=true]');
    const lens = document.querySelector('.perfect-host .pf-lens');
    return tab?.getAttribute('aria-label') === 'Hoje' &&
      document.querySelector('.app-pane[aria-hidden=false]')?.id === 'pane-home' &&
      Math.abs(rect(lens).left + rect(lens).width/2 - rect(tab).left - rect(tab).width/2) < 2 &&
      Math.abs(rect(lens).top + rect(lens).height/2 - rect(tab).top - rect(tab).height/2) < 2 &&
      [...document.querySelectorAll('.perfect-host button svg')].every(icon => icon.clientWidth === 28);
  }));

  await p.screenshot({path:'out/design-home.png'});
  // 2. Search survives switching sections
  await nav(p, 'Looksmax');
  await p.waitForTimeout(300);
  await p.getByRole('textbox', { name: 'Pesquisar', exact: true }).fill('minoxidil');
  await p.getByRole('textbox', { name: 'Pesquisar', exact: true }).press('Enter');
  await p.waitForTimeout(400);
  await p.getByRole('tab', { name: 'Protocolos' }).click();
  await p.getByRole('tab', { name: 'Pesquisa', exact: true }).click();
  check('busca sobrevive à troca de seção', (await p.getByRole('textbox', { name: 'Pesquisar', exact: true }).inputValue()) === 'minoxidil');

  // 3. Notes: create, type, persists after reload
  await nav(p, 'Notas');
  await nav(p, 'Notas', 'Nova nota');
  await p.waitForTimeout(600);
  await p.getByPlaceholder('Título').fill('Teste e2e');
  await p.getByRole('button', { name: 'OK' }).click();
  await p.waitForTimeout(500);
  await p.reload();
  await p.waitForTimeout(1300);
  await enter(p);
  await nav(p, 'Notas');
  await p.waitForTimeout(400);
  check('nota salva e sobrevive ao reload', await p.getByText('Teste e2e').first().isVisible());
  await p.getByRole('textbox',{name:'Buscar nas notas'}).fill('sem correspondencia xyz');
  check('filtro de notas',await p.getByText('Nada encontrado.',{exact:true}).isVisible());
  await p.getByRole('button',{name:'Limpar busca'}).click();
  check('limpar filtro recupera nota',await p.getByText('Teste e2e').first().isVisible());
  await p.context().setOffline(true);
  await p.locator('.ds-offline').waitFor();
  check('aviso offline',await p.locator('.ds-offline').isVisible());
  await p.context().setOffline(false);

  // 4. Settings: version and reminders section
  await nav(p, 'Hoje');
  await p.getByRole('button', { name: 'Ajustes' }).click();
  await p.waitForTimeout(600);
  check('ajustes mostra lembretes', await p.getByRole('switch', { name: 'Lembrete de água' }).isVisible());
  const fileReady=p.waitForEvent('download',{timeout:10000});
  await p.getByText('Baixar diagnóstico',{exact:true}).click();
  const download=await fileReady;
  const {readFile}=await import('node:fs/promises');
  const log=JSON.parse(await readFile(await download.path(),'utf8'));
  check('diagnóstico local com eventos sem conteúdo',log.events.events.length>0 &&
    log.events.events.every(e=>Object.keys(e).every(k=>['area','code','ms','at'].includes(k))) &&
    !JSON.stringify(log).includes('Teste e2e'));
  check('ajustes mostra versão', await p.getByText(/Misanthropy · v\d/).first().isVisible());
  await p.locator('.ds-lab summary').click();
  const labDock=p.locator('.ds-preview-dock .pf-dock');
  await labDock.waitFor({state:'visible'});
  const labBounds=await labDock.boundingBox();
  check('prévia de vidro tem dimensões úteis',!!labBounds&&labBounds.width>=144&&labBounds.height>=48);
  await labDock.getByRole('tab',{name:'Prévia notas'}).click();
  await p.waitForTimeout(350);
  check('prévia responde à seleção',await labDock.getByRole('tab',{name:'Prévia notas'}).getAttribute('aria-selected')==='true');
  await p.locator('.ds-lab').screenshot({path:'out/design-glass-lab.png'});
  await p.locator('#ds-level').selectOption('solid');
  check('vidro sem blur aplicado',await p.evaluate(()=>document.documentElement.dataset.glassLevel==='solid'));
  await p.getByPlaceholder('Para a saudação').fill('Comentários');
  check('beta selecionado por padrão',await p.getByRole('radio',{name:'Beta',exact:true}).getAttribute('aria-checked')==='true');
  await p.getByRole('radio',{name:'Estável',exact:true}).click();
  check('canal estável salvo',await p.evaluate(()=>localStorage.getItem('812.update.channel')==='stable'));
  await p.getByRole('radio',{name:'Beta',exact:true}).click();
  check('canal beta salvo',await p.evaluate(()=>localStorage.getItem('812.update.channel')==='beta'));
  await p.getByRole('radio',{name:'English',exact:true}).click();
  await p.waitForLoadState('domcontentloaded');
  await p.waitForTimeout(1300);
  check('preferência de idioma após reload',await p.evaluate(()=>document.documentElement.lang==='en'&&localStorage.getItem('misanthropy.lang')==='en'));
  await p.locator('#pane-home h1 [translate=no]').waitFor({state:'attached'});
  check('nome digitado permanece em português',await p.locator('#pane-home h1 [translate=no]').textContent()==='Comentários');
  check('canal beta persistiu após reload',await p.evaluate(()=>localStorage.getItem('812.update.channel')==='beta'));
  check('persistência do laboratório após reload',await p.evaluate(()=>document.documentElement.dataset.glassLevel==='solid'));
  await p.getByRole('button',{name:'Abrir Casa'}).or(p.getByRole('button',{name:'Open Home'})).or(p.getByRole('button',{name:'Open Casa'})).first().click({position:{x:24,y:200}});
  await p.getByRole('button',{name:'Settings',exact:true}).or(p.getByRole('button',{name:'Ajustes',exact:true})).first().click();
  await p.getByRole('radio',{name:'Português',exact:true}).click();
  await p.waitForFunction(key=>document.documentElement.lang==='pt-BR'&&localStorage.getItem(key)==='pt',LANGUAGE_KEY);
  check('retorno ao português',await p.evaluate(()=>document.documentElement.lang==='pt-BR'));
  await p.context().close();

  // 5. Chat: text, photo and voice note are stored and survive a reload
  p = await page({ permissions: ['microphone'] });
  await p.goto(url);
  await p.waitForTimeout(1300);
  await enter(p);
  await nav(p, 'Chat');
  await p.waitForTimeout(500);
  await p.locator('.chat-reveal').click();
  check('dock aberta no chat', await p.getByRole('tab',{name:'Chat',exact:true}).isVisible());
  await p.locator('.chat-reveal').waitFor({timeout:6500});
  check('dock recolhida após inatividade', !(await p.getByRole('tab',{name:'Chat',exact:true}).count()));
  await p.locator('.head-capsule').click(); await p.getByRole('menuitemradio', { name: /Só eu/ }).click(); await p.waitForTimeout(400);
  await p.waitForTimeout(400);
  await p.getByLabel('Mensagem').fill('primeira mensagem https://example.com');
  await p.getByRole('button', { name: 'Enviar', exact: true }).click();
  await p.waitForTimeout(300);
  check('chat envia texto', await p.locator('.bubble.text').first().isVisible());
  // a real PNG, made in the page
  const png = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    const g = c.getContext('2d'); g.fillStyle = '#2f7bff'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fff'; g.fillRect(100, 100, 200, 120);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  });
  await p.locator('input[type=file][multiple]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await p.waitForTimeout(1200);
  check('chat salva foto', (await p.locator('.bubble.media img').count()) === 1 && (await p.locator('.msg-retry').count()) === 0);
  await p.getByRole('button', { name: 'Gravar áudio' }).click();
  await p.waitForTimeout(1600);
  await p.getByRole('button', { name: 'Enviar áudio' }).click();
  await p.waitForTimeout(1200);
  check('chat grava áudio', (await p.locator('.audio-bubble').count()) === 1, errors.join(' | '));
  await p.reload();
  await p.waitForTimeout(1300);
  await enter(p);
  await nav(p, 'Chat');
  await p.waitForTimeout(900);
  const kept = [await p.locator('.bubble.text').count(), await p.locator('.bubble.media img').count(), await p.locator('.audio-bubble').count()];
  check('chat sobrevive ao reload (texto, foto, áudio)', kept.join() === '1,1,1', kept.join());
  // open the photo, delete it
  await p.locator('.bubble.media').first().click();
  await p.waitForTimeout(500);
  check('visualizador abre a foto', await p.locator('.viewer img').isVisible());
  await p.getByRole('button', { name: 'Apagar' }).last().click();
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Apagar', exact: true }).last().click();
  await p.waitForTimeout(600);
  check('apagar foto remove do chat', (await p.locator('.bubble.media').count()) === 0);
  await p.context().close();

  // 6. Dock folds into a circle on scroll and unfolds on tap
  p = await page();
  await p.goto(url);
  await p.waitForTimeout(1300);
  await enter(p);
  await p.locator('.screen').first().evaluate(async (e) => { for (let y = 0; y <= 400; y += 40) { e.scrollTop = y; await new Promise((r) => setTimeout(r, 16)); } });
  await p.waitForTimeout(600);
  check('dock some ao rolar para baixo', Number(await p.locator('.perfect-host').evaluate((e) => getComputedStyle(e).opacity)) < 0.6);
  await p.locator('.screen').first().evaluate(async (e) => { for (let i = 0, y0 = e.scrollTop; i < 6; i++) { e.scrollTop = y0 - (i + 1) * 20; await new Promise((r) => setTimeout(r, 16)); } });
  await p.waitForTimeout(700);
  check('dock volta ao rolar para cima', Number(await p.locator('.perfect-host').evaluate((e) => getComputedStyle(e).opacity)) > 0.9);
  await p.context().close();

  // 7. Midnight rollover with a fake clock
  p = await page();
  await p.clock.install({ time: new Date(2026, 11, 11, 23, 59, 40) });
  await p.goto(url);
  await p.clock.runFor(2000);
  await p.getByRole('button', { name: 'Abrir Casa' }).click({ position: { x: 24, y: 200 } });
  await p.clock.runFor(1000);
  await p.getByRole('button', { name: /^Bebi 250 ml/ }).click();
  await p.clock.runFor(500);
  const before = await p.locator('.hero-pct').innerText();
  await p.clock.runFor(30000);
  await p.waitForTimeout(150);
  check('virada da meia-noite zera o dia', before === '8%' && (await p.locator('.hero-pct').innerText()) === '0%');
  await p.context().close();

  p = await page();
  await p.route('https://www.ebi.ac.uk/**', r => r.fulfill({json:{resultList:{result:[{title:'Estudo local',abstractText:'Resumo de teste'}]}}}));
  await p.goto(url);
  await p.waitForTimeout(1400);
  await enter(p);
  await nav(p, 'Música');
  const query = p.getByLabel("Pesquisar músicas");
  await query.fill("gorila roxo Matue");
  await p.getByText("Gorilla Roxo",{exact:true}).first().click();
  check("Gorilla Roxo abre dentro do app", (await p.locator(".mu-embed iframe").getAttribute("src"))?.includes("open.spotify.com/embed/track/0bV0LtjtZH76gD0ujPYS3n"));
  await query.fill("");
  await p.getByText('Biblioteca', {exact:true}).first().click();
  const wav = Buffer.alloc(44 + 160000);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(wav.length-44,40);
  await p.locator('.mu input[type=file]').setInputFiles({name:'Teste - Aurora.wav',mimeType:'audio/wav',buffer:wav});
  await p.locator('.mu-row').first().click();
  await p.locator('.mu-mini').waitFor();
  check('importação local e miniplayer', (await p.locator('.mu-mini').innerText()).includes('Aurora'));
  await nav(p,'OSINT');
  const osOffline=p.locator('#pane-osint .ds-state').filter({hasText:'As consultas de rede exigem conexão.'});
  await p.context().setOffline(true);await osOffline.waitFor({state:'visible'});
  check('OSINT mostra estado offline reativo',await osOffline.isVisible());
  await p.context().setOffline(false);await osOffline.waitFor({state:'hidden'});
  check('OSINT remove estado offline ao reconectar',await osOffline.count()===0);
  await p.locator('.acad summary').first().click();
  await p.locator('.acad button').first().click();
  await p.getByText('Estudo local',{exact:true}).click();
  check('resumo acadêmico dentro do app',await p.getByText('Resumo de teste').isVisible());
  await p.context().close();

  p=await page();
  await p.route(config.url+'/flags',r=>r.fulfill({json:{flags:{cinema:false,dev:false,kit_v2:true,calistenia:true,busca_universal:true}}}));
  await p.goto(url);
  await p.waitForTimeout(1300);
  await enter(p);
  await nav(p,'Painel');
  const socialTabs=p.locator('.tabbar .pf-row[role=tablist] > button[role=tab]');
  check('dock global com posições fixas na seção social',await socialTabs.count()===7 && JSON.stringify(await socialTabs.evaluateAll(els=>els.map(el=>el.getAttribute('aria-label'))))===JSON.stringify(['Hoje','Treino','Looksmax','Notas','Música','Chat','Mais']));
  check('painel social só tem chat e perfil',await p.locator('.dash-tile').count()===2);
  check('sem rotas retiradas',await p.getByRole('tab',{name:'Clipes',exact:true}).count()===0&&await p.getByRole('tab',{name:'Conexões UX',exact:true}).count()===0);
  await p.evaluate(()=>window.dispatchEvent(new CustomEvent('app:go',{detail:'ux'})));
  await p.locator('#pane-home[aria-hidden=false]').waitFor();
  check('rota antiga redireciona a Hoje',await p.locator('#pane-home[aria-hidden=false]').isVisible());
  await p.context().close();

  p=await page();
  await p.route('https://api.crossref.org/**',r=>r.fulfill({json:{message:{items:[{title:['Energia solar: estudo'],DOI:'10.1234/test',published:{'date-parts':[[2020,3,1]]},publisher:'Instituição de teste'}]}}}));
  await p.route('https://api.datacite.org/**',r=>r.fulfill({json:{data:[]}}));
  await p.route('https://www.ebi.ac.uk/**',r=>r.fulfill({json:{resultList:{result:[]}}}));
  await p.route('https://openlibrary.org/**',r=>r.fulfill({json:{docs:[]}}));
  await p.goto(url);
  await p.waitForTimeout(1400);
  await p.getByRole('button',{name:'Mostrar Intelligence'}).click();
  await p.waitForTimeout(800);
  await p.getByRole('button',{name:'Abrir Intelligence'}).click();
  await p.getByLabel('Tema documental').fill('energia solar');
  await p.getByRole('button',{name:'Consultar fontes'}).click();
  await p.getByText('Energia solar: estudo',{exact:true}).waitFor();
  check('resultado interno com data e fonte',await p.getByText('2020-03-01',{exact:true}).isVisible());
  const pdfReady=p.waitForEvent('download');
  await p.getByRole('button',{name:'Exportar PDF'}).click();
  const pdf=await pdfReady;
  check('relatório PDF disponível',pdf.suggestedFilename().endsWith('.pdf'));
  await p.getByRole('button',{name:'Catálogo',exact:true}).click();
  check('catálogo local',await p.getByText('Taskboard',{exact:true}).isVisible());
  await p.getByRole('button',{name:'Projetos',exact:true}).click();
  check('histórico da pesquisa',await p.getByText('energia solar',{exact:true}).isVisible());
  await p.getByRole('button',{name:'Abrir projeto'}).click();
  check('reabre documento de projeto',await p.getByText('Energia solar: estudo',{exact:true}).isVisible());
  await p.context().close();

  p=await page({hasTouch:true});
  await p.route(config.url+'/health',r=>r.fulfill({json:{ok:true,service:'812-edge',tmdb:true,yt:true}}));
  await p.route(config.url+'/tmdb/trending',r=>r.fulfill({json:{results:[{id:1,title:'Filme de teste'}]}}));
  await p.route(config.url+'/flags',r=>r.fulfill({json:{flags:{cinema:true,kit_v2:true,calistenia:true,dev:true,busca_universal:true}}}));
  await p.goto(url);
  await p.locator('.shortcut052').getByText('Cinema').waitFor();
  for(const width of [320,360,393]){
    await p.setViewportSize({width,height:width===320?568:852});
    await p.waitForTimeout(350);
    check('Dica sem sobreposição '+width,await p.evaluate(()=>{
      const hint=document.querySelector('.ln-hint'),nav=document.querySelector('.shortcut052');
      return hint.getBoundingClientRect().bottom<=nav.getBoundingClientRect().top&&hint.scrollWidth<=hint.clientWidth;
    }));
    check('Meta em litros '+width,/de [\d,.]+ L/.test(await p.locator('.ln-big').innerText()));
  }
  await enter(p);
  await nav(p,'Painel');
  const enabledSocial=p.locator('.tabbar .pf-row[role=tablist] > button[role=tab]');
  check('dock global não muda ao habilitar Cinema',await enabledSocial.count()===7 && JSON.stringify(await enabledSocial.evaluateAll(els=>els.map(el=>el.getAttribute('aria-label'))))===JSON.stringify(['Hoje','Treino','Looksmax','Notas','Música','Chat','Mais']));
  await p.locator('.tabbar').getByRole('tab',{name:'Mais',exact:true}).click();
  check('Cinema e Dev disponíveis na navegação secundária',await p.locator('[data-global-more]').getByRole('button',{name:'Cinema',exact:true}).isVisible()&&await p.locator('[data-global-more]').getByRole('button',{name:'Dev',exact:true}).isVisible());
  await p.locator('[data-global-more]').getByRole('button',{name:'Cinema',exact:true}).click();
  check('uma única dock no aplicativo',await p.locator('.tabbar .pf-dock').count()===1);
  check('Cinema abre internamente pelo Mais',await p.locator('#pane-cinema[aria-hidden=false]').isVisible());
  await nav(p,'Hoje');
  const target=p.locator('.tabbar .pf-row > button').first(),box=await target.boundingBox();
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.waitForTimeout(650);await p.mouse.up();
  const field=p.getByLabel('Buscar no aparelho');
  await field.waitFor({timeout:4000});
  await field.fill('Gerador de senha');
  await p.locator('.universal section button').first().waitFor();
  check('segurar dock abre a busca e localiza o Kit',await p.locator('.universal mark').first().isVisible());
  await p.getByRole('button',{name:'Fechar',exact:true}).last().click();
  await field.waitFor({state:'hidden'});
  const touch=await p.context().newCDPSession(p);
  for(const [type,y] of [['touchStart',12],['touchMove',48],['touchMove',110],['touchEnd',0]])await touch.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:155,y}]:[]});
  await field.waitFor({timeout:4000});check('gota de vidro na borda superior',await field.isVisible());
  await field.fill('Diagnostico');
  await p.locator('.universal section button').first().waitFor();
  check('sem lupa no topo da busca',await p.locator('.universal svg').count()===0);
  await p.context().close();
  p=await page();
  const mock=(path,json)=>p.route(config.url+'/'+path,r=>r.fulfill({json}));
  await mock('flags',{flags:{cinema:true,dev:true}});
  await mock('health',{ok:true,service:'812-edge',tmdb:true,yt:true});
  await mock('tmdb/**',{results:[{id:12,title:'Filme de teste',media_type:'movie'}]});
  await p.goto(url);
  await p.locator('.shortcut052').getByText('Cinema').waitFor();
  await p.waitForTimeout(1300);
  check('Início em português',!forbidden.test(await p.locator('.launcher').innerText()));
  await enter(p);
  for(const id of ['home','treino','pesquisa','notas','music','dash','cinema','perfil','kit','osint','files','dev','studio','chat']){
    await p.evaluate(detail=>window.dispatchEvent(new CustomEvent('app:go',{detail})),id);
    const pane=p.locator('#pane-'+id+'[aria-hidden=false]');
    await pane.waitFor({timeout:5000});
    await p.waitForTimeout(600);
    const words=await pane.evaluate(root=>{
      const labels=Array.from(root.querySelectorAll('[placeholder],[aria-label],[title],[alt]')).filter(el=>el.getClientRects().length)
        .flatMap(el=>['placeholder','aria-label','title','alt'].map(k=>el.getAttribute(k)||''));
      return [root.innerText,...labels].join('\n');
    });
    const hit=words.match(forbidden);
    check('Português em '+id,!hit,hit?.[0]);
  }
  await p.context().close();
  for(const [width,height] of [[360,800],[393,873],[412,915]]){
    p=await page({viewport:{width,height}});
    const route=(path,json)=>p.route(config.url+path,r=>r.fulfill({json}));
    await route('/health',{ok:true,service:'812-edge',tmdb:true,yt:true,flags:{cinema:true}});
    await route('/flags',{flags:{cinema:true}});
    await route('/tmdb/**',{results:[{id:9,title:'Catálogo de teste'}]});
    await route('/yt/trending',{items:[]});
    await p.goto(url);
    await p.locator('.shortcut052').getByText('Cinema').waitFor();
    await p.waitForTimeout(1450);
    await p.screenshot({path:'out/inicio-'+width+'.png'});
    await p.locator('.shortcut052').getByText('Cinema').click();
    await p.getByText('Ver detalhes',{exact:true}).waitFor();
    for(const [i,name] of ['Filmes e séries','Minha lista','YouTube'].entries()){
      const button=p.locator('.cineSegments button').nth(i);
      await button.click();
      check(name+' inteiro '+width,await button.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().left>=0));
      await p.waitForTimeout(220);
      await p.screenshot({path:'out/cinema-'+width+'-'+i+'.png'});
    }
    const field=p.locator('.youtube-link-form').getByRole('textbox',{name:'Link do YouTube',exact:true});
    await field.fill('https://example.org/video');
    await p.locator('.youtube-link-form').getByRole('button',{name:'Abrir link',exact:true}).click();
    check('Link inválido é recusado '+width,await p.locator('.youtube-link-form [role=alert]').isVisible());
    await field.fill('https://youtu.be/M7lc1UVf-VE');
    await p.locator('.youtube-link-form').getByRole('button',{name:'Abrir link',exact:true}).click();
    const player=p.getByRole('dialog',{name:'Player do YouTube'});
    await player.waitFor({timeout:5000});
    check('Link abre o player interno correto '+width,(await player.locator('iframe').getAttribute('src'))?.includes('/embed/M7lc1UVf-VE'));
    await player.getByRole('button',{name:'Voltar',exact:true}).click();
    check('Retorno preserva o link '+width,await field.inputValue()==='https://youtu.be/M7lc1UVf-VE');
    await p.screenshot({path:'out/cinema-link-'+width+'.png'});
    await p.evaluate(()=>window.dispatchEvent(new CustomEvent('app:go',{detail:'treino'})));
    const controls=p.locator('#pane-treino .calistenia-tabs');
    await controls.waitFor({timeout:12000});
    for(const name of ['Treinar','Skills','Biblioteca']){
      await controls.getByText(name,{exact:true}).click();
      await p.waitForTimeout(350);
      if(name!=='Treinar')check('Sem botão flutuante em '+name+' '+width,!await p.locator('.dock-fab').isVisible());
      const dimensions=await controls.evaluate(el=>[el.scrollWidth,el.clientWidth,...Array.from(el.children).map(b=>b.scrollWidth-b.clientWidth)]);
      check('Abas de treino inteiras '+width,dimensions[0]<=dimensions[1]+1&&dimensions.slice(2).every(n=>n<=1),JSON.stringify(dimensions));
      await p.screenshot({path:'out/treino-'+width+'-'+name+'.png'});
    }
    await p.evaluate(()=>window.dispatchEvent(new CustomEvent('app:go',{detail:'home'})));
    await p.getByRole('button',{name:'Ajustes',exact:true}).click();
    await p.waitForTimeout(700);
    await p.locator('.serviceStatus').getByText('Status dos serviços',{exact:true}).scrollIntoViewIfNeeded();
    await p.evaluate(()=>window.addEventListener('vite:preloadError',ev=>console.log('falha preload',String(ev.payload))));
    p.on('console',msg=>{if(msg.text().includes('falha preload'))console.log(msg.text())});
    await p.screenshot({path:'out/antes-status-'+width+'.png'});
    await p.locator('.serviceStatus').getByRole('button',{name:'Verificar agora',exact:true}).click();
    await p.waitForTimeout(1500);
    console.log('Status do painel',await p.locator('.serviceStatus').allInnerTexts(),errors.slice(-2));
    await p.screenshot({path:'out/painel-'+width+'.png'});
    await p.locator('.serviceStatus').getByText('Atualizações (GitHub)',{exact:true}).waitFor();
    await p.getByText('Servidor 812-edge',{exact:true}).waitFor();
    await p.getByText('Servidor 812-edge',{exact:true}).scrollIntoViewIfNeeded();
    await p.screenshot({path:'out/diagnostico-'+width+'.png'});
    await p.context().close();
  }
  p=await page();
  await p.route(config.url+'/health',r=>r.fulfill({json:{ok:true,service:'812-edge',tmdb:true,yt:true}}));
  await p.route(config.url+'/flags',r=>r.fulfill({json:{flags:{cinema:true}}}));
  let failAll=false;
  await p.route(config.url+'/tmdb/**',r=>failAll||r.request().url().includes('now-playing')?r.fulfill({status:403,json:{error:'key_missing'}}):r.fulfill({json:{results:[{id:42,title:'Teste de catálogo'}]}}));
  await p.goto(url);
  await p.locator('.shortcut052').getByText('Cinema').waitFor();
  await p.waitForTimeout(1500);
  await p.locator('.shortcut052').getByText('Cinema').click();
  await p.getByText('Ver detalhes',{exact:true}).waitFor();
  await p.locator('.cine section [role=alert]').first().waitFor();
  check('Uma prateleira fora não esconde o catálogo',await p.locator('.cineHero').isVisible());
  failAll=true;
  await p.getByPlaceholder('Filmes e séries').fill('teste');
  await p.locator('.cine form button').click();
  await p.locator('.cine > [role=alert]').waitFor();
  check('Todas as prateleiras fora mostram a causa em português',(await p.locator('.cine > [role=alert]').innerText()).includes('chave do catálogo'));
  await p.context().close();
  check('nenhum erro de página', errors.length === 0, errors.join(' | '));
} catch (e) {
  console.error(e);
  failed++;
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
if (failed) { console.error(`\n${failed} verificação(ões) falharam`); process.exit(1); }
console.log('\nE2E ok');
