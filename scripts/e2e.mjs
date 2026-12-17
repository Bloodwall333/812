// Deterministic end-to-end smoke tests for the music-only application.
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';

await mkdir('out', { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch({
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures.push(name);
};

try {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    locale: 'pt-BR',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/Failed to load resource|net::|CORS|fetch/i.test(message.text())) {
      runtimeErrors.push(message.text());
    }
  });

  // The test validates local app behavior; external catalogue availability is tested separately.
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.goto('http://localhost:4179/', { waitUntil: 'domcontentloaded' });
  const launchCard = page.locator('.ln-card[role="button"][aria-label="Abrir Música"]');
  await launchCard.waitFor({ state: 'visible', timeout: 10000 });
  check('launcher apresenta somente o cartão Música',
    await launchCard.count() === 1 && await page.locator('.ln-card').count() === 1);

  await launchCard.click();
  const pane = page.locator('#pane-music');
  const heading = pane.locator('.vd-head h1');
  await heading.waitFor({ state: 'visible', timeout: 10000 });
  check('cartão abre a área Música', (await heading.textContent())?.trim() === 'Música');

  const search = pane.locator('input[aria-label="Pesquisar músicas"]');
  await search.waitFor({ state: 'visible', timeout: 5000 });
  check('pesquisa musical disponível', await search.isVisible());

  const libraryTab = page.getByRole('button', { name: 'Biblioteca', exact: true });
  await libraryTab.waitFor({ state: 'visible', timeout: 5000 });
  await libraryTab.click();
  const importButton = pane.getByRole('button', { name: /Importar do celular/ });
  const newPlaylistButton = pane.getByRole('button', { name: /Nova playlist/ });
  await importButton.waitFor({ state: 'visible', timeout: 5000 });
  await newPlaylistButton.waitFor({ state: 'visible', timeout: 5000 });
  check('biblioteca local disponível', await importButton.isVisible() && await newPlaylistButton.isVisible());

  await newPlaylistButton.click();
  const playlistName = pane.locator('input[aria-label="Nome da playlist"]');
  await playlistName.waitFor({ state: 'visible', timeout: 3000 });
  await playlistName.fill('Smoke test');
  await pane.getByRole('button', { name: 'Criar', exact: true }).click();
  await pane.getByText('Smoke test', { exact: true }).waitFor({ state: 'visible', timeout: 3000 });
  check('criação de playlist local funciona', true);

  await page.screenshot({ path: 'out/music-only.png', fullPage: false });
  check('nenhum erro JavaScript no fluxo musical', runtimeErrors.length === 0, runtimeErrors.join(' | '));
  await context.close();
} catch (error) {
  console.error(error);
  failures.push('execução do fluxo E2E: ' + (error instanceof Error ? error.message : String(error)));
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
if (failures.length) {
  console.error(`${failures.length} verificação(ões) falharam: ${failures.join('; ')}`);
  process.exitCode = 1;
} else {
  console.log('Todas as verificações musicais passaram.');
}
