// ============================================================================
//  ABURRIMIENTO TV con navegador real (Chromium + Playwright)
//  Ejecutar con: node test/aburrimiento-tv.ui.test.mjs   (necesita ffmpeg)
//  Crea una carpeta de prueba con vídeos, subtítulos, una serie, música y un
//  podcast, la carga en la app y recorre: portadas, reproductor, «seguir donde
//  lo dejé», siguiente episodio, fichas, búsqueda, música con cola y listas,
//  podcasts, servicios legales, copia y que no haya desbordes a 360 y 1366 px.
// ============================================================================
import http from 'node:http';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const PORT = 8147;
const ROOT = new URL('..', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const URL_APP = `http://localhost:${PORT}/aburrimiento-tv/app.html`;

let pasados = 0, fallados = 0;
function check(nombre, cond, detalle = '') {
  if (cond) { pasados++; console.log(`  ✅ ${nombre}`); }
  else { fallados++; console.error(`  ❌ ${nombre}${detalle ? ' — ' + detalle : ''}`); }
}

// ── Carpeta de prueba ──
const base = await mkdtemp(join(tmpdir(), 'atv-'));
const lib = join(base, 'MiTele');
const ff = args => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
await mkdir(join(lib, 'Pelis'), { recursive: true });
await mkdir(join(lib, 'Series', 'Bosque'), { recursive: true });
await mkdir(join(lib, 'Musica', 'Grupo', 'Disco'), { recursive: true });
await mkdir(join(lib, 'Podcasts', 'Charlas'), { recursive: true });
const vid = (dest, seg, color) => ff(['-f', 'lavfi', '-i', `color=c=${color}:s=160x90:d=${seg}:r=10`, '-c:v', 'libvpx', '-b:v', '50k', dest]);
vid(join(lib, 'Pelis', 'Viaje.a.Covadonga.(2020).webm'), 60, 'teal');
await writeFile(join(lib, 'Pelis', 'Viaje.a.Covadonga.(2020).srt'), '1\n00:00:00,500 --> 00:00:50,000\nHola desde Covadonga\n');
vid(join(lib, 'Series', 'Bosque', 'Bosque.S01E01.webm'), 3, 'green');
vid(join(lib, 'Series', 'Bosque', 'Bosque.S01E02.webm'), 3, 'olive');
const aud = (dest, seg, f) => ff(['-f', 'lavfi', '-i', `sine=frequency=${f}:duration=${seg}`, '-c:a', 'libopus', '-b:a', '16k', dest]);
aud(join(lib, 'Musica', 'Grupo', 'Disco', '01 - Primera.ogg'), 4, 440);
aud(join(lib, 'Musica', 'Grupo', 'Disco', '02 - Segunda.ogg'), 4, 660);
aud(join(lib, 'Musica', 'Grupo', 'Disco', '03 - Tercera.ogg'), 4, 550);
ff(['-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '660', '-c:a', 'libopus', '-b:a', '6k', join(lib, 'Podcasts', 'Charlas', 'Episodio 1.ogg')]);

const server = http.createServer(async (req, res) => {
  const ruta = decodeURIComponent(req.url.split('?')[0]);
  try {
    const data = await readFile(join(ROOT, ruta));
    res.writeHead(200, { 'content-type': MIME[extname(ruta)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('no'); }
});
await new Promise(r => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--autoplay-policy=no-user-gesture-required'] });

async function ir(page, vista) {
  await page.click(`.pestanas a[data-vista="${vista}"]`);
  await page.waitForSelector(`.pestanas a[data-vista="${vista}"][aria-current="page"]`);
}

async function sinDesborde(page, nombre) {
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`${nombre}: sin scroll horizontal`, ancho <= 0, `sobran ${ancho}px`);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|favicon/i.test(m.text())) errores.push(m.text()); });

  console.log('Arranque (360 px)');
  await page.goto(URL_APP);
  await page.waitForSelector('.hero');
  check('portada con «Tu tele»', (await page.textContent('.hero h1')).includes('Tu tele'));
  check('aviso de privacidad visible', await page.isVisible('text=Tus archivos no salen de este aparato'));
  check('resumen de servicios gratis en el inicio', await page.locator('.plataforma').count() === 3);
  await sinDesborde(page, 'inicio vacío');

  console.log('Cargar la carpeta');
  // Playwright no sube carpetas con la ventana estrecha (fallo de la herramienta,
  // no de la app): se carga con la ventana ancha y se vuelve a 360 px.
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.setInputFiles('#entradaCarpeta', lib);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForFunction(() => window.__aburrimiento.biblioteca.length === 7, null, { timeout: 15000 });
  const bib = await page.evaluate(() => window.__aburrimiento.biblioteca.map(i => ({ t: i.titulo, s: i.seccion, serie: i.serie, subs: i.subtitulos.length, artista: i.artista, album: i.album })));
  check('7 medios (película, 2 episodios, 3 canciones y 1 podcast)', bib.length === 7, JSON.stringify(bib));
  check('película con título limpio y subtítulo emparejado', bib.some(i => i.t === 'Viaje a Covadonga' && i.subs === 1));
  check('serie detectada', bib.filter(i => i.serie === 'Bosque').length === 2);
  check('canción sin número de pista y con artista/álbum', bib.some(i => i.t === 'Primera' && i.artista === 'Grupo' && i.album === 'Disco'));
  check('podcast en su sección', bib.some(i => i.s === 'podcast' && i.album === 'Charlas'));
  check('el inicio cuenta los archivos', (await page.textContent('.hero .nota')).includes('7 archivos'));

  console.log('Pelis y series');
  await ir(page, 'video');
  await page.waitForSelector('.tarjeta');
  check('tarjeta de la serie', await page.isVisible('.tarjeta[data-serie="Bosque"]'));
  check('tarjeta de la película', await page.isVisible('.tarjeta >> text=Viaje a Covadonga'));
  await page.waitForFunction(() => [...document.querySelectorAll('img[data-portada]')].some(i => i.src.startsWith('data:image/jpeg')), null, { timeout: 15000 });
  check('portada sacada de un fotograma', true);
  await sinDesborde(page, 'pelis y series');

  console.log('Reproductor y «seguir donde lo dejé»');
  await page.click('.tarjeta >> text=Viaje a Covadonga');
  await page.waitForSelector('dialog[open] [data-accion="ver"]');
  check('la ficha dice «Sin ver» y 1 subtítulo', (await page.textContent('dialog .meta')).includes('Sin ver') && (await page.textContent('dialog .meta')).includes('1 subtítulo'));
  await page.click('dialog [data-accion="ver"]');
  await page.waitForSelector('#reproductor:not([hidden])');
  await page.waitForFunction(() => document.querySelector('#video').readyState >= 1);
  check('título en el reproductor', (await page.textContent('#repTitulo')) === 'Viaje a Covadonga');
  check('subtítulos cargados y activos', await page.evaluate(() => document.querySelector('#video').textTracks.length === 1 && document.querySelector('#video').textTracks[0].mode === 'showing'));
  await page.evaluate(() => { const v = document.querySelector('#video'); v.currentTime = 20; });
  await page.waitForFunction(() => document.querySelector('#video').currentTime >= 20);
  await page.click('#repCerrar');
  check('el reproductor se cierra', await page.isHidden('#reproductor'));
  const prog = await page.evaluate(() => Object.values(window.__aburrimiento.estado.progreso)[0]);
  check('progreso guardado (~20 s de 60)', prog && prog.t >= 19 && prog.d > 59, JSON.stringify(prog));
  await ir(page, 'inicio');
  check('aparece en «Seguir viendo»', !!(await page.waitForSelector('h2:has-text("Seguir viendo")', { timeout: 3000 }).catch(() => null)));
  await page.click('.fila .tarjeta >> text=Viaje a Covadonga');
  const textoBoton = await page.textContent('dialog [data-accion="ver"]');
  check('botón «Seguir en 0:17»', /Seguir en 0:1[6-7]/.test(textoBoton), textoBoton);
  await page.click('dialog [data-accion="ver"]');
  await page.waitForFunction(() => document.querySelector('#video').currentTime > 15);
  check('reanuda donde lo dejó', true);
  check('ofrece empezar desde el principio', (await page.textContent('#repAviso')).includes('Desde el principio'));
  await page.selectOption('#repSubs', '-1');
  check('se pueden quitar los subtítulos', await page.evaluate(() => document.querySelector('#video').textTracks[0].mode === 'disabled'));
  await page.keyboard.press('Escape');
  check('Escape cierra el reproductor', await page.isHidden('#reproductor'));

  console.log('Siguiente episodio');
  await ir(page, 'video');
  await page.click('.tarjeta[data-serie="Bosque"]');
  check('la serie propone el E1', (await page.textContent('dialog [data-accion="ver"]')).includes('E1'));
  await page.click('dialog [data-accion="ver"]');
  await page.waitForSelector('#repAviso:not([hidden]) >> text=Siguiente:', { timeout: 15000 });
  check('al acabar propone el siguiente episodio', (await page.textContent('#repAviso')).includes('Bosque · T1 E2'), await page.textContent('#repAviso'));
  await page.click('#repAviso [data-accion="ver"]');
  await page.waitForFunction(() => document.querySelector('#repTitulo').textContent.includes('Bosque'));
  check('«Ver ya» salta al E2', await page.evaluate(() => window.__aburrimiento.estado.historial[0].clave.includes('s01e02')));
  await page.click('#repCerrar');

  console.log('Fichas y búsqueda');
  await page.click('.tarjeta >> text=Viaje a Covadonga');
  await page.click('dialog [data-accion="editar"]');
  await page.fill('dialog input[name="titulo"]', 'Covadonga en familia');
  await page.selectOption('dialog select[name="genero"]', 'Documental');
  await page.fill('dialog textarea[name="sinopsis"]', 'Excursión a los Lagos.');
  await page.click('dialog button[type="submit"]');
  check('la ficha guardada se ve', (await page.textContent('dialog h2')) === 'Covadonga en familia' && (await page.textContent('dialog')).includes('Excursión a los Lagos'));
  await page.click('dialog [data-accion="cerrar"]');
  await page.fill('#buscar', 'lagos');
  await page.waitForFunction(() => document.querySelectorAll('.tarjeta').length === 1);
  check('busca en la sinopsis', await page.isVisible('.tarjeta >> text=Covadonga en familia'));
  await page.fill('#buscar', '');
  await page.waitForFunction(() => document.querySelectorAll('.tarjeta').length > 1);
  await page.selectOption('#selGenero', 'Documental');
  check('filtro por género', await page.locator('.tarjeta').count() === 1);
  await page.selectOption('#selGenero', '');

  console.log('Música');
  await ir(page, 'musica');
  check('3 canciones', await page.locator('.pista').count() === 3);
  await page.click('[data-accion="todo"]');
  await page.waitForSelector('#audioBar:not([hidden])');
  await page.waitForFunction(() => !document.querySelector('#audio').paused);
  check('suena la primera', (await page.textContent('#abTitulo')) === 'Primera');
  check('la fila marca lo que suena', (await page.textContent('.pista.sonando')).includes('Primera'));
  await page.click('#abSiguiente');
  await page.waitForFunction(() => document.querySelector('#abTitulo').textContent === 'Segunda');
  check('siguiente', true);
  await page.click('#abAnterior');
  await page.waitForFunction(() => document.querySelector('#abTitulo').textContent === 'Primera');
  check('anterior', true);
  await page.click('#abRepetir');
  check('repetir toda la cola', (await page.getAttribute('#abRepetir', 'data-modo')) === 'todo');
  await page.click('#abAleatorio');
  const colaAleatoria = await page.evaluate(() => window.__aburrimiento.cola);
  check('aleatorio mantiene la que suena primero y las 3', colaAleatoria.aleatorio && colaAleatoria.claves.length === 3 && colaAleatoria.i === 0);
  await page.click('#abFav');
  check('favorito desde la barra', (await page.getAttribute('#abFav', 'aria-pressed')) === 'true');
  await page.click('.chip[data-valor="favoritas"]');
  await page.waitForSelector('.chip[data-valor="favoritas"][aria-pressed="true"]');
  check('chip de favoritas', await page.locator('.pista').count() === 1);
  await page.click('.chip[data-valor="todas"]');
  await page.click('.pista:has-text("Tercera") [data-accion="a-lista"]');
  await page.fill('dialog input[name="nueva"]', 'Para conducir');
  await page.click('dialog button[type="submit"]');
  check('lista creada con la canción', await page.evaluate(() => JSON.stringify(window.__aburrimiento.estado.listas['Para conducir']).includes('tercera')));
  await page.click('.chip:has-text("Para conducir")');
  await page.waitForSelector('.chip[aria-pressed="true"]:has-text("Para conducir")');
  check('la lista se ve como chip con su canción', await page.locator('.pista').count() === 1);
  check('historial con lo escuchado', await page.evaluate(() => window.__aburrimiento.estado.historial.length >= 4));
  await sinDesborde(page, 'música con barra de audio');
  const tapa = await page.evaluate(() => {
    const ultima = [...document.querySelectorAll('.pista')].pop().getBoundingClientRect();
    window.scrollTo(0, document.body.scrollHeight);
    const barra = document.querySelector('#audioBar').getBoundingClientRect();
    return [...document.querySelectorAll('.pista')].pop().getBoundingClientRect().bottom <= barra.top + 1;
  });
  check('la barra de audio no tapa la última canción', tapa);

  console.log('Podcasts');
  await ir(page, 'podcast');
  check('programa «Charlas»', await page.isVisible('h2:has-text("Charlas")'));
  await page.click('.pista [data-accion="tocar"]');
  await page.waitForFunction(() => document.querySelector('#abTitulo').textContent === 'Episodio 1' && document.querySelector('#audio').duration > 600);
  await page.evaluate(() => { document.querySelector('#audio').currentTime = 300; });
  await page.waitForTimeout(400);
  await page.click('#abPlay');
  await page.waitForFunction(() => document.querySelector('#audio').paused);
  const pp = await page.evaluate(() => Object.entries(window.__aburrimiento.estado.progreso).find(([k]) => k.includes('episodio 1'))?.[1]);
  check('el podcast recuerda por dónde iba', pp && pp.t >= 299, JSON.stringify(pp));
  await ir(page, 'inicio');
  check('«Seguir escuchando» en el inicio', !!(await page.waitForSelector('h2:has-text("Seguir escuchando")', { timeout: 3000 }).catch(() => null)));

  console.log('Gratis y legal');
  await ir(page, 'gratis');
  const n = await page.locator('.plataforma').count();
  check('lista de servicios', n >= 8);
  check('enlaces https en pestaña nueva y sin opener', await page.evaluate(() => [...document.querySelectorAll('.plataforma a')].every(a => a.href.startsWith('https://') && a.target === '_blank' && a.rel.includes('noopener'))));
  await page.click('.chip[data-valor="podcasts"]');
  await page.waitForSelector('.chip[data-valor="podcasts"][aria-pressed="true"]');
  check('filtro de podcasts', (await page.locator('.plataforma').count()) < n);
  await sinDesborde(page, 'gratis y legal');

  console.log('Copia');
  await page.click('#btnAjustes');
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('dialog [data-accion="exportar"]')]);
  const copia = JSON.parse(await readFile(await descarga.path(), 'utf8'));
  check('la copia trae progreso, favoritos, listas y fichas', copia.app === 'aburrimiento-tv' && Object.keys(copia.progreso).length >= 2 && copia.favoritos.length === 1 && copia.listas['Para conducir'] && Object.keys(copia.meta).length === 1);
  check('la copia no trae ningún archivo', !JSON.stringify(copia).includes('data:'));
  await page.click('dialog [data-accion="cerrar"]');

  console.log('Recargar');
  await page.goto(URL_APP);
  await page.reload();
  await page.waitForSelector('.hero');
  const tras = await page.evaluate(() => window.__aburrimiento.estado);
  check('tras recargar siguen favoritos, listas y fichas', tras.favoritos.length === 1 && tras.listas['Para conducir'] && Object.keys(tras.meta).length === 1);
  check('sin errores de JavaScript', errores.length === 0, errores.join(' | '));
  await page.close();

  console.log('PC (1366 px)');
  const pc = await browser.newPage({ viewport: { width: 1366, height: 800 } });
  await pc.goto(URL_APP);
  await pc.setInputFiles('#entradaCarpeta', lib);
  await pc.waitForFunction(() => window.__aburrimiento.biblioteca.length === 7, null, { timeout: 15000 });
  check('pestañas arriba en PC', await pc.evaluate(() => document.querySelector('.pestanas').getBoundingClientRect().top < 200));
  await sinDesborde(pc, 'inicio en PC');
  await ir(pc, 'musica');
  await pc.click('[data-accion="todo"]');
  await pc.waitForSelector('#audioBar:not([hidden])');
  await sinDesborde(pc, 'música en PC');
  check('controles de audio visibles en PC', await pc.isVisible('#abSiguiente'));
  await pc.close();
} finally {
  await browser.close();
  server.close();
  await rm(base, { recursive: true, force: true });
}

console.log(`\n${pasados} pasados, ${fallados} fallados`);
process.exit(fallados ? 1 : 0);
