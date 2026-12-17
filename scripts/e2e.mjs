// End-to-end smoke tests for the music-only Misanthropy build.
// Keep this suite aligned with the intentionally reduced product surface.
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';

await mkdir('out', { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch({
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed++;
};

try {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    locale: 'pt-BR',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource|net::|CORS|fetch/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  // External catalogue requests are intentionally blocked; local music flows must still work.
  await page.route(/^https?:\\/\\/(?!localhost)/, (route) => route.abort());
  await page.goto('http://localhost:4179/');
  await page.waitForTimeout(1200);

  const launchCard = page.getByRole('button', { name: 'Abrir Música' });
  check('launcher apresenta somente o cartão Música', await launchCard.count() === 1 &&
    await page.locator('.ln-card').count() === 1 &&
    await page.getByRole('button', { name: 'Abrir Casa' }).count() === 0);

  await launchCard.click();
  await page.locator('#pane-music').waitFor({ state: 'visible', timeout: 8000 });
  check('cartão abre a área Música', await page.locator('#pane-music h1').getByText('Música', { exact: true }).isVisible());

  const search = page.getByRole('textbox', { name: 'Pesquisar músicas' });
  check('pesquisa musical disponível', await search.isVisible());

  await page.getByText('Biblioteca', { exact: true }).click();
  check('biblioteca abre sem depender do catálogo externo',
    await page.getByRole('button', { name: /Importar do celular/ }).isVisible() &&
    await page.getByRole('button', { name: /Nova playlist/ }).isVisible());

  await page.getByRole('button', { name: /Nova playlist/ }).click();
  await page.getByRole('textbox', { name: 'Nome da playlist' }).fill('Smoke test');
  await page.getByRole('button', { name: 'Criar' }).click();
  check('criação de playlist local funciona', await page.getByText('Smoke test', { exact: true }).isVisible());

  check('nenhum erro JavaScript durante o fluxo musical', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: 'out/music-only.png', fullPage: false });
  await context.close();
} catch (error) {
  console.error(error);
  failed++;
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
if (failed) {
  console.error(`${failed} verificação(ões) falharam`);
  process.exitCode = 1;
} else {
  console.log('Todas as verificações musicais passaram.');
}
