// ============================================================================
//  Tests del conector público de guías (MCP) — se ejecutan con: npm test
// ----------------------------------------------------------------------------
//  Lógica pura de lib/conector.js y los endpoints api/_mcp.js y api/_guias.js
//  con req/res simulados. No sale a Internet.
// ============================================================================

import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { POR_DEFECTO } from "../escaparate3d-pro/js/config.js";
import {
  COMERCIAL, PUBLICOS, cargarGuias, enlaceDemo, lineaCTA, nombreValido,
} from "../lib/conector.js";

let pasados = 0, fallados = 0;
function check(nombre, cond, detalle = "") {
  if (cond) { pasados++; console.log(`  ✅ ${nombre}`); }
  else { fallados++; console.error(`  ❌ ${nombre}${detalle ? " — " + detalle : ""}`); }
}

/* ========================================================================== */
console.log("\n📚 Guías públicas");
const guias = cargarGuias();
check("hay al menos 2 guías", guias.length >= 2, `hay ${guias.length}`);
for (const g of guias) {
  check(`${g.nombre}: público válido`, PUBLICOS.includes(g.publico), g.publico);
  check(`${g.nombre}: fecha AAAA-MM-DD`, /^\d{4}-\d{2}-\d{2}$/.test(g.actualizado || ""), g.actualizado);
  check(`${g.nombre}: contenido de 500-4000 caracteres`, g.contenido.length >= 500 && g.contenido.length <= 4000, String(g.contenido.length));
}
check("ordenadas por nombre", guias.map((g) => g.nombre).join() === [...guias.map((g) => g.nombre)].sort().join());

// Carpeta temporal: solo la guía bien formada debe salir.
{
  const dir = await mkdtemp(join(tmpdir(), "guias-"));
  await mkdir(join(dir, "buena"));
  await writeFile(join(dir, "buena", "SKILL.md"), "---\nname: buena\ndescription: Una guía buena.\npublico: todos\nactualizado: 2026-12-01\n---\n# Buena\ntexto");
  await mkdir(join(dir, "sin-archivo"));
  await mkdir(join(dir, "mala"));
  await writeFile(join(dir, "mala", "SKILL.md"), "# sin cabecera");
  await mkdir(join(dir, "otro-nombre"));
  await writeFile(join(dir, "otro-nombre", "SKILL.md"), "---\nname: distinto\ndescription: No casa con la carpeta.\npublico: todos\nactualizado: 2026-12-01\n---\nx");
  await mkdir(join(dir, "publico-raro"));
  await writeFile(join(dir, "publico-raro", "SKILL.md"), "---\nname: publico-raro\ndescription: Público desconocido.\npublico: marcianos\nactualizado: 2026-12-01\n---\nx");
  const lista = cargarGuias(pathToFileURL(dir + "/"));
  check("carpeta rara: solo sale la guía buena", lista.length === 1 && lista[0].nombre === "buena", JSON.stringify(lista.map((g) => g.nombre)));
}

/* ========================================================================== */
console.log("\n📞 Contacto comercial");
const c = POR_DEFECTO.comercial;
check("WhatsApp igual que Escaparate 3D Pro", COMERCIAL.whatsapp === c.whatsapp, `${COMERCIAL.whatsapp} vs ${c.whatsapp}`);
check("correo igual", COMERCIAL.email === c.email);
check("responsable igual", COMERCIAL.responsable === c.responsable);
check("precio igual", COMERCIAL.precio === c.precio);
check("moneda igual", COMERCIAL.moneda === c.moneda);

check("nombreValido rechaza ../etc", !nombreValido("../etc"));
check("nombreValido rechaza mayúsculas", !nombreValido("Ficha"));
check("nombreValido rechaza vacío", !nombreValido(""));
check("nombreValido acepta un nombre normal", nombreValido("ficha-portal-sin-inventar"));
check("enlaceDemo lleva la etiqueta", enlaceDemo("hola").startsWith("https://wa.me/34672775721?text=%5BCONECTOR%5D%20hola"));
check("lineaCTA: empieza con la firma", lineaCTA().startsWith("\n\n— Guía gratuita de Pau Moralejo · Asesoría Castresana."));
check("lineaCTA: lleva el WhatsApp y la etiqueta", lineaCTA().includes("wa.me/34672775721") && lineaCTA().includes("%5BCONECTOR%5D"));

/* ========================================================================== */
console.log("\n🔒 Barrido de datos prohibidos en las guías");
const PROHIBIDOS = ["SUPABASE", "token", "clave de sincronización", "Hojas firmadas", "985 210 468", "985210468"];
// Nombres propios que no pueden ir dentro de una guía: la firma la pone el
// servidor (lineaCTA). En los ejemplos del repo no hay nombres de clientes
// reales; si se añaden, van aquí.
const NOMBRES_PROHIBIDOS = [/\bPau\b/i, /Castresana/i, /\bNicer\b/i, /Moralejo/i];
for (const g of guias) {
  const crudo = await readFile(new URL(`../skills-publicas/${g.nombre}/SKILL.md`, import.meta.url), "utf8");
  const telefonos = (crudo.match(/(?<!\d)(?:\+?34[ ]?)?[6-9]\d{2}[ ]?\d{2,3}[ ]?\d{2,3}[ ]?\d{0,2}(?!\d)/g) || [])
    .map((t) => t.replace(/\D/g, "").replace(/^34(?=\d{9}$)/, ""))
    .filter((t) => t.length === 9 && t !== "672775721");
  check(`${g.nombre}: sin teléfonos ajenos`, telefonos.length === 0, telefonos.join(", "));
  const correos = (crudo.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter((e) => e !== COMERCIAL.email);
  check(`${g.nombre}: sin correos ajenos`, correos.length === 0, correos.join(", "));
  const hallados = PROHIBIDOS.filter((p) => crudo.toLowerCase().includes(p.toLowerCase()));
  check(`${g.nombre}: sin palabras prohibidas`, hallados.length === 0, hallados.join(", "));
  const nombres = NOMBRES_PROHIBIDOS.filter((r) => r.test(crudo)).map(String);
  check(`${g.nombre}: sin nombres propios de la oficina`, nombres.length === 0, nombres.join(", "));
}

/* ========================================================================== */
// req/res mínimos con la forma que usa Vercel.
function crearRes() {
  const res = { statusCode: 200, cabeceras: {}, cuerpo: undefined, terminado: false };
  res.status = (c) => { res.statusCode = c; return res; };
  res.setHeader = (k, v) => { res.cabeceras[k.toLowerCase()] = v; return res; };
  res.getHeader = (k) => res.cabeceras[k.toLowerCase()];
  res.json = (o) => { if (!res.cabeceras["content-type"]) res.setHeader("Content-Type", "application/json; charset=utf-8"); res.cuerpo = o; res.terminado = true; return res; };
  res.send = (s) => { res.cuerpo = s; res.terminado = true; return res; };
  res.end = (s) => { if (s !== undefined) res.cuerpo = s; res.terminado = true; return res; };
  return res;
}
async function llamar(handler, { method = "POST", body, query = {}, headers = {}, cuerpoQueLanza = false } = {}) {
  const req = { method, query, headers };
  if (cuerpoQueLanza) Object.defineProperty(req, "body", { get() { throw new SyntaxError("Unexpected token"); } });
  else req.body = body;
  const res = crearRes();
  await handler(req, res);
  return res;
}

console.log("\n🔌 Protocolo MCP");
const { responderMcp, HERRAMIENTAS, VERSIONES, buscarGuias } = await import("../lib/conector.js");
const mcp = (await import("../api/_mcp.js")).default;
const rpc = (method, params, id = 1) => responderMcp({ jsonrpc: "2.0", id, method, params });
const textoDe = (r) => r?.result?.content?.map((x) => x.text).join("") || "";

check("versiones soportadas", JSON.stringify(VERSIONES) === JSON.stringify(["2025-11-25", "2025-06-18", "2025-03-26"]));
let r = rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
check("initialize respeta una versión soportada", r.result?.protocolVersion === "2025-06-18", JSON.stringify(r));
check("initialize anuncia herramientas", !!r.result?.capabilities?.tools);
check("initialize: serverInfo.name", r.result?.serverInfo?.name === "guias-castresana");
check("initialize: instrucciones en español", /gu[ií]as/i.test(r.result?.instructions || ""));
check("initialize: id devuelto", r.id === 1 && r.jsonrpc === "2.0");
r = rpc("initialize", { protocolVersion: "2099-01-01" });
check("initialize con versión desconocida → la más nueva", r.result?.protocolVersion === "2025-11-25");
check("notificación → null", responderMcp({ jsonrpc: "2.0", method: "notifications/initialized" }) === null);
check("ping → {}", JSON.stringify(rpc("ping").result) === "{}");
check("método desconocido → -32601", rpc("cosas/raras").error?.code === -32601);
check("tools/call sin name → -32602", rpc("tools/call", {}).error?.code === -32602);
check("lote → -32600", responderMcp([{ jsonrpc: "2.0", id: 1, method: "ping" }]).error?.code === -32600);
check("sin jsonrpc 2.0 → -32600", responderMcp({ id: 1, method: "ping" }).error?.code === -32600);

r = rpc("tools/list");
const nombresH = (r.result?.tools || []).map((h) => h.name);
check("tools/list: 4 herramientas exactas", JSON.stringify(nombresH) === JSON.stringify(["listar_guias", "buscar_guias", "obtener_guia", "pedir_demo"]), nombresH.join());
check("todas de solo lectura", HERRAMIENTAS.every((h) => h.annotations?.readOnlyHint === true && h.annotations?.openWorldHint === false && h.inputSchema?.type === "object"));

r = rpc("tools/call", { name: "obtener_guia", arguments: { nombre: "ficha-portal-sin-inventar" } });
check("obtener_guia termina con la llamada a la acción", textoDe(r).endsWith(lineaCTA()) && !r.result.isError);
check("obtener_guia trae el contenido", textoDe(r).includes("ficha de portal sin inventar"));
r = rpc("tools/call", { name: "obtener_guia", arguments: { nombre: "../x" } });
check("obtener_guia con ../ → isError", r.result?.isError === true);
r = rpc("tools/call", { name: "obtener_guia", arguments: { nombre: "no-existe" } });
check("obtener_guia inexistente → isError con la lista", r.result?.isError === true && textoDe(r).includes("listar_guias"));

r = rpc("tools/call", { name: "buscar_guias", arguments: { texto: "CARTA" } });
check("buscar_guias CARTA → carta-que-vende primero", textoDe(r).indexOf("carta-que-vende") >= 0 && textoDe(r).indexOf("carta-que-vende") < (textoDe(r).indexOf("ficha-portal") === -1 ? Infinity : textoDe(r).indexOf("ficha-portal")), textoDe(r).slice(0, 200));
check("buscarGuias sin tildes", buscarGuias(guias, "alergenos")[0]?.nombre === "carta-que-vende");
check("buscarGuias sin coincidencias → []", buscarGuias(guias, "zzzqqq").length === 0);
check("buscarGuias máximo 5", buscarGuias(Array.from({ length: 9 }, (_, i) => ({ nombre: `g${i}`, descripcion: "piso", contenido: "piso" })), "piso").length === 5);
r = rpc("tools/call", { name: "buscar_guias", arguments: { texto: "x".repeat(201) } });
check("buscar_guias con 201 caracteres → isError", r.result?.isError === true);
r = rpc("tools/call", { name: "buscar_guias", arguments: {} });
check("buscar_guias sin texto → isError", r.result?.isError === true);

r = rpc("tools/call", { name: "listar_guias", arguments: { publico: "escaparates" } });
const lista = textoDe(r);
check("listar_guias escaparates: sale la carta", lista.includes("carta-que-vende"));
check("listar_guias escaparates: no sale la ficha de portal", !lista.includes("ficha-portal-sin-inventar"));
r = rpc("tools/call", { name: "listar_guias", arguments: {} });
check("listar_guias sin filtro: todas", guias.every((g) => textoDe(r).includes(g.nombre)));
r = rpc("tools/call", { name: "listar_guias", arguments: { publico: "marcianos" } });
check("listar_guias con público raro → isError", r.result?.isError === true);

r = rpc("tools/call", { name: "pedir_demo", arguments: { negocio: "Bar Pepe", tipo: "restaurante" } });
const demo = textoDe(r);
check("pedir_demo: precio", demo.includes("180"));
check("pedir_demo: WhatsApp", demo.includes("wa.me/34672775721"));
check("pedir_demo: nombre del negocio en el enlace", demo.includes("Bar%20Pepe"));
check("pedir_demo: dice que no envía nada", /no (se )?env[ií]a/i.test(demo));
check("pedir_demo: sin Hojas firmadas", !/hojas firmadas/i.test(demo));
r = rpc("tools/call", { name: "pedir_demo", arguments: { tipo: "nave espacial" } });
check("pedir_demo con tipo raro → isError", r.result?.isError === true);
r = rpc("tools/call", { name: "no_existe", arguments: {} });
check("herramienta desconocida → -32602", r.error?.code === -32602);

r = rpc("tools/call", { name: "pedir_demo", arguments: { negocio: "a".repeat(79) + "😀" } });
check("pedir_demo con emoji en el corte → sin excepción", !!r.result && !r.result.isError && textoDe(r).includes("wa.me/"));
r = rpc("tools/call", { name: "pedir_demo", arguments: { negocio: "Bar \ud800 Pepe" } });
check("pedir_demo con carácter suelto mal formado → sin excepción", !!r.result && textoDe(r).includes("wa.me/"));
r = rpc("tools/call", { name: "pedir_demo", arguments: { tipo: "inmobiliaria" } });
check("pedir_demo: «una inmobiliaria»", decodeURIComponent(textoDe(r)).includes("Tengo una inmobiliaria"), decodeURIComponent(textoDe(r)).slice(-200));
r = rpc("tools/call", { name: "pedir_demo", arguments: { tipo: "restaurante" } });
check("pedir_demo: «un restaurante»", decodeURIComponent(textoDe(r)).includes("Tengo un restaurante"));

console.log("\n🌐 Endpoint /api/mcp");
let res = await llamar(mcp, { body: { jsonrpc: "2.0", id: 7, method: "ping" } });
check("POST ping → 200 JSON", res.statusCode === 200 && res.cuerpo?.id === 7 && String(res.cabeceras["content-type"]).startsWith("application/json"));
check("CORS abierto", res.cabeceras["access-control-allow-origin"] === "*");
res = await llamar(mcp, { body: JSON.stringify({ jsonrpc: "2.0", id: 8, method: "ping" }) });
check("cuerpo como texto también vale", res.cuerpo?.id === 8);
res = await llamar(mcp, { body: { jsonrpc: "2.0", method: "notifications/initialized" } });
check("notificación → 202 sin cuerpo", res.statusCode === 202 && (res.cuerpo === undefined || res.cuerpo === ""));
res = await llamar(mcp, { method: "GET" });
check("GET → 405 con Allow: POST", res.statusCode === 405 && res.cabeceras["allow"] === "POST");
res = await llamar(mcp, { method: "DELETE" });
check("DELETE → 405", res.statusCode === 405);
res = await llamar(mcp, { method: "OPTIONS" });
check("OPTIONS → 204 con CORS", res.statusCode === 204 && res.cabeceras["access-control-allow-origin"] === "*" && /mcp-protocol-version/i.test(res.cabeceras["access-control-allow-headers"] || ""));
res = await llamar(mcp, { cuerpoQueLanza: true });
check("JSON roto (req.body lanza) → -32700", res.statusCode === 200 && res.cuerpo?.error?.code === -32700, JSON.stringify(res.cuerpo));
res = await llamar(mcp, { body: "{no es json" });
check("texto que no es JSON → -32700", res.cuerpo?.error?.code === -32700);
res = await llamar(mcp, { body: "x".repeat(65537) });
check("cuerpo de 65 537 bytes → 413", res.statusCode === 413);
res = await llamar(mcp, { body: undefined });
check("sin cuerpo → -32600", res.cuerpo?.error?.code === -32600);

console.log("\n🗂️  Catálogo /api/guias");
const guiasApi = (await import("../api/_guias.js")).default;
res = await llamar(guiasApi, { method: "GET" });
check("catálogo → 200", res.statusCode === 200, String(res.statusCode));
check("catálogo: todas las guías", res.cuerpo?.guias?.length === guias.length);
check("catálogo: sin contenido", res.cuerpo?.guias?.every((g) => !("contenido" in g) && g.nombre && g.descripcion && g.publico && g.actualizado));
check("catálogo: caché de 1 h", /s-maxage=3600/.test(res.cabeceras["cache-control"] || ""));
res = await llamar(guiasApi, { method: "GET", query: { nombre: "carta-que-vende" } });
check("descarga → 200 markdown", res.statusCode === 200 && res.cabeceras["content-type"] === "text/markdown; charset=utf-8", res.cabeceras["content-type"]);
check("descarga: nombre de archivo", res.cabeceras["content-disposition"] === 'attachment; filename="carta-que-vende.md"');
check("descarga: conserva la cabecera", String(res.cuerpo).startsWith("---\nname: carta-que-vende"));
check("descarga: termina con la llamada a la acción", String(res.cuerpo).endsWith(lineaCTA()));
res = await llamar(guiasApi, { method: "GET", query: { nombre: "../x" } });
check("descarga con ../ → 400", res.statusCode === 400);
res = await llamar(guiasApi, { method: "GET", query: { nombre: ["a", "b"] } });
check("descarga con nombre repetido → 400", res.statusCode === 400);
res = await llamar(guiasApi, { method: "GET", query: { nombre: "no-existe" } });
check("descarga inexistente → 404", res.statusCode === 404);
res = await llamar(guiasApi, { method: "POST" });
check("POST → 405", res.statusCode === 405);

/* ========================================================================== */
console.log(`\n${fallados ? "❌" : "✅"} conector: ${pasados} bien, ${fallados} mal`);
if (fallados) process.exit(1);
