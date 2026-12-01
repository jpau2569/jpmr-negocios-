// ============================================================================
//  Conector público de guías (MCP) — lógica pura
// ----------------------------------------------------------------------------
//  Sirve las guías de skills-publicas/<nombre>/SKILL.md a cualquier agente
//  (Claude, ChatGPT, Claude Code…) que pegue la dirección /api/mcp. Solo
//  lectura: no ve ningún dato privado de Pau y no envía nada a nadie.
//  Diseño: docs/superpowers/specs/2026-12-01-conector-castresana-design.md
// ============================================================================

import { readdirSync, readFileSync } from "node:fs";
import { parsearSkillMd } from "./skills.js";

const CARPETA_GUIAS = new URL("../skills-publicas/", import.meta.url);

// Quién vende Escaparate 3D Pro. Copia de `comercial` en
// escaparate3d-pro/js/config.js; test/conector.test.mjs vigila que coincidan.
export const COMERCIAL = Object.freeze({
  marca: "Escaparate 3D",
  responsable: "Pau Moralejo",
  whatsapp: "34672775721",
  email: "inmobiliariacastresana@gmail.com",
  precio: 180,
  moneda: "€",
});

export const PUBLICOS = ["inmobiliarias", "escaparates", "todos"];

export function nombreValido(n) {
  return typeof n === "string" && /^[a-z0-9][a-z0-9-]{1,59}$/.test(n);
}

let cache = null;
export function cargarGuias(carpeta = CARPETA_GUIAS) {
  const porDefecto = String(carpeta) === String(CARPETA_GUIAS);
  if (porDefecto && cache) return cache;
  let dirs = [];
  try {
    dirs = readdirSync(carpeta, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    dirs = [];
  }
  const out = [];
  for (const d of dirs) {
    let s = null;
    try {
      s = parsearSkillMd(readFileSync(new URL(`${d.name}/SKILL.md`, carpeta), "utf8"));
    } catch {
      continue; // carpeta sin SKILL.md
    }
    if (!s || s.nombre !== d.name) continue;
    const publico = String(s.meta.publico || "").toLowerCase();
    if (!PUBLICOS.includes(publico)) continue;
    out.push({
      nombre: s.nombre,
      descripcion: s.descripcion,
      publico,
      actualizado: String(s.meta.actualizado || ""),
      contenido: s.contenido,
    });
  }
  out.sort((a, b) => a.nombre.localeCompare(b.nombre));
  if (porDefecto) cache = out;
  return out;
}

export function enlaceDemo(texto = "Hola, vengo del conector de guías y quiero ver la demo de Escaparate 3D para mi negocio.") {
  return `https://wa.me/${COMERCIAL.whatsapp}?text=${encodeURIComponent(`[CONECTOR] ${texto}`)}`;
}

export function lineaCTA() {
  return (
    "\n\n— Guía gratuita de Pau Moralejo · Asesoría Castresana. " +
    `¿Quieres verlo montado en tu negocio? Pide tu demo de Escaparate 3D (gratis): ${enlaceDemo()}`
  );
}

// ---------------------------------------------------------------------------
//  Búsqueda
// ---------------------------------------------------------------------------
const plano = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function buscarGuias(guias, texto) {
  const palabras = plano(texto).split(/[^a-z0-9ñ]+/).filter((p) => p.length >= 2);
  if (!palabras.length) return [];
  const puntuadas = guias.map((g) => {
    const n = plano(g.nombre), d = plano(g.descripcion), c = plano(g.contenido);
    let p = 0;
    for (const w of palabras) p += (n.includes(w) ? 3 : 0) + (d.includes(w) ? 2 : 0) + (c.includes(w) ? 1 : 0);
    return { g, p };
  });
  return puntuadas
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.g.nombre.localeCompare(b.g.nombre))
    .slice(0, 5)
    .map((x) => x.g);
}

// ---------------------------------------------------------------------------
//  Protocolo MCP (JSON-RPC 2.0, «Streamable HTTP» sin sesión)
// ---------------------------------------------------------------------------
export const VERSIONES = ["2025-11-25", "2025-06-18", "2025-03-26"];
export const VERSION_SERVIDOR = "1.0.0";
export const TIPOS_NEGOCIO = ["inmobiliaria", "restaurante", "comercio", "otro"];
const CON_ARTICULO = { inmobiliaria: "una inmobiliaria", restaurante: "un restaurante", comercio: "un comercio" };

const INSTRUCCIONES =
  "Guías gratuitas de Pau Moralejo (Asesoría Castresana) para inmobiliarias y negocios locales: fichas de portal, cartas de restaurante, mensajes a clientes y más. " +
  "Son de solo lectura y orientativas; lo que toque temas legales es BORRADOR y debe revisarlo un profesional. " +
  "Usa listar_guias o buscar_guias para encontrar una guía y obtener_guia para leerla entera y aplicarla.";

const soloLectura = { readOnlyHint: true, openWorldHint: false };

export const HERRAMIENTAS = [
  {
    name: "listar_guias",
    title: "Listar guías",
    description: "Lista las guías disponibles (nombre, para qué sirve, a quién va dirigida y fecha). Se puede filtrar por público: inmobiliarias, escaparates (bares, restaurantes, comercios) o todos.",
    inputSchema: { type: "object", properties: { publico: { type: "string", enum: PUBLICOS, description: "Filtrar por público (opcional)." } }, additionalProperties: false },
    annotations: soloLectura,
  },
  {
    name: "buscar_guias",
    title: "Buscar guías",
    description: "Busca guías por tema (por ejemplo «carta», «fotos», «portal», «WhatsApp»). Devuelve hasta 5, las más relevantes primero.",
    inputSchema: { type: "object", properties: { texto: { type: "string", maxLength: 200, description: "Qué buscas, en pocas palabras." } }, required: ["texto"], additionalProperties: false },
    annotations: soloLectura,
  },
  {
    name: "obtener_guia",
    title: "Leer una guía",
    description: "Devuelve la guía completa para aplicarla paso a paso. Usa el nombre que sale en listar_guias o buscar_guias.",
    inputSchema: { type: "object", properties: { nombre: { type: "string", pattern: "^[a-z0-9][a-z0-9-]{1,59}$", description: "Nombre de la guía." } }, required: ["nombre"], additionalProperties: false },
    annotations: soloLectura,
  },
  {
    name: "pedir_demo",
    title: "Pedir una demo de Escaparate 3D",
    description: "Explica qué es Escaparate 3D (la web en 3D del negocio con su carta o su cartera) y prepara un enlace de WhatsApp con el mensaje ya escrito para pedir la demo. No envía nada: la persona decide si pulsa el enlace.",
    inputSchema: {
      type: "object",
      properties: {
        negocio: { type: "string", maxLength: 80, description: "Nombre del negocio (opcional)." },
        tipo: { type: "string", enum: TIPOS_NEGOCIO, description: "Tipo de negocio (opcional)." },
      },
      additionalProperties: false,
    },
    annotations: soloLectura,
  },
];

const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
const fallo = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const texto = (t) => ({ content: [{ type: "text", text: t }] });
const errorHerramienta = (t) => ({ content: [{ type: "text", text: t }], isError: true });

const lineaGuia = (g) => `- ${g.nombre} (${g.publico}, ${g.actualizado}): ${g.descripcion}`;

function ejecutarHerramienta(nombre, args, guias) {
  const a = args && typeof args === "object" && !Array.isArray(args) ? args : {};
  switch (nombre) {
    case "listar_guias": {
      if (a.publico !== undefined && !PUBLICOS.includes(a.publico)) {
        return errorHerramienta(`Público no válido. Usa uno de: ${PUBLICOS.join(", ")}.`);
      }
      const lista = a.publico && a.publico !== "todos" ? guias.filter((g) => g.publico === a.publico || g.publico === "todos") : guias;
      if (!lista.length) return texto("Ahora mismo no hay guías para ese público.");
      return texto(`Guías disponibles (${lista.length}):\n${lista.map(lineaGuia).join("\n")}\n\nPara leer una entera, usa obtener_guia con su nombre.`);
    }
    case "buscar_guias": {
      if (typeof a.texto !== "string" || !a.texto.trim()) return errorHerramienta("Falta «texto»: di en pocas palabras qué buscas.");
      if (a.texto.length > 200) return errorHerramienta("El texto de búsqueda es demasiado largo (máximo 200 caracteres).");
      const halladas = buscarGuias(guias, a.texto);
      if (!halladas.length) return texto(`No hay ninguna guía sobre «${a.texto.trim()}». Usa listar_guias para ver todas.`);
      return texto(`Guías encontradas:\n${halladas.map(lineaGuia).join("\n")}`);
    }
    case "obtener_guia": {
      if (!nombreValido(a.nombre)) return errorHerramienta("Nombre de guía no válido. Usa listar_guias para ver los nombres.");
      const g = guias.find((x) => x.nombre === a.nombre);
      if (!g) return errorHerramienta(`No existe la guía «${a.nombre}». Usa listar_guias para ver las que hay.`);
      return texto(`${g.contenido}${lineaCTA()}`);
    }
    case "pedir_demo": {
      if (a.tipo !== undefined && !TIPOS_NEGOCIO.includes(a.tipo)) return errorHerramienta(`Tipo no válido. Usa uno de: ${TIPOS_NEGOCIO.join(", ")}.`);
      // Recorte por caracteres completos y sin sustitutos sueltos: si no,
      // encodeURIComponent lanza URIError y el conector daría un 500.
      const negocio = typeof a.negocio === "string"
        ? Array.from(a.negocio.toWellFormed().replace(/\s+/g, " ").trim()).slice(0, 80).join("")
        : "";
      const sobre = [CON_ARTICULO[a.tipo] || "un negocio", negocio ? `(${negocio})` : ""].filter(Boolean).join(" ");
      const enlace = enlaceDemo(`Hola, vengo del conector de guías. Tengo ${sobre} y quiero ver la demo de Escaparate 3D.`);
      return texto(
        `Escaparate 3D es la web del negocio en 3D, con sus colores, su logo y sus fotos, y con lo que vende de verdad: la carta, la cartera de inmuebles o los servicios, más pedidos, reservas, QR o solicitudes de visita.\n\n` +
          `La demo es gratis. La aplicación real del negocio cuesta ${COMERCIAL.precio} ${COMERCIAL.moneda}.\n\n` +
          `Para pedirla, abre este enlace de WhatsApp con el mensaje ya escrito (no se envía nada hasta que tú lo mandes):\n${enlace}\n\n` +
          `Responde ${COMERCIAL.responsable}.`,
      );
    }
    default:
      return null;
  }
}

// Devuelve el mensaje de respuesta, o null si era una notificación.
export function responderMcp(mensaje, guias = cargarGuias()) {
  if (Array.isArray(mensaje)) return fallo(null, -32600, "No se admiten lotes: manda un mensaje cada vez.");
  if (!mensaje || typeof mensaje !== "object" || mensaje.jsonrpc !== "2.0" || typeof mensaje.method !== "string") {
    return fallo(mensaje?.id, -32600, "Petición JSON-RPC no válida.");
  }
  const { id, method, params } = mensaje;
  const esNotificacion = id === undefined;
  if (esNotificacion) return null;
  switch (method) {
    case "initialize": {
      const pedida = params?.protocolVersion;
      return ok(id, {
        protocolVersion: VERSIONES.includes(pedida) ? pedida : VERSIONES[0],
        capabilities: { tools: {} },
        serverInfo: { name: "guias-castresana", title: "Guías gratis de Pau Moralejo", version: VERSION_SERVIDOR },
        instructions: INSTRUCCIONES,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: HERRAMIENTAS });
    case "tools/call": {
      if (!params || typeof params.name !== "string") return fallo(id, -32602, "Falta el nombre de la herramienta.");
      const resultado = ejecutarHerramienta(params.name, params.arguments, guias);
      if (!resultado) return fallo(id, -32602, `Herramienta desconocida: ${params.name}`);
      return ok(id, resultado);
    }
    default:
      return fallo(id, -32601, `Método no disponible: ${method}`);
  }
}
