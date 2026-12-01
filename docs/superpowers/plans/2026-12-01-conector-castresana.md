# Conector de guías (MCP público) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un conector MCP público y de solo lectura en `/api/mcp` que sirve guías de `skills-publicas/`, con catálogo/descargas en `/api/guias` y una página `/conector.html`, que lleva a pedir la demo de Escaparate 3D Pro por WhatsApp.

**Architecture:** Lógica pura en `lib/conector.js` (carga de guías, búsqueda, JSON-RPC, llamada a la acción). Dos endpoints finos `api/_mcp.js` y `api/_guias.js` despachados por el enrutador único `api/[ruta].js`. Página estática sin librerías. Tests con el patrón del repo (`check()` + `node test/…mjs`, Playwright para la UI).

**Tech Stack:** Node ES modules, funciones de Vercel (req/res estilo Express), sin SDK de MCP, Playwright ya instalado.

**Spec:** `docs/superpowers/specs/2026-12-01-conector-castresana-design.md`

## Global Constraints

- Sin dependencias nuevas (`package.json` no cambia salvo el script `test`).
- Hojas firmadas **no** aparece en ningún texto, herramienta ni página.
- Contacto comercial: WhatsApp `34672775721`, correo `inmobiliariacastresana@gmail.com`, responsable `Pau Moralejo`, precio `180` €, demo gratis — iguales a `escaparate3d-pro/js/config.js` (`comercial`).
- Versiones MCP soportadas, de más nueva a más vieja: `2025-11-25`, `2025-06-18`, `2025-03-26`. `serverInfo.name` = `guias-castresana`.
- Límites: cuerpo ≤ 65 536 bytes (413), `texto` ≤ 200 caracteres, `nombre` casa con `^[a-z0-9][a-z0-9-]{1,59}$`, `buscar_guias` ≤ 5 resultados.
- No se registra el contenido de ninguna petición (sin `console.log` del cuerpo).
- Textos en español de España; lo legal como BORRADOR.
- Trabajo en la rama `ccr-6409e76a-t84e50`; nada a producción sin Pau.

## Review Focus

1. Cuerpo JSON roto: en Vercel, leer `req.body` puede lanzar → debe dar JSON-RPC `-32700`, no un 500.
2. `nombre` con `../` o mayúsculas en `obtener_guia` / `?nombre=` → rechazo limpio, nunca lectura fuera de `skills-publicas/`.
3. Cliente que pide una versión de protocolo desconocida (p. ej. `2099-01-01`) → se responde con `2025-11-25`, no error.
4. Carpeta `skills-publicas/<x>/` sin `SKILL.md` o con cabecera mala → se ignora sin romper el catálogo.
5. Página en móvil de 360 px con la dirección larga del conector → sin scroll horizontal.

Cada línea tiene su test en la tarea que la posee (Tareas 1, 2, 3 y 4).

---

## Tanda 1 (código + guías mínimas de prueba)

### Task 1: Carga de guías y llamada a la acción (`lib/conector.js`)

**Files:**
- Modify: `lib/skills.js` — `parsearSkillMd` devuelve además `meta` (todas las claves de la cabecera) sin cambiar `nombre/descripcion/contenido`.
- Create: `lib/conector.js`
- Create: `skills-publicas/README.md`, `skills-publicas/ficha-portal-sin-inventar/SKILL.md`, `skills-publicas/carta-que-vende/SKILL.md` (dos guías mínimas reales pero cortas; la tanda 2 las pule)
- Create: `test/conector.test.mjs`

**Interfaces:**
- Produces:
  - `COMERCIAL = { whatsapp: "34672775721", email, responsable: "Pau Moralejo", precio: 180, moneda: "€" }`
  - `PUBLICOS = ["inmobiliarias", "escaparates", "todos"]`
  - `cargarGuias(carpeta?: URL) -> Array<{nombre, descripcion, publico, actualizado, contenido}>` (ordenado por nombre; cacheado solo para la carpeta por defecto)
  - `enlaceDemo(texto?: string) -> string` → `https://wa.me/34672775721?text=` + `encodeURIComponent("[CONECTOR] " + texto)`
  - `lineaCTA() -> string` → empieza por `"\n\n— Guía gratuita de Pau Moralejo · Asesoría Castresana."` y contiene `enlaceDemo(...)`
  - `nombreValido(n: string) -> boolean`

- [ ] **Step 1: Tests (fallan)** en `test/conector.test.mjs`, sección «Guías»:
  - `cargarGuias()` devuelve ≥ 2 guías; cada una con `nombre` igual a su carpeta y `publico ∈ PUBLICOS` y `actualizado` `/^\d{4}-\d{2}-\d{2}$/`.
  - Con una carpeta temporal (`mkdtemp`) que tiene `buena/SKILL.md`, `sin-archivo/` y `mala/SKILL.md` sin cabecera → solo sale `buena`. *(Review Focus 4)*
  - `COMERCIAL` coincide con los valores de `comercial` leídos de `escaparate3d-pro/js/config.js` (importar su export o leer el texto con regex).
  - `nombreValido("../etc")`, `nombreValido("Ficha")`, `nombreValido("")` → false; `nombreValido("ficha-portal-sin-inventar")` → true.
  - `lineaCTA()` contiene `wa.me/34672775721` y `%5BCONECTOR%5D`.
  - Barrido de datos prohibidos sobre el contenido de todas las guías: no contiene `/\b(?:\+?34)?[6-9]\d{8}\b/` salvo `672775721`; ningún correo salvo el comercial; ninguna de `["SUPABASE", "token", "clave de sincronización", "Hojas firmadas", "985 210 468"]`.
- [ ] **Step 2:** `node test/conector.test.mjs` → falla (módulo no existe).
- [ ] **Step 3:** Implementar `lib/conector.js`, el cambio en `parsearSkillMd` y las dos guías + README (reglas: genérica, sin inventar, BORRADOR en lo legal, sin datos privados, 500-4000 caracteres, cabecera con `name/description/publico/actualizado`).
- [ ] **Step 4:** `node test/conector.test.mjs` → todo ✅; `node test/clara.test.mjs` sigue ✅ (no se rompe `skills/`).
- [ ] **Step 5:** Commit `Conector: carga de guías públicas y llamada a la acción`.

### Task 2: Protocolo MCP (`responderMcp` + `api/_mcp.js`)

**Files:**
- Modify: `lib/conector.js`
- Create: `api/_mcp.js`
- Modify: `api/[ruta].js` (añadir `mcp`), `vercel.json` (`includeFiles` + `skills-publicas/**`)
- Test: `test/conector.test.mjs` (sección «MCP»), `test/enrutador.test.mjs` si comprueba la lista de rutas

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `VERSIONES = ["2025-11-25", "2025-06-18", "2025-03-26"]`
  - `HERRAMIENTAS` (array para `tools/list`): `listar_guias({publico?})`, `buscar_guias({texto})`, `obtener_guia({nombre})`, `pedir_demo({negocio?, tipo?: "inmobiliaria"|"restaurante"|"comercio"|"otro"})`; cada una con `inputSchema` JSON Schema y `annotations: { readOnlyHint: true, openWorldHint: false }`.
  - `responderMcp(mensaje: any, guias?) -> object | null` — `null` para notificaciones.
  - `buscarGuias(guias, texto) -> guia[]` (sin tildes/mayúsculas; puntúa nombre ×3, descripción ×2, contenido ×1; máx. 5; 0 coincidencias → []).

- [ ] **Step 1: Tests (fallan)**, llamando a `responderMcp` directamente y al handler con `req/res` simulados:
  - `initialize` con `protocolVersion: "2025-06-18"` → result con esa versión, `capabilities.tools`, `serverInfo.name === "guias-castresana"`; con `"2099-01-01"` → `"2025-11-25"`. *(Review Focus 3)*
  - `notifications/initialized` → `null`; el handler responde 202 sin cuerpo.
  - `ping` → `{}`. Método desconocido → `error.code === -32601`. `tools/call` sin `name` → `-32602`. Array (lote) → `-32600`.
  - `tools/list` → 4 herramientas con los nombres exactos.
  - `obtener_guia({nombre:"ficha-portal-sin-inventar"})` → texto termina con `lineaCTA()`; `({nombre:"../x"})` → `isError: true`. *(Review Focus 2)*
  - `buscar_guias({texto:"CARTA"})` → primera es `carta-que-vende`; texto de 201 caracteres → `isError: true`.
  - `listar_guias({publico:"escaparates"})` → solo guías `escaparates` o `todos`.
  - `pedir_demo({negocio:"Bar Pepe", tipo:"restaurante"})` → contiene `180`, `wa.me/34672775721`, `Bar%20Pepe`, y no contiene «Hojas firmadas».
  - Handler: `GET` → 405 con `Allow: POST`; `OPTIONS` → 204 con `Access-Control-Allow-Origin: *`; `req` cuyo getter `body` lanza → 200 con `-32700` *(Review Focus 1)*; cuerpo string de 65 537 bytes → 413; respuesta `Content-Type` `application/json`.
- [ ] **Step 2:** Ejecutar → falla.
- [ ] **Step 3:** Implementar. Resultados de herramienta como `{ content: [{ type: "text", text }] }`; `instructions` de `initialize` en 2-3 frases: guías gratuitas y orientativas de Pau Moralejo (Asesoría Castresana), solo lectura, lo legal es BORRADOR.
- [ ] **Step 4:** `node test/conector.test.mjs && node test/enrutador.test.mjs` → ✅.
- [ ] **Step 5:** Commit `Conector: endpoint MCP /api/mcp`.

### Task 3: Catálogo y descargas (`api/_guias.js`)

**Files:**
- Create: `api/_guias.js`
- Modify: `api/[ruta].js` (añadir `guias`)
- Test: `test/conector.test.mjs` (sección «Catálogo»)

**Interfaces:**
- Consumes: `cargarGuias`, `nombreValido`, `lineaCTA`.
- Produces: `GET /api/guias` → `{ guias: [{nombre, descripcion, publico, actualizado}] }` (sin `contenido`); `GET /api/guias?nombre=<n>` → markdown con cabecera original + contenido + `lineaCTA()`.

- [ ] **Step 1: Tests (fallan):** lista sin campo `contenido` y con `Cache-Control` que incluye `s-maxage=3600`; descarga con `Content-Type` `text/markdown; charset=utf-8`, `Content-Disposition` `attachment; filename="carta-que-vende.md"`, empieza por `---\nname: carta-que-vende` y termina con `lineaCTA()`; `?nombre=../x` → 400; `?nombre=no-existe` → 404; `POST` → 405.
- [ ] **Step 2:** Ejecutar → falla.
- [ ] **Step 3:** Implementar (leer el archivo original para conservar la cabecera).
- [ ] **Step 4:** Ejecutar → ✅.
- [ ] **Step 5:** Commit `Conector: catálogo y descarga de guías`.

### Task 4: Página `conector.html` + documentación

**Files:**
- Create: `conector.html`
- Create: `test/conector.ui.test.mjs`
- Modify: `package.json` (añadir `node test/conector.test.mjs` a `test` y `node test/conector.ui.test.mjs` a `test:ui`), `CLAUDE.md` (una entrada en «Sobre el proyecto»)

**Interfaces:**
- Consumes: `GET /api/guias`, `GET /api/guias?nombre=`.

- [ ] **Step 1: Test UI (falla)**, servidor local estático + `/api/guias*` atendido con el handler real de Task 3, Chromium a 360 y 1366 px:
  - `scrollWidth <= clientWidth` del documento. *(Review Focus 5)*
  - Se ve `https://jpmr-negocios.vercel.app/api/mcp` y el botón «Copiar» escribe ese texto en el portapapeles (conceder permiso `clipboard-read/write`).
  - Hay pestañas Claude / Claude Code / ChatGPT / Otro agente; Claude Code muestra `claude mcp add --transport http guias-castresana https://jpmr-negocios.vercel.app/api/mcp`.
  - La lista muestra las guías con su botón Descargar (`href` a `/api/guias?nombre=…`).
  - Con `/api/guias` devolviendo 500 → texto «No se han podido cargar las guías» y ninguna guía inventada.
  - Hay enlace a `escaparate3d-pro/demos.html` y a `wa.me/34672775721`; el texto de la página no contiene «Hojas firmadas».
  - Funciona en tema oscuro (`prefers-color-scheme: dark`): fondo del body no blanco.
- [ ] **Step 2:** `node test/conector.ui.test.mjs` → falla.
- [ ] **Step 3:** Implementar la página (#10203a / #c9a227, móvil primero, sin librerías, `<title>Guías gratis para tu agente</title>`, meta `og:` con URL absoluta). Bloques en el orden de la spec §5.4. Entrada en `CLAUDE.md`.
- [ ] **Step 4:** `npm test` y `node test/conector.ui.test.mjs` → ✅.
- [ ] **Step 5:** Commit `Conector: página /conector.html` y push. **Parada: avisar a Pau de que la tanda 1 está lista en la rama.**

## Tanda 2 (guías, revisadas por Pau)

### Task 5: Las 8 guías

**Files:**
- Create/Modify: `skills-publicas/{ficha-portal-sin-inventar, fotos-para-portales, mensajes-whatsapp-inmobiliaria, papeles-compraventa-notaria, seguimiento-de-leads, carta-que-vende, reservas-por-whatsapp, presupuesto-de-servicios}/SKILL.md`

- [ ] **Step 1:** NURIA redacta a partir de las fuentes de la tabla de la spec §5.1, con las reglas del README. `papeles-compraventa-notaria`: genérica España, sin cifras de Asturias, ITP «según comunidad, web oficial», BORRADOR, con fuentes oficiales citadas.
- [ ] **Step 2:** `node test/conector.test.mjs` → ✅ (barrido de datos prohibidos incluido).
- [ ] **Step 3:** NICER revisa: sin inventos, sin datos privados, utilidad real, tono.
- [ ] **Step 4:** Commit y push. **Parada: pasar a Pau un resumen de cada guía y el enlace para leerlas; publicar solo con su visto bueno.**
