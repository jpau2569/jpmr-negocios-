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
}

/* ========================================================================== */
console.log(`\n${fallados ? "❌" : "✅"} conector: ${pasados} bien, ${fallados} mal`);
if (fallados) process.exit(1);
