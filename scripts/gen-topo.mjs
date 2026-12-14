// Genera src/topo.ts: curvas de nivel (SVG) para el fondo de las páginas del servidor.
// Uso: node scripts/gen-topo.mjs  — determinístico (misma semilla, mismo resultado).
import { writeFileSync } from "node:fs";
import { topoPaths } from "./topo-lib.mjs";

const W = 1600, H = 1000;
const { thin, thick } = topoPaths({ W, H, STEP: 10, LEVELS: 18, SEED: 20261214 });

const out = `// Generado por scripts/gen-topo.mjs: no editar a mano.
export const TOPO_W = ${W};
export const TOPO_H = ${H};
export const TOPO_THIN = "${thin}";
export const TOPO_THICK = "${thick}";
`;
writeFileSync(new URL("../src/topo.ts", import.meta.url), out);
console.log(`src/topo.ts: ${(out.length / 1024).toFixed(1)} KB`);
