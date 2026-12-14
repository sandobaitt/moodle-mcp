// Genera src/topo.ts: curvas de nivel (SVG) de un relieve hecho con ruido, para el fondo de las páginas.
// Uso: node scripts/gen-topo.mjs  — determinístico (misma semilla, mismo resultado).
import { writeFileSync } from "node:fs";

const W = 1600, H = 1000, STEP = 10, LEVELS = 18, SEED = 20261214;

// Ruido de valor suavizado con octavas + algunas lomas gaussianas para que haya anillos cerrados.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const rand = rng(SEED);
const G = 64, grid = Array.from({ length: (G + 1) * (G + 1) }, () => rand());
const at = (i, j) => grid[(j % G) * (G + 1) + (i % G)];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = fade(x - i), fy = fade(y - j);
  const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const hills = Array.from({ length: 7 }, () => ({ x: rand() * W, y: rand() * H, r: 140 + rand() * 260, h: (rand() - 0.35) * 1.4 }));
function height(x, y) {
  let v = 0, amp = 1, f = 1 / 420;
  for (let o = 0; o < 4; o++) { v += vnoise(x * f + 11.3 * o, y * f + 7.1 * o) * amp; amp *= 0.5; f *= 2; }
  for (const k of hills) v += k.h * Math.exp(-((x - k.x) ** 2 + (y - k.y) ** 2) / (2 * k.r * k.r));
  return v;
}

const nx = Math.ceil(W / STEP) + 1, ny = Math.ceil(H / STEP) + 1;
const f = new Float64Array(nx * ny);
let min = Infinity, max = -Infinity;
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const v = height(i * STEP, j * STEP); f[j * nx + i] = v; if (v < min) min = v; if (v > max) max = v;
}

// Marching squares: segmentos por nivel, luego unidos en polilíneas.
function contours(level) {
  const segs = [];
  const lerp = (x1, y1, v1, x2, y2, v2) => { const t = (level - v1) / (v2 - v1); return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const x = i * STEP, y = j * STEP;
    const a = f[j * nx + i], b = f[j * nx + i + 1], c = f[(j + 1) * nx + i + 1], d = f[(j + 1) * nx + i];
    const idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const top = () => lerp(x, y, a, x + STEP, y, b), right = () => lerp(x + STEP, y, b, x + STEP, y + STEP, c);
    const bottom = () => lerp(x, y + STEP, d, x + STEP, y + STEP, c), left = () => lerp(x, y, a, x, y + STEP, d);
    const table = {
      1: [[left, bottom]], 2: [[bottom, right]], 3: [[left, right]], 4: [[top, right]], 5: [[left, top], [bottom, right]],
      6: [[top, bottom]], 7: [[left, top]], 8: [[left, top]], 9: [[top, bottom]], 10: [[left, bottom], [top, right]],
      11: [[top, right]], 12: [[left, right]], 13: [[bottom, right]], 14: [[left, bottom]],
    };
    for (const [p, q] of table[idx]) segs.push([p(), q()]);
  }
  const key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const ends = new Map();
  segs.forEach((s, n) => { for (const e of [0, 1]) { const k = key(s[e]); (ends.get(k) ?? ends.set(k, []).get(k)).push(n); } });
  const used = new Uint8Array(segs.length), lines = [];
  for (let n = 0; n < segs.length; n++) {
    if (used[n]) continue; used[n] = 1;
    const line = [segs[n][0], segs[n][1]];
    for (const dir of [1, 0]) {
      for (;;) {
        const tip = dir ? line[line.length - 1] : line[0];
        const next = (ends.get(key(tip)) || []).find((m) => !used[m]);
        if (next === undefined) break;
        used[next] = 1;
        const s = segs[next], p = key(s[0]) === key(tip) ? s[1] : s[0];
        dir ? line.push(p) : line.unshift(p);
      }
    }
    if (line.length > 3) lines.push(line);
  }
  return lines;
}

// Suavizado (Chaikin) y simplificación para que el SVG pese poco.
function chaikin(pts) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    out.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1], [0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function simplify(pts, tol = 2.2) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = out[out.length - 1];
    if (Math.hypot(pts[i][0] - px, pts[i][1] - py) >= tol) out.push(pts[i]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const fmt = (v) => Math.round(v);
function pathD(lines) {
  return lines.map((l) => {
    const p = simplify(chaikin(l));
    let d = `M${fmt(p[0][0])} ${fmt(p[0][1])}`;
    let px = fmt(p[0][0]), py = fmt(p[0][1]);
    for (let i = 1; i < p.length; i++) {
      const x = fmt(p[i][0]), y = fmt(p[i][1]);
      if (x === px && y === py) continue;
      d += `l${x - px} ${y - py}`; px = x; py = y;
    }
    return d;
  }).join("");
}

let thin = "", thick = "";
for (let k = 1; k <= LEVELS; k++) {
  const level = min + ((max - min) * k) / (LEVELS + 1);
  const d = pathD(contours(level));
  if (k % 5 === 0) thick += d; else thin += d;
}

const out = `// Generado por scripts/gen-topo.mjs: no editar a mano.
export const TOPO_W = ${W};
export const TOPO_H = ${H};
export const TOPO_THIN = "${thin}";
export const TOPO_THICK = "${thick}";
`;
writeFileSync(new URL("../src/topo.ts", import.meta.url), out);
console.log(`src/topo.ts: ${(out.length / 1024).toFixed(1)} KB`);
