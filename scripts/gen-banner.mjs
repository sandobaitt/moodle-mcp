// Genera docs/assets/banner-light.svg y banner-dark.svg para el README (mismo mundo visual que las páginas).
// Uso: node scripts/gen-banner.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { topoPaths } from "./topo-lib.mjs";

const W = 1280, H = 360;
const { thin, thick } = topoPaths({ W, H, STEP: 8, LEVELS: 16, SEED: 4172026, HILLS: 5 });

const THEMES = {
  light: { bg1: "#fff4ea", bg2: "#ffdcc0", line: "#f07a28", text: "#1d191a", muted: "#5d5456", badge: "#151213", onBadge: "#ffffff" },
  dark: { bg1: "#1d110b", bg2: "#0c0705", line: "#ff8a3a", text: "#f3ecec", muted: "#c9bdbf", badge: "#f6eeea", onBadge: "#151213" },
};

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

function banner(t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="moodle-mcp: tu Moodle en tu agente de IA, solo lectura">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg1}"/><stop offset="1" stop-color="${t.bg2}"/></linearGradient>
<radialGradient id="calma" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${t.bg1}" stop-opacity=".97"/><stop offset=".62" stop-color="${t.bg1}" stop-opacity=".85"/><stop offset="1" stop-color="${t.bg1}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" rx="24" fill="url(#bg)"/>
<g fill="none" stroke="${t.line}" stroke-linecap="round" stroke-linejoin="round">
<path d="${thin}" stroke-width="1.2" opacity=".55"/><path d="${thick}" stroke-width="2.4" opacity=".95"/>
</g>
<ellipse cx="${W / 2}" cy="${H / 2 + 6}" rx="470" ry="165" fill="url(#calma)"/>
<circle cx="${W / 2}" cy="92" r="38" fill="${t.badge}"/>
<g transform="translate(${W / 2 - 22} 70) scale(1.83)" fill="none" stroke="${t.onBadge}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
<path d="M3 9.5 12 5l9 4.5-9 4.5-9-4.5Z"/><path d="M7 11.5V16c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4.5"/>
</g>
<text x="${W / 2}" y="206" text-anchor="middle" font-family="${FONT}" font-size="76" font-weight="800" letter-spacing="-2" fill="${t.text}">moodle-mcp</text>
<text x="${W / 2}" y="256" text-anchor="middle" font-family="${FONT}" font-size="28" font-weight="500" fill="${t.muted}">Tu Moodle en tu agente de IA · solo lectura</text>
</svg>
`;
}

const dir = new URL("../docs/assets/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [name, theme] of Object.entries(THEMES)) {
  const svg = banner(theme);
  writeFileSync(new URL(`banner-${name}.svg`, dir), svg);
  console.log(`docs/assets/banner-${name}.svg: ${(svg.length / 1024).toFixed(1)} KB`);
}
