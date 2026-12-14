/**
 * Páginas HTML del servidor remoto: aprobación OAuth, errores e inicio.
 * Sin JavaScript ni recursos externos (CSP default-src 'none'); fondo e íconos en SVG inline; tipografía del sistema.
 */

import { TOPO_H, TOPO_THICK, TOPO_THIN, TOPO_W } from "./topo.js";

export const REPO_URL = "https://github.com/sandobaitt/moodle-mcp";

export const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
};

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Íconos: trazo 1.75, extremos redondeados, 20×20, heredan el color del texto.
const svg = (paths: string, cls = "i") =>
  `<svg class="${cls}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
const ICON = {
  mark: svg('<path d="M3 9.5 12 5l9 4.5-9 4.5-9-4.5Z"/><path d="M7 11.5V16c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4.5"/>', "i mark"),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', "i sm"),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  cross: svg('<path d="M7 7l10 10M17 7 7 17"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  alert: svg('<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.1"/>'),
  stop: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.3v.1"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>'),
};

const CSS = `
:root{color-scheme:light dark;
--g1:#fff4ea;--g2:#ffe9d6;--g3:#ffdcc0;--line-topo:#f07a28;
--card:#ffffff;--text:#1d191a;--muted:#5d5456;--line:#ddd3d4;--field:#8a7f81;
--btn:#151213;--btn-hover:#2e292a;--on-btn:#fff;--ring:#151213;--link:#ab3d0c;
--ok:#1b7a43;--no:#b42318;--chip:#e6f2ea;--note:#fde8c6;--note-text:#5a3200;--err-bg:#fbe1de;--err-text:#8a1c12;
--shadow:0 2px 4px rgba(120,40,0,.08),0 24px 60px rgba(160,60,10,.22)}
@media (prefers-color-scheme:dark){:root{
--g1:#1d110b;--g2:#140c08;--g3:#0c0705;--line-topo:#ff8a3a;
--card:#1d191a;--text:#f3ecec;--muted:#b5aaac;--line:#3a3233;--field:#8d8183;
--btn:#f6eeea;--btn-hover:#ffffff;--on-btn:#151213;--ring:#ffb27a;--link:#ffab79;
--ok:#6fd39a;--no:#ff8b80;--chip:#16301f;--note:#3a2711;--note-text:#f6d39a;--err-bg:#3a1715;--err-text:#ffb4ab;
--shadow:0 2px 4px rgba(0,0,0,.4),0 24px 60px rgba(0,0,0,.55)}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--g2)}
body{margin:0;min-height:100vh;color:var(--text);position:relative;overflow-x:hidden;
background:linear-gradient(125deg,var(--g1) 0%,var(--g2) 50%,var(--g3) 100%) fixed;
font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
padding:clamp(1.25rem,6vh,4rem) 1rem 2.5rem;caret-color:var(--link)}
::selection{background:color-mix(in srgb,var(--g2) 35%,transparent)}
.topo{position:fixed;inset:-8%;z-index:0;pointer-events:none;will-change:transform}
.topo svg{display:block;width:100%;height:100%}
.topo path{fill:none;stroke:var(--line-topo);vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round}
.topo .thin{stroke-width:1;opacity:.55}.topo .thick{stroke-width:2;opacity:.95}
@media (prefers-reduced-motion:no-preference){
.topo{animation:relieve 1.8s cubic-bezier(.16,1,.3,1) both,deriva 70s ease-in-out 1.8s infinite alternate}}
@keyframes relieve{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}
@keyframes deriva{0%{transform:none}50%{transform:translate3d(-3%,2%,0) scale(1.05) rotate(.6deg)}100%{transform:translate3d(2.5%,-2%,0) scale(1.03) rotate(-.5deg)}}
.card{position:relative;z-index:1;max-width:27rem;margin:0 auto;background:var(--card);border-radius:22px;box-shadow:var(--shadow);
padding:2rem 1.75rem 1.4rem}
.top{text-align:center;margin:0 0 1.4rem}
.avatar{display:inline-grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--btn);color:var(--on-btn);
box-shadow:0 0 0 5px color-mix(in srgb,var(--btn) 12%,transparent);margin:0 0 .75rem}
.avatar .i{width:32px;height:32px}
.name{display:flex;justify-content:center;align-items:center;gap:.5rem;flex-wrap:wrap;font-weight:650;color:var(--muted);font-size:.9375rem}
.name b{color:var(--text)}
.chip{display:inline-flex;align-items:center;gap:.3rem;font-size:.75rem;font-weight:650;color:var(--ok);background:var(--chip);
padding:.18rem .55rem;border-radius:999px}
h1{font-size:1.5rem;line-height:1.25;font-weight:650;letter-spacing:-.015em;margin:0 0 .4rem;text-align:center;text-wrap:balance}
.sub{text-align:center}
p{margin:0 0 1rem}
.muted{color:var(--muted);font-size:.9375rem}
.i{flex:none;width:20px;height:20px}.i.sm{width:14px;height:14px}
.perms{list-style:none;margin:1.25rem 0;padding:0;border-top:1px solid var(--line)}
.perms li{display:flex;gap:.65rem;align-items:flex-start;padding:.7rem 0;border-bottom:1px solid var(--line)}
.perms .i{margin-top:.1rem}.perms .yes .i{color:var(--ok)}.perms .no .i{color:var(--no)}
.dest{display:flex;align-items:baseline;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin:0 0 1.1rem}
.dest span{color:var(--muted);font-size:.9375rem}
.dest strong{font-size:1.125rem;font-weight:700;overflow-wrap:anywhere}
.note{display:flex;gap:.65rem;align-items:flex-start;border-radius:14px;padding:.85rem 1rem;margin:0 0 1.4rem;font-size:.9375rem}
.note p{margin:0}.note .i{margin-top:.05rem}
.warn{background:var(--note);color:var(--note-text)}
.err{background:var(--err-bg);color:var(--err-text)}
label{display:block;font-size:.875rem;font-weight:600;color:var(--muted);margin:0}
input[type=password]{display:block;width:100%;font:inherit;font-size:1.05rem;color:var(--text);background:transparent;
border:0;border-bottom:1.5px solid var(--field);border-radius:0;padding:.55rem .1rem .45rem;margin:0}
input[type=password]:focus-visible{outline:none;border-bottom-color:var(--text);box-shadow:0 1.5px 0 var(--text)}
input[aria-invalid=true]{border-bottom-color:var(--no)}
.hint{color:var(--muted);font-size:.8125rem;margin:.4rem 0 1.5rem}
.actions{display:flex;flex-direction:column;gap:.6rem}
.btn{font:inherit;font-weight:650;font-size:1rem;border-radius:999px;padding:.85rem 1.25rem;cursor:pointer;border:1.5px solid transparent;
transition:background-color .15s ease-out,transform .15s ease-out}
.btn:active{transform:scale(.98)}
.primary{background:var(--btn);color:var(--on-btn);box-shadow:0 6px 16px rgba(0,0,0,.18)}.primary:hover{background:var(--btn-hover)}
.secondary{background:transparent;color:var(--text);border-color:var(--line)}
.secondary:hover{background:color-mix(in srgb,var(--text) 6%,transparent)}
:focus-visible{outline:2.5px solid var(--ring);outline-offset:3px}
a{color:var(--link);text-underline-offset:.18em;font-weight:600}
code.url{display:block;font:500 .9375rem/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:color-mix(in srgb,var(--text) 6%,transparent);
border-radius:12px;padding:.75rem .9rem;margin:.35rem 0 1rem;overflow-wrap:anywhere;user-select:all}
.label{font-weight:600;font-size:.875rem;color:var(--muted)}
.foot{text-align:center;color:var(--muted);font-size:.8125rem;margin:1.4rem 0 0;padding-top:1rem;border-top:1px solid var(--line)}
.foot p{margin:0 0 .3rem}.foot p:last-child{margin:0}
@media (max-width:30rem){.card{padding:1.6rem 1.15rem 1.15rem;border-radius:18px}.top{margin-bottom:1.1rem}.avatar{width:56px;height:56px}
.avatar .i{width:28px;height:28px}h1{font-size:1.35rem}.perms{margin:1rem 0}.perms li{padding:.55rem 0}.note{padding:.7rem .85rem;margin-bottom:1.15rem}}
@media (prefers-reduced-motion:reduce){.btn{transition:none}.btn:active{transform:none}}
`;

// Fondo: mapa de curvas de nivel generado por scripts/gen-topo.mjs (una de cada cinco, más gruesa).
// SVG inline y animación solo con transform/opacity (la CSP no permite scripts ni imágenes): el mapa
// se desplaza y respira muy despacio. Quieto si la persona pide menos movimiento.
const BG = `<div class="topo" aria-hidden="true"><svg viewBox="0 0 ${TOPO_W} ${TOPO_H}" preserveAspectRatio="xMidYMid slice" focusable="false">
<path class="thin" d="${TOPO_THIN}"/><path class="thick" d="${TOPO_THICK}"/></svg></div>`;

const GH_USER = "sandobaitt";

function layout(title: string, inner: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="robots" content="noindex">
<title>${escapeHtml(title)} · moodle-mcp</title><style>${CSS}</style></head>
<body>${BG}
<main class="card">
<div class="top"><span class="avatar">${ICON.mark}</span>
<div class="name"><span><b>moodle-mcp</b> · conector para Moodle</span><span class="chip">${ICON.lock}Solo lectura</span></div></div>
${inner}
<div class="foot"><p>Conector no oficial: no tiene relación con Moodle ni con tu facultad.</p>
<p>Hecho por <a href="https://github.com/${GH_USER}" rel="noreferrer">${GH_USER}</a> · <a href="${REPO_URL}" rel="noreferrer">Cómo funciona</a></p></div>
</main>
</body></html>`;
}

export interface Page {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const page = (status: number, title: string, inner: string, extra: Record<string, string> = {}): Page => ({
  status,
  headers: { ...PAGE_HEADERS, ...extra },
  body: layout(title, inner),
});

/** Pantalla de aprobación. `error` aparece sobre el campo de clave. */
export function consentPage(clientName: string, destination: string, reqToken: string, error?: string, status = 200): Page {
  const errId = error ? " pass-error" : "";
  return page(
    status,
    "Autorizar conexión",
    `<h1><strong>${escapeHtml(clientName)}</strong> quiere ver tus datos de Moodle</h1>
<p class="muted sub">El nombre lo informa la propia app y no está verificado.</p>
<ul class="perms">
<li class="yes">${ICON.check}<span>Ver tus cursos y tus entregas, con fechas y estado</span></li>
<li class="yes">${ICON.check}<span>Ver tus cuestionarios y tu calendario</span></li>
<li class="no">${ICON.cross}<span>No puede entregar, borrar, inscribirse ni enviar nada</span></li>
</ul>
<div class="dest"><span>Al aprobar volvés a</span><strong>${escapeHtml(destination)}</strong></div>
<div class="note warn" role="note">${ICON.alert}<p><strong>Aprobá solo si recién iniciaste la conexión desde tu agente de IA.</strong>
Si alguien te mandó este link, rechazá: podría estar intentando conectar <em>su</em> cuenta a tus datos.</p></div>
${error ? `<div class="note err" id="pass-error" role="alert">${ICON.stop}<p>${escapeHtml(error)}</p></div>` : ""}
<form method="post" action="/authorize">
<input type="hidden" name="req" value="${escapeHtml(reqToken)}">
<label for="passphrase">Clave del dueño</label>
<input id="passphrase" type="password" name="passphrase" autocomplete="current-password" required
 aria-describedby="pass-hint${errId}"${error ? ' aria-invalid="true" autofocus' : ""}>
<p class="hint" id="pass-hint">La OWNER_PASSPHRASE que cargaste en Vercel.</p>
<div class="actions">
<button class="btn primary" type="submit" name="decision" value="allow">Autorizar</button>
<button class="btn secondary" type="submit" name="decision" value="deny" formnovalidate>Rechazar</button>
</div>
</form>`,
  );
}

/** Página de error o aviso, sin datos del pedido. */
export function messagePage(
  status: number,
  title: string,
  body: string,
  next: string,
  tone: "err" | "warn" = "err",
  extra: Record<string, string> = {},
): Page {
  const icon = tone === "warn" ? ICON.clock : ICON.stop;
  return page(
    status,
    title,
    `<h1>${escapeHtml(title)}</h1>
<div class="note ${tone}" role="${tone === "err" ? "alert" : "status"}">${icon}<p>${escapeHtml(body)}</p></div>
<p class="muted">${escapeHtml(next)}</p>`,
    extra,
  );
}

/** Página de inicio: qué es esta instancia y qué URL agregar en el agente. */
export function homePage(publicUrl: string): Page {
  return page(
    200,
    "Instancia privada",
    `<h1>Esta es una instancia privada</h1>
<p>Un servidor MCP de solo lectura: permite que un agente de IA compatible con MCP (Claude, ChatGPT, Cursor,
VS Code y otros) vea las entregas, cuestionarios y calendario de Moodle de una persona.
Solo su dueño puede conectarlo: hace falta su clave.</p>
<span class="label">Dirección del servidor MCP</span>
<code class="url">${escapeHtml(publicUrl)}/mcp</code>
<p class="muted">Agregala como conector o servidor MCP remoto en tu agente. Si esta instancia no es tuya, no la agregues.</p>
<p><a href="${REPO_URL}" rel="noreferrer">¿Querés la tuya? Seguí la guía paso a paso</a></p>`,
    { "cache-control": "public, max-age=300" },
  );
}
