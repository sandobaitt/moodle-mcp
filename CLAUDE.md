# moodle-mcp

Conector MCP **de solo lectura** para el Moodle de UTN FRRe (https://frre.cvg.utn.edu.ar).
Idioma de trabajo: español. Respuestas cortas y directas.

## Estructura

- `src/moodle.ts`: cliente de Moodle con una allowlist de 7 funciones de lectura.
- `src/tools.ts`: las 6 herramientas (`readOnlyHint`): listar_cursos, proximas_entregas,
  cuestionarios, estado_entrega, calendario y diagnostico. Nunca devuelven las descripciones de
  las consignas (defensa contra prompt injection).
- `src/server.ts`: modo local (stdio).
- `src/oauth.ts` y `src/remote.ts`: modo remoto (HTTP + OAuth sin estado: DCR, PKCE S256 y tokens
  firmados con HMAC; el dueño aprueba con OWNER_PASSPHRASE).
- `src/pages.ts`: páginas HTML del servidor (inicio, aprobación, errores). Sin JS; diseño en `DESIGN.md`,
  contexto de producto en `PRODUCT.md`.
- `src/dev-server.ts`: servidor remoto local (`npm run dev:remote`, puerto 8787).
- `api/index.js` y `vercel.json`: entrada para Vercel. `public/`: estáticos.
- `scripts/get-token.mjs` (`npm run token`) y `scripts/probe.mjs` (`npm run probe`).
- `scripts/topo-lib.mjs`: curvas de nivel. `gen-topo.mjs` genera `src/topo.ts` (fondo de las páginas) y
  `gen-banner.mjs` genera `docs/assets/banner-*.svg` (banner del README). Se corren a mano con `node`.
- `docs/TECNICO.md` (detalle técnico) y `docs/VERIFICACION.md` (qué se verificó y qué falta). El README es
  la guía para estudiantes sin conocimientos de programación. `docs/INSTALAR-CON-AGENTE.md` son las
  instrucciones que sigue un agente para instalarle una copia a una persona (el README tiene el prompt).
- `test/`: `npm test` compila y corre e2e + remote contra `test/mock-moodle.mjs`. Tienen que pasar todos.

## Reglas de seguridad (obligatorias)

- Solo lectura. No agregues funciones de escritura a la allowlist ni herramientas que entreguen,
  borren, inscriban o envíen algo.
- Nunca pidas ni leas la contraseña del campus. Nunca imprimas, registres en logs ni pongas en una
  URL el token de Moodle, OAUTH_SECRET ni OWNER_PASSPHRASE.
- No hagas `cat` de `.env` ni lo pegues en la conversación. No lo subas a ningún repo.
- `npm run token` es interactivo y pide la contraseña: lo corre el usuario en su terminal, nunca Claude.
- Los secretos los carga el usuario en Vercel (formulario del botón «Deploy», panel o `vercel env add --sensitive`).
  Claude puede generar OAUTH_SECRET sin imprimirlo y pasarlo por stdin, pero tiene que avisar antes.
- Pedir confirmación antes de crear proyectos en Vercel, desplegar o cambiar variables de entorno.
- Las respuestas reales del campus se guardan en los tests solo como fixtures anonimizados.
