#!/usr/bin/env node
/**
 * Genera un token de Moodle (servicio moodle_mobile_app) y lo guarda en .env, junto con un OAUTH_SECRET
 * al azar para el modo remoto (si ya había uno en .env, lo conserva).
 *
 * - Se ejecuta SOLO en tu terminal: la contraseña se escribe ahí (oculta) y va únicamente al campus.
 * - Nunca imprime el token ni la contraseña; no los acepta por argumentos (quedarían en el historial).
 * - .env se crea con permisos 600 y no se sobrescribe sin --force.
 *
 * Uso: npm run token -- [https://tu-campus.example.edu] [--force]
 */
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";

const args = process.argv.slice(2);
const force = args.includes("--force");
const urlArg = args.find((a) => !a.startsWith("--"));
const ENV_PATH = ".env";

if (!process.stdin.isTTY) {
  console.error("Corré este comando directamente en una terminal: la contraseña no se acepta por pipe ni como argumento.");
  process.exit(1);
}
if (existsSync(ENV_PATH) && !force) {
  console.error("Ya tenés un .env con un token. Si querés generar uno nuevo y reemplazarlo: npm run token -- --force");
  process.exit(1);
}

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim();
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\u0003") {
          cleanup();
          reject(new Error("Cancelado"));
          return;
        }
        if (ch === "\r" || ch === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
    };
    stdin.on("data", onData);
  });
}

console.log("Vamos a pedirle a tu campus un token personal (el mismo tipo que usa la app móvil de Moodle).");
console.log("Tu contraseña va directo al campus: no se muestra ni se guarda.\n");
const baseUrl = (urlArg || (await ask("Dirección de tu campus (la que ves al entrar, empieza con https://): "))).replace(/\/+$/, "");
let parsed;
try {
  parsed = new URL(baseUrl);
} catch {
  console.error("Esa dirección no es válida. Copiala tal como aparece en el navegador, por ejemplo https://campus.tufacultad.edu.ar");
  process.exit(1);
}
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
if (!(parsed.protocol === "https:" || (parsed.protocol === "http:" && isLocal))) {
  console.error("La dirección tiene que empezar con https:// (por seguridad, no se envía la contraseña sin cifrar).");
  process.exit(1);
}

const username = await ask("Tu usuario del campus: ");
const password = await askHidden("Tu contraseña del campus (no se ve mientras escribís): ");
if (!username || !password) {
  console.error("Faltó el usuario o la contraseña. Volvé a correr npm run token.");
  process.exit(1);
}

const messages = {
  invalidlogin: "Usuario o contraseña incorrectos. Probá entrar al campus en el navegador con los mismos datos.",
  enablewsdisabled:
    "Tu campus tiene desactivado el acceso para aplicaciones (servicios web). Este conector no puede funcionar ahí.",
  servicenotavailable:
    "Tu campus no habilita el acceso de la app móvil de Moodle, que es el que usa este conector. Consultá con el campus.",
  usernamenotfound: "Ese usuario no existe en el campus. Revisá cómo lo escribiste.",
};

let data;
try {
  const res = await fetch(`${baseUrl}/login/token.php`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ username, password, service: "moodle_mobile_app" }),
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  data = await res.json();
} catch {
  console.error(
    "No se pudo contactar al campus. Revisá la dirección y tu conexión. Si tu campus usa ingreso institucional " +
      "(botón «Ingresar con…»), puede que este método no funcione.",
  );
  process.exit(1);
}

if (!data?.token) {
  const code = String(data?.errorcode ?? "desconocido");
  console.error(messages[code] ?? `El campus rechazó el pedido (código: ${code}).`);
  process.exit(1);
}

// Si se regenera el token (--force), conservar el OAUTH_SECRET anterior: es el que ya está cargado en Vercel.
const previous = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, "utf8").match(/^OAUTH_SECRET=(.{32,})$/m)?.[1] : undefined;
const oauthSecret = previous ?? randomBytes(32).toString("base64url");

writeFileSync(ENV_PATH, `MOODLE_URL=${baseUrl}\nMOODLE_TOKEN=${data.token}\nOAUTH_SECRET=${oauthSecret}\n`, { mode: 0o600 });
chmodSync(ENV_PATH, 0o600);
console.log("\nListo: guardé en el archivo .env la dirección, el token y una clave interna (OAUTH_SECRET).");
console.log("Solo tu usuario puede leer ese archivo, y acá no se muestra nada.");
console.log("Tratá el token como una contraseña: no lo pegues en chats ni lo subas a ningún lado.");
console.log("Siguiente paso: tocá el botón «Deploy» del README y copiá esos tres datos del .env al formulario de Vercel.");
console.log("Opcional, antes: npm run build && npm run probe comprueba qué permite tu campus.");
