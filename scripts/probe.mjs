#!/usr/bin/env node
/**
 * Prueba qué partes de la API responden con tu token. Solo lectura. No imprime el token.
 * Requiere: npm run build
 */
import { existsSync } from "node:fs";
import { MoodleClient, READ_ONLY_FUNCTIONS } from "../dist/moodle.js";

if ((!process.env.MOODLE_URL || !process.env.MOODLE_TOKEN) && existsSync(".env")) {
  process.loadEnvFile(".env");
}
const { MOODLE_URL, MOODLE_TOKEN } = process.env;
if (!MOODLE_URL || !MOODLE_TOKEN) {
  console.error("Faltan MOODLE_URL / MOODLE_TOKEN. Ejecutá `npm run token` primero.");
  process.exit(1);
}

const client = new MoodleClient({ baseUrl: MOODLE_URL, token: MOODLE_TOKEN });
const results = [];
const check = async (name, fn) => {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
  } catch (e) {
    results.push({ name, ok: false, detail: `${e.code ?? "error"}: ${client.scrub(e.message)}` });
  }
};

let courses = [];
let assignments = [];
let quizzes = [];

await check("core_webservice_get_site_info", async () => {
  const info = await client.siteInfo();
  const listed = new Set(info.functions.map((f) => f.name));
  const missing = READ_ONLY_FUNCTIONS.filter((f) => !listed.has(f));
  return `sitio="${info.sitename}", moodle ${info.release ?? "?"}` +
    (missing.length ? `; no listadas para el token: ${missing.join(", ")}` : "; todas listadas");
});
await check("core_enrol_get_users_courses", async () => {
  courses = await client.courses();
  return `${courses.length} cursos`;
});
await check("mod_assign_get_assignments", async () => {
  assignments = await client.assignments(courses);
  return `${assignments.length} tareas`;
});
await check("mod_assign_get_submission_status", async () => {
  const a = assignments.find((x) => x.duedate > 0) ?? assignments[0];
  if (!a) return "sin tareas para probar";
  const s = await client.submissionStatus(a.id);
  return `ok (estado: ${s.status})`;
});
await check("mod_quiz_get_quizzes_by_courses", async () => {
  quizzes = await client.quizzes(courses);
  return `${quizzes.length} cuestionarios`;
});
await check("mod_quiz_get_user_attempts", async () => {
  if (!quizzes[0]) return "sin cuestionarios para probar";
  const at = await client.quizAttempts(quizzes[0].id);
  return `ok (${at.length} intentos en el primero)`;
});
await check("core_calendar_get_action_events_by_timesort", async () => {
  const now = Math.floor(Date.now() / 1000);
  const ev = await client.actionEvents(now, now + 30 * 86400, 50);
  return `${ev.length} eventos en 30 días`;
});

for (const r of results) console.log(`${r.ok ? "OK  " : "FALLA"}  ${r.name}\n       ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} función(es) no disponible(s). El conector degrada esas herramientas.` : "\nTodo disponible.");
process.exit(failed ? 2 : 0);
