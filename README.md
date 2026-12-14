<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img src="docs/assets/banner-light.svg" alt="moodle-mcp: tu Moodle en tu agente de IA, solo lectura" width="100%">
  </picture>
</p>

<p align="center">
  <img alt="Acceso: solo lectura" src="https://img.shields.io/badge/acceso-solo%20lectura-1b7a43">
  <img alt="MCP: cualquier agente" src="https://img.shields.io/badge/MCP-cualquier%20agente-f07a28">
  <img alt="Node 22 o más" src="https://img.shields.io/badge/node-22%2B-151213">
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-ab3d0c"></a>
</p>

Conectá tu Moodle a tu agente de IA y tenelo como **una secretaria que te avisa lo pendiente**: qué
entregas vencen, qué cuestionarios cierran y qué te quedó sin entregar. Funciona con Claude, ChatGPT,
Cursor, VS Code, Gemini CLI o cualquier otro agente compatible con [MCP](https://modelcontextprotocol.io).

## 🔔 Que te avise sin que preguntes

Sacale el jugo con un agente que trabaja por su cuenta y te escribe primero. Por ejemplo:

- **[Claude Duet](https://claude.com/resources/articles/claude-duet-waitlist-lifted)** revisa tus apps
  conectadas durante el día, te manda un resumen cada mañana y te avisa cuando algo necesita tu atención
  (planes pagos de Claude).
- Las **[tareas programadas de ChatGPT](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt)**
  hacen recordatorios y resúmenes diarios, con aviso al celular o por mail.
- Si usás otro agente, fijate si tiene «tareas programadas» o «recordatorios».

Pedile algo así:

> 💬 «Todas las mañanas avisame qué entregas y cuestionarios cierran en los próximos 3 días, y si me
> quedó algo vencido sin entregar.»

## 💬 O preguntale cuando quieras

- 🗓️ «¿Qué tengo para entregar esta semana?»
- ⏰ «¿Me quedó alguna tarea vencida sin entregar?»
- 📝 «¿Qué cuestionarios cierran pronto y cuántos intentos me quedan?»

> [!IMPORTANT]
> **Es de solo lectura:** no puede entregar, borrar, inscribirse ni enviar nada en el campus.
> Tu agente no recibe consignas, notas, archivos ni tu nombre: solo cursos, actividades, fechas y estados.
> No es oficial: no tiene relación con Moodle, con empresas de IA ni con facultades.
> Se probó con el campus de UTN FRRe (Moodle 4.5).

## ¿Cómo funciona?

```mermaid
flowchart LR
  campus["🎓 Tu campus Moodle"] -->|lee con tu token| mcp["moodle-mcp<br/>tu copia en Vercel"]
  mcp -->|entregas, cuestionarios, calendario| agente["🤖 Tu agente de IA"]
  clave["🔑 Tu clave"] -.->|aprueba la conexión| mcp

  classDef campus fill:#fde8c6,stroke:#c2610f,color:#5a3200
  classDef mcp fill:#f07a28,stroke:#ab3d0c,color:#ffffff
  classDef agente fill:#151213,stroke:#8a7f81,color:#ffffff
  classDef clave fill:#e6f2ea,stroke:#1b7a43,color:#1b7a43
  class campus campus
  class mcp mcp
  class agente agente
  class clave clave
```

Cada persona arma **su propia copia**, gratis en [Vercel](https://vercel.com), que la mantiene encendida
en internet para que tu agente la encuentre desde la web, el celular o el editor. Para conectarla
hace falta una clave que solo sabés vos: sin ella nadie entra, aunque conozca la dirección.

## Instalación

**Necesitás:** tu usuario y contraseña del campus, una cuenta en [GitHub](https://github.com) y otra en
[Vercel](https://vercel.com) (el plan gratis alcanza; activá la verificación en dos pasos) y
[Node.js](https://nodejs.org) 22 o más nuevo.

<a id="llaves"></a>

### 🔑 Las llaves, en limpio

Vas a cruzarte con cuatro. **Solo tenés que recordar una.**

| Llave | Qué es | ¿Recordarla? |
|---|---|:-:|
| Contraseña del campus | La de siempre. Se usa una sola vez, en tu computadora, para pedir el token. No se guarda en ningún lado | Ya la sabés |
| Token del campus (`MOODLE_TOKEN`) | La llave que te da el campus para leer tus datos. Queda en el archivo `.env` y la copiás a Vercel. Cuidala como una contraseña | No |
| Clave interna (`OAUTH_SECRET`) | Texto al azar que usa tu servidor para firmar. También queda en `.env` | No |
| **Clave del dueño** (`OWNER_PASSPHRASE`) | La inventás vos. Te la pide cada vez que conectás un agente: sin ella nadie entra | **Sí** |

### 🤖 Opción fácil: que lo instale tu agente

Si usás un agente que puede usar la terminal de tu computadora (Claude Code, Codex, Cursor, Gemini CLI,
VS Code con Copilot…), pegale esto, con la dirección de tu campus:

```text
Instalame moodle-mcp para conectar mi campus Moodle a mi agente de IA.
Descargá https://github.com/sandobaitt/moodle-mcp en una carpeta nueva
y seguí docs/INSTALAR-CON-AGENTE.md paso a paso.
Mi campus es https://frre.cvg.utn.edu.ar
```

Te guía de a un paso. Tu contraseña la escribís vos en tu propia terminal: el agente nunca la ve.

### 🛠️ O a mano, en 3 pasos

#### 1️⃣ Sacá tu token del campus

Descargá este repositorio (**Code → Download ZIP**), descomprimilo y abrí una terminal en esa carpeta:

```bash
npm ci
npm run token
```

Te pide la dirección del campus (por ejemplo `https://frre.cvg.utn.edu.ar`), tu usuario y tu contraseña.
La contraseña va directo al campus: no se muestra ni se guarda. Los datos para Vercel quedan en el
archivo `.env` (es oculto: si no lo ves, activá «mostrar archivos ocultos»).

> [!CAUTION]
> El token vale como una contraseña: no lo pegues en chats ni lo subas a ningún lado.

#### 2️⃣ Creá tu copia en Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsandobaitt%2Fmoodle-mcp&project-name=moodle-mcp&repository-name=moodle-mcp&env=MOODLE_URL,MOODLE_TOKEN,OAUTH_SECRET,OWNER_PASSPHRASE&envDescription=MOODLE_URL%2C%20MOODLE_TOKEN%20y%20OAUTH_SECRET%3A%20copialos%20del%20archivo%20.env%20que%20cre%C3%B3%20npm%20run%20token.%20OWNER_PASSPHRASE%3A%20invent%C3%A1%20una%20clave%20de%2020%20caracteres%20o%20m%C3%A1s.&envLink=https%3A%2F%2Fgithub.com%2Fsandobaitt%2Fmoodle-mcp%23llaves)

Tocá el botón. Vercel te pide entrar con GitHub, crea tu copia y te muestra un formulario:

- `MOODLE_URL`, `MOODLE_TOKEN` y `OAUTH_SECRET`: copialos del archivo `.env`, cada uno en su campo.
- `OWNER_PASSPHRASE`: inventá una clave de 20 caracteres o más y guardala en tu gestor de contraseñas.

Tocá **Deploy** y esperá a que termine.

> [!TIP]
> Abrí la dirección que te dio Vercel (`https://<tu-proyecto>.vercel.app`). Si ves «Esta es una
> instancia privada», quedó bien.

#### 3️⃣ Conectalo a tu agente

Agregá `https://<tu-proyecto>.vercel.app/mcp` como servidor MCP remoto (en algunas apps se llama
«conector personalizado»). Se abre la pantalla de aprobación: escribí tu `OWNER_PASSPHRASE` y tocá
**Autorizar**. Listo: en un chat nuevo, preguntale qué tenés para entregar.

<details>
<summary><b>🧩 Cómo agregarlo en cada agente</b></summary>
<br>

Los menús cambian seguido. Si no los encontrás, buscá «MCP» o «conector personalizado» en la ayuda de tu agente.

| Agente | Cómo agregarlo |
|---|---|
| Claude (web, escritorio, celular) | **Configuración → Conectores → Agregar conector personalizado** y pegá la dirección |
| ChatGPT | Activá el **modo desarrollador** en la configuración de apps o conectores y creá uno con la dirección. Depende de tu plan |
| Claude Code | `claude mcp add --transport http moodle https://<tu-proyecto>.vercel.app/mcp` |
| Cursor | En `~/.cursor/mcp.json`: `{"mcpServers": {"moodle": {"url": "https://<tu-proyecto>.vercel.app/mcp"}}}` |
| VS Code | En `.vscode/mcp.json`: `{"servers": {"moodle": {"type": "http", "url": "https://<tu-proyecto>.vercel.app/mcp"}}}` |
| Gemini CLI | En `~/.gemini/settings.json`: `{"mcpServers": {"moodle": {"httpUrl": "https://<tu-proyecto>.vercel.app/mcp"}}}` |

> [!NOTE]
> **Qué se probó:** con Claude (claude.ai), la conexión y la aprobación funcionan; falta confirmar
> cada herramienta desde ahí (en modo local sí se probaron con datos reales). Los demás agentes usan
> las direcciones de regreso que publican en su documentación, pero todavía no se probaron. Si lo
> probás con otro, contalo en un issue.

Si la conexión falla con «redirect_uri no permitida», tu agente usa una dirección de regreso que el
servidor no conoce: agregala en Vercel con la variable `EXTRA_REDIRECT_URIS`
(ver [docs/TECNICO.md](docs/TECNICO.md)).

</details>

<details>
<summary><b>🧰 Qué puede consultar tu agente</b></summary>
<br>

| En tu agente se ve como | Qué consulta |
|---|---|
| Mis cursos | Tus cursos activos |
| Próximas entregas | Tareas con fecha límite cercana y si las entregaste (también las grupales), más las vencidas sin entregar de las últimas dos semanas |
| Cuestionarios | Cuestionarios que abren o cierran pronto y tus intentos |
| Estado de una entrega | Cómo está cualquier tarea, de cualquier fecha: la busca por nombre o por el número del enlace del campus |
| Calendario | Eventos del calendario de Moodle que esperan una acción tuya |
| Diagnóstico del conector | Qué consultas permite tu campus, para cuando algo no anda |

</details>

<details>
<summary><b>🩺 Si algo no anda</b></summary>
<br>

| Qué pasa | Qué hacer |
|---|---|
| `npm run token` dice «Usuario o contraseña incorrectos» | Probá entrar al campus en el navegador con los mismos datos |
| `npm run token` no puede contactar al campus | Revisá la dirección. Si entrás al campus con un botón de ingreso institucional, este método puede no funcionar |
| La página de Vercel muestra error 500 | Falta alguna llave o es muy corta. Corregila en **Settings → Environment Variables** y volvé a desplegar (**Deployments → Redeploy**). Si están todas bien, agregá `PUBLIC_URL` con tu dirección de Vercel |
| Ves una pantalla de inicio de sesión de Vercel | Estás usando la dirección de un despliegue puntual. Usá la dirección principal del proyecto |
| «La clave no es correcta» | Es tu `OWNER_PASSPHRASE`, tal como la cargaste en Vercel |
| «Demasiados intentos» | Hubo 5 claves incorrectas seguidas. Esperá 10 minutos |
| El agente dice que el token no es válido o venció | Generá uno nuevo con `npm run token -- --force`, reemplazalo en Vercel y volvé a desplegar |
| Una herramienta dice que el campus no permite la consulta | Pedile a tu agente que corra el diagnóstico del conector. También podés correr `npm run build && npm run probe` |
| La conexión falla con «redirect_uri no permitida» | Agregá la dirección de regreso de tu agente en `EXTRA_REDIRECT_URIS` |

</details>

## Seguridad

> [!WARNING]
> - **Una copia por persona.** Si armás una para otros con tu token, verían tus datos.
> - **Aprobá solo conexiones que acabás de iniciar vos** desde tu agente. Si alguien te manda un link para aprobar, rechazalo.
> - **Si se filtra algo**, [SECURITY.md](SECURITY.md) dice qué cambiar. Leelo antes de empezar.

Para reportar una vulnerabilidad, usá el reporte privado de la pestaña *Security* del repositorio.

---

<p align="center">
  <a href="docs/TECNICO.md">Detalle técnico y uso local sin Vercel</a> ·
  <a href="docs/VERIFICACION.md">Qué se verificó</a> ·
  <a href="LICENSE">MIT</a> ·
  Hecho por <a href="https://github.com/sandobaitt">sandobaitt</a>
</p>
