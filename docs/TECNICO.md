# Detalle técnico

Para quien quiera entender cómo funciona por dentro, modificarlo o usarlo sin Vercel.
La guía para usarlo está en el [README](../README.md).

## Dos modos

- **Local (stdio):** el agente lo ejecuta en tu computadora (Claude Code, Claude Desktop, Cursor, VS Code,
  Gemini CLI y cualquier cliente MCP con servidores locales). Lee `MOODLE_URL` y `MOODLE_TOKEN` de `.env`.
- **Remoto (Streamable HTTP + OAuth):** un servidor sin estado desplegado en Vercel, para cualquier
  agente que admita servidores MCP remotos con OAuth (Claude, ChatGPT, Cursor, VS Code, ...).

## Comandos

Requiere Node 22 o superior.

```bash
npm ci
npm run build
npm run token        # pide la dirección del campus, usuario y contraseña (oculta); guarda .env con permisos 600
npm run probe        # prueba qué consultas permite tu campus
npm test             # 47 pruebas (local, remoto y forma real del campus) contra un Moodle simulado
npm run dev:remote   # servidor remoto local en http://localhost:8787
```

`npm run token` hace lo mismo que la app móvil de Moodle: pide un token del servicio
`moodle_mobile_app` a `login/token.php`. La contraseña solo va a tu campus; nunca se imprime
ni se guarda. Si tu campus usa ingreso institucional (SSO), puede no funcionar.

### Modo local

El servidor es `node /ruta/absoluta/moodle-mcp/dist/server.js` (transporte stdio). Cada cliente lo
configura a su manera; por ejemplo:

```bash
# Claude Code
claude mcp add moodle -- node /ruta/absoluta/moodle-mcp/dist/server.js
```

```json
// Cursor (~/.cursor/mcp.json), Claude Desktop, Gemini CLI y otros usan una forma parecida:
{ "mcpServers": { "moodle": { "command": "node", "args": ["/ruta/absoluta/moodle-mcp/dist/server.js"] } } }
```

Ejecutalo con la carpeta del proyecto como directorio de trabajo para que encuentre `.env`,
o definí `MOODLE_URL` y `MOODLE_TOKEN` en el entorno del comando (el campo `env` de la configuración).

## Herramientas

| Herramienta | Título (lo muestran los clientes) | Qué hace |
|---|---|---|
| `listar_cursos` | Mis cursos | Tus cursos (por defecto, solo los activos) |
| `proximas_entregas` | Próximas entregas | Tareas con fecha límite en los próximos N días y su estado de entrega (individual o grupal); incluye vencidas sin entregar de los últimos 14 días |
| `cuestionarios` | Cuestionarios | Cuestionarios que abren o cierran pronto, o abiertos sin cierre, con tus intentos |
| `estado_entrega` | Estado de una entrega | Estado de cualquier tarea: la busca por `nombre` (palabras de la tarea o la materia, sin importar tildes) o por `id_tarea` (id de la tarea o número del enlace del campus, `cmid`). Con varias coincidencias devuelve hasta 10 |
| `calendario` | Calendario | Eventos con acción pendiente del calendario de Moodle |
| `diagnostico` | Diagnóstico del conector | Qué consultas de la API permite tu campus para tu token |

Todas declaran `readOnlyHint`. Cuando no hay resultados devuelven una `nota` explicando la ventana
consultada, y los errores llegan con una explicación en castellano y el código original entre paréntesis.

## Variables de entorno

Se cargan en Vercel, nunca en el repositorio. El botón «Deploy» del README pide las cuatro obligatorias
en un formulario al crear el proyecto; a mano, cargalas solo en Production.

| Variable | Qué es |
|---|---|
| `MOODLE_URL` | Dirección base del campus (https) |
| `MOODLE_TOKEN` | Token generado con `npm run token`. **Sensitive** |
| `OAUTH_SECRET` | 32 caracteres aleatorios o más (firma todos los tokens). `npm run token` genera uno y lo deja en `.env` (si ya había uno, lo conserva). **Sensitive** |
| `OWNER_PASSPHRASE` | 16 caracteres o más (recomendado 20+). La escribís al aprobar una conexión. **Sensitive** |
| `PUBLIC_URL` | Opcional en Vercel. Origen público exacto, sin barra final ni ruta. Si falta, se usa `https://` + `VERCEL_PROJECT_PRODUCTION_URL`, que pone Vercel: el dominio propio más corto o, si no hay, el `.vercel.app` de producción. Hace falta si desactivaste el acceso a las variables de sistema de Vercel. Si agregás un dominio propio, el origen cambia y hay que volver a conectar los agentes |
| `MOODLE_TZ` | Opcional. Por defecto `America/Argentina/Buenos_Aires` |
| `EXTRA_REDIRECT_URIS` | Opcional. Redirecciones https extra permitidas, separadas por coma |
| `ALLOW_LOOPBACK` | Opcional. `false` desactiva las redirecciones a localhost (las usan Claude Code, Cursor, VS Code, Gemini CLI y otros clientes de escritorio) |

Si falta algo o es débil, el servidor **falla cerrado**: responde 500 genérico y no atiende nada.

## Rutas del servidor remoto

| Ruta | Qué es |
|---|---|
| `/` | Página que explica qué es la instancia y muestra la dirección del servidor MCP |
| `/mcp` | El servidor MCP (Streamable HTTP, sin sesión, respuestas JSON) |
| `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` | Metadatos RFC 9728 y 8414 |
| `/register`, `/authorize`, `/token` | OAuth 2.1: registro dinámico, pantalla de aprobación y emisión de tokens |

Las páginas HTML no usan JavaScript ni recursos externos (CSP `default-src 'none'`), se adaptan a
celular y a modo oscuro, y no se pueden embeber. El diseño está documentado en `DESIGN.md`.

## OAuth sin estado

El agente se conecta a `https://<proyecto>.vercel.app/mcp` y se autentica por OAuth 2.1 con registro
dinámico de clientes (RFC 7591) y PKCE S256. **El dueño aprueba cada conexión con `OWNER_PASSPHRASE`**;
sin esa clave nadie obtiene acceso, aunque conozca la URL. Toda respuesta de autorización lleva `iss`
(RFC 9207) y los metadatos lo anuncian con `authorization_response_iss_parameter_supported`.

### Direcciones de regreso admitidas

Con registro dinámico cualquiera puede registrarse, así que el servidor solo acepta direcciones de
regreso conocidas. La pantalla de aprobación muestra siempre a cuál vuelve.

| Cliente | Dirección | Fuente |
|---|---|---|
| Claude (web, escritorio, celular) | `https://claude.ai/api/mcp/auth_callback` | documentación de Anthropic |
| ChatGPT | `https://chatgpt.com/connector_platform_oauth_redirect` y `https://chatgpt.com/connector/oauth/<id>` | [OpenAI Apps SDK](https://developers.openai.com/apps-sdk/build/auth) |
| VS Code | `https://vscode.dev/redirect`, `https://insiders.vscode.dev/redirect` y loopback | [VS Code](https://code.visualstudio.com/api/extension-guides/mcp) |
| Cursor | `cursor://anysphere.cursor-mcp/oauth/callback` y loopback | foros y documentación de terceros |
| Claude Code, Gemini CLI y otros clientes locales | loopback: `http://localhost` o `http://127.0.0.1`, cualquier puerto | RFC 8252 |

En loopback el puerto puede cambiar entre el registro y la autorización (RFC 8252 §7.3); el host y la
ruta no. Para otro cliente, agregá su dirección exacta en `EXTRA_REDIRECT_URIS`.

Sin base de datos, la validación es criptográfica: todo va firmado con HMAC-SHA256, con claves
derivadas por propósito de `OAUTH_SECRET`. Consecuencias:

- **Revocación total = cambiar `OAUTH_SECRET` y redesplegar.** Invalida todos los tokens y clientes.
  No hay revocación individual.
- Un refresh token viejo sigue siendo válido hasta vencer (30 días) aunque ya se haya rotado.
- Un código de autorización podría reutilizarse dentro de sus 60 s de vida, pero exige el
  `code_verifier` de PKCE, que solo tiene el cliente que inició el flujo.
- El bloqueo por claves incorrectas (5 en 10 min) es **por instancia**: en serverless no es
  global. Por eso la clave debe ser larga; no confíes en el bloqueo como única defensa.
- Access token: 1 h. Refresh token: 30 días. Solicitud de aprobación: 10 min.

## Cómo está construido para ser seguro

- **Solo lectura por construcción:** el cliente tiene una allowlist de 7 funciones de lectura;
  cualquier otra se rechaza antes de hacer la llamada, igual que los parámetros reservados
  (`wsfunction`, `wstoken`, ...) que podrían pisarla.
- **El token viaja en el cuerpo del POST**, nunca en la URL; no se registra en logs; se elimina
  de los mensajes de error.
- **HTTPS obligatorio** (salvo localhost, para pruebas) y **no sigue redirecciones**, para que un
  redireccionamiento no reenvíe el token a otro host.
- **No devuelve el texto de las consignas** (descripciones), solo nombres, fechas y estados:
  el contenido del campus puede traer texto que intente dar órdenes al modelo. Los nombres se
  limpian de HTML y se acotan; las descripciones de las herramientas avisan que son datos.
- **No envía tu nombre** ni notas al modelo (`diagnostico` solo informa sitio, versión y funciones).
- Límites de tamaño por bytes leídos (también para cuerpos por chunks) en todos los endpoints.
- Los logs registran método, ruta y estado, sin query strings. En los errores 4xx de `/mcp` suman la
  versión de protocolo y el mensaje de error del SDK; nunca tokens ni claves.

## Qué verifican las pruebas

Metadatos RFC 9728/8414 con `resource` exacto; 401 con `WWW-Authenticate`; registro que solo acepta el
direcciones de los clientes conocidos y loopback (con cualquier puerto, misma ruta); `redirect_uri` no
registrada nunca redirige; `iss` en toda respuesta de autorización; PKCE S256 obligatorio;
clave incorrecta, solicitud adulterada o vencida; bloqueo; código vinculado a cliente, redirect y
verifier; vencimientos; rotación de refresh; tokens no intercambiables, falsificados o de otro
secreto; ninguna respuesta contiene secretos ni el token de Moodle; Moodle solo recibe funciones de
lectura; la forma real de las respuestas del campus (fixtures anonimizados); y un flujo completo con
el **cliente OAuth real del SDK de MCP** por HTTP.
