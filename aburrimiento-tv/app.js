/* ═══════════════════════════════════════════════════════════════════
   ABURRIMIENTO TV — la app (estado, pantallas, reproductores)
   Tus archivos se leen en el navegador y no se suben a ningún sitio.
   ═══════════════════════════════════════════════════════════════════ */
import * as N from './nucleo.js';
import { cargarEstado, guardarEstado, leer, escribir, borrar, vaciar, CLAVE_LS } from './almacen.js';
import { PLATAFORMAS, FILTROS, REVISADO } from './plataformas.js';

const $ = s => document.querySelector(s);
const main = $('#contenido');
const video = $('#video');
const audio = $('#audio');
const dialogo = $('#dialogo');

let estado = cargarEstado();
let biblioteca = [];               // vídeos y audios
let indice = new Map();            // clave → item
let archivos = new Map();          // ruta → { nombre, obtener() }
let fuenteCarpeta = [];            // archivos de la carpeta elegida
let fuenteSueltos = [];            // archivos sueltos de esta sesión
let carpeta = null;                // { nombre, handle|null }
let carpetaPendiente = null;       // handle guardado que necesita permiso
let cargando = false;
const portadasURL = new Map();
const ui = { vista: 'inicio', filtroVideo: 'todo', genero: '', filtroAudio: 'todas', filtroPlat: 'todo', consulta: '' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const guardar = () => { if (!guardarEstado(estado)) avisar('No he podido guardar: el almacenamiento del navegador está lleno o bloqueado.'); };

let temporizadorAviso;
function avisar(texto) {
  const el = $('#aviso');
  el.textContent = texto;
  el.classList.add('ver');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el.classList.remove('ver'), 3200);
}

/* ─────────────────────────── Biblioteca ─────────────────────────── */

async function recorrerCarpeta(handle, prefijo = '', prof = 0, acc = []) {
  for await (const [nombre, h] of handle.entries()) {
    if (acc.length >= 20000) break;
    if (nombre.startsWith('.')) continue;
    if (h.kind === 'file') {
      if (N.tipoArchivo(nombre)) acc.push({ ruta: prefijo + nombre, nombre, obtener: () => h.getFile() });
    } else if (h.kind === 'directory' && prof < 6) {
      await recorrerCarpeta(h, `${prefijo}${nombre}/`, prof + 1, acc);
    }
  }
  return acc;
}

function desdeEntrada(lista) {
  return [...lista]
    .filter(f => N.tipoArchivo(f.name))
    .map(f => ({ ruta: f.webkitRelativePath || f.name, nombre: f.name, obtener: async () => f, archivo: f }));
}

function nombreAudio(nombre, ruta) {
  const partes = ruta.split('/');
  const album = partes.length >= 2 ? partes[partes.length - 2] : '';
  let artista = partes.length >= 3 ? partes[partes.length - 3] : '';
  let titulo = N.sinExtension(nombre).replace(/[_]+/g, ' ').trim();
  const sinPista = titulo.replace(/^\d{1,3}\s*[-.)]?\s+/, '');
  if (sinPista) titulo = sinPista;
  if (!artista && / - /.test(titulo)) {
    const [a, ...r] = titulo.split(' - ');
    artista = a.trim();
    titulo = r.join(' - ').trim();
  }
  return { titulo: titulo || nombre, artista, album };
}

async function construirBiblioteca() {
  const todos = new Map();
  for (const a of [...fuenteCarpeta, ...fuenteSueltos]) todos.set(a.ruta, a);
  archivos = todos;
  const lista = [...todos.values()];
  const pares = N.emparejarAcompanantes(lista);
  const nueva = [];
  for (const a of lista) {
    const tipo = N.tipoArchivo(a.nombre);
    if (tipo !== 'video' && tipo !== 'audio') continue;
    let tamano = 0, fecha = 0;
    try { const f = a.archivo || await a.obtener(); tamano = f.size; fecha = f.lastModified || 0; } catch { continue; }
    const clave = N.claveArchivo(a.ruta, tamano);
    const acomp = pares.get(a.ruta) || { subtitulos: [], portada: null };
    const base = { clave, ruta: a.ruta, nombre: a.nombre, tipo, tamano, fecha, subtitulos: acomp.subtitulos, portadaRuta: acomp.portada };
    if (tipo === 'video') {
      const t = N.limpiarTitulo(a.nombre);
      nueva.push({ ...base, seccion: 'video', titulo: t.titulo, anio: t.anio, serie: t.serie, temporada: t.temporada, episodio: t.episodio });
    } else {
      const t = nombreAudio(a.nombre, a.ruta);
      nueva.push({ ...base, seccion: N.seccionAudio(a.ruta), ...t });
    }
  }
  biblioteca = nueva;
  indice = new Map(nueva.map(it => [it.clave, it]));
  render();
  generarFotogramas();
}

async function cargarHandle(handle) {
  cargando = true; render();
  try {
    fuenteCarpeta = await recorrerCarpeta(handle);
    carpeta = { nombre: handle.name, handle };
    carpetaPendiente = null;
    await construirBiblioteca();
    avisar(`Carpeta «${handle.name}»: ${biblioteca.length} archivos listos.`);
  } catch (e) {
    avisar('No he podido leer esa carpeta. Prueba a elegirla otra vez.');
  } finally { cargando = false; render(); }
}

async function elegirCarpeta() {
  if ('showDirectoryPicker' in window) {
    try {
      const handle = await window.showDirectoryPicker({ id: 'aburrimiento-tv', mode: 'read' });
      await escribir('carpetas', 'principal', handle);
      await cargarHandle(handle);
    } catch (e) { if (e?.name !== 'AbortError') avisar('Este navegador no me deja abrir carpetas: usa «Elegir archivos».'); }
  } else {
    $('#entradaCarpeta').click();
  }
}

async function reabrirCarpeta() {
  if (!carpetaPendiente) return;
  try {
    const permiso = await carpetaPendiente.requestPermission({ mode: 'read' });
    if (permiso === 'granted') await cargarHandle(carpetaPendiente);
    else avisar('Sin permiso no puedo leer la carpeta.');
  } catch { avisar('No he podido abrir la carpeta guardada. Elígela otra vez.'); }
}

async function olvidarCarpeta() {
  await borrar('carpetas', 'principal');
  carpeta = null; carpetaPendiente = null; fuenteCarpeta = [];
  await construirBiblioteca();
  avisar('Carpeta olvidada. Tus archivos siguen donde estaban.');
}

function ficha(it) {
  const m = estado.meta[it.clave] || {};
  return { ...it, titulo: m.titulo || it.titulo, genero: m.genero || '', sinopsis: m.sinopsis || '' };
}
const fichas = filtro => biblioteca.filter(filtro).map(ficha);
const esFav = clave => estado.favoritos.includes(clave);

/* ─────────────────────────── Portadas ─────────────────────────── */

async function urlPortada(it) {
  if (portadasURL.has(it.clave)) return portadasURL.get(it.clave);
  let url = null;
  if (it.portadaRuta && archivos.has(it.portadaRuta)) {
    try { url = URL.createObjectURL(await archivos.get(it.portadaRuta).obtener()); } catch { url = null; }
  }
  if (!url && it.tipo === 'video') url = (await leer('portadas', it.clave)) || null;
  if (url) portadasURL.set(it.clave, url);
  return url;
}

function pintarPortada(img, url) {
  if (!url) return;
  img.src = url; img.hidden = false;
  const ini = img.parentElement?.querySelector('.inicial');
  if (ini) ini.hidden = true;
}

function hidratarPortadas() {
  for (const img of main.querySelectorAll('img[data-portada]:not([src])')) {
    const it = indice.get(img.dataset.portada);
    if (it) urlPortada(it).then(url => pintarPortada(img, url));
  }
}

function sacarFotograma(file) {
  return new Promise(resolve => {
    const v = document.createElement('video');
    v.muted = true; v.preload = 'metadata'; v.playsInline = true;
    const url = URL.createObjectURL(file);
    let hecho = false;
    const fin = r => {
      if (hecho) return; hecho = true; clearTimeout(tm);
      v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); resolve(r);
    };
    const tm = setTimeout(() => fin(null), 10000);
    v.onerror = () => fin(null);
    v.onloadedmetadata = () => {
      const d = v.duration;
      v.currentTime = Number.isFinite(d) && d > 0 ? Math.min(d * 0.1, 90) : 1;
    };
    v.onseeked = () => {
      try {
        const w = 384, h = Math.round(w * (v.videoHeight || 9) / (v.videoWidth || 16));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(v, 0, 0, w, h);
        fin(c.toDataURL('image/jpeg', 0.72));
      } catch { fin(null); }
    };
    v.src = url;
  });
}

let generando = false;
async function generarFotogramas() {
  if (generando) return;
  generando = true;
  try {
    for (const it of biblioteca.filter(x => x.tipo === 'video' && !x.portadaRuta)) {
      if (portadasURL.has(it.clave) || await leer('portadas', it.clave)) continue;
      const a = archivos.get(it.ruta);
      if (!a) continue;
      let dataURL = null;
      try { dataURL = await sacarFotograma(await a.obtener()); } catch { dataURL = null; }
      if (!dataURL) continue;
      await escribir('portadas', it.clave, dataURL);
      portadasURL.set(it.clave, dataURL);
      for (const img of main.querySelectorAll('img[data-portada]')) if (img.dataset.portada === it.clave) pintarPortada(img, dataURL);
    }
  } finally { generando = false; }
}

/* ─────────────────────────── Pantallas ─────────────────────────── */

function inicialDe(t) { return (String(t).trim()[0] || '?').toUpperCase(); }

function tarjetaVideo(it) {
  const p = estado.progreso[it.clave];
  const est = N.estadoProgreso(p);
  const sub = [it.serie ? `T${it.temporada} · E${it.episodio}` : it.anio, it.genero, est === 'empezado' ? `Quedan ${N.formatoTiempo(p.d - p.t)}` : ''].filter(Boolean).join(' · ');
  return `<button class="tarjeta" data-accion="abrir" data-clave="${esc(it.clave)}">
    <div class="poster"><span class="inicial">${esc(inicialDe(it.titulo))}</span><img data-portada="${esc(it.clave)}" alt="" hidden>
      ${est === 'visto' ? '<span class="etq">Visto</span>' : ''}${esFav(it.clave) ? '<span class="etq" style="left:auto;right:8px">♥</span>' : ''}
      ${est === 'empezado' ? `<span class="progreso"><i style="width:${N.porcentaje(p)}%"></i></span>` : ''}</div>
    <div class="pie"><b>${esc(it.titulo)}</b><span>${esc(sub || 'Película o vídeo')}</span></div></button>`;
}

function tarjetaSerie(s) {
  const primero = s.episodios[0];
  const vistos = s.episodios.filter(e => N.estadoProgreso(estado.progreso[e.clave]) === 'visto').length;
  return `<button class="tarjeta" data-accion="serie" data-serie="${esc(s.nombre)}">
    <div class="poster"><span class="inicial">${esc(inicialDe(s.nombre))}</span><img data-portada="${esc(primero.clave)}" alt="" hidden><span class="etq">Serie</span></div>
    <div class="pie"><b>${esc(s.nombre)}</b><span>${s.episodios.length} episodios · ${vistos} vistos</span></div></button>`;
}

function filaPista(it, contexto) {
  const p = estado.progreso[it.clave];
  const est = N.estadoProgreso(p);
  const sonando = cola.claves[cola.i] === it.clave;
  const extra = it.seccion === 'podcast' && est !== 'nuevo' ? (est === 'visto' ? 'Escuchado' : `Por el ${N.porcentaje(p)} %`) : '';
  return `<li class="pista${sonando ? ' sonando' : ''}">
    <button class="icono-btn" data-accion="tocar" data-clave="${esc(it.clave)}" data-contexto="${esc(contexto)}" aria-label="Reproducir ${esc(it.titulo)}">${sonando && !audio.paused ? '❚❚' : '▶'}</button>
    <div class="txt"><b>${esc(it.titulo)}</b><span>${esc([it.artista, it.album, extra].filter(Boolean).join(' · ') || it.ruta)}</span></div>
    <div class="acc">
      <button class="icono-btn" data-accion="fav" data-clave="${esc(it.clave)}" aria-pressed="${esFav(it.clave)}" aria-label="Favorito">${esFav(it.clave) ? '♥' : '♡'}</button>
      ${it.seccion === 'musica' ? `<button class="icono-btn" data-accion="a-lista" data-clave="${esc(it.clave)}" aria-label="Añadir a una lista">＋</button>` : ''}
    </div></li>`;
}

function bloqueVacio(titulo, texto) {
  const pendiente = carpetaPendiente ? `<button class="boton" data-accion="reabrir">Volver a abrir «${esc(carpetaPendiente.name)}»</button>` : '';
  return `<div class="vacio"><b>${esc(titulo)}</b>${esc(texto)}
    <div class="botones">${pendiente}<button class="${pendiente ? 'boton-sec' : 'boton'}" data-accion="carpeta">📁 Elegir mi carpeta</button><button class="boton-sec" data-accion="archivos">Elegir archivos</button></div></div>`;
}

const PRIVACIDAD = `<p class="privacidad"><span aria-hidden="true">🔒</span><span><b>Tus archivos no salen de este aparato.</b> Aburrimiento TV los lee en el navegador; no hay servidor ni cuenta. Lo que se guarda aquí es tu progreso, favoritos, listas y fichas. Solo para contenido tuyo o con permiso para verlo.</span></p>`;

function vistaInicio() {
  const q = ui.consulta;
  if (q) {
    const videos = N.buscar(fichas(it => it.tipo === 'video'), q);
    const audios = N.buscar(fichas(it => it.tipo === 'audio'), q);
    return `<section class="seccion"><h2>Resultados <small>«${esc(q)}»</small></h2>
      ${videos.length ? `<div class="rejilla">${videos.slice(0, 60).map(tarjetaVideo).join('')}</div>` : ''}
      ${audios.length ? `<ul class="pistas" style="margin-top:14px">${audios.slice(0, 100).map(a => filaPista(a, 'busqueda')).join('')}</ul>` : ''}
      ${!videos.length && !audios.length ? '<div class="vacio"><b>Nada por aquí</b>Prueba con otra palabra: busco en títulos, series, géneros, sinopsis y carpetas.</div>' : ''}</section>`;
  }
  const hero = `<section class="hero">
    <h1>Tu tele.<br><em>Tus cosas.</em></h1>
    <p>Películas, series, música y podcasts que ya tienes, con portadas, buscador, listas y «seguir donde lo dejé». Sin suscripciones.</p>
    <div class="botones">
      ${carpetaPendiente ? `<button class="boton" data-accion="reabrir">Volver a abrir «${esc(carpetaPendiente.name)}»</button>` : ''}
      <button class="${carpetaPendiente ? 'boton-sec' : 'boton'}" data-accion="carpeta">📁 ${carpeta ? 'Cambiar carpeta' : 'Elegir mi carpeta'}</button>
      <button class="boton-sec" data-accion="archivos">Elegir archivos</button>
      ${biblioteca.some(i => i.tipo === 'video') ? '<button class="boton-sec" data-accion="sorpresa">🎲 Estoy aburrido: elige tú</button>' : ''}
    </div>
    <span class="nota">${cargando ? 'Leyendo tu carpeta…' : carpeta ? `Carpeta: «${esc(carpeta.nombre)}» · ${biblioteca.length} archivos` : biblioteca.length ? `${biblioteca.length} archivos en esta sesión` : 'Elige la carpeta donde guardas tus vídeos y tu música.'}</span>
  </section>`;
  if (!biblioteca.length) return hero + `<div class="seccion">${PRIVACIDAD}</div>` + vistaGratisResumen();
  const videos = fichas(it => it.tipo === 'video');
  const seguir = N.seguirViendo(videos, estado.progreso);
  const podcasts = N.seguirViendo(fichas(it => it.seccion === 'podcast'), estado.progreso, 6);
  const novedades = videos.slice().sort((a, b) => b.fecha - a.fecha).slice(0, 12);
  const favs = videos.filter(v => esFav(v.clave));
  const recientesAudio = estado.historial.map(h => indice.get(h.clave)).filter(it => it && it.tipo === 'audio').slice(0, 6).map(ficha);
  return hero
    + (seguir.length ? `<section class="seccion"><h2>Seguir viendo</h2><div class="fila">${seguir.map(tarjetaVideo).join('')}</div></section>` : '')
    + (podcasts.length ? `<section class="seccion"><h2>Seguir escuchando</h2><ul class="pistas">${podcasts.map(p => filaPista(p, 'podcast')).join('')}</ul></section>` : '')
    + (novedades.length ? `<section class="seccion"><h2>Lo último en tu carpeta</h2><div class="fila">${novedades.map(tarjetaVideo).join('')}</div></section>` : '')
    + (favs.length ? `<section class="seccion"><h2>Tus favoritos</h2><div class="fila">${favs.map(tarjetaVideo).join('')}</div></section>` : '')
    + (recientesAudio.length ? `<section class="seccion"><h2>Escuchado hace poco</h2><ul class="pistas">${recientesAudio.map(a => filaPista(a, 'historial')).join('')}</ul></section>` : '')
    + `<div class="seccion">${PRIVACIDAD}</div>`;
}

function vistaVideo() {
  let videos = fichas(it => it.tipo === 'video');
  if (!videos.length) return `<section class="seccion"><h2>Pelis y series</h2>${bloqueVacio('Aún no hay vídeos', 'Elige la carpeta de tus películas, series o vídeos de casa. Si al lado de cada vídeo hay un .srt con el mismo nombre, lo pongo como subtítulos; si hay un poster.jpg o folder.jpg, lo uso de portada.')}</section>`;
  if (ui.genero) videos = videos.filter(v => v.genero === ui.genero);
  if (ui.consulta) videos = N.buscar(videos, ui.consulta);
  if (ui.filtroVideo === 'favoritos') videos = videos.filter(v => esFav(v.clave));
  if (ui.filtroVideo === 'empezados') videos = videos.filter(v => N.estadoProgreso(estado.progreso[v.clave]) === 'empezado');
  if (ui.filtroVideo === 'sin-ver') videos = videos.filter(v => N.estadoProgreso(estado.progreso[v.clave]) === 'nuevo');
  const { series, sueltos } = N.agruparSeries(videos);
  const chips = [['todo', 'Todo'], ['peliculas', 'Películas'], ['series', 'Series'], ['sin-ver', 'Sin ver'], ['empezados', 'A medias'], ['favoritos', 'Favoritos']]
    .map(([v, t]) => `<button class="chip" data-accion="filtro-video" data-valor="${v}" aria-pressed="${ui.filtroVideo === v}">${t}</button>`).join('');
  const generos = `<label class="mini">Género <select id="selGenero"><option value="">Todos</option>${N.GENEROS.map(g => `<option${ui.genero === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>`;
  let cuerpo = '';
  if (ui.filtroVideo !== 'peliculas' && series.length) cuerpo += `<section class="seccion"><h2>Series <small>${series.length}</small></h2><div class="rejilla">${series.map(tarjetaSerie).join('')}</div></section>`;
  if (ui.filtroVideo !== 'series' && sueltos.length) cuerpo += `<section class="seccion"><h2>Películas y vídeos <small>${sueltos.length}</small></h2><div class="rejilla">${sueltos.sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')).map(tarjetaVideo).join('')}</div></section>`;
  if (!cuerpo) cuerpo = '<div class="vacio"><b>Nada con ese filtro</b>Cambia el filtro, el género o la búsqueda.</div>';
  return `<section class="seccion"><h2>Pelis y series</h2><div class="chips">${chips}</div><div class="barra-acciones">${generos}<button class="boton-sec" data-accion="sorpresa">🎲 Elige tú</button></div></section>${cuerpo}`;
}

function listaAudio(seccion) {
  let items = fichas(it => it.seccion === seccion);
  const f = ui.filtroAudio;
  if (seccion === 'musica') {
    if (f === 'favoritas') items = items.filter(i => esFav(i.clave));
    else if (f === 'historial') items = estado.historial.map(h => indice.get(h.clave)).filter(it => it && it.seccion === 'musica').map(ficha);
    else if (f.startsWith('lista:')) {
      const claves = estado.listas[f.slice(6)] || [];
      items = claves.map(c => indice.get(c)).filter(Boolean).map(ficha);
    } else items.sort((a, b) => (a.artista || '').localeCompare(b.artista || '', 'es') || (a.album || '').localeCompare(b.album || '', 'es') || a.ruta.localeCompare(b.ruta, 'es'));
  } else items.sort((a, b) => (a.album || '').localeCompare(b.album || '', 'es') || b.fecha - a.fecha);
  if (ui.consulta) items = N.buscar(items, ui.consulta);
  return items;
}

function vistaMusica() {
  const todas = biblioteca.filter(i => i.seccion === 'musica');
  if (!todas.length) return `<section class="seccion"><h2>Música</h2>${bloqueVacio('Aún no hay música', 'Elige la carpeta de tu música (MP3, M4A, FLAC, OGG…). Si la tienes como Artista/Álbum/canción, lo ordeno así.')}</section>`;
  if (ui.filtroAudio.startsWith('lista:') && !estado.listas[ui.filtroAudio.slice(6)]) ui.filtroAudio = 'todas';
  const items = listaAudio('musica');
  const chips = [['todas', 'Todas'], ['favoritas', '♥ Favoritas'], ['historial', 'Historial'], ...Object.keys(estado.listas).map(n => [`lista:${n}`, `≡ ${n}`])]
    .map(([v, t]) => `<button class="chip" data-accion="filtro-audio" data-valor="${esc(v)}" aria-pressed="${ui.filtroAudio === v}">${esc(t)}</button>`).join('');
  const enLista = ui.filtroAudio.startsWith('lista:');
  return `<section class="seccion"><h2>Música <small>${todas.length} canciones</small></h2>
    <div class="chips">${chips}</div>
    <div class="barra-acciones">
      <button class="boton" data-accion="todo" data-contexto="musica" ${items.length ? '' : 'disabled'}>▶ Reproducir</button>
      <button class="boton-sec" data-accion="aleatorio" data-contexto="musica" ${items.length ? '' : 'disabled'}>⤮ Aleatorio</button>
      <button class="boton-sec" data-accion="nueva-lista">＋ Nueva lista</button>
      ${enLista ? `<button class="boton-sec" data-accion="borrar-lista">Borrar esta lista</button>` : ''}
    </div>
    ${items.length ? `<ul class="pistas">${items.map(i => filaPista(i, 'musica')).join('')}</ul>` : `<div class="vacio"><b>${enLista ? 'Lista vacía' : 'Nada por aquí'}</b>${enLista ? 'Pulsa ＋ al lado de una canción para añadirla.' : 'Cambia el filtro o la búsqueda.'}</div>`}
  </section>`;
}

function vistaPodcast() {
  const todos = biblioteca.filter(i => i.seccion === 'podcast');
  if (!todos.length) return `<section class="seccion"><h2>Podcasts</h2>${bloqueVacio('Aún no hay podcasts', 'Los audios dentro de una carpeta que se llame «Podcasts» (o que tenga «podcast» en la ruta) salen aquí, y recuerdan por dónde ibas.')}</section>`;
  const items = listaAudio('podcast');
  const programas = new Map();
  for (const it of items) {
    const k = it.album || 'Sueltos';
    if (!programas.has(k)) programas.set(k, []);
    programas.get(k).push(it);
  }
  return `<section class="seccion"><h2>Podcasts <small>${todos.length} episodios</small></h2></section>`
    + [...programas].map(([prog, eps]) => `<section class="seccion"><h2>${esc(prog)} <small>${eps.length}</small></h2><ul class="pistas">${eps.map(e => filaPista(e, 'podcast')).join('')}</ul></section>`).join('');
}

function tarjetaPlataforma(p) {
  return `<article class="plataforma"><h3>${esc(p.nombre)}</h3><p>${esc(p.ofrece)}</p>
    <dl><dt>¿Registro?</dt><dd>${esc(p.registro)}</dd><dt>Dónde</dt><dd>${esc(p.donde)}</dd></dl>
    ${p.aviso ? `<p class="aviso-p">⚠ ${esc(p.aviso)}</p>` : ''}
    <a class="boton-sec" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Ir a la web oficial ↗</a></article>`;
}

function vistaGratisResumen() {
  return `<section class="seccion"><h2>Gratis y legal <small>para cuando no hay nada en tu carpeta</small></h2>
    <div class="plataformas">${PLATAFORMAS.slice(0, 3).map(tarjetaPlataforma).join('')}</div>
    <p><a href="#gratis">Ver todos los servicios →</a></p></section>`;
}

function vistaGratis() {
  let lista = ui.filtroPlat === 'todo' ? PLATAFORMAS : PLATAFORMAS.filter(p => p.tipo.includes(ui.filtroPlat));
  if (ui.consulta) lista = N.buscar(lista.map(p => ({ ...p, titulo: p.nombre, sinopsis: p.ofrece })), ui.consulta);
  const chips = FILTROS.map(([v, t]) => `<button class="chip" data-accion="filtro-plat" data-valor="${v}" aria-pressed="${ui.filtroPlat === v}">${t}</button>`).join('');
  return `<section class="seccion"><h2>Gratis y legal</h2>
    <p class="privacidad"><span aria-hidden="true">ℹ</span><span>Servicios <b>oficiales y legales</b> que ofrecen contenido sin suscripción. Las condiciones (registro, anuncios, catálogo) cambian: compruébalas en su web. Lista preparada el ${esc(REVISADO)}. Aburrimiento TV no tiene relación con ninguno.</span></p>
    <div class="chips" style="margin-top:12px">${chips}</div>
    ${lista.length ? `<div class="plataformas">${lista.map(tarjetaPlataforma).join('')}</div>` : '<div class="vacio"><b>Nada con ese filtro</b></div>'}
  </section>`;
}

function render() {
  const vistas = { inicio: vistaInicio, video: vistaVideo, musica: vistaMusica, podcast: vistaPodcast, gratis: vistaGratis };
  main.innerHTML = (vistas[ui.vista] || vistaInicio)();
  for (const a of document.querySelectorAll('.pestanas a')) {
    if (a.dataset.vista === ui.vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  hidratarPortadas();
}

/* ─────────────────────────── Diálogos ─────────────────────────── */

function abrirDialogo(html) {
  dialogo.innerHTML = html;
  if (!dialogo.open) dialogo.showModal();
  dialogo.querySelector('[autofocus]')?.focus();
}
const cerrarDialogo = () => { if (dialogo.open) dialogo.close(); };

function dialogoVideo(clave) {
  const it = indice.get(clave);
  if (!it) return;
  const f = ficha(it);
  const p = estado.progreso[clave];
  const est = N.estadoProgreso(p);
  abrirDialogo(`<div class="dlg">
    <div class="cab"><h2>${esc(f.titulo)}</h2><button class="icono-btn" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
    <div class="poster"><span class="inicial">${esc(inicialDe(f.titulo))}</span><img data-portada="${esc(clave)}" alt="" hidden></div>
    <p class="meta">${esc([f.serie ? `${f.serie} · T${f.temporada} E${f.episodio}` : '', f.anio, f.genero, est === 'visto' ? 'Visto' : est === 'empezado' ? `Vas por ${N.formatoTiempo(p.t)} de ${N.formatoTiempo(p.d)}` : 'Sin ver', f.subtitulos.length ? `${f.subtitulos.length} subtítulo(s)` : ''].filter(Boolean).join(' · '))}</p>
    <p>${f.sinopsis ? esc(f.sinopsis) : '<span class="meta">Sin sinopsis. Puedes escribirla en «Editar ficha».</span>'}</p>
    <p class="meta" style="font-size:12px;word-break:break-all">${esc(f.ruta)}</p>
    <div class="botones">
      <button class="boton" data-accion="ver" data-clave="${esc(clave)}" autofocus>▶ ${est === 'empezado' ? `Seguir en ${N.formatoTiempo(N.puntoDeReanudacion(p))}` : 'Ver'}</button>
      ${est !== 'nuevo' ? `<button class="boton-sec" data-accion="ver-inicio" data-clave="${esc(clave)}">Desde el principio</button>` : ''}
      <button class="boton-sec" data-accion="fav" data-clave="${esc(clave)}" aria-pressed="${esFav(clave)}">${esFav(clave) ? '♥ En favoritos' : '♡ Favorito'}</button>
      <button class="boton-sec" data-accion="editar" data-clave="${esc(clave)}">✎ Editar ficha</button>
      ${est !== 'nuevo' ? `<button class="boton-sec" data-accion="sin-ver" data-clave="${esc(clave)}">Marcar sin ver</button>` : `<button class="boton-sec" data-accion="visto" data-clave="${esc(clave)}">Marcar visto</button>`}
    </div></div>`);
  for (const img of dialogo.querySelectorAll('img[data-portada]')) urlPortada(it).then(url => pintarPortada(img, url));
}

function dialogoSerie(nombre) {
  const { series } = N.agruparSeries(fichas(it => it.tipo === 'video'));
  const s = series.find(x => N.normalizar(x.nombre) === N.normalizar(nombre));
  if (!s) return;
  const temporadas = new Map();
  for (const e of s.episodios) { if (!temporadas.has(e.temporada)) temporadas.set(e.temporada, []); temporadas.get(e.temporada).push(e); }
  const siguiente = s.episodios.find(e => N.estadoProgreso(estado.progreso[e.clave]) === 'empezado')
    || s.episodios.find(e => N.estadoProgreso(estado.progreso[e.clave]) === 'nuevo') || s.episodios[0];
  abrirDialogo(`<div class="dlg">
    <div class="cab"><h2>${esc(s.nombre)}</h2><button class="icono-btn" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
    <div class="botones"><button class="boton" data-accion="ver" data-clave="${esc(siguiente.clave)}" autofocus>▶ T${siguiente.temporada} E${siguiente.episodio}</button></div>
    ${[...temporadas].map(([t, eps]) => `<h3>Temporada ${t}</h3><ul class="episodios">${eps.map(e => {
      const est = N.estadoProgreso(estado.progreso[e.clave]);
      return `<li><button data-accion="abrir" data-clave="${esc(e.clave)}"><span class="num">E${e.episodio}</span><span>${esc(e.titulo)}</span><span class="est">${est === 'visto' ? '✓ Visto' : est === 'empezado' ? `${N.porcentaje(estado.progreso[e.clave])} %` : ''}</span></button></li>`;
    }).join('')}</ul>`).join('')}
  </div>`);
}

function dialogoEditar(clave) {
  const it = indice.get(clave);
  if (!it) return;
  const f = ficha(it);
  abrirDialogo(`<form class="dlg" id="formFicha">
    <div class="cab"><h2>Editar ficha</h2><button type="button" class="icono-btn" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
    <label class="campo">Título<input type="text" name="titulo" maxlength="120" value="${esc(f.titulo)}" autofocus></label>
    <label class="campo">Género<select name="genero"><option value="">Sin género</option>${N.GENEROS.map(g => `<option${f.genero === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
    <label class="campo">Sinopsis<textarea name="sinopsis" maxlength="1500" placeholder="De qué va, quién sale, por qué te gusta…">${esc(f.sinopsis)}</textarea></label>
    <div class="botones"><button class="boton" type="submit">Guardar</button><button class="boton-sec" type="button" data-accion="restablecer" data-clave="${esc(clave)}">Volver al nombre del archivo</button></div>
    <input type="hidden" name="clave" value="${esc(clave)}">
  </form>`);
}

function dialogoListas(clave) {
  const it = indice.get(clave);
  if (!it) return;
  const nombres = Object.keys(estado.listas);
  abrirDialogo(`<form class="dlg" id="formListas">
    <div class="cab"><h2>Añadir a una lista</h2><button type="button" class="icono-btn" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
    <p class="meta">${esc(ficha(it).titulo)}</p>
    ${nombres.length ? `<div class="casillas">${nombres.map(n => `<label><input type="checkbox" name="lista" value="${esc(n)}"${estado.listas[n].includes(clave) ? ' checked' : ''}> ${esc(n)}</label>`).join('')}</div>` : '<p class="meta">Aún no tienes listas.</p>'}
    <label class="campo">Nueva lista<input type="text" name="nueva" maxlength="60" placeholder="Por ejemplo: Para conducir"></label>
    <div class="botones"><button class="boton" type="submit">Guardar</button></div>
    <input type="hidden" name="clave" value="${esc(clave)}">
  </form>`);
}

function dialogoNuevaLista() {
  abrirDialogo(`<form class="dlg" id="formNuevaLista">
    <div class="cab"><h2>Nueva lista</h2><button type="button" class="icono-btn" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
    <label class="campo">Nombre<input type="text" name="nombre" maxlength="60" required placeholder="Por ejemplo: Domingo tranquilo" autofocus></label>
    <div class="botones"><button class="boton" type="submit">Crear</button></div>
  </form>`);
}

function dialogoAjustes() {
  const nVideos = biblioteca.filter(i => i.tipo === 'video').length;
  const nAudios = biblioteca.length - nVideos;
  abrirDialogo(`<div class="dlg">
    <div class="cab"><h2>Ajustes y copia</h2><button class="icono-btn" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
    <h3>Tu biblioteca</h3>
    <p class="meta">${carpeta ? `Carpeta «${esc(carpeta.nombre)}»` : carpetaPendiente ? `Carpeta guardada «${esc(carpetaPendiente.name)}» (pendiente de permiso)` : 'Sin carpeta guardada'} · ${nVideos} vídeos · ${nAudios} audios</p>
    <div class="botones">
      <button class="boton-sec" data-accion="carpeta">📁 Elegir carpeta</button>
      <button class="boton-sec" data-accion="archivos">Añadir archivos</button>
      ${carpeta || carpetaPendiente ? '<button class="boton-sec" data-accion="olvidar">Olvidar carpeta</button>' : ''}
    </div>
    <h3>Copia de tus datos</h3>
    <p class="meta">Progreso, favoritos, listas e historial y fichas en un archivo .json, para pasarlos a otro aparato. No incluye tus vídeos ni tu música.</p>
    <div class="botones">
      <button class="boton-sec" data-accion="exportar">⬇ Guardar copia</button>
      <button class="boton-sec" data-accion="importar">⬆ Abrir copia</button>
    </div>
    <h3>Limpiar</h3>
    <div class="botones">
      <button class="boton-sec" data-accion="borrar-portadas">Borrar portadas generadas</button>
      <button class="boton-sec" data-accion="borrar-todo">Borrar todo lo de esta app</button>
    </div>
    ${PRIVACIDAD}
    <p class="meta" style="font-size:13px">Formatos: lo que reproduzca tu navegador (MP4/H.264, WebM, MP3, M4A, OGG, FLAC, WAV…). Algunos MKV o vídeos en HEVC no se ven en todos los navegadores: para esos, VLC.</p>
  </div>`);
}

/* ─────────────────────────── Vídeo ─────────────────────────── */

let videoActual = null;
let urlVideo = null;
let urlsSubs = [];
let ultimoGuardado = 0;
let cuentaAtras = null;

async function obtenerArchivo(ruta) {
  const a = archivos.get(ruta);
  if (!a) return null;
  try { return await a.obtener(); } catch { return null; }
}

function guardarProgresoVideo(forzar = false) {
  if (!videoActual || !(video.duration > 0)) return;
  const ahora = Date.now();
  if (!forzar && ahora - ultimoGuardado < 5000) return;
  ultimoGuardado = ahora;
  estado.progreso[videoActual.clave] = { t: video.currentTime, d: video.duration, at: ahora };
  guardar();
}

function avisoReproductor(html) {
  const el = $('#repAviso');
  el.innerHTML = html;
  el.hidden = !html;
}

const IDIOMAS = { es: 'Español', spa: 'Español', en: 'Inglés', eng: 'Inglés', fr: 'Francés', it: 'Italiano', pt: 'Portugués', de: 'Alemán', ast: 'Asturiano', ca: 'Catalán', gl: 'Gallego', eu: 'Euskera' };
function etiquetaSubtitulo(nombre) {
  const id = N.idiomaSubtitulo(nombre);
  if (IDIOMAS[id]) return IDIOMAS[id];
  const base = N.sinExtension(nombre);
  return base.length > 22 ? base.slice(0, 21) + '…' : base;
}

async function ponerSubtitulo(nombre, texto, activar) {
  const url = URL.createObjectURL(new Blob([N.srtAVtt(texto)], { type: 'text/vtt' }));
  urlsSubs.push(url);
  const track = document.createElement('track');
  track.kind = 'subtitles';
  track.label = etiquetaSubtitulo(nombre);
  track.srclang = N.idiomaSubtitulo(nombre) || 'es';
  track.src = url;
  video.appendChild(track);
  const opt = document.createElement('option');
  opt.value = String(video.textTracks.length - 1);
  opt.textContent = etiquetaSubtitulo(nombre);
  $('#repSubs').appendChild(opt);
  if (activar) { $('#repSubs').value = opt.value; elegirSubtitulo(); }
}

function elegirSubtitulo() {
  const sel = Number($('#repSubs').value);
  [...video.textTracks].forEach((t, i) => { t.mode = i === sel ? 'showing' : 'disabled'; });
  estado.ajustes.subtitulos = sel >= 0;
  guardar();
}

async function reproducirVideo(clave, desdeInicio = false) {
  const it = indice.get(clave);
  if (!it) return;
  const file = await obtenerArchivo(it.ruta);
  if (!file) { avisar('No encuentro ese archivo: vuelve a elegir la carpeta.'); return; }
  cerrarDialogo();
  if (!audio.paused) audio.pause();
  guardarProgresoVideo(true);
  limpiarVideo();
  videoActual = ficha(it);
  urlVideo = URL.createObjectURL(file);
  $('#repTitulo').textContent = videoActual.titulo;
  $('#repSubs').innerHTML = '<option value="-1">Sin subtítulos</option>';
  $('#repVelocidad').value = String(estado.ajustes.velocidad);
  video.volume = estado.ajustes.volumen;
  video.src = urlVideo;
  const reproductor = $('#reproductor');
  if (reproductor.hidden) { reproductor.hidden = false; history.pushState({ reproductor: true }, ''); }
  document.body.style.overflow = 'hidden';
  for (const [i, ruta] of it.subtitulos.entries()) {
    const f = await obtenerArchivo(ruta);
    if (f) await ponerSubtitulo(f.name, await f.text(), i === 0 && estado.ajustes.subtitulos);
  }
  video.onloadedmetadata = () => {
    video.playbackRate = estado.ajustes.velocidad;
    const p = estado.progreso[clave];
    const desde = desdeInicio ? 0 : N.puntoDeReanudacion(p);
    if (desde > 0) {
      video.currentTime = desde;
      avisoReproductor(`Seguimos en ${N.formatoTiempo(desde)} <button class="boton-sec" data-accion="rep-inicio">Desde el principio</button>`);
      setTimeout(() => { if ($('#repAviso').textContent.startsWith('Seguimos')) avisoReproductor(''); }, 6000);
    }
  };
  estado.historial = N.registrarHistorial(estado.historial, clave);
  guardar();
  video.play().catch(() => {});
  video.focus();
}

function limpiarVideo() {
  clearInterval(cuentaAtras); cuentaAtras = null;
  avisoReproductor('');
  video.pause();
  video.removeAttribute('src');
  for (const t of [...video.querySelectorAll('track')]) t.remove();
  video.load();
  if (urlVideo) URL.revokeObjectURL(urlVideo);
  for (const u of urlsSubs) URL.revokeObjectURL(u);
  urlVideo = null; urlsSubs = [];
}

function cerrarReproductor(desdeHistorial = false) {
  if ($('#reproductor').hidden) return;
  guardarProgresoVideo(true);
  limpiarVideo();
  videoActual = null;
  $('#reproductor').hidden = true;
  document.body.style.overflow = '';
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  if (!desdeHistorial && history.state?.reproductor) history.back();
  render();
}

video.addEventListener('timeupdate', () => guardarProgresoVideo());
video.addEventListener('pause', () => guardarProgresoVideo(true));
video.addEventListener('volumechange', () => { estado.ajustes.volumen = video.volume; });
video.addEventListener('ended', () => {
  guardarProgresoVideo(true);
  const sig = videoActual && N.siguienteEpisodio(biblioteca, videoActual);
  if (!sig) { avisoReproductor('Fin. <button class="boton-sec" data-accion="rep-cerrar">Volver</button>'); return; }
  let s = 10;
  const pintar = () => avisoReproductor(`Siguiente: <b>${esc(ficha(sig).titulo)}</b> en ${s} s <button class="boton" data-accion="ver" data-clave="${esc(sig.clave)}">Ver ya</button><button class="boton-sec" data-accion="rep-cancelar">Cancelar</button>`);
  pintar();
  cuentaAtras = setInterval(() => {
    s -= 1;
    if (s <= 0) { clearInterval(cuentaAtras); cuentaAtras = null; reproducirVideo(sig.clave); } else pintar();
  }, 1000);
});
video.addEventListener('error', () => {
  if (!video.getAttribute('src')) return;
  avisoReproductor(`Tu navegador no puede reproducir este archivo (${esc(N.extension(videoActual?.nombre || '').toUpperCase() || 'formato desconocido')}). Prueba con MP4 o WebM, o ábrelo con VLC. <button class="boton-sec" data-accion="rep-cerrar">Volver</button>`);
});
$('#repCerrar').addEventListener('click', () => cerrarReproductor());
$('#repVelocidad').addEventListener('change', e => { video.playbackRate = Number(e.target.value); estado.ajustes.velocidad = Number(e.target.value); guardar(); });
$('#repSubs').addEventListener('change', elegirSubtitulo);
$('#repSubArchivo').addEventListener('change', async e => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (f) { await ponerSubtitulo(f.name, await f.text(), true); avisar(`Subtítulos «${f.name}» puestos.`); }
});
window.addEventListener('popstate', () => { if (!$('#reproductor').hidden) cerrarReproductor(true); });

/* ─────────────────────────── Audio ─────────────────────────── */

const cola = { claves: [], original: [], i: -1, aleatorio: false, repetir: 'no' };
let urlAudio = null;
let pistaActual = null;
let ultimoGuardadoAudio = 0;
const recuerdaPosicion = it => it && (it.seccion === 'podcast' || audio.duration > 600);

function itemsContexto(contexto) {
  if (contexto === 'musica') return listaAudio('musica');
  if (contexto === 'podcast') return listaAudio('podcast');
  if (contexto === 'historial') return estado.historial.map(h => indice.get(h.clave)).filter(it => it && it.tipo === 'audio').map(ficha);
  if (contexto === 'busqueda') return N.buscar(fichas(it => it.tipo === 'audio'), ui.consulta);
  return [];
}

function tocar(claves, desde = 0) {
  cola.original = claves.slice();
  if (cola.aleatorio) {
    const primera = claves[desde];
    cola.claves = [primera, ...N.barajar(claves.filter((_, j) => j !== desde))];
    cola.i = 0;
  } else { cola.claves = claves.slice(); cola.i = desde; }
  cargarPista();
}

function guardarProgresoAudio(forzar = false) {
  if (!pistaActual || !recuerdaPosicion(pistaActual) || !(audio.duration > 0)) return;
  const ahora = Date.now();
  if (!forzar && ahora - ultimoGuardadoAudio < 5000) return;
  ultimoGuardadoAudio = ahora;
  estado.progreso[pistaActual.clave] = { t: audio.currentTime, d: audio.duration, at: ahora };
  guardar();
}

async function cargarPista() {
  const clave = cola.claves[cola.i];
  const it = indice.get(clave);
  if (!it) return;
  const file = await obtenerArchivo(it.ruta);
  if (!file) { avisar('No encuentro ese archivo: vuelve a elegir la carpeta.'); return; }
  guardarProgresoAudio(true);
  if (urlAudio) URL.revokeObjectURL(urlAudio);
  urlAudio = URL.createObjectURL(file);
  pistaActual = ficha(it);
  audio.src = urlAudio;
  audio.volume = estado.ajustes.volumen;
  audio.onloadedmetadata = () => {
    const desde = recuerdaPosicion(pistaActual) ? N.puntoDeReanudacion(estado.progreso[clave]) : 0;
    if (desde > 0) { audio.currentTime = desde; avisar(`Seguimos en ${N.formatoTiempo(desde)}`); }
    $('#abTotal').textContent = N.formatoTiempo(audio.duration);
  };
  audio.play().catch(() => {});
  estado.historial = N.registrarHistorial(estado.historial, clave);
  guardar();
  $('#audioBar').hidden = false;
  document.body.classList.add('con-audio');
  $('#abTitulo').textContent = pistaActual.titulo;
  $('#abArtista').textContent = [pistaActual.artista, pistaActual.album].filter(Boolean).join(' · ') || (pistaActual.seccion === 'podcast' ? 'Podcast' : 'Música');
  const portada = $('#abPortada');
  portada.textContent = pistaActual.seccion === 'podcast' ? '◉' : '♪';
  urlPortada(it).then(url => { if (url && pistaActual?.clave === clave) portada.innerHTML = `<img src="${esc(url)}" alt="">`; });
  pintarBarraAudio();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: pistaActual.titulo, artist: pistaActual.artista || '', album: pistaActual.album || 'Aburrimiento TV' });
  }
  render();
}

function pintarBarraAudio() {
  $('#abPlay').textContent = audio.paused ? '▶' : '❚❚';
  const fav = pistaActual && esFav(pistaActual.clave);
  $('#abFav').textContent = fav ? '♥' : '♡';
  $('#abFav').setAttribute('aria-pressed', String(!!fav));
  $('#abAleatorio').setAttribute('aria-pressed', String(cola.aleatorio));
  const rep = $('#abRepetir');
  rep.dataset.modo = cola.repetir;
  rep.textContent = cola.repetir === 'uno' ? '↻¹' : '↻';
  rep.setAttribute('aria-pressed', String(cola.repetir !== 'no'));
  rep.setAttribute('aria-label', `Repetir: ${{ no: 'no', todo: 'toda la cola', uno: 'esta canción' }[cola.repetir]}`);
}

function siguientePista() {
  const i = N.siguienteIndice(cola.claves.length, cola.i, cola.repetir === 'uno' ? 'todo' : cola.repetir);
  if (i < 0) { audio.pause(); pintarBarraAudio(); return; }
  cola.i = i; cargarPista();
}
function anteriorPista() {
  if (audio.currentTime > 4) { audio.currentTime = 0; return; }
  cola.i = N.anteriorIndice(cola.claves.length, cola.i, cola.repetir);
  cargarPista();
}

audio.addEventListener('timeupdate', () => {
  if (audio.duration > 0) $('#abBarra').value = String(Math.round((audio.currentTime / audio.duration) * 1000));
  $('#abActual').textContent = N.formatoTiempo(audio.currentTime);
  guardarProgresoAudio();
});
audio.addEventListener('play', () => { pintarBarraAudio(); render(); });
audio.addEventListener('pause', () => { guardarProgresoAudio(true); pintarBarraAudio(); render(); });
audio.addEventListener('ended', () => {
  guardarProgresoAudio(true);
  if (cola.repetir === 'uno') { audio.currentTime = 0; audio.play().catch(() => {}); return; }
  siguientePista();
});
audio.addEventListener('error', () => { if (audio.getAttribute('src')) avisar('Este audio no se puede reproducir en tu navegador.'); });
$('#abPlay').addEventListener('click', () => { audio.paused ? audio.play().catch(() => {}) : audio.pause(); });
$('#abSiguiente').addEventListener('click', siguientePista);
$('#abAnterior').addEventListener('click', anteriorPista);
$('#abBarra').addEventListener('input', e => { if (audio.duration > 0) audio.currentTime = (Number(e.target.value) / 1000) * audio.duration; });
$('#abFav').addEventListener('click', () => { if (pistaActual) alternarFav(pistaActual.clave); });
$('#abAleatorio').addEventListener('click', () => {
  cola.aleatorio = !cola.aleatorio;
  const actual = cola.claves[cola.i];
  if (actual) {
    if (cola.aleatorio) { cola.claves = [actual, ...N.barajar(cola.original.filter(c => c !== actual))]; cola.i = 0; }
    else { cola.claves = cola.original.slice(); cola.i = Math.max(0, cola.claves.indexOf(actual)); }
  }
  pintarBarraAudio();
  avisar(cola.aleatorio ? 'Aleatorio activado' : 'Aleatorio desactivado');
});
$('#abRepetir').addEventListener('click', () => {
  cola.repetir = { no: 'todo', todo: 'uno', uno: 'no' }[cola.repetir];
  pintarBarraAudio();
  avisar({ no: 'Sin repetir', todo: 'Repetir toda la cola', uno: 'Repetir esta canción' }[cola.repetir]);
});
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  try {
    ms.setActionHandler('play', () => audio.play());
    ms.setActionHandler('pause', () => audio.pause());
    ms.setActionHandler('nexttrack', siguientePista);
    ms.setActionHandler('previoustrack', anteriorPista);
  } catch { /* navegador sin alguna acción */ }
}

/* ─────────────────────────── Acciones ─────────────────────────── */

function alternarFav(clave) {
  const i = estado.favoritos.indexOf(clave);
  if (i >= 0) estado.favoritos.splice(i, 1); else estado.favoritos.unshift(clave);
  guardar();
  avisar(i >= 0 ? 'Quitado de favoritos' : 'Añadido a favoritos');
  pintarBarraAudio();
  if (dialogo.open && dialogo.querySelector('[data-accion="ver"]')) dialogoVideo(clave);
  render();
}

function sorpresa() {
  const opciones = fichas(it => it.tipo === 'video').filter(v => N.estadoProgreso(estado.progreso[v.clave]) !== 'visto');
  const lista = opciones.length ? opciones : fichas(it => it.tipo === 'video');
  if (!lista.length) return;
  const elegido = lista[Math.floor(Math.random() * lista.length)];
  dialogoVideo(elegido.clave);
}

function exportar() {
  const datos = { app: 'aburrimiento-tv', exportado: new Date().toISOString(), ...estado };
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = `aburrimiento-tv-copia-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  avisar('Copia guardada en Descargas.');
}

async function importar(file) {
  try {
    const bruto = JSON.parse(await file.text());
    if (bruto?.app !== 'aburrimiento-tv') throw new Error('no es una copia');
    const nuevo = N.validarEstado(bruto);
    const resumen = `${Object.keys(nuevo.progreso).length} progresos, ${nuevo.favoritos.length} favoritos, ${Object.keys(nuevo.listas).length} listas y ${Object.keys(nuevo.meta).length} fichas`;
    if (!confirm(`La copia trae ${resumen}. ¿Sustituir lo que hay en este aparato?`)) return;
    estado = nuevo; guardar(); cerrarDialogo(); render();
    avisar('Copia cargada.');
  } catch { avisar('Ese archivo no es una copia de Aburrimiento TV.'); }
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-accion]');
  if (!el) return;
  const { accion, clave, contexto, valor } = el.dataset;
  switch (accion) {
    case 'carpeta': cerrarDialogo(); return elegirCarpeta();
    case 'archivos': cerrarDialogo(); return $('#entradaArchivos').click();
    case 'reabrir': return reabrirCarpeta();
    case 'olvidar': cerrarDialogo(); return olvidarCarpeta();
    case 'abrir': return dialogoVideo(clave);
    case 'serie': return dialogoSerie(el.dataset.serie);
    case 'ver': return reproducirVideo(clave);
    case 'ver-inicio': return reproducirVideo(clave, true);
    case 'rep-inicio': video.currentTime = 0; return avisoReproductor('');
    case 'rep-cerrar': return cerrarReproductor();
    case 'rep-cancelar': clearInterval(cuentaAtras); cuentaAtras = null; return avisoReproductor('Fin. <button class="boton-sec" data-accion="rep-cerrar">Volver</button>');
    case 'cerrar': return cerrarDialogo();
    case 'fav': return alternarFav(clave);
    case 'editar': return dialogoEditar(clave);
    case 'restablecer': delete estado.meta[clave]; guardar(); cerrarDialogo(); render(); return avisar('Ficha restablecida.');
    case 'visto': case 'sin-ver': {
      if (accion === 'visto') estado.progreso[clave] = { t: 1, d: 1, at: Date.now() }; else delete estado.progreso[clave];
      guardar(); render(); return dialogoVideo(clave);
    }
    case 'sorpresa': return sorpresa();
    case 'filtro-video': ui.filtroVideo = valor; return render();
    case 'filtro-audio': ui.filtroAudio = valor; return render();
    case 'filtro-plat': ui.filtroPlat = valor; return render();
    case 'tocar': {
      if (cola.claves[cola.i] === clave && audio.getAttribute('src')) { audio.paused ? audio.play().catch(() => {}) : audio.pause(); return; }
      const items = itemsContexto(contexto);
      const claves = items.map(i => i.clave);
      const desde = Math.max(0, claves.indexOf(clave));
      return tocar(claves.length ? claves : [clave], claves.length ? desde : 0);
    }
    case 'todo': case 'aleatorio': {
      const claves = itemsContexto(contexto).map(i => i.clave);
      if (!claves.length) return;
      cola.aleatorio = accion === 'aleatorio';
      return tocar(claves, cola.aleatorio ? Math.floor(Math.random() * claves.length) : 0);
    }
    case 'a-lista': return dialogoListas(clave);
    case 'nueva-lista': return dialogoNuevaLista();
    case 'borrar-lista': {
      const n = ui.filtroAudio.slice(6);
      if (!confirm(`¿Borrar la lista «${n}»? Las canciones no se borran.`)) return;
      delete estado.listas[n]; ui.filtroAudio = 'todas'; guardar(); render(); return avisar('Lista borrada.');
    }
    case 'exportar': return exportar();
    case 'importar': return $('#entradaCopia').click();
    case 'borrar-portadas': await vaciar('portadas'); portadasURL.clear(); render(); generarFotogramas(); return avisar('Portadas borradas: las vuelvo a sacar.');
    case 'borrar-todo': {
      if (!confirm('Se borran progreso, favoritos, listas, fichas, portadas y la carpeta recordada de este aparato. Tus archivos no se tocan. ¿Seguir?')) return;
      try { localStorage.removeItem(CLAVE_LS); } catch { /* nada */ }
      await vaciar('portadas'); await vaciar('carpetas');
      location.reload();
      return;
    }
  }
});

document.addEventListener('submit', e => {
  const form = e.target;
  e.preventDefault();
  const d = new FormData(form);
  if (form.id === 'formFicha') {
    const clave = d.get('clave');
    const it = indice.get(clave);
    const titulo = String(d.get('titulo') || '').trim();
    const m = {};
    if (titulo && titulo !== it?.titulo) m.titulo = titulo;
    if (d.get('genero')) m.genero = String(d.get('genero'));
    if (String(d.get('sinopsis') || '').trim()) m.sinopsis = String(d.get('sinopsis'));
    estado = N.validarEstado({ ...estado, meta: { ...estado.meta, [clave]: m } });
    guardar(); render(); dialogoVideo(clave);
    avisar('Ficha guardada.');
  } else if (form.id === 'formListas') {
    const clave = d.get('clave');
    const marcadas = new Set(d.getAll('lista').map(String));
    const nueva = String(d.get('nueva') || '').trim().slice(0, 60);
    if (nueva) { estado.listas[nueva] = estado.listas[nueva] || []; marcadas.add(nueva); }
    for (const [n, claves] of Object.entries(estado.listas)) {
      const esta = claves.includes(clave);
      if (marcadas.has(n) && !esta) claves.push(clave);
      if (!marcadas.has(n) && esta) estado.listas[n] = claves.filter(c => c !== clave);
    }
    guardar(); cerrarDialogo(); render(); avisar('Listas actualizadas.');
  } else if (form.id === 'formNuevaLista') {
    const nombre = String(d.get('nombre') || '').trim().slice(0, 60);
    if (!nombre) return;
    estado.listas[nombre] = estado.listas[nombre] || [];
    ui.filtroAudio = `lista:${nombre}`;
    guardar(); cerrarDialogo(); render(); avisar(`Lista «${nombre}» creada.`);
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'selGenero') { ui.genero = e.target.value; render(); }
});

for (const id of ['entradaArchivos', 'entradaCarpeta']) {
  $(`#${id}`).addEventListener('change', async e => {
    const nuevos = desdeEntrada(e.target.files || []);
    e.target.value = '';
    if (!nuevos.length) { avisar('No he encontrado vídeos ni audios en lo que has elegido.'); return; }
    if (id === 'entradaCarpeta') { fuenteCarpeta = nuevos; carpeta = { nombre: (nuevos[0].ruta.split('/')[0] || 'carpeta'), handle: null }; }
    else fuenteSueltos = [...fuenteSueltos, ...nuevos];
    await construirBiblioteca();
    avisar(`${biblioteca.length} archivos listos.`);
  });
}
$('#entradaCopia').addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importar(f); });
$('#btnAjustes').addEventListener('click', dialogoAjustes);

let temporizadorBusqueda;
$('#buscar').addEventListener('input', e => {
  clearTimeout(temporizadorBusqueda);
  temporizadorBusqueda = setTimeout(() => { ui.consulta = e.target.value.trim(); render(); }, 150);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#reproductor').hidden && !dialogo.open) { e.preventDefault(); cerrarReproductor(); }
  if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') { e.preventDefault(); $('#buscar').focus(); }
});

function irA() {
  const v = location.hash.slice(1);
  ui.vista = ['inicio', 'video', 'musica', 'podcast', 'gratis'].includes(v) ? v : 'inicio';
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', irA);
window.addEventListener('pagehide', () => { guardarProgresoVideo(true); guardarProgresoAudio(true); });

/* ─────────────────────────── Arranque ─────────────────────────── */

(async function arrancar() {
  irA();
  try {
    const handle = await leer('carpetas', 'principal');
    if (handle && typeof handle.queryPermission === 'function') {
      const permiso = await handle.queryPermission({ mode: 'read' });
      if (permiso === 'granted') await cargarHandle(handle);
      else { carpetaPendiente = handle; render(); }
    }
  } catch { /* sin carpeta guardada */ }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
})();

// Para las pruebas automáticas
window.__aburrimiento = { get biblioteca() { return biblioteca; }, get estado() { return estado; }, get cola() { return cola; } };
