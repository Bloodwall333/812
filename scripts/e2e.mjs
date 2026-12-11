// End-to-end smoke test of the built web app (dist/) in Chromium. Fails the CI build on any
// page error or broken core flow. Usage: npx vite build && node scripts/e2e.mjs
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4179/';
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) failed++; };

async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, ...opts });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::|CORS|fetch/i.test(m.text())) errors.push(m.text()); });
  // no outside network in tests: every search provider fails fast instead of hanging
  await p.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  return p;
}

try {
  // 1. Tabs, water + undo, settings
  let p = await page();
  await p.goto(url);
  await p.waitForTimeout(1300);
  await p.getByRole('button', { name: /^Bebi 250 ml/ }).click();
  await p.waitForTimeout(250);
  check('água registra', (await p.locator('.hero-pct').innerText()) === '8%');
  await p.getByRole('button', { name: 'Desfazer' }).first().click();
  await p.waitForTimeout(250);
  check('desfazer funciona', (await p.locator('.hero-pct').innerText()) === '0%');
  for (const t of ['Treino', 'Looksmax', 'Notas', 'Hoje']) {
    await p.getByRole('tab', { name: t, exact: true }).click();
    await p.waitForTimeout(350);
  }
  check('troca de abas sem erro', errors.length === 0, errors.join(' | '));

  // 2. Search survives switching sections
  await p.getByRole('tab', { name: 'Looksmax', exact: true }).click();
  await p.waitForTimeout(300);
  await p.getByLabel('Pesquisar').fill('minoxidil');
  await p.getByLabel('Pesquisar').press('Enter');
  await p.waitForTimeout(400);
  await p.getByRole('tab', { name: 'Protocolos' }).click();
  await p.getByRole('tab', { name: 'Pesquisa', exact: true }).click();
  check('busca sobrevive à troca de seção', (await p.getByLabel('Pesquisar').inputValue()) === 'minoxidil');

  // 3. Notes: create, type, persists after reload
  await p.getByRole('tab', { name: 'Notas', exact: true }).click();
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Ação rápida' }).click();
  await p.waitForTimeout(600);
  await p.getByPlaceholder('Título').fill('Teste e2e');
  await p.getByRole('button', { name: 'OK' }).click();
  await p.waitForTimeout(500);
  await p.reload();
  await p.waitForTimeout(1300);
  await p.getByRole('tab', { name: 'Notas', exact: true }).click();
  await p.waitForTimeout(400);
  check('nota salva e sobrevive ao reload', await p.getByText('Teste e2e').first().isVisible());

  // 4. Settings: version and reminders section
  await p.getByRole('tab', { name: 'Hoje', exact: true }).click();
  await p.getByRole('button', { name: 'Ajustes' }).click();
  await p.waitForTimeout(600);
  check('ajustes mostra lembretes', await p.getByRole('switch', { name: 'Lembrete de água' }).isVisible());
  check('ajustes mostra versão', await p.getByText(/812 · v\d/).first().isVisible());
  await p.context().close();

  // 5. Midnight rollover with a fake clock
  p = await page();
  await p.clock.install({ time: new Date(2026, 11, 11, 23, 59, 40) });
  await p.goto(url);
  await p.clock.runFor(2000);
  await p.getByRole('button', { name: /^Bebi 250 ml/ }).click();
  await p.clock.runFor(500);
  const before = await p.locator('.hero-pct').innerText();
  await p.clock.runFor(30000);
  await p.waitForTimeout(150);
  check('virada da meia-noite zera o dia', before === '8%' && (await p.locator('.hero-pct').innerText()) === '0%');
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
