/* ═══════════════════════════════════════════════════════════════════
   ABURRIMIENTO TV — servicios oficiales y legales sin suscripción
   Solo servicios conocidos y legales. Las condiciones (registro,
   anuncios, catálogo, países) cambian: la app lo avisa y cada ficha
   enlaza a la web oficial para comprobarlo. No se enlaza nada pirata.
   Lista preparada el 1/12/2026, sin comprobar en vivo una por una.
   ═══════════════════════════════════════════════════════════════════ */

export const REVISADO = '1 de diciembre de 2026';

export const PLATAFORMAS = [
  {
    nombre: 'RTVE Play', url: 'https://www.rtve.es/play/', tipo: ['peliculas', 'series', 'documentales', 'radio', 'podcasts'],
    ofrece: 'Cine, series, documentales, programas de TVE y la radio de RNE, en directo y a la carta.',
    registro: 'No para ver la mayoría; una cuenta gratuita añade funciones como «Mi lista».',
    donde: 'Navegador, móvil, Smart TV.'
  },
  {
    nombre: 'Pluto TV', url: 'https://pluto.tv/', tipo: ['peliculas', 'series'],
    ofrece: 'Canales temáticos en directo y películas y series a la carta, con anuncios.',
    registro: 'No hace falta.',
    donde: 'Navegador, móvil, Smart TV y algunos dispositivos de streaming.'
  },
  {
    nombre: 'Rakuten TV (sección gratis)', url: 'https://www.rakuten.tv/es', tipo: ['peliculas', 'series'],
    ofrece: 'Una parte del catálogo gratis con anuncios; el resto es de alquiler o compra.',
    registro: 'Depende del contenido: compruébalo en la web.',
    donde: 'Navegador, móvil, Smart TV.'
  },
  {
    nombre: 'Atresplayer (parte gratuita)', url: 'https://www.atresplayer.com/', tipo: ['series', 'programas'],
    ofrece: 'Programas y series de Antena 3, laSexta y otros canales del grupo; lo premium es de pago.',
    registro: 'Para parte del catálogo te pide una cuenta gratuita.',
    donde: 'Navegador, móvil, Smart TV.'
  },
  {
    nombre: 'Mitele (parte gratuita)', url: 'https://www.mitele.es/', tipo: ['series', 'programas'],
    ofrece: 'Directos y programas de Telecinco, Cuatro y otros canales del grupo; hay una parte de pago.',
    registro: 'Para algunas funciones te pide cuenta: compruébalo.',
    donde: 'Navegador, móvil, Smart TV.'
  },
  {
    nombre: 'Internet Archive', url: 'https://archive.org/details/movies', tipo: ['peliculas', 'musica', 'podcasts'],
    ofrece: 'Películas antiguas de dominio público, grabaciones y audio con licencias libres.',
    registro: 'No para ver o escuchar.',
    donde: 'Navegador.'
  },
  {
    nombre: 'YouTube (canales oficiales)', url: 'https://www.youtube.com/', tipo: ['peliculas', 'musica', 'podcasts'],
    ofrece: 'Muchos estudios, distribuidoras, artistas y podcasts suben contenido oficial gratis.',
    registro: 'No para ver; con cuenta guardas listas.',
    donde: 'Navegador, móvil, Smart TV.',
    aviso: 'Fíjate en que el canal sea el oficial (verificado) del estudio o del artista.'
  },
  {
    nombre: 'Jamendo Music', url: 'https://www.jamendo.com/', tipo: ['musica'],
    ofrece: 'Música de artistas independientes con licencias Creative Commons.',
    registro: 'Compruébalo en la web: puede pedir cuenta para algunas funciones.',
    donde: 'Navegador y móvil.'
  },
  {
    nombre: 'Musopen', url: 'https://musopen.org/', tipo: ['musica'],
    ofrece: 'Música clásica grabada y liberada sin derechos de autor.',
    registro: 'Puede pedir cuenta para descargar; escuchar suele ser libre.',
    donde: 'Navegador.'
  },
  {
    nombre: 'iVoox', url: 'https://www.ivoox.com/', tipo: ['podcasts'],
    ofrece: 'Podcasts en español; la mayoría gratis, algunos de pago.',
    registro: 'No para escuchar; con cuenta te suscribes a programas.',
    donde: 'Navegador y móvil.'
  },
  {
    nombre: 'Tu biblioteca pública (eBiblio)', url: 'https://ebiblio.es/', tipo: ['libros', 'audiolibros'],
    ofrece: 'Préstamo digital de libros y audiolibros de las bibliotecas públicas.',
    registro: 'Sí: el carné de tu biblioteca pública (es gratis).',
    donde: 'Navegador y app.'
  }
];

export const FILTROS = [
  ['todo', 'Todo'], ['peliculas', 'Películas'], ['series', 'Series y TV'],
  ['musica', 'Música'], ['podcasts', 'Podcasts'], ['radio', 'Radio'], ['audiolibros', 'Libros']
];
