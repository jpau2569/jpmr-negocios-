/* ═══════════════════════════════════════════════════════════════════
   ABURRIMIENTO TV — núcleo puro (sin DOM ni almacenamiento)
   Todo lo que se puede probar con Node: tipos de archivo, títulos a
   partir del nombre, series, subtítulos SRT → VTT, progreso para
   «seguir donde lo dejé», búsqueda sin tildes, cola de reproducción,
   historial y saneado del estado guardado.
   ═══════════════════════════════════════════════════════════════════ */

export const EXT_VIDEO = ['mp4', 'm4v', 'webm', 'mkv', 'mov', 'ogv'];
export const EXT_AUDIO = ['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac', 'weba'];
export const EXT_SUB = ['srt', 'vtt'];
export const EXT_IMG = ['jpg', 'jpeg', 'png', 'webp'];

/** Nombres de portada de carpeta, como hacen Jellyfin o Kodi. */
export const PORTADAS_CARPETA = ['poster', 'folder', 'cover', 'portada', 'caratula', 'carátula'];

export const GENEROS = [
  'Acción', 'Animación', 'Aventura', 'Ciencia ficción', 'Comedia', 'Documental',
  'Drama', 'Familiar', 'Fantasía', 'Musical', 'Romance', 'Suspense', 'Terror',
  'Vídeos de casa', 'Otro'
];

export function extension(nombre = '') {
  const m = /\.([a-z0-9]{1,5})$/i.exec(String(nombre));
  return m ? m[1].toLowerCase() : '';
}

export function sinExtension(nombre = '') {
  return String(nombre).replace(/\.[a-z0-9]{1,5}$/i, '');
}

/** 'video' | 'audio' | 'subtitulo' | 'imagen' | null */
export function tipoArchivo(nombre) {
  const e = extension(nombre);
  if (EXT_VIDEO.includes(e)) return 'video';
  if (EXT_AUDIO.includes(e)) return 'audio';
  if (EXT_SUB.includes(e)) return 'subtitulo';
  if (EXT_IMG.includes(e)) return 'imagen';
  return null;
}

/** Un audio cuya ruta menciona «podcast» va a Podcasts; el resto, a Música. */
export function seccionAudio(ruta = '') {
  return /podcast|episodio|programa/i.test(String(ruta)) ? 'podcast' : 'musica';
}

const BASURA = /\b(1080p|720p|480p|2160p|4k|uhd|hdr|x264|x265|h264|h265|hevc|bluray|brrip|bdrip|webrip|web-dl|webdl|dvdrip|hdtv|aac|ac3|dts|xvid|divx|proper|repack|extended|remastered|castellano|spanish|esp|vose|dual|multi)\b.*$/i;

/**
 * Del nombre de archivo a algo legible.
 * «La.Casa.S01E02.1080p.mkv» → { titulo: 'La Casa', serie: 'La Casa', temporada: 1, episodio: 2 }
 * «Mi película (2019).mp4»   → { titulo: 'Mi película', anio: 2019 }
 */
export function limpiarTitulo(nombre = '') {
  let base = sinExtension(String(nombre).split(/[\\/]/).pop());
  base = base.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();

  const out = { titulo: '', anio: null, serie: null, temporada: null, episodio: null };

  const ep = /^(.*?)[\s-]*\b(?:s(\d{1,2})\s*e(\d{1,3})|(\d{1,2})x(\d{1,3}))\b(.*)$/i.exec(base);
  if (ep) {
    const serie = limpiarRestos(ep[1]);
    out.temporada = Number(ep[2] ?? ep[4]);
    out.episodio = Number(ep[3] ?? ep[5]);
    if (serie) {
      out.serie = serie;
      const resto = limpiarRestos(ep[6].replace(/^[\s-]+/, ''));
      out.titulo = resto ? `${serie} · ${resto}` : `${serie} · T${out.temporada} E${out.episodio}`;
      return out;
    }
  }

  const anio = /^(.*?)[\s(\[]+((?:19|20)\d{2})[\s)\]]*(.*)$/.exec(base);
  if (anio && limpiarRestos(anio[1])) {
    out.anio = Number(anio[2]);
    out.titulo = limpiarRestos(anio[1]);
    return out;
  }
  out.titulo = limpiarRestos(base) || base || 'Sin título';
  return out;
}

function limpiarRestos(t = '') {
  return String(t).replace(BASURA, '').replace(/[\s\-–([]+$/g, '').replace(/^[\s\-–)\]]+/, '').trim();
}

/** Clave estable de un archivo: su ruta dentro de la biblioteca + tamaño. */
export function claveArchivo(ruta = '', tamano = 0) {
  return `${String(ruta).normalize('NFC').toLowerCase()}|${Number(tamano) || 0}`;
}

/** Subtítulos SRT → WebVTT (lo único que entiende <track>). */
export function srtAVtt(texto = '') {
  const limpio = String(texto).replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  if (/^WEBVTT/.test(limpio)) return limpio + '\n';
  const bloques = limpio.split(/\n{2,}/).map(bloque => {
    const lineas = bloque.split('\n');
    if (/^\d+$/.test(lineas[0]?.trim() ?? '') && /-->/.test(lineas[1] ?? '')) lineas.shift();
    if (lineas[0]) lineas[0] = lineas[0].replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return lineas.join('\n');
  }).filter(b => /-->/.test(b));
  return 'WEBVTT\n\n' + bloques.join('\n\n') + '\n';
}

export function formatoTiempo(seg) {
  const s = Math.max(0, Math.floor(Number(seg) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const dd = n => String(n).padStart(2, '0');
  return h ? `${h}:${dd(m)}:${dd(r)}` : `${m}:${dd(r)}`;
}

/** 'nuevo' | 'empezado' | 'visto' */
export function estadoProgreso(p) {
  if (!p || !(p.d > 0) || !(p.t > 0)) return 'nuevo';
  if (p.t / p.d >= 0.92 || p.d - p.t <= 30) return 'visto';
  if (p.t < 10) return 'nuevo';
  return 'empezado';
}

export function porcentaje(p) {
  if (!p || !(p.d > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((p.t / p.d) * 100)));
}

/** Desde dónde seguir: 3 s antes de donde lo dejó, o desde el principio si ya lo vio. */
export function puntoDeReanudacion(p) {
  return estadoProgreso(p) === 'empezado' ? Math.max(0, p.t - 3) : 0;
}

export function normalizar(texto = '') {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Busca en título, serie, género, sinopsis y ruta. Todas las palabras deben aparecer. */
export function buscar(items, consulta) {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return items.slice();
  return items.filter(it => {
    const pajar = normalizar([it.titulo, it.serie, it.genero, it.sinopsis, it.artista, it.ruta].filter(Boolean).join(' '));
    return palabras.every(p => pajar.includes(p));
  });
}

/** Fisher-Yates sin tocar el original. */
export function barajar(lista, azar = Math.random) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Siguiente posición de la cola.
 * repetir: 'no' | 'todo' | 'uno'. Devuelve -1 si se acaba.
 */
export function siguienteIndice(longitud, indice, repetir = 'no') {
  if (!longitud) return -1;
  if (repetir === 'uno') return indice;
  if (indice + 1 < longitud) return indice + 1;
  return repetir === 'todo' ? 0 : -1;
}

export function anteriorIndice(longitud, indice, repetir = 'no') {
  if (!longitud) return -1;
  if (indice - 1 >= 0) return indice - 1;
  return repetir === 'todo' ? longitud - 1 : 0;
}

/** Añade al principio, sin duplicados, con tope. */
export function registrarHistorial(historial, clave, ahora = Date.now(), max = 200) {
  const resto = (historial || []).filter(h => h.clave !== clave);
  return [{ clave, at: ahora }, ...resto].slice(0, max);
}

/**
 * Agrupa los vídeos con serie/temporada/episodio en series ordenadas.
 * Devuelve { series: [{ nombre, episodios: [...] }], sueltos: [...] }.
 */
export function agruparSeries(videos) {
  const mapa = new Map();
  const sueltos = [];
  for (const v of videos) {
    if (v.serie) {
      const k = normalizar(v.serie);
      if (!mapa.has(k)) mapa.set(k, { nombre: v.serie, episodios: [] });
      mapa.get(k).episodios.push(v);
    } else sueltos.push(v);
  }
  const series = [...mapa.values()].map(s => ({
    ...s,
    episodios: s.episodios.sort((a, b) => (a.temporada - b.temporada) || (a.episodio - b.episodio))
  })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return { series, sueltos };
}

/** El siguiente episodio de la misma serie, o null. */
export function siguienteEpisodio(videos, actual) {
  if (!actual?.serie) return null;
  const { series } = agruparSeries(videos);
  const s = series.find(x => normalizar(x.nombre) === normalizar(actual.serie));
  if (!s) return null;
  const i = s.episodios.findIndex(e => e.clave === actual.clave);
  return i >= 0 && i + 1 < s.episodios.length ? s.episodios[i + 1] : null;
}

function carpetaDe(ruta = '') {
  const partes = String(ruta).split('/');
  partes.pop();
  return partes.join('/');
}

/**
 * Empareja cada vídeo/audio con sus acompañantes en la misma carpeta:
 * subtítulos con el mismo nombre (también «peli.es.srt») y portada
 * (mismo nombre .jpg, o poster/folder/cover.jpg de la carpeta).
 * Entrada: [{ ruta, nombre }] — Salida: Map(ruta → { subtitulos: [ruta], portada: ruta|null })
 */
export function emparejarAcompanantes(archivos) {
  const porCarpeta = new Map();
  for (const a of archivos) {
    const c = carpetaDe(a.ruta);
    if (!porCarpeta.has(c)) porCarpeta.set(c, []);
    porCarpeta.get(c).push(a);
  }
  const res = new Map();
  for (const [, lista] of porCarpeta) {
    const subs = lista.filter(a => tipoArchivo(a.nombre) === 'subtitulo');
    const imgs = lista.filter(a => tipoArchivo(a.nombre) === 'imagen');
    const portadaCarpeta = imgs.find(i => PORTADAS_CARPETA.includes(normalizar(sinExtension(i.nombre))))
      || imgs.find(i => PORTADAS_CARPETA.includes(sinExtension(i.nombre).toLowerCase()));
    for (const m of lista) {
      const t = tipoArchivo(m.nombre);
      if (t !== 'video' && t !== 'audio') continue;
      const base = normalizar(sinExtension(m.nombre));
      const subtitulos = subs
        .filter(s => { const b = normalizar(sinExtension(s.nombre)); return b === base || b.startsWith(base + '.'); })
        .map(s => s.ruta);
      const propia = imgs.find(i => normalizar(sinExtension(i.nombre)) === base);
      res.set(m.ruta, { subtitulos, portada: (propia || portadaCarpeta)?.ruta ?? null });
    }
  }
  return res;
}

/** Idioma de un subtítulo por su nombre: «peli.es.srt» → 'es'. */
export function idiomaSubtitulo(nombre = '') {
  const m = /\.([a-z]{2,3})\.(srt|vtt)$/i.exec(String(nombre));
  return m ? m[1].toLowerCase() : '';
}

const ESTADO_VACIO = () => ({ version: 1, progreso: {}, favoritos: [], listas: {}, historial: [], meta: {}, ajustes: { volumen: 1, velocidad: 1, subtitulos: true } });

/** Sanea lo que venga de localStorage o de una copia: nunca rompe la app. */
export function validarEstado(bruto) {
  const e = ESTADO_VACIO();
  if (!bruto || typeof bruto !== 'object') return e;
  if (bruto.progreso && typeof bruto.progreso === 'object') {
    for (const [k, v] of Object.entries(bruto.progreso)) {
      const t = Number(v?.t), d = Number(v?.d), at = Number(v?.at) || 0;
      if (typeof k === 'string' && Number.isFinite(t) && Number.isFinite(d) && t >= 0 && d > 0) e.progreso[k] = { t, d, at };
    }
  }
  if (Array.isArray(bruto.favoritos)) e.favoritos = [...new Set(bruto.favoritos.filter(x => typeof x === 'string'))].slice(0, 5000);
  if (bruto.listas && typeof bruto.listas === 'object') {
    for (const [nombre, claves] of Object.entries(bruto.listas)) {
      const n = String(nombre).trim().slice(0, 60);
      if (n && Array.isArray(claves)) e.listas[n] = claves.filter(x => typeof x === 'string').slice(0, 2000);
    }
  }
  if (Array.isArray(bruto.historial)) {
    e.historial = bruto.historial
      .filter(h => h && typeof h.clave === 'string' && Number.isFinite(Number(h.at)))
      .map(h => ({ clave: h.clave, at: Number(h.at) })).slice(0, 200);
  }
  if (bruto.meta && typeof bruto.meta === 'object') {
    for (const [k, v] of Object.entries(bruto.meta)) {
      if (!v || typeof v !== 'object') continue;
      const m = {};
      if (typeof v.titulo === 'string' && v.titulo.trim()) m.titulo = v.titulo.trim().slice(0, 120);
      if (typeof v.genero === 'string' && GENEROS.includes(v.genero)) m.genero = v.genero;
      if (typeof v.sinopsis === 'string' && v.sinopsis.trim()) m.sinopsis = v.sinopsis.trim().slice(0, 1500);
      if (Object.keys(m).length) e.meta[k] = m;
    }
  }
  if (bruto.ajustes && typeof bruto.ajustes === 'object') {
    const vol = Number(bruto.ajustes.volumen), vel = Number(bruto.ajustes.velocidad);
    if (vol >= 0 && vol <= 1) e.ajustes.volumen = vol;
    if ([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(vel)) e.ajustes.velocidad = vel;
    if (typeof bruto.ajustes.subtitulos === 'boolean') e.ajustes.subtitulos = bruto.ajustes.subtitulos;
  }
  return e;
}

export function estadoVacio() { return ESTADO_VACIO(); }

/** «Seguir viendo»: empezados, el más reciente primero. */
export function seguirViendo(items, progreso, max = 12) {
  return items
    .filter(it => estadoProgreso(progreso[it.clave]) === 'empezado')
    .sort((a, b) => (progreso[b.clave].at || 0) - (progreso[a.clave].at || 0))
    .slice(0, max);
}
