# moodle-mcp

Un servidor [MCP](https://modelcontextprotocol.io) para que **tu agente de IA vea tu Moodle**: qué tenés
para entregar, qué cuestionarios abren o cierran, qué hay en el calendario y si ya entregaste cada tarea.
Funciona con cualquier agente que admita servidores MCP remotos, como Claude, ChatGPT, Cursor, VS Code
o Gemini CLI.

**Es de solo lectura.** No puede entregar, borrar, inscribirse ni enviar nada en el campus.
No es un producto oficial: no tiene relación con Moodle, con ninguna empresa de IA ni con ninguna facultad.

Se probó con el campus de UTN FRRe (Moodle 4.5). Debería funcionar en otros campus Moodle que
permitan usar la app móvil oficial.

## Qué le podés preguntar a tu agente

- «¿Qué tengo para entregar esta semana?»
- «¿Me quedó alguna tarea vencida sin entregar?»
- «¿Qué cuestionarios cierran en los próximos 10 días y cuántos intentos me quedan?»
- «¿Ya entregamos el TP grupal de Sistemas Operativos?»

El agente usa estas herramientas, todas de lectura:

| En tu agente se ve como | Qué consulta |
|---|---|
| Mis cursos | Tus cursos activos |
| Próximas entregas | Tareas con fecha límite cercana y si las entregaste (también las grupales), más las vencidas sin entregar de las últimas dos semanas |
| Cuestionarios | Cuestionarios que abren o cierran pronto y tus intentos |
| Estado de una entrega | Cómo está una tarea puntual |
| Calendario | Eventos del calendario de Moodle que esperan una acción tuya |
| Diagnóstico del conector | Qué consultas permite tu campus, para cuando algo no anda |

El agente **no** recibe las consignas, tus notas, tus archivos ni tu nombre: solo nombres de cursos y
actividades, fechas y estados.

## Cómo funciona

Cada persona arma **su propia copia** del conector (una «instancia»), con su propio acceso al campus.
Vive gratis en [Vercel](https://vercel.com), un servicio que mantiene el conector encendido en
internet para que tu agente lo encuentre desde la web, la app de escritorio, el editor o el celular.

Cuando lo conectás, se abre una pantalla de aprobación de tu instancia y vos escribís una clave que
solo sabés vos. Sin esa clave, nadie puede conectarse aunque conozca la dirección.

## Qué necesitás

- Tu usuario y contraseña del campus (la contraseña solo se usa una vez, en tu computadora).
- Una cuenta de [GitHub](https://github.com) y una de [Vercel](https://vercel.com) (el plan gratuito alcanza).
  Te conviene activar la verificación en dos pasos en las dos.
- [Node.js](https://nodejs.org) 22 o más nuevo instalado en tu computadora.
- Un agente de IA que permita agregar servidores MCP remotos («conectores personalizados» en algunas apps).
- Unos 20 minutos. No hace falta saber programar: son comandos para copiar y pegar.

## Guía paso a paso

### 1. Sacá tu token del campus

El token es una llave personal que el campus le da a la app móvil de Moodle. El conector usa una
igual para leer tus datos.

1. En GitHub, tocá **Fork** arriba a la derecha de este repositorio: así te queda una copia en tu cuenta.
2. Descargá tu copia con **Code → Download ZIP** y descomprimila.
3. Abrí una terminal dentro de esa carpeta y corré:

   ```bash
   npm ci
   npm run token
   ```

   Te pide la dirección del campus (por ejemplo `https://frre.cvg.utn.edu.ar`), tu usuario y tu
   contraseña. **La contraseña va directo al campus: no se muestra ni se guarda.** El token queda en
   un archivo `.env` dentro de la carpeta.

4. Opcional: `npm run build && npm run probe` comprueba qué permite tu campus. Si dice «Todo
   disponible», vas bien.

**Tratá el token como una contraseña:** no lo pegues en chats ni lo subas a ningún lado. El conector
solo lee, pero con el token alguien podría actuar como vos en el campus.

### 2. Creá tu instancia en Vercel

1. En Vercel, tocá **Add New → Project** e importá tu copia del repositorio.
2. Dejá la configuración como viene y tocá **Deploy**. Va a terminar con error 500 porque todavía
   faltan los datos del paso 3: es lo esperado.
3. Anotá la dirección que te asignó Vercel, del tipo `https://<tu-proyecto>.vercel.app`.

### 3. Cargá tus datos en Vercel

En el proyecto, andá a **Settings → Environment Variables**. Cargá estas cinco, solo para
**Production**, y marcá como **Sensitive** las tres que lo indican:

| Nombre | Qué poner |
|---|---|
| `MOODLE_URL` | La dirección del campus, la misma del paso 1 |
| `MOODLE_TOKEN` | El token: abrí el archivo `.env` con un editor de texto y copiá lo que sigue a `MOODLE_TOKEN=` (es un archivo oculto: si no lo ves, activá «mostrar archivos ocultos»). **Sensitive** |
| `PUBLIC_URL` | La dirección de Vercel del paso 2, sin barra al final |
| `OWNER_PASSPHRASE` | Tu clave para aprobar conexiones: 20 caracteres o más, al azar. Guardala en tu gestor de contraseñas. **Sensitive** |
| `OAUTH_SECRET` | Otra clave al azar de 32 caracteres o más. No hace falta que la recuerdes. **Sensitive** |

Para generar claves al azar, corré esto en la terminal (una vez para cada una):

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

Después andá a **Deployments**, abrí el último y tocá **Redeploy**: los datos nuevos se aplican recién
en un despliegue nuevo.

Para comprobar que quedó bien, abrí `https://<tu-proyecto>.vercel.app` en el navegador. Tenés que ver
la página «Esta es una instancia privada» con la dirección del servidor MCP.

### 4. Conectalo a tu agente

La dirección de tu servidor es la que muestra tu página: `https://<tu-proyecto>.vercel.app/mcp`.
Agregala en tu agente como servidor MCP remoto. Cuando lo conectes se abre la pantalla de aprobación
de tu instancia: escribí tu `OWNER_PASSPHRASE` y tocá **Autorizar**. Después, en un chat nuevo,
preguntale qué tenés para entregar.

Cómo agregarlo en algunos agentes (los menús cambian seguido; si no los encontrás, buscá «MCP» o
«conector personalizado» en la ayuda de tu agente):

| Agente | Cómo agregarlo |
|---|---|
| Claude (web, escritorio, celular) | **Configuración → Conectores → Agregar conector personalizado** y pegá la dirección. |
| ChatGPT | Activá el **modo desarrollador** en la configuración de apps o conectores y creá uno con la dirección. Depende de tu plan. |
| Claude Code | `claude mcp add --transport http moodle https://<tu-proyecto>.vercel.app/mcp` |
| Cursor | En `~/.cursor/mcp.json`: `{"mcpServers": {"moodle": {"url": "https://<tu-proyecto>.vercel.app/mcp"}}}` |
| VS Code | En `.vscode/mcp.json`: `{"servers": {"moodle": {"type": "http", "url": "https://<tu-proyecto>.vercel.app/mcp"}}}` |
| Gemini CLI | En `~/.gemini/settings.json`: `{"mcpServers": {"moodle": {"httpUrl": "https://<tu-proyecto>.vercel.app/mcp"}}}` |

**Qué se probó:** con Claude (claude.ai), la conexión y la aprobación funcionan; falta confirmar
cada herramienta respondiendo desde ahí (en modo local sí se probaron con datos reales). Los demás
agentes usan las direcciones de regreso que publican en su documentación, pero todavía no se probaron. Si lo probás con otro agente, contalo en un
issue. Si tu agente usa una dirección de regreso que el servidor no conoce, la conexión falla con
«redirect_uri no permitida»: agregala en Vercel con la variable `EXTRA_REDIRECT_URIS` (ver
[docs/TECNICO.md](docs/TECNICO.md)).

## Si algo no anda

| Qué pasa | Qué hacer |
|---|---|
| `npm run token` dice «Usuario o contraseña incorrectos» | Probá entrar al campus en el navegador con los mismos datos. |
| `npm run token` no puede contactar al campus | Revisá la dirección. Si entrás al campus con un botón de ingreso institucional, este método puede no funcionar. |
| La página de Vercel muestra error 500 | Falta alguna de las cinco variables o es muy corta. Revisalas y volvé a desplegar. |
| Ves una pantalla de inicio de sesión de Vercel | Estás usando la dirección de un despliegue puntual. Usá la dirección principal del proyecto. |
| «La clave no es correcta» | Es tu `OWNER_PASSPHRASE`, tal como la cargaste en Vercel. |
| «Demasiados intentos» | Hubo 5 claves incorrectas seguidas. Esperá 10 minutos. |
| El agente dice que el token no es válido o venció | Generá uno nuevo con `npm run token -- --force`, reemplazalo en Vercel y volvé a desplegar. |
| Una herramienta dice que el campus no permite la consulta | Pedile a tu agente que corra el diagnóstico del conector: muestra qué permite tu campus. |
| La conexión falla con «redirect_uri no permitida» | Tu agente usa una dirección de regreso que el servidor no conoce. Agregala en `EXTRA_REDIRECT_URIS`. |

## Seguridad, en corto

Leé [SECURITY.md](SECURITY.md) antes de empezar. Lo más importante:

- **Una instancia por persona.** No armes una para otros con tu token: verían tus datos.
- **Aprobá conexiones solo justo después de iniciar la conexión vos mismo desde tu agente.** Si
  alguien te manda un link para aprobar, rechazalo.
- **Si se filtra algo**, SECURITY.md dice qué cambiar según qué se filtró.
- Para reportar una vulnerabilidad, usá el reporte privado de la pestaña *Security* del repositorio.

## Más información

- [docs/TECNICO.md](docs/TECNICO.md): cómo está construido, uso local (sin Vercel), variables
  opcionales, clientes OAuth admitidos y límites del OAuth.
- [docs/VERIFICACION.md](docs/VERIFICACION.md): qué se probó contra el campus real y en producción, y
  qué falta verificar.

Licencia MIT.
