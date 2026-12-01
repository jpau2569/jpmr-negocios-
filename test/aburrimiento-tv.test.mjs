// ============================================================================
//  ABURRIMIENTO TV — núcleo puro y lista de servicios legales
//  Ejecutar con: node test/aburrimiento-tv.test.mjs
// ============================================================================
import * as N from '../aburrimiento-tv/nucleo.js';
import { PLATAFORMAS, FILTROS } from '../aburrimiento-tv/plataformas.js';
import { readFile } from 'node:fs/promises';

let pasados = 0, fallados = 0;
function check(nombre, cond, detalle = '') {
  if (cond) { pasados++; console.log(`  ✅ ${nombre}`); }
  else { fallados++; console.error(`  ❌ ${nombre}${detalle ? ' — ' + detalle : ''}`); }
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('Tipos de archivo');
check('mp4 es vídeo', N.tipoArchivo('a.MP4') === 'video');
check('mkv es vídeo', N.tipoArchivo('serie.mkv') === 'video');
check('flac es audio', N.tipoArchivo('x.flac') === 'audio');
check('srt es subtítulo', N.tipoArchivo('x.es.srt') === 'subtitulo');
check('jpg es imagen', N.tipoArchivo('poster.JPG') === 'imagen');
check('exe no cuenta', N.tipoArchivo('virus.exe') === null);
check('sin extensión no cuenta', N.tipoArchivo('LEEME') === null);
check('podcast por ruta', N.seccionAudio('Podcasts/Mi programa/ep1.mp3') === 'podcast');
check('música por defecto', N.seccionAudio('Rock/Album/01.mp3') === 'musica');

console.log('Títulos');
let t = N.limpiarTitulo('La.Casa.S01E02.1080p.WEB-DL.mkv');
check('serie con SxxEyy', t.serie === 'La Casa' && t.temporada === 1 && t.episodio === 2 && t.titulo === 'La Casa · T1 E2', JSON.stringify(t));
t = N.limpiarTitulo('Mi serie 2x05 - El regreso.mp4');
check('serie con 2x05 y título', t.serie === 'Mi serie' && t.temporada === 2 && t.episodio === 5 && t.titulo === 'Mi serie · El regreso', JSON.stringify(t));
t = N.limpiarTitulo('Mi película (2019).mp4');
check('película con año', t.titulo === 'Mi película' && t.anio === 2019 && !t.serie, JSON.stringify(t));
t = N.limpiarTitulo('Vacaciones_en_Llanes.mov');
check('vídeo de casa', t.titulo === 'Vacaciones en Llanes', JSON.stringify(t));
t = N.limpiarTitulo('Carpeta/Sub/Peli.Buena.2001.BluRay.x264.mkv');
check('quita ruta y basura', t.titulo === 'Peli Buena' && t.anio === 2001, JSON.stringify(t));
t = N.limpiarTitulo('2001.mp4');
check('un título que es solo un año no se pierde', t.titulo === '2001', JSON.stringify(t));

console.log('Subtítulos');
const srt = '﻿1\r\n00:00:01,000 --> 00:00:02,500\r\nHola\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nQué tal\r\nlínea 2\r\n';
const vtt = N.srtAVtt(srt);
check('empieza por WEBVTT', vtt.startsWith('WEBVTT\n\n'));
check('comas → puntos', vtt.includes('00:00:01.000 --> 00:00:02.500'));
check('quita los números de bloque', !/\n1\n/.test(vtt) && !/^2$/m.test(vtt));
check('mantiene líneas múltiples', vtt.includes('Qué tal\nlínea 2'));
check('un VTT entra tal cual', N.srtAVtt('WEBVTT\n\n00:00.000 --> 00:01.000\nHi') === 'WEBVTT\n\n00:00.000 --> 00:01.000\nHi\n');
check('basura sin tiempos → VTT vacío válido', N.srtAVtt('nada') === 'WEBVTT\n\n\n');
check('idioma del subtítulo', N.idiomaSubtitulo('peli.en.srt') === 'en' && N.idiomaSubtitulo('peli.srt') === '');

console.log('Progreso');
check('nuevo sin datos', N.estadoProgreso(undefined) === 'nuevo');
check('nuevo con menos de 10 s', N.estadoProgreso({ t: 5, d: 3600 }) === 'nuevo');
check('empezado', N.estadoProgreso({ t: 600, d: 3600 }) === 'empezado');
check('visto al 92 %', N.estadoProgreso({ t: 3320, d: 3600 }) === 'visto');
check('visto si quedan ≤ 30 s', N.estadoProgreso({ t: 75, d: 100 }) === 'visto');
check('reanuda 3 s antes', N.puntoDeReanudacion({ t: 600, d: 3600 }) === 597);
check('visto empieza desde 0', N.puntoDeReanudacion({ t: 3590, d: 3600 }) === 0);
check('porcentaje', N.porcentaje({ t: 900, d: 3600 }) === 25);
check('formato m:ss', N.formatoTiempo(65) === '1:05');
check('formato h:mm:ss', N.formatoTiempo(3725) === '1:02:05');
check('formato con basura', N.formatoTiempo('x') === '0:00');

console.log('Búsqueda, cola e historial');
const items = [
  { clave: 'a', titulo: 'El Camión', genero: 'Acción', ruta: 'pelis/a.mp4' },
  { clave: 'b', titulo: 'Canción de mar', artista: 'Nuria', ruta: 'musica/b.mp3' },
  { clave: 'c', titulo: 'Otra', sinopsis: 'Un camión en Asturias', ruta: 'c.mp4' }
];
check('busca sin tildes', igual(N.buscar(items, 'camion').map(i => i.clave), ['a', 'c']));
check('todas las palabras', igual(N.buscar(items, 'camion asturias').map(i => i.clave), ['c']));
check('por artista', igual(N.buscar(items, 'nuria').map(i => i.clave), ['b']));
check('consulta vacía devuelve todo', N.buscar(items, '  ').length === 3);
let n = 0;
const fijo = () => [0.1, 0.9, 0.5, 0.3][n++ % 4];
const b = N.barajar([1, 2, 3, 4, 5], fijo);
check('barajar no pierde ni duplica', igual([...b].sort(), [1, 2, 3, 4, 5]));
const orig = [1, 2, 3];
N.barajar(orig);
check('barajar no toca el original', igual(orig, [1, 2, 3]));
check('siguiente normal', N.siguienteIndice(3, 0) === 1);
check('fin de cola sin repetir', N.siguienteIndice(3, 2, 'no') === -1);
check('fin de cola repitiendo todo', N.siguienteIndice(3, 2, 'todo') === 0);
check('repetir uno', N.siguienteIndice(3, 1, 'uno') === 1);
check('cola vacía', N.siguienteIndice(0, 0) === -1);
check('anterior en la primera se queda', N.anteriorIndice(3, 0, 'no') === 0);
check('anterior repitiendo va a la última', N.anteriorIndice(3, 0, 'todo') === 2);
let h = N.registrarHistorial([], 'a', 1);
h = N.registrarHistorial(h, 'b', 2);
h = N.registrarHistorial(h, 'a', 3);
check('historial sin duplicados y reciente primero', igual(h.map(x => x.clave), ['a', 'b']) && h[0].at === 3);
check('historial con tope', N.registrarHistorial(Array.from({ length: 300 }, (_, i) => ({ clave: String(i), at: i })), 'z').length === 200);

console.log('Series');
const vids = [
  { clave: '3', serie: 'Bosque', temporada: 1, episodio: 3 },
  { clave: '1', serie: 'Bosque', temporada: 1, episodio: 1 },
  { clave: '4', serie: 'bosque', temporada: 2, episodio: 1 },
  { clave: '2', serie: 'Bosque', temporada: 1, episodio: 2 },
  { clave: 'p', titulo: 'Peli' }
];
const g = N.agruparSeries(vids);
check('agrupa sin distinguir mayúsculas', g.series.length === 1 && g.series[0].episodios.length === 4);
check('ordena por temporada y episodio', igual(g.series[0].episodios.map(e => e.clave), ['1', '2', '3', '4']));
check('las películas van aparte', g.sueltos.length === 1);
check('siguiente episodio cruza temporada', N.siguienteEpisodio(vids, vids[0]).clave === '4');
check('último episodio no tiene siguiente', N.siguienteEpisodio(vids, vids[2]) === null);
check('una película no tiene siguiente', N.siguienteEpisodio(vids, vids[4]) === null);
const prog = { '1': { t: 100, d: 1000, at: 5 }, '2': { t: 200, d: 1000, at: 9 }, '3': { t: 999, d: 1000, at: 20 } };
check('seguir viendo: empezados, el más reciente primero', igual(N.seguirViendo(vids, prog).map(v => v.clave), ['2', '1']));

console.log('Acompañantes (subtítulos y portadas)');
const arch = [
  { ruta: 'Pelis/Peli.mp4', nombre: 'Peli.mp4' },
  { ruta: 'Pelis/Peli.srt', nombre: 'Peli.srt' },
  { ruta: 'Pelis/Peli.en.srt', nombre: 'Peli.en.srt' },
  { ruta: 'Pelis/Peli.jpg', nombre: 'Peli.jpg' },
  { ruta: 'Pelis/Otra.mp4', nombre: 'Otra.mp4' },
  { ruta: 'Pelis/poster.jpg', nombre: 'poster.jpg' },
  { ruta: 'Otra carpeta/Peli.srt', nombre: 'Peli.srt' },
  { ruta: 'Musica/Disco/01.mp3', nombre: '01.mp3' },
  { ruta: 'Musica/Disco/Folder.jpg', nombre: 'Folder.jpg' }
];
const pares = N.emparejarAcompanantes(arch);
check('subtítulos del mismo nombre y con idioma', igual(pares.get('Pelis/Peli.mp4').subtitulos, ['Pelis/Peli.srt', 'Pelis/Peli.en.srt']));
check('no coge subtítulos de otra carpeta', !pares.get('Pelis/Peli.mp4').subtitulos.includes('Otra carpeta/Peli.srt'));
check('portada propia gana', pares.get('Pelis/Peli.mp4').portada === 'Pelis/Peli.jpg');
check('portada de carpeta', pares.get('Pelis/Otra.mp4').portada === 'Pelis/poster.jpg');
check('Folder.jpg vale de carátula', pares.get('Musica/Disco/01.mp3').portada === 'Musica/Disco/Folder.jpg');
check('los subtítulos no son medios', !pares.has('Pelis/Peli.srt'));

console.log('Estado guardado');
const vacio = N.validarEstado(null);
check('estado vacío válido', vacio.version === 1 && igual(vacio.favoritos, []) && vacio.ajustes.velocidad === 1);
const sucio = N.validarEstado({
  progreso: { ok: { t: 10, d: 100, at: 1 }, mal: { t: -1, d: 100 }, cero: { t: 1, d: 0 }, texto: 'x' },
  favoritos: ['a', 'a', 3, 'b'],
  listas: { ' Coche ': ['a', 1], '': ['x'], rara: 'no' },
  historial: [{ clave: 'a', at: 1 }, { clave: 2, at: 3 }, null],
  meta: { a: { titulo: '  Bonita  ', genero: 'Comedia', sinopsis: '', extra: '<script>' }, b: { genero: 'Inventado' } },
  ajustes: { volumen: 5, velocidad: 3, subtitulos: false }
});
check('progreso: solo válidos', igual(Object.keys(sucio.progreso), ['ok']));
check('favoritos sin duplicados ni basura', igual(sucio.favoritos, ['a', 'b']));
check('listas recortadas y limpias', igual(sucio.listas, { Coche: ['a'] }));
check('historial limpio', igual(sucio.historial, [{ clave: 'a', at: 1 }]));
check('fichas: recorta y descarta campos raros', igual(sucio.meta, { a: { titulo: 'Bonita', genero: 'Comedia' } }));
check('ajustes fuera de rango se ignoran', sucio.ajustes.volumen === 1 && sucio.ajustes.velocidad === 1 && sucio.ajustes.subtitulos === false);
check('clave estable', N.claveArchivo('Pelis/A.mp4', 10) === N.claveArchivo('pelis/a.mp4', 10) && N.claveArchivo('a', 1) !== N.claveArchivo('a', 2));

console.log('Servicios legales');
check('hay servicios', PLATAFORMAS.length >= 8);
check('todos por https', PLATAFORMAS.every(p => /^https:\/\//.test(p.url)));
check('todos dicen qué ofrecen, si piden registro y dónde', PLATAFORMAS.every(p => p.ofrece && p.registro && p.donde));
const tiposValidos = new Set(FILTROS.map(f => f[0]).concat(['documentales', 'programas', 'libros']));
check('tipos conocidos', PLATAFORMAS.every(p => p.tipo.every(x => tiposValidos.has(x))));
check('cada filtro tiene al menos un servicio', FILTROS.filter(([v]) => v !== 'todo').every(([v]) => PLATAFORMAS.some(p => p.tipo.includes(v))));
const textoPlat = JSON.stringify(PLATAFORMAS).toLowerCase();
check('nada de webs piratas ni «gratis» de pago', !/(torrent|pelispedia|cuevana|repelis|hdfull|megadede|iptv)/.test(textoPlat));

console.log('Ficheros de la app');
const raiz = new URL('../aburrimiento-tv/', import.meta.url);
const sw = await readFile(new URL('service-worker.js', raiz), 'utf8');
for (const r of [...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1])) {
  let existe = true;
  try { await readFile(new URL(r, raiz)); } catch { existe = false; }
  check(`el service worker guarda «${r}», que existe`, existe);
}
const manifest = JSON.parse(await readFile(new URL('manifest.json', raiz), 'utf8'));
check('manifest con iconos PNG 192 y 512', ['192x192', '512x512'].every(s => manifest.icons.some(i => i.sizes === s && i.type === 'image/png')));

console.log(`\n${pasados} pasados, ${fallados} fallados`);
process.exit(fallados ? 1 : 0);
