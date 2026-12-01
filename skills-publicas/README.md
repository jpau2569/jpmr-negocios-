# Guías públicas del conector

Estas guías se sirven **a cualquiera** por el conector `/api/mcp` y se descargan desde `/conector.html`. El repositorio es público y lo que hay aquí sale tal cual a agentes de otras personas.

```
skills-publicas/
└── nombre-de-la-guia/
    └── SKILL.md
```

## Cabecera obligatoria

```markdown
---
name: nombre-de-la-guia          # igual que la carpeta; minúsculas, números y guiones
description: Una frase que diga cuándo usarla.
publico: inmobiliarias           # inmobiliarias | escaparates | todos
actualizado: 2026-12-01          # AAAA-MM-DD
---
```

Si falta algo o el nombre no casa con la carpeta, la guía no se publica (y no rompe nada).

## Reglas de contenido

1. **Genérica.** Sirve a cualquier inmobiliaria o negocio de España, no solo a Castresana.
2. **Sin datos privados.** Ni clientes, ni cartera, ni teléfonos o correos (el único contacto lo añade el servidor al final), ni claves, ni reglas internas de la oficina. El test `test/conector.test.mjs` lo barre.
3. **Sin inventar.** Ni precios, ni plazos, ni cifras de impuestos de una comunidad concreta. Lo que dependa de la comunidad o del caso, se dice así y se manda a la fuente oficial.
4. **Lo legal es BORRADOR** y orientativo: que lo revise un profesional.
5. **Útil por sí sola.** Nada de venta dentro de la guía: la llamada a la acción la pone el servidor en una sola línea al final.
6. **500-4000 caracteres**, con las secciones «Cuándo usarla», «Método», «Entrega» y «Norma».
