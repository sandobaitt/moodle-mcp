# Qué se verificó

Registro de lo que se probó de verdad y de lo que todavía falta. Para usar el conector no hace falta
leer esto: está la [guía del README](../README.md).

## Verificado (2026-12-14, campus UTN FRRe)

- `npm run token` funciona: el campus entrega tokens del servicio `moodle_mobile_app` (sin SSO).
- `npm run probe`: las 7 funciones de la allowlist están habilitadas para el token.
- Las 6 herramientas responden con datos reales en modo local (stdio).
- Ajustes hechos a partir de los datos reales (con pruebas en `test/real-shape.test.mjs` y fixtures
  anonimizados en `test/fixtures/frre-shape.mjs`):
  - **Tareas grupales:** Moodle devuelve la entrega individual y la del grupo, y pueden diferir
    (p. ej. individual `draft` y grupal `submitted`). Se informa la más avanzada y se marca `grupal`.
  - Si `mod_assign_get_submission_status` no trae `lastattempt`, el estado es `desconocido`.
  - `proximas_entregas` y `cuestionarios` ya no excluyen cursos con fecha de fin pasada (puede haber
    vencidas recientes o recuperatorios posteriores); la ventana de fechas ya acota.
  - Cuestionarios abiertos sin fecha de cierre y sin intentos restantes no se listan.
    Se agregó `intentos_usados`.
- El campus no informa zona horaria por la API: se usa `MOODLE_TZ` (por defecto Buenos Aires).
- `mod_assign_get_assignments` devuelve advertencias "No access rights in module context" para
  actividades ocultas o restringidas: esas tareas no se ven (igual que en la web).

## Verificado en Vercel (2026-12-14)

- Build con `vercel.json` tal cual (`npm run build` → `tsc`), runtime Node.js, función `api/index.js`.
- Sin variables, responde `500 {"error":"server_misconfigured"}` (falla cerrado).
- Con las variables cargadas y redesplegado: `/.well-known/oauth-protected-resource` (y `/mcp`)
  devuelve `"resource": "https://<proyecto>.vercel.app/mcp"`; `/.well-known/oauth-authorization-server`
  responde; `POST /mcp` sin token da 401 con `WWW-Authenticate: Bearer resource_metadata=...`.
- El dominio de producción no queda detrás de Deployment Protection (las URLs por despliegue sí pueden
  estarlo: usá siempre el dominio de producción en `PUBLIC_URL` y en Claude).
- Los logs solo registran método, ruta y estado (sin query strings), más versión de protocolo y
  mensaje de error del SDK en las respuestas 4xx de `/mcp`.
- Si conectás el repositorio a Vercel, cada push a `main` despliega solo. Se instala con `npm ci`.
- OAuth de punta a punta con Claude (claude.ai): registro dinámico, aprobación con la clave del dueño,
  token y `initialize`/`tools/list` en `/mcp`.

## Auditoría de seguridad (2026-12-14)

Revisión de código, dependencias, historial de git y ~40 requests contra la instancia de producción
(sin probar claves). Resultado: sin hallazgos de severidad alta.

- **Producción:** HSTS con `preload` (lo pone Vercel); la pantalla de aprobación tiene CSP
  `default-src 'none'`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `no-store` y escapa el
  nombre del cliente (probado con `<img onerror>`); sin cabeceras CORS; `.env`, `package.json`, `dist/`,
  `src/` y `.vercel/` dan 404; métodos inesperados dan 401/405; JSON roto, `redirect_uri` ajena o con
  fragmento, PKCE sin S256, `client_id` falso, tokens forjados, basura o de 6 KB son rechazados; cuerpos
  grandes dan 413. Las URLs por despliegue y de rama piden login de Vercel y los secretos existen solo
  en Production. Los logs no contienen tokens, claves ni query strings.
- **Arreglado:** el límite de 1 MB de `/mcp` se podía saltar con un cuerpo por chunks; un parámetro
  llamado `wsfunction` habría pisado la función validada (no explotable hoy, defensa en profundidad);
  la pantalla de aprobación ahora advierte contra links enviados por terceros; `diagnostico` ya no
  devuelve el nombre de la persona; Vercel instala con `npm ci`.
- **Dependencias:** `npm audit` sin vulnerabilidades (118 paquetes), firmas verificadas, todo desde
  registry.npmjs.org con `integrity` y sin scripts de instalación. Historial de git sin secretos.
- **GitHub:** secret scanning y push protection activos; Dependabot (alertas y actualizaciones de
  seguridad) y reporte privado de vulnerabilidades activados; `main` protegida contra borrado y
  force-push.
- **Riesgos aceptados y documentados en SECURITY.md:** el token de Moodle permite escritura; los
  refresh tokens viejos valen hasta vencer (30 días) y la única revocación es rotar `OAUTH_SECRET`;
  cualquiera puede bloquear las aprobaciones 10 min en una instancia con 5 claves incorrectas; los
  nombres escritos por docentes llegan al modelo (las consignas no).
- **Sin verificar:** si claude.ai ata el `state` de OAuth a la sesión del navegador (define cuán
  grave es aprobar un link enviado por otra persona); qué hace el campus con los tokens al cambiar
  la contraseña.

## Pendiente

1. **`estado_entrega` por HTTP:** el 2026-12-14, desde Claude Duet, respondieron con datos reales
   `diagnostico` (las 7 funciones disponibles, Moodle 4.5.8+), `listar_cursos` (6 cursos),
   `cuestionarios` (3), `proximas_entregas` y `calendario` (vacíos: no había nada en 90 días).
   `estado_entrega` buscando por nombre también respondió bien (después de agregar la búsqueda por
   nombre y el número del enlace del campus): las 6 herramientas quedan probadas desde Duet.
   Detalle visto: en materias compartidas entre carreras, la docente puede dejar visibles las tareas de
   todas las comisiones, y las ajenas figuran como «pendiente». Para el campus son tareas del
   estudiante, así que el conector no las filtra (podría ocultar una propia): el agente distingue la
   comisión por el nombre.
   Causa del primer `POST /mcp` con 400 en cada conexión (logs del 2026-12-14): el cliente pide la
   versión de protocolo `2026-07-28` y el SDK 1.32.2 (último de la línea v1) solo soporta hasta
   `2025-11-25`; el cliente reintenta con una anterior y sigue bien. Se arregla migrando al SDK v2
   (`@modelcontextprotocol/server`), que implementa `2026-07-28`. Pendiente de decidir.
2. **Agentes que avisan solos:** **Claude Duet funciona** con este conector personalizado (probado el
   2026-12-14, ver punto 1). Falta probar las tareas programadas de ChatGPT, que según su
   documentación usan «apps compatibles» y no mencionan MCP
   ([fuente](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt)).
3. **Revocación del token de Moodle:** si se filtra, pedile al administrador del campus que lo
   revoque. No verifiqué si cambiar la contraseña lo invalida.
4. **Otros agentes MCP:** el servidor acepta las direcciones de regreso que publican ChatGPT
   (fija y por conector), VS Code y Cursor, más loopback en cualquier puerto, y devuelve `iss`
   (RFC 9207). Está cubierto por pruebas automáticas, pero ninguno de estos agentes se probó contra la
   instancia real.
5. **Instalación simplificada:** que `PUBLIC_URL` sea opcional está cubierto por pruebas, y
   `npm run token` (con el `OAUTH_SECRET` que ahora agrega a `.env`) se probó contra el Moodle simulado.
   Falta probar en una cuenta nueva de Vercel el botón «Deploy» (que pida las cuatro variables, que el
   primer despliegue funcione sin `PUBLIC_URL` y con qué tipo y en qué entornos quedan las variables) y
   la instalación guiada por un agente con `docs/INSTALAR-CON-AGENTE.md`.
