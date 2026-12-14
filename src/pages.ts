/**
 * Páginas HTML del servidor remoto: aprobación OAuth, errores e inicio.
 * Sin JavaScript ni recursos externos (CSP default-src 'none'); íconos SVG inline; tipografía del sistema.
 */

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
--bg:#f2f4f7;--card:#fff;--text:#18202b;--muted:#556070;--line:#d9dee5;--soft:#f6f8fa;
--accent:#1d5fc4;--accent-hover:#174fa6;--on-accent:#fff;--ring:#1d5fc4;
--ok:#1b7a43;--no:#b42318;--warn-bg:#fff7e1;--warn-line:#ecc36a;--warn-text:#5a3c00;
--err-bg:#fdecea;--err-line:#f1b0a8;--err-text:#8a1c12;--shadow:0 1px 2px rgba(16,24,40,.06),0 8px 24px rgba(16,24,40,.08)}
@media (prefers-color-scheme:dark){:root{
--bg:#0e1217;--card:#161b22;--text:#e6eaef;--muted:#9ba6b4;--line:#2b333e;--soft:#1c222b;
--accent:#2f6fd6;--accent-hover:#285fba;--on-accent:#fff;--ring:#6aa2ff;
--ok:#5fcf8e;--no:#ff8b80;--warn-bg:#2a2210;--warn-line:#6e5622;--warn-text:#f2d38b;
--err-bg:#2d1513;--err-line:#6e2a24;--err-text:#ffb4ab;--shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.35)}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);
font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
padding:clamp(1rem,4vw,3rem) 1rem 2rem;caret-color:var(--accent)}
::selection{background:color-mix(in srgb,var(--accent) 28%,transparent)}
.wrap{max-width:27rem;margin:0 auto}
.brand{display:flex;align-items:center;gap:.5rem;margin:0 0 1rem;font-weight:650;letter-spacing:-.01em}
.brand .mark{color:var(--accent)}
.badge{margin-left:auto;display:inline-flex;align-items:center;gap:.3rem;font-size:.8125rem;font-weight:600;
color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);padding:.2rem .55rem;border-radius:999px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:1.5rem}
h1{font-size:1.375rem;line-height:1.3;font-weight:650;letter-spacing:-.015em;margin:0 0 .35rem;text-wrap:balance}
p{margin:0 0 1rem}
.muted{color:var(--muted);font-size:.9375rem}
.i{flex:none;width:20px;height:20px}.i.sm{width:15px;height:15px}
.perms{list-style:none;margin:1.25rem 0;padding:0;border-top:1px solid var(--line)}
.perms li{display:flex;gap:.65rem;align-items:flex-start;padding:.7rem 0;border-bottom:1px solid var(--line)}
.perms .i{margin-top:.1rem}.perms .yes .i{color:var(--ok)}.perms .no .i{color:var(--no)}
.dest{display:flex;align-items:center;gap:.75rem;background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:.7rem .9rem;margin:0 0 1rem}
.dest .i{color:var(--muted)}.dest div{min-width:0}
.dest span{display:block;color:var(--muted);font-size:.875rem}
.dest strong{display:block;font-size:1.125rem;line-height:1.3;font-weight:700;overflow-wrap:anywhere}
.note{display:flex;gap:.65rem;align-items:flex-start;border:1px solid;border-radius:10px;padding:.8rem .9rem;margin:0 0 1.25rem;font-size:.9375rem}
.note p{margin:0}.note .i{margin-top:.05rem}
.warn{background:var(--warn-bg);border-color:var(--warn-line);color:var(--warn-text)}
.err{background:var(--err-bg);border-color:var(--err-line);color:var(--err-text)}
label{display:block;font-weight:600;margin:0 0 .15rem}
.hint{color:var(--muted);font-size:.875rem;margin:0 0 .5rem}
input[type=password]{display:block;width:100%;font:inherit;font-size:1rem;color:var(--text);background:var(--card);
border:1px solid color-mix(in srgb,var(--muted) 60%,var(--line));border-radius:8px;padding:.7rem .8rem;margin:0 0 1.25rem}
input[aria-invalid=true]{border-color:var(--no)}
.actions{display:flex;flex-direction:column;gap:.5rem}
@media (min-width:26rem){.actions{flex-direction:row-reverse}.actions .btn{flex:1}}
.btn{font:inherit;font-weight:600;font-size:1rem;border-radius:8px;padding:.72rem 1rem;cursor:pointer;border:1px solid transparent;
transition:background-color .15s ease-out,border-color .15s ease-out}
.primary{background:var(--accent);color:var(--on-accent)}.primary:hover{background:var(--accent-hover)}
.secondary{background:transparent;color:var(--text);border-color:color-mix(in srgb,var(--muted) 55%,var(--line))}
.secondary:hover{background:var(--soft)}
:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
input:focus-visible{outline-offset:0;border-color:var(--ring)}
a{color:var(--accent);text-underline-offset:.18em}
@media (prefers-color-scheme:dark){a{color:var(--ring)}}
.head{display:flex;gap:.65rem;align-items:flex-start}.head .i{margin-top:.2rem;width:24px;height:24px}
.head.warnc .i{color:var(--warn-text)}.head.errc .i{color:var(--no)}
code.url{display:block;font:500 .9375rem/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--soft);
border:1px solid var(--line);border-radius:8px;padding:.7rem .8rem;margin:.35rem 0 1rem;overflow-wrap:anywhere;user-select:all}
.label{font-weight:600}
footer{color:var(--muted);font-size:.8125rem;text-align:center;margin:1.25rem auto 0;max-width:27rem}
@media (max-width:30rem){body{padding-top:.75rem}.brand{margin-bottom:.75rem}.card{padding:1.15rem 1.1rem}
.perms{margin:1rem 0}.perms li{padding:.5rem 0}.note{padding:.65rem .8rem;margin-bottom:1rem}.dest{padding:.55rem .8rem}
input[type=password]{margin-bottom:1rem}h1{font-size:1.3rem}}
@media (prefers-reduced-motion:reduce){.btn{transition:none}}
`;

function layout(title: string, inner: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="robots" content="noindex">
<title>${escapeHtml(title)} · moodle-mcp</title><style>${CSS}</style></head>
<body><div class="wrap">
<div class="brand">${ICON.mark}<span>moodle-mcp</span><span class="badge">${ICON.lock}Solo lectura</span></div>
${inner}
</div>
<footer>Conector no oficial: no tiene relación con Moodle ni con tu facultad. <a href="${REPO_URL}" rel="noreferrer">Cómo funciona</a></footer>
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
export function consentPage(clientName: string, host: string, reqToken: string, error?: string, status = 200): Page {
  const errId = error ? " pass-error" : "";
  return page(
    status,
    "Autorizar conexión",
    `<main class="card">
<h1><strong>${escapeHtml(clientName)}</strong> quiere ver tus datos de Moodle</h1>
<p class="muted">El nombre lo informa la propia app y no está verificado.</p>
<ul class="perms">
<li class="yes">${ICON.check}<span>Ver tus cursos y tus entregas, con fechas y estado</span></li>
<li class="yes">${ICON.check}<span>Ver tus cuestionarios y tu calendario</span></li>
<li class="no">${ICON.cross}<span>No puede entregar, borrar, inscribirse ni enviar nada</span></li>
</ul>
<div class="dest">${ICON.arrow}<div><span>Al aprobar volvés a</span><strong>${escapeHtml(host)}</strong></div></div>
<div class="note warn" role="note">${ICON.alert}<p><strong>Aprobá solo si recién tocaste «Conectar» en Claude.</strong>
Si alguien te mandó este link, rechazá: podría estar intentando conectar <em>su</em> cuenta a tus datos.</p></div>
${error ? `<div class="note err" id="pass-error" role="alert">${ICON.stop}<p>${escapeHtml(error)}</p></div>` : ""}
<form method="post" action="/authorize">
<input type="hidden" name="req" value="${escapeHtml(reqToken)}">
<label for="passphrase">Clave del dueño</label>
<p class="hint" id="pass-hint">La OWNER_PASSPHRASE que cargaste en Vercel.</p>
<input id="passphrase" type="password" name="passphrase" autocomplete="current-password" required
 aria-describedby="pass-hint${errId}"${error ? ' aria-invalid="true" autofocus' : ""}>
<div class="actions">
<button class="btn primary" type="submit" name="decision" value="allow">Autorizar</button>
<button class="btn secondary" type="submit" name="decision" value="deny" formnovalidate>Rechazar</button>
</div>
</form>
</main>`,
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
    `<main class="card">
<div class="head ${tone}c">${icon}<div><h1>${escapeHtml(title)}</h1></div></div>
<p>${escapeHtml(body)}</p>
<p class="muted">${escapeHtml(next)}</p>
</main>`,
    extra,
  );
}

/** Página de inicio: qué es esta instancia y qué URL pegar en Claude. */
export function homePage(publicUrl: string): Page {
  return page(
    200,
    "Instancia privada",
    `<main class="card">
<h1>Esta es una instancia privada de moodle-mcp</h1>
<p>Un conector de solo lectura para que Claude vea las entregas, cuestionarios y calendario de Moodle de una persona.
Solo su dueño puede conectarlo: hace falta su clave.</p>
<span class="label">URL para agregar en Claude</span>
<code class="url">${escapeHtml(publicUrl)}/mcp</code>
<p class="muted">En Claude: Conectores → Agregar conector personalizado. Si esta instancia no es tuya, no la agregues.</p>
<p><a href="${REPO_URL}" rel="noreferrer">¿Querés la tuya? Seguí la guía paso a paso</a></p>
</main>`,
    { "cache-control": "public, max-age=300" },
  );
}
