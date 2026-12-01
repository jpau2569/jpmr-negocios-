# Conector de guías de Pau (MCP público) — diseño

Fecha: 2026-12-01 · Estado: aprobado por Pau (2026-12-01)

## 1. Intención y porqué

Pau vio el conector de Bruno Builders (`https://mcp.bruno.builders/mcp`): una dirección que cualquiera pega una vez en Claude/ChatGPT/Claude Code y le da guías gratis; detrás venden la instalación y el acompañamiento. Pau quiere lo mismo para su negocio: **regalar guías útiles a otros profesionales para que acaben pidiendo sus productos** (Escaparate 3D Pro, 180 € por defecto; Hojas firmadas).

Públicos (palabras de Pau: «otras inmobiliarias, colaboradores y escaparates»):

| Público | Qué recibe | A qué le lleva |
|---|---|---|
| Otras inmobiliarias | Guías genéricas de trabajo diario (fichas, mensajes, fotos, papeles) | Escaparate 3D Pro (inmobiliaria) |
| Colaboradores de Pau | Las mismas guías: trabajar «al estilo Castresana» | Que trabajen igual y le pasen operaciones |
| Negocios con escaparate (restaurantes, comercios) | Guías de carta, reservas por WhatsApp y redes | Escaparate 3D Pro (restaurante/comercio) |

**Decisiones de Pau:** (1) Hojas firmadas queda **fuera** de la fase 1: el conector solo lleva a Escaparate 3D Pro (180 €, demo gratis); no se menciona Hojas firmadas en guías, herramientas ni página. (2) Se entrega en **dos tandas**: tanda 1 = conector, catálogo, página y tests con guías mínimas de prueba; tanda 2 = las 8 guías, que Pau lee antes de publicar. Nada va a producción sin su aprobación (se trabaja en la rama de la sesión; publicar = que Pau lo una a la rama principal).

**Éxito:** peticiones de demo que llegan al WhatsApp comercial con la etiqueta `[CONECTOR]` en el mensaje ya redactado. Es la única medida de la fase 1 (no se registra nada en el servidor).

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos (fase 1)**
- Endpoint MCP público de solo lectura en `https://jpmr-negocios.vercel.app/api/mcp`, sin login.
- 8 guías públicas genéricas de partida, en una carpeta propia y separada de las skills de Clara.
- Página `/conector.html` estilo Bruno: dirección para copiar, pasos para Claude (web/app/móvil), Claude Code, ChatGPT (solo cuentas de empresa) y «otro agente»; lista de guías; cada guía descargable como `SKILL.md`; botón de WhatsApp comercial.
- Cada guía termina con **una** línea discreta de llamada a la acción, añadida por el servidor (no escrita en cada archivo).

**No-objetivos (fase 1)**
- Acceso privado para colaboradores (cartera, clientes, cruces). Es la **fase 2**, con clave por colaborador y su revisión RGPD; solo si la fase 1 funciona y Pau la pide.
- Cloudflare, dominios de pago, nada que cueste dinero.
- Herramientas que instalen software en el equipo de quien se conecta (lo que hace el «kit AutoCAD» de Bruno).
- Analítica en servidor (contar llamadas, guardar búsquedas).

**Anti-objetivos (aunque funcione, sería un fracaso)**
- Que salga por el conector cualquier dato privado: clientes, cartera privada, memoria de Clara, claves, reglas internas, teléfonos que no sean el comercial.
- Que una guía invente datos (precios, plazos legales, alérgenos) o dé por buenos textos legales: lo legal va como BORRADOR y orientativo.
- Venta agresiva dentro de las guías: la guía tiene que valer por sí sola.
- Romper o ralentizar Clara, Oportunidades o el resto de `/api/*`.

## 3. Restricciones

- Vercel Hobby: máximo 12 funciones → todo va por el enrutador único `api/[ruta].js` como `api/_mcp.js` y `api/_guias.js`; `maxDuration` 60 s ya configurado.
- Monorepo sin empaquetador, ES modules (`"type": "module"`), única dependencia de producción `@anthropic-ai/sdk`. **No se añade el SDK de MCP**: el protocolo que hace falta (JSON-RPC 2.0 sobre HTTP POST, sin sesiones) es pequeño y se implementa a mano, como el resto del repo.
- Las guías viajan con la función: añadir `skills-publicas/**` a `includeFiles` en `vercel.json`.
- Contacto comercial ya existente en `escaparate3d-pro/js/config.js` (`comercial`): WhatsApp 34672775721, correo inmobiliariacastresana@gmail.com, responsable «Pau Moralejo», precio 180 €. Se reutiliza ese dato (copiado en una constante del conector, vigilada por test para que no diverja).
- El repositorio es público: nada secreto en las guías ni en el código.

## 4. Enfoques considerados

- **A. Ruta en Vercel (`/api/mcp`) + página `/conector.html`** — coste 0, reutiliza `parsearSkillMd` de `lib/skills.js`, se publica con `git push`. Contra: comparte despliegue con el resto. **Elegido por Pau.**
- B. Worker propio en Cloudflare — independiente y rápido, pero cada paso necesita permiso, el CLI `cf` está en beta y hay dos Workers sin publicar en cola. Queda como opción para separarlo más adelante.
- C. Solo página con guías descargables — la más simple, pero no se actualiza sola en el agente del otro y pierde el «pega una dirección y listo». Su parte buena (descargas) se incluye en A.

## 5. Diseño (lo decidido)

### 5.1 Contenido: `skills-publicas/`
```
skills-publicas/
├── README.md                 (reglas: qué puede ir y qué no)
└── <nombre>/SKILL.md
```
Cabecera: `name`, `description` (obligatorias, mismo formato que `skills/`) más `publico` (`inmobiliarias` | `escaparates` | `todos`) y `actualizado` (AAAA-MM-DD). Se reutiliza `parsearSkillMd` (ya lee cualquier clave `a: b` de la cabecera; habrá que conservar las claves extra en el resultado).

Guías iniciales (propuesta; las redacta NURIA generalizando las skills de `skills/` y los textos ya verificados del repo, las revisa NICER):

| Guía | Público | Base en el repo |
|---|---|---|
| `ficha-portal-sin-inventar` | inmobiliarias | `skills/ficha-portal-inmobiliario` |
| `fotos-para-portales` | inmobiliarias | `skills/fotos-inmueble` |
| `mensajes-whatsapp-inmobiliaria` | inmobiliarias | `skills/mensajes-clientes` |
| `papeles-compraventa-notaria` | inmobiliarias | `PAPELES` de `escaparate3d/index.html` y `cerebro/operaciones-datos.js`. **Genérica para España** (decisión del diseñador): lista de documentos y pasos, sin cifras de Asturias; el ITP y los gastos se explican como «dependen de la comunidad autónoma, consúltalo en su web oficial». BORRADOR. |
| `seguimiento-de-leads` | inmobiliarias | `mensajeSeguimiento` de Oportunidades (3+ días sin contestar) |
| `carta-que-vende` | escaparates | aprendido en las demos de La Taberna / La Viña: no inventar platos, precios ni alérgenos |
| `reservas-por-whatsapp` | escaparates | módulo `reservas` de Escaparate 3D Pro |
| `presupuesto-de-servicios` | todos | `skills/presupuesto-servicios` |

Se pueden quitar o añadir sin tocar código: basta con la carpeta.

### 5.2 Endpoint MCP: `api/_mcp.js` + `lib/conector.js`
- `POST /api/mcp`, cuerpo JSON-RPC 2.0 (un mensaje; si llega un lote, error -32600). Transporte «Streamable HTTP» sin sesión: se responde siempre con `application/json`, nunca SSE; no se emite `Mcp-Session-Id`.
- `GET` y `DELETE` → 405 con `Allow: POST`. `OPTIONS` → 204 con CORS abierto (`*`, cabeceras `content-type, mcp-protocol-version, mcp-session-id`).
- Métodos:
  - `initialize` → `protocolVersion` = la que pida el cliente si está entre las soportadas (`2025-11-25`, `2025-06-18`, `2025-03-26`), si no la más nueva; `capabilities: { tools: {} }`; `serverInfo: { name: "guias-castresana", version }`; `instructions` breves en español (qué es, que todo es orientativo y de solo lectura).
  - `notifications/*` → 202 sin cuerpo.
  - `ping` → `{}`.
  - `tools/list` → las 4 herramientas, con `annotations: { readOnlyHint: true, openWorldHint: false }`.
  - `tools/call` → ver abajo. Error de herramienta = `result` con `isError: true` y texto claro; método desconocido = -32601; parámetros inválidos = -32602; JSON roto = -32700.
- Herramientas:
  - `listar_guias({ publico? })` — nombre, descripción, público y fecha de cada guía.
  - `buscar_guias({ texto })` — búsqueda sin tildes ni mayúsculas en nombre, descripción y contenido; máximo 5 resultados ordenados por coincidencias.
  - `obtener_guia({ nombre })` — contenido completo + la línea de llamada a la acción al final.
  - `pedir_demo({ negocio?, tipo? })` — **no envía nada**: devuelve el texto de qué incluye la demo, el precio de `comercial` y un enlace `wa.me/34672775721?text=…` con el mensaje redactado y la etiqueta `[CONECTOR]`, para que la persona lo pulse ella.
- Límites: cuerpo ≤ 64 KB (si no, 413); `texto` ≤ 200 caracteres; `nombre` debe casar con `^[a-z0-9][a-z0-9-]{1,59}$`. No se registra el contenido de las peticiones.
- Línea de llamada a la acción (una constante): «— Guía gratuita de Pau Moralejo · Asesoría Castresana. ¿Quieres verlo montado en tu negocio? Pide tu demo: https://wa.me/34672775721?text=[CONECTOR]…».

### 5.3 Catálogo y descargas: `api/_guias.js`
- `GET /api/guias` → JSON `{ guias: [{nombre, descripcion, publico, actualizado}] }`, con `Cache-Control: public, s-maxage=3600`.
- `GET /api/guias?nombre=<n>` → el `SKILL.md` con la misma línea de llamada a la acción añadida al final (decisión del diseñador: si no, quien la instale en su agente no tiene vía al WhatsApp), `text/markdown; charset=utf-8`, `Content-Disposition: attachment; filename="<n>.md"`.
- Lo usa `/conector.html`; misma lógica de `lib/conector.js`.

### 5.4 Página `conector.html` (raíz, estática)
Estilo propio (no copia de Bruno): azul marino #10203a y dorado #c9a227, móvil primero, sin librerías. Bloques: dirección con botón Copiar → pestañas «Claude (web, app y móvil)», «Claude Code» (`claude mcp add --transport http guias-castresana https://jpmr-negocios.vercel.app/api/mcp`), «ChatGPT» (solo Business/Enterprise, dicho claro) y «Otro agente» → «Prueba con estas frases» → lista de guías (de `/api/guias`) con botón Descargar → bloque Escaparate 3D Pro con enlace a `escaparate3d-pro/demos.html` y WhatsApp → pie con «guías orientativas, sin garantía; lo legal es BORRADOR». Si `/api/guias` falla, la lista dice que no se ha podido cargar (sin datos de ejemplo).

### 5.5 Pruebas: `test/conector.test.mjs`
- Protocolo: `initialize` (negociación de versión), `tools/list`, cada herramienta, notificación → 202, errores -32700/-32600/-32601/-32602, 405, 413, CORS.
- Contenido: cada guía de `skills-publicas/` se parsea, su `name` coincide con la carpeta y su `publico` es válido; **barrido de datos prohibidos** en todas las guías (teléfonos distintos del comercial, correos distintos del comercial, «Pau» fuera de la firma, palabras como `clave`, `token`, `SUPABASE`, nombres de clientes de los ejemplos del repo).
- El contacto comercial del conector coincide con el de `escaparate3d-pro/js/config.js`.
- `/conector.html` en Chromium a 360 y 1366 px: sin desbordes, botón Copiar, lista cargada desde un servidor local de prueba.
- `vercel.json` incluye `skills-publicas/**`.

### 5.6 Documentación
- Línea nueva en `CLAUDE.md` (sección «Sobre el proyecto»).
- `skills-publicas/README.md` con las reglas de contenido.

## 6. Qué queda a criterio del constructor
- Redacción exacta de las guías (dentro de las reglas: genéricas, sin inventar, BORRADOR en lo legal, 500-4000 caracteres).
- Algoritmo de búsqueda (algo simple basta).
- Detalles visuales de `conector.html` dentro de la paleta y el móvil primero.

## 7. Fase 2 (fuera de este trabajo)
Acceso privado para colaboradores: clave por colaborador, herramientas de lectura de la cartera pública de Oportunidades (`ou_publico`), registro de uso y revisión RGPD. Se diseñará aparte si Pau lo pide.
