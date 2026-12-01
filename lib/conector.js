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
