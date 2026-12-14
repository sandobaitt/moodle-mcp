# Seguridad

Esta guía es para quien quiera usar moodle-mcp con su propio campus. No hace falta saber de
seguridad: alcanza con seguir los pasos y entender qué protege cada cosa.

## La idea en una frase

Cada persona despliega **su propia instancia**, con **su propio token** de Moodle y **su propia clave**.
Nadie más debería poder usarla, y el conector solo lee: no entrega, no borra, no envía nada.

## Qué hay que proteger

| Secreto | Qué permite si alguien lo obtiene | Dónde vive |
|---|---|---|
| `MOODLE_TOKEN` | **Actuar como vos en el campus**: no solo leer. El token es el de la app móvil de Moodle y también sirve para entregar tareas, mandar mensajes o escribir en foros. El conector se limita a 7 funciones de lectura, pero eso lo impone el código, no el token. | `.env` en tu computadora y la variable de Vercel |
| `OWNER_PASSPHRASE` | Aprobar conexiones nuevas a tu instancia, y con eso leer tus datos | Tu gestor de contraseñas y la variable de Vercel |
| `OAUTH_SECRET` | Fabricar accesos válidos a tu instancia sin aprobación | Solo la variable de Vercel |

## Modelo de amenazas, en simple

- **Alguien encuentra tu URL** (`https://<tu-proyecto>.vercel.app/mcp`): no alcanza. Sin tu clave no
  obtiene acceso, y los accesos firmados no se pueden falsificar sin `OAUTH_SECRET`.
- **Alguien te manda un link "para aprobar"**: es la trampa más probable. Si alguien agrega *tu*
  URL en *su* agente (Claude, ChatGPT, etc.) y te pasa el link de la pantalla de aprobación, al aprobar
  podrías darle acceso a tus datos. **Aprobá solo inmediatamente después de iniciar la conexión vos
  mismo desde tu agente**, y fijate que «Al aprobar volvés a» muestre la app que estás usando.
- **Alguien prueba claves al azar**: después de 5 intentos fallidos en 10 minutos esa instancia
  bloquea las aprobaciones (las conexiones existentes siguen andando). El bloqueo es por instancia,
  así que la defensa real es una clave larga y aleatoria.
- **Un docente (o alguien con permisos) pone texto malicioso en el campus**: el conector **nunca** devuelve
  consignas ni descripciones, solo nombres (máximo 200 caracteres), fechas y estados, y avisa al modelo
  que son datos. Aun así, un nombre podría intentar dar órdenes. Si en la misma conversación tenés
  conectores que **escriben** (mail, Drive, calendario), revisá cada acción antes de confirmarla.
- **Se filtra tu `.env` o tu cuenta de Vercel**: ver "Si se filtra algo".

## Desplegar tu instancia de forma segura

1. **Generá tu propio token** con `npm run token` en tu computadora. Tu contraseña del campus solo va
   al campus; nunca la escribas en un chat ni en otro sitio.
2. **Activá la verificación en dos pasos (2FA)** en Vercel y en GitHub. Quien entra a tu Vercel puede
   leer el token.
3. **Cargá las variables como secretas** (Vercel las llama _Secret_; antes, _Sensitive_), con
   `vercel env add <NOMBRE> -e production --sensitive` o el panel, y solo en **Production**. Si las
   cargaste con el botón «Deploy», revisá en **Settings → Environment Variables** que `MOODLE_TOKEN`,
   `OAUTH_SECRET` y `OWNER_PASSPHRASE` figuren como secretas; si no, borralas y creálas de nuevo así.
   Los valores nunca viajan en el enlace del botón: siempre se escriben en el formulario de Vercel.
4. **`OWNER_PASSPHRASE`: 20 caracteres o más, aleatoria.** Por ejemplo:
   `node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"`.
   Guardala en un gestor de contraseñas.
5. **`OAUTH_SECRET`: aleatorio, 32 caracteres o más.** No hace falta que lo sepas. `npm run token` ya
   genera uno y lo deja en `.env`; también podés generarlo y cargarlo directo, por ejemplo
   `node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64url'))" | npx vercel env add OAUTH_SECRET -e production --sensitive`.
6. **`PUBLIC_URL` = el dominio de producción** (`https://<proyecto>.vercel.app`, sin barra final). Es
   opcional: si no la cargás, el servidor usa el dominio de producción que informa Vercel
   (`VERCEL_PROJECT_PRODUCTION_URL`). Usá ese mismo dominio en tu agente. Las URLs por despliegue (`<proyecto>-<hash>-<equipo>.vercel.app`)
   quedan detrás del login de Vercel (Deployment Protection): dejalo así.
7. **Redesplegá** después de cargar variables y comprobá en una ventana privada que
   `https://<proyecto>.vercel.app/.well-known/oauth-protected-resource` devuelve JSON.
8. Si **solo** usás agentes web o de celular (Claude o ChatGPT en el navegador o la app), podés poner
   `ALLOW_LOOPBACK=false`: así nadie puede pedir que la aprobación vuelva a un programa local. Los
   agentes de escritorio y de terminal (Claude Code, Cursor, VS Code, Gemini CLI) necesitan loopback.

## Qué NO hacer

- **No compartas tu URL junto con tu clave**, ni le "prestes" la conexión a nadie.
- **No despliegues una instancia para otras personas con tu token**: verían tus datos. Cada persona,
  su instancia.
- **No subas el `.env`** (ya está en `.gitignore` y `.vercelignore`) ni pegues el token o las claves en
  chats, issues o capturas.
- **No apruebes conexiones que no iniciaste vos.**
- No desactives la protección de los despliegues de preview ni cargues los secretos en Preview.

## Si se filtra algo

| Qué se filtró | Qué hacer |
|---|---|
| `OWNER_PASSPHRASE` | Cargá una nueva (`vercel env add OWNER_PASSPHRASE -e production --sensitive --force`), redesplegá, y además rotá `OAUTH_SECRET` para cortar las conexiones que se hayan aprobado con la vieja. |
| `OAUTH_SECRET`, o sospechás que alguien conectó tu instancia | Generá uno nuevo con `--force` y redesplegá. **Corta todas las conexiones**: después volvés a conectar tu agente con tu clave. No hay revocación individual (el servidor no guarda estado) y un acceso ya emitido sigue valiendo hasta que rotás el secreto. |
| `MOODLE_TOKEN` | Es lo más grave. 1) Sacalo de Vercel (`vercel env rm MOODLE_TOKEN production`) y redesplegá. 2) Si tu campus muestra "Claves de seguridad" en Preferencias, eliminá el token desde ahí. 3) Si no aparece, **pedile al administrador del campus que lo revoque**: según la configuración del sitio, cambiar la contraseña puede no alcanzar. 4) Generá uno nuevo con `npm run token -- --force`. |

## Qué datos ven el agente y la empresa que lo ofrece

Lo que devuelven las herramientas entra en la conversación: nombres de cursos, tareas y cuestionarios,
fechas, estados de entrega, si están calificadas y el nombre del sitio. **No** se envían consignas,
descripciones, notas ni archivos, ni tu nombre. El token y las claves nunca salen del servidor.

## Qué se verificó

Ver [docs/VERIFICACION.md](docs/VERIFICACION.md) y las pruebas en `test/` (`npm test`). Entre otras cosas:
la allowlist no se puede saltar (tampoco con parámetros reservados), el token no aparece en respuestas,
errores ni URLs, PKCE es obligatorio, `redirect_uri` exige coincidencia exacta y la pantalla de aprobación
escapa el HTML y no se puede embeber.

## Reportar una vulnerabilidad

Usá el **reporte privado** del repositorio: pestaña *Security* → *Report a vulnerability*. No abras un
issue público con detalles de un problema de seguridad ni incluyas tokens reales. Si el problema
afecta a una instancia concreta, avisale también a quien la despliega.
