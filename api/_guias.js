// ============================================================================
//  /api/guias — catálogo y descarga de las guías públicas del conector
// ----------------------------------------------------------------------------
//  GET /api/guias               → { guias: [{nombre, descripcion, publico, actualizado}] }
//  GET /api/guias?nombre=<n>    → el SKILL.md con la llamada a la acción al final
//  Lo usa /conector.html. Lógica en lib/conector.js.
// ============================================================================

import { readFileSync } from "node:fs";
import { cargarGuias, lineaCTA, nombreValido } from "../lib/conector.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Solo GET." });
  }
  const guias = cargarGuias();
  const nombre = req.query?.nombre;

  if (nombre === undefined) {
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json({
      guias: guias.map(({ nombre: n, descripcion, publico, actualizado }) => ({ nombre: n, descripcion, publico, actualizado })),
    });
  }

  if (!nombreValido(nombre)) return res.status(400).json({ error: "Nombre de guía no válido." });
  if (!guias.some((g) => g.nombre === nombre)) return res.status(404).json({ error: "No existe esa guía." });

  const original = readFileSync(new URL(`../skills-publicas/${nombre}/SKILL.md`, import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .replace(/\s+$/, "");
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${nombre}.md"`);
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(`${original}${lineaCTA()}`);
}
