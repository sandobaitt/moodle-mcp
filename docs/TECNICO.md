# Detalle técnico

Para quien quiera entender cómo funciona por dentro, modificarlo o usarlo desde Claude Code.
La guía para usarlo está en el [README](../README.md).

## Dos modos

- **Local (stdio):** para Claude Code en tu computadora. Lee `MOODLE_URL` y `MOODLE_TOKEN` de `.env`.
- **Remoto (HTTP + OAuth):** un servidor sin estado desplegado en Vercel, para agregarlo como conector
  personalizado en Claude (web, escritorio, celular).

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

### Usarlo con Claude Code (local)

```bash
claude mcp add moodle -- node /ruta/absoluta/moodle-mcp/dist/server.js
```

Ejecutalo con la carpeta del proyecto como directorio de trabajo para que encuentre `.env`,
o definí las variables en el entorno del comando.

## Herramientas

| Herramienta | Título en Claude | Qué hace |
|---|---|---|
| `listar_cursos` | Mis cursos | Tus cursos (por defecto, solo los activos) |
| `proximas_entregas` | Próximas entregas | Tareas con fecha límite en los próximos N días y su estado de entrega (individual o grupal); incluye vencidas sin entregar de los últimos 14 días |
| `cuestionarios` | Cuestionarios | Cuestionarios que abren o cierran pronto, o abiertos sin cierre, con tus intentos |
| `estado_entrega` | Estado de una entrega | Estado de una tarea puntual |
| `calendario` | Calendario | Eventos con acción pendiente del calendario de Moodle |
| `diagnostico` | Diagnóstico del conector | Qué consultas de la API permite tu campus para tu token |

Todas declaran `readOnlyHint`. Cuando no hay resultados devuelven una `nota` explicando la ventana
consultada, y los errores llegan con una explicación en castellano y el código original entre paréntesis.

## Variables de entorno

Se cargan en Vercel (solo en Production), nunca en el repositorio.

| Variable | Qué es |
|---|---|
| `MOODLE_URL` | Dirección base del campus (https) |
| `MOODLE_TOKEN` | Token generado con `npm run token`. **Sensitive** |
| `PUBLIC_URL` | Origen público exacto del despliegue, sin barra final ni ruta: `https://<proyecto>.vercel.app` |
| `OAUTH_SECRET` | 32 caracteres aleatorios o más (firma todos los tokens). **Sensitive** |
| `OWNER_PASSPHRASE` | 16 caracteres o más (recomendado 20+). La escribís al aprobar una conexión. **Sensitive** |
| `MOODLE_TZ` | Opcional. Por defecto `America/Argentina/Buenos_Aires` |
| `EXTRA_REDIRECT_URIS` | Opcional. Redirecciones https extra permitidas, separadas por coma |
| `ALLOW_LOOPBACK` | Opcional. `false` desactiva las redirecciones a localhost (Claude Code las usa) |

Si falta algo o es débil, el servidor **falla cerrado**: responde 500 genérico y no atiende nada.

## Rutas del servidor remoto

| Ruta | Qué es |
|---|---|
| `/` | Página que explica qué es la instancia y muestra la dirección para pegar en Claude |
| `/mcp` | El servidor MCP (Streamable HTTP, sin sesión, respuestas JSON) |
| `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` | Metadatos RFC 9728 y 8414 |
| `/register`, `/authorize`, `/token` | OAuth 2.1: registro dinámico, pantalla de aprobación y emisión de tokens |

Las páginas HTML no usan JavaScript ni recursos externos (CSP `default-src 'none'`), se adaptan a
celular y a modo oscuro, y no se pueden embeber. El diseño está documentado en `DESIGN.md`.

## OAuth sin estado

Claude se conecta a `https://<proyecto>.vercel.app/mcp` y se autentica por OAuth 2.1 con registro
dinámico de clientes y PKCE S256. **El dueño aprueba cada conexión con `OWNER_PASSPHRASE`**; sin esa
clave nadie obtiene acceso, aunque conozca la URL. Solo se aceptan el callback de claude.ai
(`https://claude.ai/api/mcp/auth_callback`), loopback y lo que agregues en `EXTRA_REDIRECT_URIS`.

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
callback de Claude y loopback; `redirect_uri` no registrada nunca redirige; PKCE S256 obligatorio;
clave incorrecta, solicitud adulterada o vencida; bloqueo; código vinculado a cliente, redirect y
verifier; vencimientos; rotación de refresh; tokens no intercambiables, falsificados o de otro
secreto; ninguna respuesta contiene secretos ni el token de Moodle; Moodle solo recibe funciones de
lectura; la forma real de las respuestas del campus (fixtures anonimizados); y un flujo completo con
el **cliente OAuth real del SDK de MCP** por HTTP.
