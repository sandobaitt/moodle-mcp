import { existsSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { MoodleClient, MoodleError } from "./moodle.js";
import { createServer } from "./tools.js";

// Carga .env (generado por `npm run token`) si las variables no vinieron del entorno.
if ((!process.env.MOODLE_URL || !process.env.MOODLE_TOKEN) && existsSync(".env")) {
  process.loadEnvFile(".env");
}

const { MOODLE_URL, MOODLE_TOKEN } = process.env;
const tz = process.env.MOODLE_TZ || "America/Argentina/Buenos_Aires";

try {
  new Intl.DateTimeFormat("sv-SE", { timeZone: tz });
} catch {
  console.error(`MOODLE_TZ inválida: ${tz}`);
  process.exit(1);
}

if (!MOODLE_URL || !MOODLE_TOKEN) {
  console.error("Faltan MOODLE_URL y/o MOODLE_TOKEN. Ejecutá `npm run token` para generarlos.");
  process.exit(1);
}

let client: MoodleClient;
try {
  client = new MoodleClient({ baseUrl: MOODLE_URL, token: MOODLE_TOKEN });
} catch (e) {
  console.error(e instanceof MoodleError ? e.message : "Configuración inválida");
  process.exit(1);
}

// stdout es el canal MCP: todo log va a stderr y nunca incluye el token.
await createServer(client, tz).connect(new StdioServerTransport());
console.error("moodle-readonly listo (solo lectura).");
