# moodle-mcp

Conector MCP **de solo lectura** para Moodle: próximas entregas, cuestionarios y calendario.
Dos modos: **local** (stdio, para Claude Code) y **remoto** (HTTP + OAuth, desplegable en Vercel, para
agregarlo como conector personalizado en Claude).
Verificado contra el campus real de UTN FRRe (Moodle 4.5.8+) en modo local; **todavía no se desplegó** (ver "Estado").

## Herramientas

| Herramienta | Qué hace |
|---|---|
| `listar_cursos` | Tus cursos (por defecto, solo los activos) |
| `proximas_entregas` | Tareas con fecha límite en los próximos N días + estado de entrega (individual o grupal); incluye vencidas sin entregar de los últimos 14 días |
| `cuestionarios` | Cuestionarios que abren/cierran pronto o están abiertos sin cierre, con tu estado de intentos |
| `estado_entrega` | Estado de una tarea puntual |
| `calendario` | Eventos con acción pendiente del calendario de Moodle |
| `diagnostico` | Qué funciones de la API permite tu campus para tu token |

## Puesta en marcha (en tu computadora)

Requiere Node 22 o superior.

```bash
npm install
npm run build
npm run token     # pide URL, usuario y contraseña (oculta); guarda .env con permisos 600
npm run probe     # prueba qué funciones responden en tu campus
npm test          # 45 pruebas (local, remoto y forma real del campus) contra un Moodle simulado
```

`npm run token` hace lo mismo que la app móvil de Moodle: pide un token del servicio
`moodle_mobile_app` a `login/token.php`. La contraseña solo va a tu campus; nunca se imprime
ni se guarda. Si tu campus usa login institucional (SSO), puede no funcionar.

Variables (en `.env` o en el entorno): `MOODLE_URL`, `MOODLE_TOKEN`, y opcional `MOODLE_TZ`
(por defecto `America/Argentina/Buenos_Aires`).

### Usarlo con Claude Code (local, stdio)

```bash
claude mcp add moodle -- node /ruta/absoluta/moodle-mcp/dist/server.js
```

Ejecutalo con la carpeta del proyecto como directorio de trabajo para que encuentre `.env`,
o definí las variables en el entorno del comando.

## Modo remoto (Vercel + OAuth)

Un servidor HTTP sin estado. Claude se conecta a `https://<tu-proyecto>.vercel.app/mcp` y se
autentica por OAuth 2.1 (registro dinámico de clientes + PKCE S256). **El dueño aprueba cada
conexión con una clave propia** (`OWNER_PASSPHRASE`); sin esa clave nadie obtiene acceso, aunque
conozca la URL.

### Variables de entorno (se cargan en Vercel; nunca en el repositorio)

| Variable | Qué es |
|---|---|
| `MOODLE_URL` | URL base del campus (https) |
| `MOODLE_TOKEN` | Token generado con `npm run token` (marcala como **Sensitive**) |
| `PUBLIC_URL` | Origen público exacto del despliegue, sin barra final ni ruta: `https://<proyecto>.vercel.app` |
| `OAUTH_SECRET` | ≥ 32 caracteres aleatorios (firma todos los tokens). Marcala **Sensitive** |
| `OWNER_PASSPHRASE` | ≥ 16 caracteres (recomendado 20+). La escribís vos al aprobar una conexión. **Sensitive** |
| `MOODLE_TZ` | Opcional. Por defecto `America/Argentina/Buenos_Aires` |
| `EXTRA_REDIRECT_URIS` | Opcional. Redirecciones https extra permitidas, separadas por coma |
| `ALLOW_LOOPBACK` | Opcional. `false` desactiva las redirecciones a localhost (Claude Code las usa) |

Generá los dos secretos en tu máquina, sin pegarlos en ningún chat:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # OAUTH_SECRET
```

Si falta algo o es débil, el servidor **falla cerrado**: responde 500 genérico y no atiende nada.

### Despliegue

1. `npm run token` en tu computadora (el token queda en `.env`, que no se sube).
2. Importá la carpeta como proyecto en Vercel (CLI o repositorio **privado**). `vercel.json` ya define
   build (`npm run build`), la función `api/index.js` y el rewrite de todas las rutas hacia ella.
3. Cargá las variables arriba en Project Settings → Environment Variables (Production).
   **Las variables solo se aplican a despliegues nuevos: redesplegá después de cargarlas.**
4. Verificá en una ventana privada que `https://<proyecto>.vercel.app/.well-known/oauth-protected-resource`
   devuelve JSON con `"resource": ".../mcp"`. Si ves una pantalla de login de Vercel, la protección
   de despliegues está bloqueando a Claude: usá el dominio de producción o ajustá la protección.
5. En Claude: Customize → Connectors → Add custom connector → URL `https://<proyecto>.vercel.app/mcp`.
   Claude te lleva a una página del servidor donde ponés `OWNER_PASSPHRASE` y aprobás.

Prueba local del servidor remoto: `npm run dev:remote` (escucha en `http://localhost:8787`).

### Límites conocidos del OAuth sin estado

Sin base de datos, la validación es criptográfica (todo va firmado con HMAC-SHA256, con claves
derivadas por propósito de `OAUTH_SECRET`). Consecuencias:

- **Revocación total = cambiar `OAUTH_SECRET` y redesplegar.** Invalida todos los tokens y clientes.
  No hay revocación individual.
- Un refresh token viejo sigue siendo válido hasta vencer (30 días) aunque ya se haya rotado.
- Un código de autorización podría reutilizarse dentro de sus 60 s de vida, pero exige el
  `code_verifier` de PKCE, que solo tiene el cliente que inició el flujo.
- El bloqueo por intentos fallidos de clave (5 en 10 min) es **por instancia**: en serverless no es
  global. Por eso la clave debe ser larga; no confíes en el bloqueo como única defensa.
- Access token: 1 h. Refresh token: 30 días.

### Qué verifican las pruebas del modo remoto

Metadatos RFC 9728/8414 con `resource` exacto; 401 con `WWW-Authenticate`; registro que solo acepta el
callback de Claude y loopback; `redirect_uri` no registrada nunca redirige; PKCE S256 obligatorio;
clave incorrecta/solicitud adulterada/vencida; bloqueo; código vinculado a cliente, redirect y
verifier; vencimientos; rotación de refresh; tokens no intercambiables, falsificados o de otro
secreto; ninguna respuesta contiene secretos ni el token de Moodle; Moodle solo recibe funciones de
lectura; y un flujo completo con el **cliente OAuth real del SDK de MCP** por HTTP.

## Uso seguro

**Leé [SECURITY.md](SECURITY.md) antes de desplegar.** Resumen:

- **Una instancia por persona**, con tu propio token y tu propia clave. No despliegues una para otros
  con tu token.
- **El token de Moodle no es de solo lectura** (es el de la app móvil): el conector se limita a leer,
  pero si el token se filtra, sirve para actuar como vos. Activá 2FA en Vercel y GitHub y cargalo como
  *Sensitive*.
- **Aprobá conexiones solo justo después de tocar «Conectar» en Claude.** Nunca por un link que te
  mandaron.
- `OWNER_PASSPHRASE` de 20+ caracteres aleatorios; `OAUTH_SECRET` aleatorio de 32+.
- Si algo se filtra: rotá `OAUTH_SECRET` (corta todas las conexiones) y pedí la revocación del token
  al campus. Pasos en SECURITY.md.
- Vulnerabilidades: reporte privado en la pestaña *Security* del repo.

## Seguridad (cómo está construido)

- **Solo lectura por construcción:** el cliente tiene una allowlist de 7 funciones de lectura;
  cualquier otra se rechaza antes de hacer la llamada, igual que los parámetros reservados
  (`wsfunction`, `wstoken`, ...) que podrían pisarla. Todas las herramientas declaran `readOnlyHint`.
- **El token viaja en el cuerpo del POST**, nunca en la URL; no se registra en logs; se elimina
  de los mensajes de error.
- **HTTPS obligatorio** (salvo localhost, para pruebas) y **no sigue redirecciones**, para que un
  redireccionamiento no reenvíe el token a otro host.
- **No devuelve el texto de las consignas** (descripciones), solo nombres, fechas y estados:
  el contenido del campus puede traer texto que intente dar órdenes al modelo. Los nombres se
  limpian de HTML y se acotan; las descripciones de las herramientas avisan que son datos.
- **No envía tu nombre** ni notas al modelo (`diagnostico` solo informa sitio, versión y funciones).
- Límites de tamaño por bytes leídos (también para cuerpos por chunks) en todos los endpoints.
- `.env` queda en `.gitignore` y `.vercelignore`. **Tratá el token como una contraseña.**

## Estado

### Verificado (2026-12-14, campus UTN FRRe)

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

### Verificado en Vercel (2026-12-14)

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

### Auditoría de seguridad (2026-12-14)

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

### Pendiente

1. **Herramientas por HTTP desde Claude:** el OAuth y el listado de herramientas funcionan; falta
   ver cada una de las 6 respondiendo con datos reales a través de claude.ai. En cada conexión el primer
   `POST /mcp` da 400 y Claude reintenta bien: el log de diagnóstico va a mostrar la causa.
2. **Duet:** no confirmé que Duet acepte conectores personalizados; la documentación dice que usa
   las apps conectadas en Claude. Verificá que el conector aparezca disponible en Duet.
3. **Revocación del token de Moodle:** si se filtra, pedile al administrador del campus que lo
   revoque. No verifiqué si cambiar la contraseña lo invalida.
