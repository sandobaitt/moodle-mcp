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

**Una secretaria para tu Moodle.** Conectá el campus a tu agente de IA (Claude, ChatGPT, Cursor u otro
compatible con [MCP](https://modelcontextprotocol.io)) y que te avise lo que tenés pendiente.

## Qué le podés pedir

- 🗓️ «¿Qué tengo para entregar esta semana?»
- 📝 «¿Qué cuestionarios cierran pronto?»
- ✅ «¿Cómo quedó mi entrega del TP de Probabilidad?»
- 🔔 «Todas las mañanas avisame qué vence en los próximos 3 días.»

El aviso diario necesita un agente que trabaje solo, como
[Claude Duet](https://claude.com/resources/articles/claude-duet-waitlist-lifted) o las
[tareas programadas de ChatGPT](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt).

> [!IMPORTANT]
> **Solo lee.** No puede entregar, borrar ni enviar nada, y tu agente no ve tus notas ni las consignas.
> Es un proyecto no oficial, probado con el campus de UTN FRRe.

## Cómo instalarlo

**Antes de empezar**, creá una cuenta gratis en [GitHub](https://github.com) y otra en
[Vercel](https://vercel.com), e instalá [Node.js](https://nodejs.org) (versión 22 o más nueva).

### 🤖 Opción 1: que lo haga tu agente

Para agentes que usan la terminal de tu computadora, como Claude Code, Codex, Cursor o Gemini CLI.
Copiá esto, cambiá la dirección por la de tu campus y pegáselo:

```text
Instalame moodle-mcp para conectar mi campus Moodle a mi agente de IA.
Descargá https://github.com/sandobaitt/moodle-mcp en una carpeta nueva
y seguí docs/INSTALAR-CON-AGENTE.md paso a paso.
Mi campus es https://frre.cvg.utn.edu.ar
```

Te guía paso a paso. Tu contraseña la escribís vos en tu terminal: el agente no la ve.

### 🛠️ Opción 2: hacerlo vos

**1. Pedí tu token**, la llave con la que el conector lee tu campus. Descargá este repositorio
(**Code → Download ZIP**), descomprimilo, abrí una terminal en esa carpeta y corré:

```bash
npm ci
npm run token
```

Te pide la dirección del campus, tu usuario y tu contraseña. La contraseña no se guarda.

**2. Creá tu copia en Vercel.** Tocá el botón y completá el formulario:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsandobaitt%2Fmoodle-mcp&project-name=moodle-mcp&repository-name=moodle-mcp&env=MOODLE_URL,MOODLE_TOKEN,OAUTH_SECRET,OWNER_PASSPHRASE&envDescription=MOODLE_URL%2C%20MOODLE_TOKEN%20y%20OAUTH_SECRET%3A%20copialos%20del%20archivo%20.env%20que%20cre%C3%B3%20npm%20run%20token.%20OWNER_PASSPHRASE%3A%20invent%C3%A1%20una%20clave%20de%2020%20caracteres%20o%20m%C3%A1s.&envLink=https%3A%2F%2Fgithub.com%2Fsandobaitt%2Fmoodle-mcp%23llaves)

<a id="llaves"></a>

| Campo | Qué poner |
|---|---|
| `MOODLE_URL`, `MOODLE_TOKEN` y `OAUTH_SECRET` | Copialos del archivo `.env` que se creó en la carpeta. Está oculto: activá «mostrar archivos ocultos» |
| `OWNER_PASSPHRASE` | Inventá una clave de 20 caracteres o más. **Es la única que tenés que guardar** |

Tocá **Deploy**. Cuando termine, abrí la dirección que te da Vercel: si dice «Esta es una instancia
privada», quedó bien.

**3. Conectá tu agente.** Agregale un conector personalizado (o «servidor MCP») con esa dirección y
`/mcp` al final: `https://<tu-proyecto>.vercel.app/mcp`. Cuando te la pida, escribí tu
`OWNER_PASSPHRASE` y tocá **Autorizar**.

¡Listo! Abrí un chat nuevo y preguntale qué tenés para entregar.

## Cuidá tus llaves

- **No compartas tu token ni tu `OWNER_PASSPHRASE`**, ni los pegues en un chat. Con el token, alguien
  podría actuar como vos en el campus.
- **Autorizá solo conexiones que acabás de iniciar vos.** Si te mandan un link para aprobar, rechazalo.
- **Cada persona necesita su propia copia.** Quien use la tuya ve tus datos.

Si se te filtró algo, seguí los pasos de [SECURITY.md](SECURITY.md).

## Más ayuda

<details>
<summary><b>🧩 Cómo agregarlo en cada agente</b></summary>
<br>

| Agente | Cómo agregarlo |
|---|---|
| Claude (web, escritorio, celular) | **Configuración → Conectores → Agregar conector personalizado** y pegá la dirección |
| ChatGPT | Activá el **modo desarrollador** en la configuración de apps o conectores y creá uno con la dirección. Depende de tu plan |
| Claude Code | `claude mcp add --transport http moodle https://<tu-proyecto>.vercel.app/mcp` |
| Cursor | En `~/.cursor/mcp.json`: `{"mcpServers": {"moodle": {"url": "https://<tu-proyecto>.vercel.app/mcp"}}}` |
| VS Code | En `.vscode/mcp.json`: `{"servers": {"moodle": {"type": "http", "url": "https://<tu-proyecto>.vercel.app/mcp"}}}` |
| Gemini CLI | En `~/.gemini/settings.json`: `{"mcpServers": {"moodle": {"httpUrl": "https://<tu-proyecto>.vercel.app/mcp"}}}` |

Los menús cambian seguido: si no los encontrás, buscá «MCP» en la ayuda de tu agente. Se probó con
Claude y Claude Duet. Si lo usás con otro, contanos en un issue cómo te fue.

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
| La conexión falla con «redirect_uri no permitida» | Agregá la dirección de regreso de tu agente en `EXTRA_REDIRECT_URIS` (ver [docs/TECNICO.md](docs/TECNICO.md)) |

</details>

<details>
<summary><b>🧰 Qué puede consultar</b></summary>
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
<summary><b>💡 Cómo funciona</b></summary>
<br>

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

Tu copia vive en Vercel, que la mantiene encendida en internet para que tu agente la encuentre.

</details>

---

<p align="center">
  <a href="docs/TECNICO.md">Detalle técnico y uso local sin Vercel</a> ·
  <a href="docs/VERIFICACION.md">Qué se verificó</a> ·
  <a href="LICENSE">MIT</a> ·
  Hecho por <a href="https://github.com/sandobaitt">sandobaitt</a>
</p>
