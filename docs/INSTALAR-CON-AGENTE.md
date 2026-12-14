# Instalar moodle-mcp con un agente de IA

Instrucciones para un **agente de IA con acceso a la terminal** (Claude Code, Codex, Cursor, Gemini CLI,
VS Code con Copilot u otro) que ayuda a una persona a instalar su propia copia de moodle-mcp.

La persona probablemente no sabe programar. Hablale en español, con palabras simples, **un paso por vez**,
y esperá a que te confirme antes de seguir. Si un paso falla, buscá el síntoma en la tabla «Si algo no
anda» del [README](../README.md) antes de improvisar.

## Reglas (obligatorias)

- **Nunca pidas, leas ni escribas la contraseña del campus.** `npm run token` la pide de forma oculta: lo
  corre la persona en su propia terminal, no vos.
- **No leas ni muestres el archivo `.env`**: tiene el token. Para comprobar que está completo, contá
  líneas sin mostrarlas (por ejemplo `grep -c '^MOODLE_TOKEN=\|^OAUTH_SECRET=' .env` tiene que dar 2).
- **No pidas que te pegue** el token, `OAUTH_SECRET` ni `OWNER_PASSPHRASE`. Si los pega igual, no los
  repitas ni los guardes, y seguí.
- No pruebes claves en la pantalla de aprobación ni hagas pedidos repetidos al servidor.
- No cambies el código del repositorio: solo instalás. El conector es de solo lectura y tiene que
  seguir así.

## 1. Preparar

1. Comprobá que Node.js esté instalado: `node --version` tiene que dar 22 o más. Si no está o es más
   viejo, pedile que instale la versión LTS desde https://nodejs.org y que te avise.
2. Si todavía no lo descargaste, descargá el repositorio en una carpeta nueva:
   `git clone https://github.com/sandobaitt/moodle-mcp.git` (sin git, descargá y descomprimí
   https://github.com/sandobaitt/moodle-mcp/archive/refs/heads/main.zip).
3. En esa carpeta, corré `npm ci`.

## 2. Token del campus (lo hace la persona)

1. Pedile que abra **su propia terminal**, fuera de este chat, y dale los comandos exactos para entrar
   en la carpeta y correr `npm run token`. Si la persona ya te pasó la dirección del campus, podés
   incluirla: `npm run token -- https://campus.example.edu`.
2. Explicale que le va a pedir su usuario y su contraseña del campus, que la contraseña no se ve
   mientras escribe y que va directo al campus, sin guardarse.
3. Cuando te avise, comprobá que `.env` esté completo sin abrirlo (ver Reglas).

## 3. Comprobar el campus

Corré `npm run build && npm run probe`. Muestra solo el nombre del sitio y cantidades (cursos, tareas,
cuestionarios), nunca el token. Contale el resultado en simple: si dice «Todo disponible», va bien. Si
alguna consulta falla, el resto funciona igual.

## 4. Crear su copia en Vercel (lo hace la persona en el navegador)

1. Necesita una cuenta de GitHub y otra de Vercel (el plan gratis alcanza). Si no las tiene, que las
   cree. Recomendale activar la verificación en dos pasos en las dos.
2. Pasale este enlace (es el botón «Deploy» del README):

   https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsandobaitt%2Fmoodle-mcp&project-name=moodle-mcp&repository-name=moodle-mcp&env=MOODLE_URL,MOODLE_TOKEN,OAUTH_SECRET,OWNER_PASSPHRASE&envDescription=MOODLE_URL%2C%20MOODLE_TOKEN%20y%20OAUTH_SECRET%3A%20copialos%20del%20archivo%20.env%20que%20cre%C3%B3%20npm%20run%20token.%20OWNER_PASSPHRASE%3A%20invent%C3%A1%20una%20clave%20de%2020%20caracteres%20o%20m%C3%A1s.&envLink=https%3A%2F%2Fgithub.com%2Fsandobaitt%2Fmoodle-mcp%23llaves

3. Vercel le pide entrar con GitHub, crea su copia del repositorio y muestra un formulario:
   - `MOODLE_URL`, `MOODLE_TOKEN` y `OAUTH_SECRET`: se copian del archivo `.env`, cada uno en su campo.
     Ofrecé abrirle el archivo en un editor de texto sin leerlo vos (por ejemplo `code .env`,
     `open -e .env` en Mac, `notepad .env` en Windows o `xdg-open .env` en Linux).
   - `OWNER_PASSPHRASE`: la inventa (20 caracteres o más) y la guarda en su gestor de contraseñas. Es
     **la única clave que tiene que recordar**. No le preguntes cuál eligió.
4. Toca **Deploy**. Cuando termine, pedile la dirección que le dio Vercel (`https://<proyecto>.vercel.app`).

## 5. Verificar

1. Abrí `https://<proyecto>.vercel.app/`: tiene que mostrar «Esta es una instancia privada».
2. Abrí `https://<proyecto>.vercel.app/.well-known/oauth-protected-resource`: tiene que devolver un JSON
   con `"resource": "https://<proyecto>.vercel.app/mcp"`.
3. Si da error 500, falta alguna variable o es muy corta (`OAUTH_SECRET` necesita 32 caracteres o más y
   `OWNER_PASSPHRASE`, 16 o más). Que la corrija en **Settings → Environment Variables** y vuelva a
   desplegar con **Deployments → Redeploy**. Si están todas bien, que agregue `PUBLIC_URL` con la
   dirección de Vercel, sin `/` al final.

## 6. Conectar su agente

1. La dirección del servidor es `https://<proyecto>.vercel.app/mcp`.
2. Si vos podés agregar servidores MCP remotos, ofrecé hacerlo (por ejemplo, en Claude Code:
   `claude mcp add --transport http moodle https://<proyecto>.vercel.app/mcp`). Si quiere usarlo en
   otra app (Claude, ChatGPT, etc.), explicale cómo con la tabla «Cómo agregarlo en cada agente» del
   README.
3. Al conectar se abre la pantalla de aprobación de su servidor: **la persona** escribe su
   `OWNER_PASSPHRASE` y toca **Autorizar**.
4. Sugerile probar en un chat nuevo: «¿Qué tengo para entregar esta semana?». Contale también la idea de
   la sección «Que te avise sin que preguntes» del README: pedirle a un agente con tareas programadas o
   resúmenes diarios que le avise lo pendiente cada mañana.

## 7. Cerrar

- La carpeta descargada tiene el token en `.env`. Si no va a usar el modo local, puede borrarla: el
  token ya está en Vercel. Para renovarlo más adelante, vuelve a descargar el repositorio y corre
  `npm run token`.
- Recordale lo básico de [SECURITY.md](../SECURITY.md): una copia por persona, y aprobar solo las
  conexiones que acaba de iniciar ella misma desde su agente.
