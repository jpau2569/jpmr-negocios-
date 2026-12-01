# Aburrimiento TV

Tu centro multimedia en el navegador. Tus **películas, series, música y podcasts**, con portadas, buscador, listas y «seguir donde lo dejé». Sin suscripciones, sin servidor y sin cuentas.

- En producción: `https://jpmr-negocios.vercel.app/aburrimiento-tv/app.html`
- Se instala como app (PWA) en el móvil y en el PC.

## Qué hace

| Pantalla | Qué tiene |
|---|---|
| **Inicio** | Seguir viendo, seguir escuchando, lo último de tu carpeta, favoritos, «🎲 Estoy aburrido: elige tú». |
| **Pelis y series** | Portadas, series agrupadas por temporada y episodio (`S01E02` o `1x02`), filtros (sin ver, a medias, favoritos, género), ficha editable (título, género y sinopsis). |
| **Reproductor** | Subtítulos `.srt`/`.vtt` (los empareja solo si se llaman igual que el vídeo; también `peli.es.srt`), velocidad, «seguir en 12:40», siguiente episodio con cuenta atrás de 10 s. |
| **Música** | Cola con anterior/siguiente, aleatorio, repetir (todo / una), favoritas, historial y listas propias. Controles en la pantalla de bloqueo (Media Session). |
| **Podcasts** | Los audios dentro de una carpeta con «podcast» en la ruta. Agrupados por programa y recuerdan por dónde ibas. |
| **Gratis y legal** | Servicios oficiales sin suscripción (RTVE Play, Pluto TV, Internet Archive…): qué ofrecen, si piden registro y dónde se usan. |

## Cómo organizar la carpeta (recomendado)

```
MiTele/
├── Pelis/
│   ├── Viaje a Covadonga (2020).mp4
│   ├── Viaje a Covadonga (2020).srt      ← subtítulos automáticos
│   └── poster.jpg                         ← portada de la carpeta
├── Series/Bosque/
│   ├── Bosque.S01E01.mp4
│   └── Bosque.S01E02.mp4
├── Musica/Artista/Disco/01 - Canción.mp3  ← artista y disco salen de las carpetas
└── Podcasts/Programa/Episodio 1.mp3
```

Si un vídeo no tiene imagen al lado (`mismo-nombre.jpg`, `poster.jpg`, `folder.jpg`, `cover.jpg`), la app saca un fotograma y lo guarda como portada.

## Privacidad

- Los archivos **se leen en el navegador y no se suben a ningún sitio**.
- En el aparato se guarda solo progreso, favoritos, listas, historial y fichas (`localStorage`, clave `aburrimiento_tv_v1`), y en IndexedDB la carpeta elegida y las portadas sacadas de fotogramas.
- ⚙ → «Guardar copia» descarga un `.json` (sin vídeos ni música) para pasar los datos a otro aparato.
- Es para contenido propio o que tengas derecho a ver. La pestaña «Gratis y legal» solo enlaza servicios oficiales.

## Navegadores

- **Chrome/Edge en PC**: «Elegir mi carpeta» la recuerda; al volver basta con pulsar «Volver a abrir…» (el navegador pide el permiso otra vez).
- **Móvil y Firefox/Safari**: hay que elegir carpeta o archivos en cada visita; el progreso, los favoritos y las listas sí se guardan.
- **Formatos**: lo que reproduzca el navegador (MP4/H.264, WebM, MP3, M4A, OGG, FLAC, WAV…). Algunos MKV o vídeos en HEVC no se ven en todos: para esos, VLC.
- **Ver en la tele grande**: con Chrome, «Enviar» (Cast) la pestaña; o instala un servidor como Jellyfin en el PC si quieres verlo desde la Smart TV sin el PC delante.

## Código

Módulos ES sin empaquetador, como el resto de PWAs del monorepo:

- `nucleo.js` — lógica pura: tipos de archivo, títulos y series a partir del nombre, SRT → VTT, progreso, búsqueda sin tildes, cola, historial y saneado del estado.
- `almacen.js` — `localStorage` + IndexedDB.
- `plataformas.js` — servicios legales (fecha de revisión dentro; las condiciones cambian).
- `app.js` — pantallas, reproductores y acciones. `app.html`, `styles.css`, `manifest.json`, `service-worker.js`.
- Iconos PNG: `node aburrimiento-tv/herramientas/generar-iconos.mjs`.

**Necesita servirse por HTTP** (módulos ES y service worker).

## Pruebas

```bash
node test/aburrimiento-tv.test.mjs      # núcleo, servicios legales y ficheros de la app
node test/aburrimiento-tv.ui.test.mjs   # Chromium real con vídeos, subtítulos, música y podcast creados con ffmpeg
```
