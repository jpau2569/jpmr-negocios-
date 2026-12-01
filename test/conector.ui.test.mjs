// ============================================================================
//  Test de interfaz de /conector.html en un Chromium real (360 y 1366 px).
//  Servidor local: sirve la página y atiende /api/guias con el handler real.
// ============================================================================

import http from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import guiasApi from "../api/_guias.js";

let pasados = 0, fallados = 0;
function check(nombre, cond, detalle = "") {
  if (cond) { pasados++; console.log(`  ✅ ${nombre}`); }
  else { fallados++; console.error(`  ❌ ${nombre}${detalle ? " — " + detalle : ""}`); }
}

const DIRECCION = "https://jpmr-negocios.vercel.app/api/mcp";
let apiRota = false;

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/conector.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(await readFile(new URL("../conector.html", import.meta.url)));
  }
  if (url.pathname === "/api/guias") {
    if (apiRota) { res.writeHead(500, { "Content-Type": "application/json" }); return res.end("{}"); }
    const r = {
      status(c) { res.statusCode = c; return r; },
      setHeader(k, v) { res.setHeader(k, v); return r; },
      json(o) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); return r; },
      send(s) { res.end(s); return r; },
      end(s) { res.end(s); return r; },
    };
    return guiasApi({ method: "GET", query: Object.fromEntries(url.searchParams), headers: {} }, r);
  }
  res.writeHead(404); res.end();
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${servidor.address().port}`;

const navegador = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
try {
  for (const ancho of [360, 1366]) {
    console.log(`\n📱 ${ancho} px`);
    apiRota = false;
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });
    const p = await ctx.newPage();
    const errores = [];
    p.on("pageerror", (e) => errores.push(String(e)));
    await p.goto(`${BASE}/conector.html`);
    await p.waitForSelector("[data-guia]", { timeout: 5000 }).catch(() => {});

    const anchoDoc = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    check("sin scroll horizontal", anchoDoc[0] <= anchoDoc[1], anchoDoc.join(" > "));
    check("se ve la dirección del conector", (await p.textContent("body")).includes(DIRECCION));

    await p.click("#copiar-direccion");
    const copiado = await p.evaluate(() => navigator.clipboard.readText());
    check("Copiar pone la dirección en el portapapeles", copiado === DIRECCION, copiado);

    const pestanas = await p.$$eval("[role=tab]", (xs) => xs.map((x) => x.textContent.trim()));
    check("pestañas Claude / Claude Code / ChatGPT / Otro agente", ["Claude", "Claude Code", "ChatGPT", "Otro agente"].every((n) => pestanas.includes(n)), pestanas.join(" | "));
    await p.click("[role=tab]:text-is('Claude Code')");
    const visible = await p.locator("[role=tabpanel]:visible").textContent();
    check("Claude Code muestra el comando", visible.includes(`claude mcp add --transport http guias-castresana ${DIRECCION}`));
    await p.click("[role=tab]:text-is('ChatGPT')");
    check("ChatGPT avisa de que es solo para empresas", /Business|Enterprise/.test(await p.locator("[role=tabpanel]:visible").textContent()));

    const guias = await p.$$eval("[data-guia]", (xs) => xs.map((x) => ({ n: x.dataset.guia, href: x.querySelector("a.descargar")?.getAttribute("href") })));
    check("lista con al menos 2 guías", guias.length >= 2, String(guias.length));
    check("cada guía con su descarga", guias.length > 0 && guias.every((g) => g.href === `/api/guias?nombre=${g.n}`), JSON.stringify(guias));

    check("enlace a las demos de Escaparate 3D Pro", (await p.$$("a[href='/escaparate3d-pro/demos.html']")).length > 0);
    check("enlace al WhatsApp comercial", (await p.$$("a[href*='wa.me/34672775721']")).length > 0);
    check("no menciona Hojas firmadas", !/hojas firmadas/i.test(await p.textContent("body")));
    check("sin errores de JavaScript", errores.length === 0, errores.join(" | "));
    await ctx.close();
  }

  console.log("\n🌙 Tema oscuro y API caída");
  apiRota = true;
  const ctx = await navegador.newContext({ viewport: { width: 360, height: 800 }, colorScheme: "dark" });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/conector.html`);
  await p.waitForSelector("#guias-estado:has-text('No se han podido cargar')", { timeout: 5000 }).catch(() => {});
  const fondo = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check("tema oscuro: fondo no blanco", fondo !== "rgb(255, 255, 255)" && fondo !== "rgba(0, 0, 0, 0)", fondo);
  check("API caída: aviso claro", (await p.textContent("body")).includes("No se han podido cargar las guías"));
  check("API caída: ninguna guía inventada", (await p.$$("[data-guia]")).length === 0);
  await ctx.close();
} finally {
  await navegador.close();
  servidor.close();
}

console.log(`\n${fallados ? "❌" : "✅"} conector UI: ${pasados} bien, ${fallados} mal`);
if (fallados) process.exit(1);
