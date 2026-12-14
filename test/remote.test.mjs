import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import net from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { createHandler, handlerFromEnv, loadConfig } from "../dist/remote.js";
import { startNodeServer } from "../dist/dev-server.js";
import { MoodleClient, READ_ONLY_FUNCTIONS } from "../dist/moodle.js";
import { startMock, TOKEN as MOODLE_TOKEN } from "./mock-moodle.mjs";

const SECRET = "test-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const PASS = "una clave larga de prueba 123";
const PUBLIC = "https://moodle-mcp.example.app";
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";

let mock;
let clock;
const now = () => clock;

const baseConfig = (over = {}) => ({
  moodleUrl: mock.url,
  moodleToken: MOODLE_TOKEN,
  tz: "America/Argentina/Buenos_Aires",
  publicUrl: PUBLIC,
  oauthSecret: SECRET,
  ownerPassphrase: PASS,
  extraRedirectUris: [],
  allowLoopback: true,
  now,
  ...over,
});

before(async () => {
  mock = await startMock();
});
after(async () => {
  await mock.close();
});

// ---------- helpers ----------
const b64u = (b) => Buffer.from(b).toString("base64url");
const pkce = () => {
  const verifier = b64u(randomBytes(32));
  return { verifier, challenge: b64u(createHash("sha256").update(verifier).digest()) };
};

function api(handler) {
  const send = (path, { method = "GET", headers = {}, body } = {}) =>
    handler(new Request(PUBLIC + path, { method, headers, body }));
  const form = (path, data) =>
    send(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(data).toString(),
    });
  const register = async (redirect_uris = [CALLBACK], extra = {}) => {
    const r = await send("/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris, token_endpoint_auth_method: "none", ...extra }),
    });
    return { res: r, body: await r.json() };
  };
  const authUrl = (clientId, over = {}) => {
    const { challenge } = over.pkce ?? pkce();
    const p = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: CALLBACK,
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: "estado-123",
      ...over.params,
    });
    return `/authorize?${p}`;
  };
  const consent = async (clientId, over = {}) => {
    const pk = over.pkce ?? pkce();
    const res = await send(authUrl(clientId, { ...over, pkce: pk }));
    const html = await res.text();
    return { res, html, pk, reqToken: /name="req" value="([^"]+)"/.exec(html)?.[1] };
  };
  const approve = (reqToken, passphrase = PASS, decision = "allow") =>
    form("/authorize", { req: reqToken, passphrase, decision });
  const fullFlow = async (over = {}) => {
    const { body: reg } = await register();
    const c = await consent(reg.client_id, over);
    const ap = await approve(c.reqToken);
    const code = new URL(ap.headers.get("location")).searchParams.get("code");
    return { clientId: reg.client_id, code, pk: c.pk, approve: ap };
  };
  const exchange = (o) =>
    form("/token", {
      grant_type: "authorization_code",
      client_id: o.clientId,
      code: o.code,
      redirect_uri: o.redirectUri ?? CALLBACK,
      code_verifier: o.verifier,
    });
  const tokens = async () => {
    const f = await fullFlow();
    const r = await exchange({ clientId: f.clientId, code: f.code, verifier: f.pk.verifier });
    return { ...(await r.json()), clientId: f.clientId };
  };
  const mcp = (accessToken, rpc, extraHeaders = {}) =>
    send("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
        ...extraHeaders,
      },
      body: JSON.stringify(rpc),
    });
  return { send, form, register, authUrl, consent, approve, fullFlow, exchange, tokens, mcp };
}

const rpc = (method, params = {}, id = 1) => ({ jsonrpc: "2.0", id, method, params });

// ---------- configuración ----------
test("loadConfig falla cerrado con configuración débil o incompleta", () => {
  const ok = {
    MOODLE_URL: "https://campus.example.edu",
    MOODLE_TOKEN: "tok",
    PUBLIC_URL: "https://x.vercel.app",
    OAUTH_SECRET: "s".repeat(32),
    OWNER_PASSPHRASE: "p".repeat(16),
  };
  assert.equal(loadConfig(ok).ok, true);
  const bad = (over, re) => {
    const r = loadConfig({ ...ok, ...over });
    assert.equal(r.ok, false);
    assert.match(r.problems.join(" | "), re);
  };
  bad({ OAUTH_SECRET: "corto" }, /OAUTH_SECRET/);
  bad({ OWNER_PASSPHRASE: "corta" }, /OWNER_PASSPHRASE/);
  bad({ PUBLIC_URL: "http://x.vercel.app" }, /https/);
  bad({ PUBLIC_URL: "https://x.vercel.app/mcp" }, /sin ruta/);
  bad({ MOODLE_URL: "http://campus.example.edu" }, /https/);
  bad({ OAUTH_SECRET: undefined }, /falta OAUTH_SECRET/);
  bad({ MOODLE_TZ: "Marte/Olimpo" }, /MOODLE_TZ/);
});

test("loadConfig toma la dirección de producción de Vercel si falta PUBLIC_URL", () => {
  const base = {
    MOODLE_URL: "https://campus.example.edu",
    MOODLE_TOKEN: "tok",
    OAUTH_SECRET: "s".repeat(32),
    OWNER_PASSPHRASE: "p".repeat(16),
  };
  const vercel = loadConfig({ ...base, VERCEL_PROJECT_PRODUCTION_URL: "mi-moodle.vercel.app" });
  assert.equal(vercel.ok, true);
  assert.equal(vercel.config.publicUrl, "https://mi-moodle.vercel.app");

  // PUBLIC_URL cargada a mano tiene prioridad
  const manual = loadConfig({ ...base, PUBLIC_URL: "https://otra.example.com", VERCEL_PROJECT_PRODUCTION_URL: "mi-moodle.vercel.app" });
  assert.equal(manual.config.publicUrl, "https://otra.example.com");

  // sin ninguna de las dos, falla cerrado
  const none = loadConfig(base);
  assert.equal(none.ok, false);
  assert.match(none.problems.join(" | "), /falta PUBLIC_URL/);

  // un valor raro de Vercel no se acepta a ciegas
  const weird = loadConfig({ ...base, VERCEL_PROJECT_PRODUCTION_URL: "mi-moodle.vercel.app/mcp" });
  assert.equal(weird.ok, false);
});

test("handlerFromEnv con configuración inválida responde 500 genérico sin detalles", async () => {
  const h = handlerFromEnv({ OAUTH_SECRET: "x" });
  for (const path of ["/", "/mcp", "/token", "/.well-known/oauth-authorization-server"]) {
    const res = await h(new Request(PUBLIC + path, { method: path === "/token" ? "POST" : "GET" }));
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: "server_misconfigured" });
  }
});

// ---------- metadatos ----------
test("metadatos cumplen lo que exigen los clientes MCP (Claude, ChatGPT, ...)", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const prm = await (await a.send("/.well-known/oauth-protected-resource")).json();
  assert.equal(prm.resource, `${PUBLIC}/mcp`);
  assert.deepEqual(prm.authorization_servers, [PUBLIC]);
  const prm2 = await (await a.send("/.well-known/oauth-protected-resource/mcp")).json();
  assert.deepEqual(prm2, prm);

  const as = await (await a.send("/.well-known/oauth-authorization-server")).json();
  assert.equal(as.issuer, PUBLIC);
  assert.equal(as.registration_endpoint, `${PUBLIC}/register`);
  assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
  assert.deepEqual(as.token_endpoint_auth_methods_supported, ["none"]);
  assert.ok(as.grant_types_supported.includes("refresh_token"));
  // RFC 9207: ChatGPT lo exige para usar su dirección de regreso fija; issuer == authorization_servers[0]
  assert.equal(as.authorization_response_iss_parameter_supported, true);
  assert.equal(as.issuer, prm.authorization_servers[0]);
});

test("/mcp sin token → 401 con resource_metadata (descubrimiento MCP)", async () => {
  const a = api(createHandler(baseConfig()));
  const res = await a.mcp(null, rpc("tools/list"));
  assert.equal(res.status, 401);
  const h = res.headers.get("www-authenticate");
  assert.match(h, /^Bearer /);
  assert.ok(h.includes(`resource_metadata="${PUBLIC}/.well-known/oauth-protected-resource"`));
});

// ---------- registro de clientes ----------
test("registro: acepta clientes MCP conocidos y loopback; rechaza el resto", async () => {
  const a = api(createHandler(baseConfig()));
  const ok = await a.register([CALLBACK, "http://127.0.0.1:3118/callback", "http://localhost:9/cb"]);
  assert.equal(ok.res.status, 201);
  for (const known of [
    "https://chatgpt.com/connector_platform_oauth_redirect",
    "https://chatgpt.com/connector/oauth/abc_DEF-123",
    "https://vscode.dev/redirect",
    "https://insiders.vscode.dev/redirect",
    "cursor://anysphere.cursor-mcp/oauth/callback",
    "http://127.0.0.1:33418/",
  ]) {
    assert.equal((await a.register([known])).res.status, 201, known);
  }
  assert.equal(ok.body.token_endpoint_auth_method, "none");
  assert.ok(ok.body.client_id.includes("."));

  for (const evil of [
    "https://evil.example/cb",
    "http://claude.ai/api/mcp/auth_callback",
    "https://claude.ai/api/mcp/auth_callback#frag",
    "http://evil.example:8080/cb",
    "http://user:pw@127.0.0.1/cb",
    "javascript:alert(1)",
    "no-es-url",
    "https://chatgpt.com/otra/ruta",
    "https://chatgpt.com/connector/oauth/",
    "https://chatgpt.com/connector/oauth/abc/../../x",
    "https://chatgpt.com/connector/oauth/abc?x=1",
    "http://chatgpt.com/connector_platform_oauth_redirect",
    "https://vscode.dev.evil.example/redirect",
    "cursor://otra-app/oauth/callback",
  ]) {
    const r = await a.register([evil]);
    assert.equal(r.res.status, 400, evil);
    assert.equal(r.body.error, "invalid_redirect_uri", evil);
  }
  assert.equal((await a.register([])).res.status, 400);
  assert.equal((await a.register([CALLBACK], { token_endpoint_auth_method: "client_secret_basic" })).res.status, 400);
  assert.equal((await a.register([CALLBACK], { grant_types: ["client_credentials"] })).res.status, 400);
});

test("allowLoopback=false y EXTRA_REDIRECT_URIS se respetan", async () => {
  const a = api(createHandler(baseConfig({ allowLoopback: false, extraRedirectUris: ["https://otro.example/cb"] })));
  assert.equal((await a.register(["http://127.0.0.1:1/cb"])).res.status, 400);
  assert.equal((await a.register(["https://otro.example/cb"])).res.status, 201);
});

// ---------- autorización ----------
test("authorize: errores sin redirección si el cliente o la redirect_uri no son de confianza", async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();

  const unknown = await a.send(a.authUrl("no.valido"));
  assert.equal(unknown.status, 400);
  assert.equal(unknown.headers.get("location"), null);

  const wrongUri = await a.send(a.authUrl(reg.client_id, { params: { redirect_uri: "https://evil.example/cb" } }));
  assert.equal(wrongUri.status, 400);
  assert.equal(wrongUri.headers.get("location"), null);

  // loopback: el puerto puede cambiar (RFC 8252 §7.3), pero no el host ni la ruta
  const { body: loop } = await a.register(["http://127.0.0.1:3118/callback"]);
  const otherPort = await a.send(a.authUrl(loop.client_id, { params: { redirect_uri: "http://127.0.0.1:9999/callback" } }));
  assert.equal(otherPort.status, 200);
  for (const bad of ["http://127.0.0.1:9999/otra", "http://localhost:3118/callback", "http://127.0.0.1:3118/callback?x=1"]) {
    const r = await a.send(a.authUrl(loop.client_id, { params: { redirect_uri: bad } }));
    assert.equal(r.status, 400, bad);
  }
});

test("las respuestas de autorización llevan iss (RFC 9207), también los errores", async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();
  const res = await a.send(a.authUrl(reg.client_id, { params: { code_challenge_method: "plain" } }));
  assert.equal(new URL(res.headers.get("location")).searchParams.get("iss"), PUBLIC);
});

test("authorize: PKCE obligatorio (S256) y errores vuelven al cliente con state", async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();
  for (const params of [
    { code_challenge_method: "plain" },
    { code_challenge: "corto" },
    { code_challenge: "" },
  ]) {
    const res = await a.send(a.authUrl(reg.client_id, { params }));
    assert.equal(res.status, 303);
    const loc = new URL(res.headers.get("location"));
    assert.equal(loc.origin + loc.pathname, CALLBACK);
    assert.equal(loc.searchParams.get("error"), "invalid_request");
    assert.equal(loc.searchParams.get("state"), "estado-123");
  }
  const badScope = await a.send(a.authUrl(reg.client_id, { params: { scope: "admin" } }));
  assert.equal(new URL(badScope.headers.get("location")).searchParams.get("error"), "invalid_scope");
  const badRes = await a.send(a.authUrl(reg.client_id, { params: { resource: "https://otro.example/mcp" } }));
  assert.equal(new URL(badRes.headers.get("location")).searchParams.get("error"), "invalid_target");
  const badType = await a.send(a.authUrl(reg.client_id, { params: { response_type: "token" } }));
  assert.equal(new URL(badType.headers.get("location")).searchParams.get("error"), "unsupported_response_type");
});

test("consentimiento: la página escapa el nombre del cliente y no se puede embeber", async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register([CALLBACK], { client_name: '<script>alert("x")</script>' });
  const c = await a.consent(reg.client_id);
  assert.equal(c.res.status, 200);
  assert.ok(!c.html.includes("<script>"));
  assert.ok(c.html.includes("&lt;script&gt;"));
  assert.ok(c.html.includes("claude.ai (Claude)")); // muestra a dónde volverá
  // advertencia contra el phishing de consentimiento (link enviado por otra persona)
  assert.match(c.html, /recién iniciaste la conexión desde tu agente/);
  assert.match(c.html, /no está verificado/);
  assert.equal(c.res.headers.get("x-frame-options"), "DENY");
  assert.match(c.res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(c.res.headers.get("cache-control"), "no-store");
});

test("clave incorrecta no entrega código; la solicitud adulterada se rechaza", async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();
  const c = await a.consent(reg.client_id);

  const wrong = await a.approve(c.reqToken, "clave equivocada");
  assert.equal(wrong.status, 401);
  assert.equal(wrong.headers.get("location"), null);

  const tampered = await a.approve(c.reqToken.slice(0, -2) + "xx");
  assert.equal(tampered.status, 400);
  assert.equal(tampered.headers.get("location"), null);

  const deny = await a.approve(c.reqToken, "", "deny");
  assert.equal(deny.status, 303);
  const loc = new URL(deny.headers.get("location"));
  assert.equal(loc.searchParams.get("error"), "access_denied");
  assert.equal(loc.searchParams.get("code"), null);
});

test("bloqueo tras 5 claves incorrectas, incluso con la correcta", { timeout: 30_000 }, async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();
  const c = await a.consent(reg.client_id);
  for (let i = 0; i < 5; i++) assert.equal((await a.approve(c.reqToken, `mala-${i}`)).status, 401);
  const locked = await a.approve(c.reqToken, PASS);
  assert.equal(locked.status, 429);
  assert.equal(locked.headers.get("location"), null);
});

test("la solicitud de consentimiento vence a los 10 minutos", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();
  const c = await a.consent(reg.client_id);
  clock += 601;
  assert.equal((await a.approve(c.reqToken)).status, 400);
  clock = Math.floor(Date.now() / 1000);
});

// ---------- token ----------
test("flujo completo: código → tokens → /mcp con las herramientas", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const t = await a.tokens();
  assert.equal(t.token_type, "Bearer");
  assert.equal(t.expires_in, 3600);
  assert.ok(t.access_token && t.refresh_token);

  const list = await (await a.mcp(t.access_token, rpc("tools/list"))).json();
  assert.deepEqual(
    list.result.tools.map((x) => x.name).sort(),
    ["calendario", "cuestionarios", "diagnostico", "estado_entrega", "listar_cursos", "proximas_entregas"],
  );
  for (const tool of list.result.tools) assert.equal(tool.annotations.readOnlyHint, true);

  const called = await (
    await a.mcp(t.access_token, rpc("tools/call", { name: "proximas_entregas", arguments: { dias: 14 } }, 2))
  ).json();
  const data = JSON.parse(called.result.content[0].text);
  assert.deepEqual(data.entregas.map((e) => e.id), [103, 101, 106]);
});

test("PKCE: verifier incorrecto, redirect_uri distinta y código de otro cliente fallan", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const f = await a.fullFlow();
  const grant = async (r) => (await r.json()).error;

  assert.equal(await grant(await a.exchange({ clientId: f.clientId, code: f.code, verifier: b64u(randomBytes(32)) })), "invalid_grant");
  assert.equal(
    await grant(await a.exchange({ clientId: f.clientId, code: f.code, verifier: f.pk.verifier, redirectUri: "https://claude.ai/otra" })),
    "invalid_grant",
  );
  const { body: other } = await a.register();
  assert.equal(await grant(await a.exchange({ clientId: other.client_id, code: f.code, verifier: f.pk.verifier })), "invalid_grant");
  assert.equal(await grant(await a.exchange({ clientId: f.clientId, code: f.code, verifier: "corto" })), "invalid_grant");
  assert.equal(await grant(await a.exchange({ clientId: "no.valido", code: f.code, verifier: f.pk.verifier })), "invalid_client");
  // y con los datos correctos sí funciona
  assert.equal((await a.exchange({ clientId: f.clientId, code: f.code, verifier: f.pk.verifier })).status, 200);
});

test("el código vence a los 60 segundos", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const f = await a.fullFlow();
  clock += 61;
  const r = await a.exchange({ clientId: f.clientId, code: f.code, verifier: f.pk.verifier });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, "invalid_grant");
  clock = Math.floor(Date.now() / 1000);
});

test("refresh: rota tokens; access vencido da 401 invalid_token y el refresh sigue sirviendo", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const t = await a.tokens();

  clock += 3601;
  const expired = await a.mcp(t.access_token, rpc("tools/list"));
  assert.equal(expired.status, 401);
  assert.match(expired.headers.get("www-authenticate"), /error="invalid_token"/);

  const r = await a.form("/token", { grant_type: "refresh_token", client_id: t.clientId, refresh_token: t.refresh_token });
  assert.equal(r.status, 200);
  const t2 = await r.json();
  assert.notEqual(t2.refresh_token, t.refresh_token);
  assert.equal((await a.mcp(t2.access_token, rpc("tools/list"))).status, 200);

  // un refresh_token de otro cliente no sirve
  const { body: other } = await a.register();
  const bad = await a.form("/token", { grant_type: "refresh_token", client_id: other.client_id, refresh_token: t2.refresh_token });
  assert.equal((await bad.json()).error, "invalid_grant");
  clock = Math.floor(Date.now() / 1000);
});

test("los tokens no son intercambiables entre sí ni falsificables", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const t = await a.tokens();

  // refresh token usado como bearer
  assert.equal((await a.mcp(t.refresh_token, rpc("tools/list"))).status, 401);
  // access token usado como refresh
  const asRefresh = await a.form("/token", { grant_type: "refresh_token", client_id: t.clientId, refresh_token: t.access_token });
  assert.equal((await asRefresh.json()).error, "invalid_grant");
  // el client_id (sobre firmado) usado como bearer
  assert.equal((await a.mcp(t.clientId, rpc("tools/list"))).status, 401);
  // adulterado
  const [body, sig] = t.access_token.split(".");
  assert.equal((await a.mcp(`${body}.${sig.slice(0, -2)}AA`, rpc("tools/list"))).status, 401);
  // payload modificado con firma original
  const forged = b64u(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url")), exp: clock + 999999 }));
  assert.equal((await a.mcp(`${forged}.${sig}`, rpc("tools/list"))).status, 401);
  // emitido por un servidor con otro secreto
  const other = api(createHandler(baseConfig({ oauthSecret: "otro-secreto-" + "z".repeat(40) })));
  const foreign = await other.tokens();
  assert.equal((await a.mcp(foreign.access_token, rpc("tools/list"))).status, 401);
  // basura
  for (const junk of ["", "x", "a.b", "a.b.c", "Bearer", "null"]) {
    assert.equal((await a.mcp(junk, rpc("tools/list"))).status, 401, junk);
  }
});

test("grant_type no soportado y métodos incorrectos", async () => {
  const a = api(createHandler(baseConfig()));
  const { body: reg } = await a.register();
  const cc = await a.form("/token", { grant_type: "client_credentials", client_id: reg.client_id });
  assert.equal((await cc.json()).error, "unsupported_grant_type");
  assert.equal((await a.send("/token")).status, 405);
  const t = await a.tokens();
  const get = await a.send("/mcp", { headers: { authorization: `Bearer ${t.access_token}` } });
  assert.equal(get.status, 405);
  assert.equal((await a.send("/no-existe")).status, 404);
});

// ---------- fugas ----------
test("ninguna respuesta filtra secretos, clave del dueño ni el token de Moodle", async () => {
  clock = Math.floor(Date.now() / 1000);
  const a = api(createHandler(baseConfig()));
  const t = await a.tokens();
  const responses = [
    await a.send("/"),
    await a.send("/.well-known/oauth-protected-resource"),
    await a.send("/.well-known/oauth-authorization-server"),
    await a.mcp(t.access_token, rpc("tools/list")),
    await a.mcp(t.access_token, rpc("tools/call", { name: "diagnostico", arguments: {} }, 3)),
    await a.mcp(t.access_token, rpc("tools/call", { name: "listar_cursos", arguments: {} }, 4)),
    await a.mcp(null, rpc("tools/list")),
    await a.approve("req-invalido", "x"),
  ];
  for (const r of responses) {
    const text = JSON.stringify([...r.headers.entries()]) + (await r.text());
    for (const secret of [SECRET, PASS, MOODLE_TOKEN]) assert.ok(!text.includes(secret), "filtró un secreto");
  }
});

test("desde el servidor remoto Moodle solo recibe funciones de lectura y el token nunca va en la URL", () => {
  const allowed = new Set(READ_ONLY_FUNCTIONS);
  const apiCalls = mock.calls.filter((c) => c.fn !== "login/token.php");
  assert.ok(apiCalls.length > 0);
  for (const c of apiCalls) {
    assert.ok(allowed.has(c.fn), `función no permitida: ${c.fn}`);
    assert.equal(c.tokenInUrl, false);
  }
});

// ---------- cliente OAuth real del SDK, por HTTP ----------
function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

class MemoryProvider {
  constructor(redirectUrl) {
    this._redirectUrl = redirectUrl;
  }
  get redirectUrl() { return this._redirectUrl; }
  get clientMetadata() {
    return {
      client_name: "Cliente de prueba",
      redirect_uris: [this._redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  clientInformation() { return this._client; }
  saveClientInformation(i) { this._client = i; }
  tokens() { return this._tokens; }
  saveTokens(t) { this._tokens = t; }
  redirectToAuthorization(url) { this.authUrl = url; }
  saveCodeVerifier(v) { this._verifier = v; }
  codeVerifier() { return this._verifier; }
}

test("cliente OAuth del SDK: descubrimiento, registro, PKCE y llamada de herramienta por HTTP", async () => {
  clock = Math.floor(Date.now() / 1000);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const handler = createHandler(baseConfig({ publicUrl: origin }));
  const server = await startNodeServer(handler, origin, port);
  try {
    const provider = new MemoryProvider("http://127.0.0.1:3118/callback");
    const mcpUrl = new URL(`${origin}/mcp`);

    // 1) sin credenciales: 401 → el SDK descubre metadatos, se registra y arma la URL de autorización
    const c1 = new Client({ name: "sdk-test", version: "0.0.0" });
    await assert.rejects(
      c1.connect(new StreamableHTTPClientTransport(mcpUrl, { authProvider: provider })),
      (e) => e instanceof UnauthorizedError,
    );
    assert.ok(provider.clientInformation()?.client_id, "el SDK no pudo registrarse (DCR)");
    assert.ok(provider.authUrl, "el SDK no armó la URL de autorización");
    assert.equal(new URL(provider.authUrl).searchParams.get("code_challenge_method"), "S256");

    // 2) el dueño aprueba con su clave
    const page = await fetch(provider.authUrl);
    assert.equal(page.status, 200);
    const reqToken = /name="req" value="([^"]+)"/.exec(await page.text())[1];
    const ap = await fetch(`${origin}/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ req: reqToken, passphrase: PASS, decision: "allow" }),
    });
    assert.equal(ap.status, 303);
    const loc = new URL(ap.headers.get("location"));
    assert.equal(loc.origin + loc.pathname, "http://127.0.0.1:3118/callback");

    // 3) el SDK canjea el código y vuelve a conectar con el token
    const t = new StreamableHTTPClientTransport(mcpUrl, { authProvider: provider });
    await t.finishAuth(loc.searchParams.get("code"));
    assert.ok(provider.tokens()?.access_token);

    const c2 = new Client({ name: "sdk-test", version: "0.0.0" });
    await c2.connect(new StreamableHTTPClientTransport(mcpUrl, { authProvider: provider }));
    const { tools } = await c2.listTools();
    assert.equal(tools.length, 6);
    const res = await c2.callTool({ name: "estado_entrega", arguments: { id_tarea: 104 } });
    assert.equal(JSON.parse(res.content[0].text).estado, "entregada");
    await c2.close();
  } finally {
    await new Promise((r) => server.close(r));
  }
});

// ---------- endurecimiento (auditoría de seguridad) ----------
test("el cliente rechaza parámetros reservados que pisarían la función validada", async () => {
  const c = new MoodleClient({ baseUrl: mock.url, token: MOODLE_TOKEN });
  const before = mock.calls.length;
  for (const params of [
    { wsfunction: "mod_assign_save_submission" },
    { wstoken: "otro" },
    { moodlewsrestformat: "xml" },
    { moodlewssettingfilter: "true" },
    { WSFUNCTION: "core_user_update_users" },
  ]) {
    await assert.rejects(() => c.call("core_webservice_get_site_info", params), (e) => e.code === "blocked");
  }
  assert.equal(mock.calls.length, before, "no debe salir ninguna llamada a la red");
});

test("límite de tamaño también con cuerpos por chunks (sin content-length)", async () => {
  clock = Math.floor(Date.now() / 1000);
  const handler = createHandler(baseConfig());
  const a = api(handler);
  const t = await a.tokens();
  const chunked = (bytes) =>
    new ReadableStream({
      start(ctrl) {
        const piece = new Uint8Array(64 * 1024).fill(32); // espacios
        for (let sent = 0; sent < bytes; sent += piece.byteLength) ctrl.enqueue(piece);
        ctrl.close();
      },
    });
  const post = (path, headers, bytes) =>
    handler(new Request(PUBLIC + path, { method: "POST", headers, body: chunked(bytes), duplex: "half" }));

  const big = await post(
    "/mcp",
    { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${t.access_token}` },
    1_100_000,
  );
  assert.equal(big.status, 413);
  for (const path of ["/token", "/register", "/authorize"]) {
    const r = await post(path, { "content-type": "application/x-www-form-urlencoded" }, 70 * 1024);
    assert.equal(r.status, 413, `${path} sin límite por chunks`);
  }
  // un cuerpo normal por /mcp sigue funcionando después de releerlo con límite
  const ok = await a.mcp(t.access_token, rpc("tools/list"));
  assert.equal(ok.status, 200);
});
