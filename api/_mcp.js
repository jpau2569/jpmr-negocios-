// ============================================================================
//  /api/mcp — conector público de guías (MCP, solo lectura, sin login)
// ----------------------------------------------------------------------------
//  Transporte «Streamable HTTP» sin sesión: un mensaje JSON-RPC por POST y la
//  respuesta siempre en JSON (nunca SSE). No se registra el contenido de las
//  peticiones. Lógica en lib/conector.js.
// ============================================================================

import { responderMcp } from "../lib/conector.js";

export const LIMITE_BYTES = 65536;

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, mcp-protocol-version, mcp-session-id");
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Este conector solo acepta POST (MCP Streamable HTTP)." });
  }

  let crudo;
  try {
    crudo = req.body;
  } catch {
    return res.status(200).json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "El cuerpo no es JSON válido." } });
  }

  let mensaje = crudo;
  if (Buffer.isBuffer(crudo)) mensaje = crudo.toString("utf8");
  if (typeof mensaje === "string") {
    if (Buffer.byteLength(mensaje) > LIMITE_BYTES) return res.status(413).json({ error: "Petición demasiado grande." });
    try {
      mensaje = JSON.parse(mensaje);
    } catch {
      return res.status(200).json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "El cuerpo no es JSON válido." } });
    }
  } else if (mensaje && typeof mensaje === "object" && Buffer.byteLength(JSON.stringify(mensaje)) > LIMITE_BYTES) {
    return res.status(413).json({ error: "Petición demasiado grande." });
  }

  let respuesta;
  try {
    respuesta = responderMcp(mensaje ?? null);
  } catch {
    // Red de seguridad: un fallo interno nunca debe salir como 500 sin JSON-RPC.
    const id = typeof mensaje?.id === "string" || typeof mensaje?.id === "number" ? mensaje.id : null;
    return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32603, message: "Error interno del conector." } });
  }
  if (respuesta === null) return res.status(202).end();
  return res.status(200).json(respuesta);
}
