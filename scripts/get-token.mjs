#!/usr/bin/env node
/**
 * Genera un token de Moodle (servicio moodle_mobile_app) y lo guarda en .env.
 *
 * - Se ejecuta SOLO en tu terminal: la contraseña se escribe ahí (oculta) y va únicamente al campus.
 * - Nunca imprime el token ni la contraseña; no los acepta por argumentos (quedarían en el historial).
 * - .env se crea con permisos 600 y no se sobrescribe sin --force.
 *
 * Uso: npm run token -- [https://tu-campus.example.edu] [--force]
 */
import { existsSync, writeFileSync, chmodSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const args = process.argv.slice(2);
const force = args.includes("--force");
const urlArg = args.find((a) => !a.startsWith("--"));
const ENV_PATH = ".env";

if (!process.stdin.isTTY) {
  console.error("Ejecutalo en una terminal interactiva (la contraseña no se acepta por pipe ni argumentos).");
  process.exit(1);
}
if (existsSync(ENV_PATH) && !force) {
  console.error("Ya existe .env. Usá --force para reemplazarlo.");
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

const baseUrl = (urlArg || (await ask("URL base del campus (https://...): "))).replace(/\/+$/, "");
let parsed;
try {
  parsed = new URL(baseUrl);
} catch {
  console.error("URL inválida.");
  process.exit(1);
}
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
if (!(parsed.protocol === "https:" || (parsed.protocol === "http:" && isLocal))) {
  console.error("La URL debe usar https://");
  process.exit(1);
}

const username = await ask("Usuario del campus: ");
const password = await askHidden("Contraseña (no se muestra): ");
if (!username || !password) {
  console.error("Usuario y contraseña son obligatorios.");
  process.exit(1);
}

const messages = {
  invalidlogin: "Usuario o contraseña incorrectos.",
  enablewsdisabled: "El campus tiene los servicios web deshabilitados. Este conector no puede funcionar ahí.",
  servicenotavailable: "El servicio moodle_mobile_app no está disponible en este campus.",
  usernamenotfound: "Usuario inexistente.",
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
  console.error("No se pudo contactar al campus (red, redirección o respuesta no válida).");
  process.exit(1);
}

if (!data?.token) {
  const code = String(data?.errorcode ?? "desconocido");
  console.error(messages[code] ?? `El campus rechazó la solicitud (código: ${code}).`);
  process.exit(1);
}

writeFileSync(ENV_PATH, `MOODLE_URL=${baseUrl}\nMOODLE_TOKEN=${data.token}\n`, { mode: 0o600 });
chmodSync(ENV_PATH, 0o600);
console.log("Listo: URL y token guardados en .env (permisos 600). El token no se muestra.");
console.log("Siguiente paso: npm run build && npm run probe");
