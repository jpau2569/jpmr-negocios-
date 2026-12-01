// Genera icono-192.png e icono-512.png a partir de icono.svg con el Chromium de Playwright.
// Uso: node aburrimiento-tv/herramientas/generar-iconos.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const dir = new URL('..', import.meta.url).pathname;
const svg = await readFile(dir + 'icono.svg', 'utf8');
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
for (const lado of [192, 512]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado }, deviceScaleFactor: 1 });
  await pagina.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${lado}px;height:${lado}px;display:block}</style>${svg}`);
  await pagina.screenshot({ path: `${dir}icono-${lado}.png`, omitBackground: true });
  await pagina.close();
}
await navegador.close();
console.log('Iconos generados.');
