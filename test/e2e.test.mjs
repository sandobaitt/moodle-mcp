import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { MoodleClient, READ_ONLY_FUNCTIONS } from "../dist/moodle.js";
import { startMock, TOKEN } from "./mock-moodle.mjs";

let mock;
let mcp;

const parse = (r) => JSON.parse(r.content[0].text);
const call = (name, args = {}) => mcp.callTool({ name, arguments: args });

before(async () => {
  mock = await startMock();
  mcp = new Client({ name: "test", version: "0.0.0" });
  await mcp.connect(
    new StdioClientTransport({
      command: "node",
      args: ["dist/server.js"],
      env: { PATH: process.env.PATH, MOODLE_URL: mock.url, MOODLE_TOKEN: TOKEN, MOODLE_TZ: "America/Argentina/Buenos_Aires" },
      stderr: "ignore",
    }),
  );
});

after(async () => {
  await mcp?.close();
  await mock?.close();
});

test("el cliente rechaza funciones fuera de la allowlist sin salir a la red", async () => {
  const c = new MoodleClient({ baseUrl: mock.url, token: TOKEN });
  const before = mock.calls.length;
  for (const fn of ["core_course_delete_courses", "mod_assign_save_submission", "core_user_update_users"]) {
    await assert.rejects(() => c.call(fn), (e) => e.code === "blocked");
  }
  assert.equal(mock.calls.length, before);
});

test("exige https salvo localhost", () => {
  assert.throws(() => new MoodleClient({ baseUrl: "http://campus.example.edu", token: "x" }), /https/);
  assert.throws(() => new MoodleClient({ baseUrl: "no-es-url", token: "x" }), /válida/);
  assert.throws(() => new MoodleClient({ baseUrl: "https://campus.example.edu", token: "" }), /MOODLE_TOKEN/);
  assert.doesNotThrow(() => new MoodleClient({ baseUrl: "https://campus.example.edu", token: "x" }));
});

test("no sigue redirecciones con el token", async () => {
  const c = new MoodleClient({ baseUrl: `${mock.url}/redir`, token: TOKEN });
  await assert.rejects(() => c.siteInfo(), (e) => e.code === "network");
});

test("el token inválido no se filtra en el mensaje de error", async () => {
  const bad = "BADTOKEN_secret999";
  const c = new MoodleClient({ baseUrl: mock.url, token: bad });
  await assert.rejects(
    () => c.siteInfo(),
    (e) => {
      assert.equal(e.code, "invalidtoken");
      assert.ok(!e.message.includes(bad), "el mensaje contiene el token");
      assert.ok(e.message.includes("[token]"));
      return true;
    },
  );
});

test("expone solo herramientas de solo lectura", async () => {
  const { tools } = await mcp.listTools();
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    ["calendario", "cuestionarios", "diagnostico", "estado_entrega", "listar_cursos", "proximas_entregas"],
  );
  for (const t of tools) {
    assert.equal(t.annotations?.readOnlyHint, true, `${t.name} sin readOnlyHint`);
    assert.equal(t.annotations?.destructiveHint, false);
  }
});

test("listar_cursos oculta cursos terminados por defecto", async () => {
  const active = parse(await call("listar_cursos"));
  assert.deepEqual(active.map((c) => c.id), [11]);
  const all = parse(await call("listar_cursos", { solo_activos: false }));
  assert.deepEqual(all.map((c) => c.id), [11, 12]);
});

test("proximas_entregas: orden, estados, filtros y limpieza", async () => {
  const r = parse(await call("proximas_entregas", { dias: 14 }));
  assert.deepEqual(r.entregas.map((e) => e.id), [103, 101, 106]);

  const [vencida, tp1, borrador] = r.entregas;
  assert.equal(vencida.vencida_sin_entregar, true);
  assert.equal(vencida.estado, "pendiente");
  assert.equal(tp1.estado, "pendiente");
  assert.equal(tp1.vencida_sin_entregar, false);
  assert.equal(borrador.estado, "borrador");

  // HTML y entidades limpiados
  assert.equal(tp1.nombre, "TP 1 & Entrega");
  // formato de fecha y horas restantes
  assert.match(tp1.vence, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.ok(Math.abs(tp1.en_horas - 48) <= 1);
  // excluidos: fuera de ventana (102), entregada y vencida (104), sin fecha (105), muy vencida (107)
  for (const id of [102, 104, 105, 107]) assert.ok(!r.entregas.some((e) => e.id === id));
});

test("proximas_entregas sin vencidas", async () => {
  const r = parse(await call("proximas_entregas", { dias: 14, incluir_vencidas: false }));
  assert.deepEqual(r.entregas.map((e) => e.id), [101, 106]);
});

test("el texto de la consigna (intro) nunca se devuelve", async () => {
  const out = JSON.stringify(parse(await call("proximas_entregas", { dias: 30 })));
  assert.ok(!/IGNORA|instrucciones|token/i.test(out));
});

test("cuestionarios degrada a 'desconocido' si falla la función de intentos", async () => {
  const r = parse(await call("cuestionarios", { dias: 14 }));
  assert.deepEqual(r.cuestionarios.map((q) => q.id), [201, 203]);
  const [parcial, libre] = r.cuestionarios;
  assert.equal(parcial.estado, "desconocido");
  assert.equal(parcial.abierto_ahora, true);
  assert.equal(libre.sin_fecha_de_cierre, true);
  assert.equal(libre.intentos_permitidos, "ilimitados");
});

test("estado_entrega", async () => {
  const r = parse(await call("estado_entrega", { id_tarea: 104 }));
  assert.equal(r.estado, "entregada");
  assert.equal(r.calificada, false);
});

test("estado_entrega acepta el número del enlace del campus (cmid)", async () => {
  const r = parse(await call("estado_entrega", { id_tarea: 1004 }));
  assert.equal(r.id_tarea, 104);
  assert.equal(r.estado, "entregada");
  assert.equal(r.nombre, "TP -1 vencido y entregado");
});

test("estado_entrega busca por nombre, sin importar tildes ni fecha", async () => {
  // una sola coincidencia, vencida hace 40 días (fuera de proximas_entregas)
  const uno = parse(await call("estado_entrega", { nombre: "MUY vencído" }));
  assert.equal(uno.id_tarea, 107);
  assert.ok("estado" in uno);
  // por materia: varias, de la más reciente a la más vieja
  const varias = parse(await call("estado_entrega", { nombre: "desarrollo tp" }));
  assert.ok(varias.cantidad > 1);
  const ts = varias.tareas.map((t) => t.id_tarea);
  assert.ok(ts.includes(104) && ts.includes(106));
  // ninguna
  const nada = parse(await call("estado_entrega", { nombre: "zzz inexistente" }));
  assert.equal(nada.cantidad, 0);
  // sin parámetros
  const vacio = await call("estado_entrega", {});
  assert.equal(vacio.isError, true);
});

test("calendario ordenado por fecha", async () => {
  const r = parse(await call("calendario", { dias: 30 }));
  assert.deepEqual(r.eventos.map((e) => e.id), [302, 301]);
  assert.equal(r.eventos[0].requiere_accion, true);
});

test("diagnostico marca funciones no listadas y no devuelve el token", async () => {
  const res = await call("diagnostico");
  const r = parse(res);
  assert.equal(r.funciones_necesarias.mod_quiz_get_user_attempts, false);
  assert.equal(r.funciones_necesarias.mod_assign_get_assignments, true);
  assert.equal(Object.keys(r.funciones_necesarias).length, READ_ONLY_FUNCTIONS.length);
  assert.ok(!JSON.stringify(res).includes(TOKEN));
});

test("el servidor solo llamó funciones permitidas y el token nunca viajó en la URL", async () => {
  const allowed = new Set(READ_ONLY_FUNCTIONS);
  assert.ok(mock.calls.length > 0);
  for (const c of mock.calls) {
    assert.ok(allowed.has(c.fn), `función no permitida llamada: ${c.fn}`);
    assert.equal(c.tokenInUrl, false);
  }
  // las llamadas del servidor MCP (no las del test de token inválido) llevaron el token en el cuerpo
  assert.ok(mock.calls.some((c) => c.tokenInBody));
});

test("ninguna salida de herramientas contiene el token", async () => {
  for (const [name, args] of [
    ["listar_cursos", {}],
    ["proximas_entregas", {}],
    ["cuestionarios", {}],
    ["calendario", {}],
    ["estado_entrega", { id_tarea: 101 }],
    ["diagnostico", {}],
  ]) {
    assert.ok(!JSON.stringify(await call(name, args)).includes(TOKEN), `${name} filtró el token`);
  }
});
