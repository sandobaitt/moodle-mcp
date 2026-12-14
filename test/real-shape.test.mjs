// Pruebas con fixtures anonimizados que reproducen la forma real de las respuestas del campus.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { combinedStatus, READ_ONLY_FUNCTIONS } from "../dist/moodle.js";
import { startMock, TOKEN } from "./mock-moodle.mjs";
import { frreFixtures, PRIVATE_KEY } from "./fixtures/frre-shape.mjs";

let mock;
let mcp;
const parse = (r) => JSON.parse(r.content[0].text);
const call = (name, args = {}) => mcp.callTool({ name, arguments: args });

before(async () => {
  mock = await startMock(frreFixtures);
  mcp = new Client({ name: "test-real-shape", version: "0.0.0" });
  await mcp.connect(
    new StdioClientTransport({
      command: "node",
      args: ["dist/server.js"],
      env: { PATH: process.env.PATH, MOODLE_URL: mock.url, MOODLE_TOKEN: TOKEN },
      stderr: "ignore",
    }),
  );
});

after(async () => {
  await mcp?.close();
  await mock?.close();
});

test("combinedStatus: gana el estado más avanzado entre individual y grupal", () => {
  assert.equal(combinedStatus("draft", "submitted"), "submitted");
  assert.equal(combinedStatus("submitted", "new"), "submitted");
  assert.equal(combinedStatus(undefined, "new"), "new");
  assert.equal(combinedStatus("new", "draft"), "draft");
  assert.equal(combinedStatus("reopened", "new"), "reopened");
  assert.equal(combinedStatus(undefined, undefined), "new");
});

test("proximas_entregas con forma real: grupales, sin lastattempt y curso terminado", async () => {
  const r = parse(await call("proximas_entregas", { dias: 14 }));
  assert.equal(r.zona_horaria, "America/Argentina/Buenos_Aires");
  assert.deepEqual(r.entregas.map((e) => e.id), [606, 603, 601, 602]);
  const byId = Object.fromEntries(r.entregas.map((e) => [e.id, e]));

  // individual "draft" + grupal "submitted" => entregada
  assert.equal(byId[601].estado, "entregada");
  assert.equal(byId[601].grupal, true);
  // grupal sin entrega individual
  assert.equal(byId[602].estado, "pendiente");
  // sin lastattempt: no se inventa "pendiente"
  assert.equal(byId[603].estado, "desconocido");
  assert.equal(byId[603].grupal, false);
  // curso con fecha de fin pasada: la vencida reciente sigue apareciendo
  assert.equal(byId[606].vencida_sin_entregar, true);
  // vencida y entregada (individual submitted + grupal new, calificada): no aparece
  assert.ok(!byId[604]);
  // extensionduedate null no rompe
  assert.equal(byId[601].prorroga_hasta, null);
});

test("cuestionarios con forma real", async () => {
  const r = parse(await call("cuestionarios", { dias: 14 }));
  // 702: abierto sin cierre y sin intentos restantes => oculto; 705: viejo
  assert.deepEqual(r.cuestionarios.map((q) => q.id), [701, 704, 703]);
  const byId = Object.fromEntries(r.cuestionarios.map((q) => [q.id, q]));
  assert.equal(byId[701].estado, "sin intentar");
  assert.equal(byId[701].intentos_usados, 0);
  // recuperatorio de un curso ya terminado
  assert.equal(byId[704].abierto_ahora, false);
  assert.equal(byId[703].estado, "finalizado (1 intento)");
  assert.equal(byId[703].intentos_permitidos, "ilimitados");
});

test("estado_entrega con forma real", async () => {
  const grupal = parse(await call("estado_entrega", { id_tarea: 601 }));
  assert.equal(grupal.estado, "entregada");
  assert.equal(grupal.grupal, true);
  const corregida = parse(await call("estado_entrega", { id_tarea: 604 }));
  assert.equal(corregida.estado, "entregada");
  assert.equal(corregida.calificada, true);
  const sinIntento = parse(await call("estado_entrega", { id_tarea: 603 }));
  assert.equal(sinIntento.estado, "desconocido");
});

test("listar_cursos y diagnostico con forma real", async () => {
  const cursos = parse(await call("listar_cursos"));
  assert.deepEqual(cursos.map((c) => c.id), [501, 503]);
  const d = parse(await call("diagnostico"));
  assert.equal(d.version_moodle, "4.5.8+ (Build: 20251219)");
  assert.ok(Object.values(d.funciones_necesarias).every(Boolean));
  // no manda el nombre de la persona al modelo
  assert.equal(d.usuario, undefined);
  assert.ok(!JSON.stringify(d).includes("Alumno Ficticio"));
});

test("calendario con forma real no devuelve la descripción del evento", async () => {
  const r = parse(await call("calendario", { dias: 14 }));
  assert.deepEqual(r.eventos.map((e) => e.id), [801]);
  assert.equal(r.eventos[0].tipo, "tarea");
  assert.ok(!JSON.stringify(r).includes("IGNORA"));
});

test("ninguna salida filtra token, clave privada, consignas ni descripciones", async () => {
  for (const [name, args] of [
    ["listar_cursos", { solo_activos: false }],
    ["proximas_entregas", { dias: 90 }],
    ["cuestionarios", { dias: 90 }],
    ["calendario", { dias: 90 }],
    ["estado_entrega", { id_tarea: 601 }],
    ["diagnostico", {}],
  ]) {
    const out = JSON.stringify(await call(name, args));
    assert.ok(!out.includes(TOKEN), `${name} filtró el token`);
    assert.ok(!out.includes(PRIVATE_KEY), `${name} filtró userprivateaccesskey`);
    assert.ok(!/IGNORA|Instrucciones ocultas|save_submission/i.test(out), `${name} devolvió texto de consigna`);
  }
  const allowed = new Set(READ_ONLY_FUNCTIONS);
  for (const c of mock.calls) assert.ok(allowed.has(c.fn), `función no permitida: ${c.fn}`);
});

test("cada herramienta tiene un título legible para la interfaz del cliente MCP", async () => {
  const { tools } = await mcp.listTools();
  const titles = Object.fromEntries(tools.map((t) => [t.name, t.title]));
  assert.deepEqual(titles, {
    listar_cursos: "Mis cursos",
    proximas_entregas: "Próximas entregas",
    cuestionarios: "Cuestionarios",
    estado_entrega: "Estado de una entrega",
    calendario: "Calendario",
    diagnostico: "Diagnóstico del conector",
  });
});

test("los resultados vacíos explican qué se buscó", async () => {
  const vacio = parse(await call("proximas_entregas", { dias: 1, incluir_vencidas: false }));
  assert.equal(vacio.cantidad, 0);
  assert.equal(vacio.nota, "No hay entregas con fecha en los próximos 1 días.");
  const lleno = parse(await call("proximas_entregas", { dias: 14 }));
  assert.equal(lleno.nota, undefined);
});
