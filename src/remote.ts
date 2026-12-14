/**
 * Servidor MCP remoto (Streamable HTTP, sin estado) protegido con OAuth.
 * Expone un handler estándar `(Request) => Promise<Response>`, apto para Vercel (export default { fetch }).
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { MoodleClient, MoodleError } from "./moodle.js";
import { createOAuth, type HttpResult, type OAuth } from "./oauth.js";
import { createServer } from "./tools.js";
import { homePage } from "./pages.js";

export interface RemoteConfig {
  moodleUrl: string;
  moodleToken: string;
  tz: string;
  publicUrl: string;
  oauthSecret: string;
  ownerPassphrase: string;
  extraRedirectUris: string[];
  allowLoopback: boolean;
  now?: () => number;
}

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env): { ok: true; config: RemoteConfig } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const need = (name: string): string => {
    const v = env[name];
    if (!v) problems.push(`falta ${name}`);
    return v ?? "";
  };

  const moodleUrl = need("MOODLE_URL");
  const moodleToken = need("MOODLE_TOKEN");
  // En Vercel no hace falta cargar PUBLIC_URL: VERCEL_PROJECT_PRODUCTION_URL la pone Vercel (sin https://)
  // y siempre apunta al dominio de producción. Si PUBLIC_URL está cargada, manda ella.
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL;
  const publicRaw = env.PUBLIC_URL || (vercelHost ? `https://${vercelHost}` : "");
  if (!publicRaw) problems.push("falta PUBLIC_URL");
  const oauthSecret = need("OAUTH_SECRET");
  const ownerPassphrase = need("OWNER_PASSPHRASE");

  if (moodleUrl && moodleToken) {
    try {
      new MoodleClient({ baseUrl: moodleUrl, token: moodleToken });
    } catch (e) {
      problems.push(`MOODLE_URL/MOODLE_TOKEN: ${e instanceof MoodleError ? e.message : "inválidos"}`);
    }
  }

  let publicUrl = "";
  if (publicRaw) {
    try {
      const u = new URL(publicRaw);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
      if (!(u.protocol === "https:" || (u.protocol === "http:" && local))) problems.push("PUBLIC_URL debe usar https://");
      if (u.pathname !== "/" || u.search || u.hash) problems.push("PUBLIC_URL debe ser solo el origen (sin ruta)");
      publicUrl = u.origin;
    } catch {
      problems.push("PUBLIC_URL no es una URL válida");
    }
  }
  if (oauthSecret && oauthSecret.length < 32) problems.push("OAUTH_SECRET debe tener al menos 32 caracteres");
  if (ownerPassphrase && ownerPassphrase.length < 16) problems.push("OWNER_PASSPHRASE debe tener al menos 16 caracteres");

  const tz = env.MOODLE_TZ || "America/Argentina/Buenos_Aires";
  try {
    new Intl.DateTimeFormat("sv-SE", { timeZone: tz });
  } catch {
    problems.push("MOODLE_TZ inválida");
  }

  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    config: {
      moodleUrl,
      moodleToken,
      tz,
      publicUrl,
      oauthSecret,
      ownerPassphrase,
      extraRedirectUris: (env.EXTRA_REDIRECT_URIS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      allowLoopback: env.ALLOW_LOOPBACK !== "false",
    },
  };
}

const MAX_FORM_BYTES = 64 * 1024;
const MAX_MCP_BYTES = 1_000_000;

function toResponse(r: HttpResult): Response {
  const headers = new Headers({ "x-content-type-options": "nosniff", ...(r.headers ?? {}) });
  if (r.json !== undefined) {
    headers.set("content-type", "application/json");
    if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
    return new Response(JSON.stringify(r.json), { status: r.status, headers });
  }
  return new Response(r.body ?? null, { status: r.status, headers });
}

const json = (status: number, data: unknown, headers: Record<string, string> = {}): Response =>
  toResponse({ status, json: data, headers });

/**
 * Lee el cuerpo cortando apenas supera `limit` bytes. No confía en content-length:
 * un cuerpo enviado por chunks (sin ese encabezado) también se corta.
 */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > limit) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function createHandler(config: RemoteConfig): (request: Request) => Promise<Response> {
  const client = new MoodleClient({ baseUrl: config.moodleUrl, token: config.moodleToken });
  const oauth: OAuth = createOAuth({
    secret: config.oauthSecret,
    publicUrl: config.publicUrl,
    ownerPassphrase: config.ownerPassphrase,
    extraRedirectUris: config.extraRedirectUris,
    allowLoopback: config.allowLoopback,
    now: config.now,
  });
  const metadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource`;

  const unauthorized = (invalidToken: boolean): Response =>
    json(
      401,
      { error: invalidToken ? "invalid_token" : "unauthorized" },
      {
        "www-authenticate": `Bearer resource_metadata="${metadataUrl}", scope="moodle:read"${
          invalidToken ? ', error="invalid_token"' : ""
        }`,
      },
    );

  async function route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
    const method = request.method;

    if (path === "/") {
      if (method !== "GET" && method !== "HEAD") return new Response("Método no permitido", { status: 405, headers: { allow: "GET" } });
      return toResponse(homePage(config.publicUrl));
    }

    if (method === "GET" && (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp")) {
      return json(200, oauth.protectedResourceMetadata(), { "cache-control": "public, max-age=300" });
    }
    if (method === "GET" && path === "/.well-known/oauth-authorization-server") {
      return json(200, oauth.authorizationServerMetadata(), { "cache-control": "public, max-age=300" });
    }

    if (path === "/register" && method === "POST") {
      const raw = await readLimited(request, MAX_FORM_BYTES);
      if (raw === null) return json(413, { error: "invalid_client_metadata", error_description: "Cuerpo demasiado grande" });
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        return json(400, { error: "invalid_client_metadata", error_description: "JSON inválido" });
      }
      return toResponse(oauth.register(body));
    }

    if (path === "/authorize") {
      if (method === "GET") return toResponse(oauth.authorizeGet(url.searchParams));
      if (method === "POST") {
        const raw = await readLimited(request, MAX_FORM_BYTES);
        if (raw === null) return new Response("Cuerpo demasiado grande", { status: 413 });
        return toResponse(await oauth.authorizePost(new URLSearchParams(raw)));
      }
      return new Response("Método no permitido", { status: 405, headers: { allow: "GET, POST" } });
    }

    if (path === "/token") {
      if (method !== "POST") return new Response("Método no permitido", { status: 405, headers: { allow: "POST" } });
      const raw = await readLimited(request, MAX_FORM_BYTES);
      if (raw === null) return json(413, { error: "invalid_request", error_description: "Cuerpo demasiado grande" });
      return toResponse(oauth.token(new URLSearchParams(raw)));
    }

    if (path === "/mcp") {
      const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
      if (!m) return unauthorized(false);
      if (!oauth.verifyAccess(m[1])) return unauthorized(true);
      if (method !== "POST") {
        // Modo sin estado: no hay stream SSE ni sesiones que reanudar o cerrar.
        return json(405, { error: "method_not_allowed" }, { allow: "POST" });
      }
      const raw = await readLimited(request, MAX_MCP_BYTES);
      if (raw === null) return json(413, { error: "payload_too_large" });
      const headers = new Headers(request.headers);
      headers.delete("content-length");
      const limited = new Request(request.url, { method: "POST", headers, body: raw });
      const server = createServer(client, config.tz);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      try {
        const res = await transport.handleRequest(limited);
        if (res.status >= 400) {
          // Diagnóstico: versión de protocolo pedida y mensaje de error del SDK (sin cuerpos ni tokens).
          let err = "";
          try {
            const body = (await res.clone().json()) as { error?: { message?: unknown } };
            err = String(body?.error?.message ?? "").slice(0, 200);
          } catch {
            /* sin cuerpo JSON */
          }
          const pv = (request.headers.get("mcp-protocol-version") ?? "").slice(0, 40);
          console.log(JSON.stringify({ mcp_error: res.status, pv, err }));
        }
        return res;
      } finally {
        void server.close().catch(() => undefined);
      }
    }

    return json(404, { error: "not_found" });
  }

  return async (request: Request): Promise<Response> => {
    try {
      const res = await route(request);
      // Log mínimo: método, ruta y estado. Nunca cabeceras, cuerpos ni tokens.
      console.log(JSON.stringify({ m: request.method, p: new URL(request.url).pathname, s: res.status }));
      return res;
    } catch {
      console.error(JSON.stringify({ m: request.method, p: new URL(request.url).pathname, s: 500 }));
      return json(500, { error: "server_error" });
    }
  };
}

/** Handler para producción: si la configuración es inválida, falla cerrado con un 500 genérico. */
export function handlerFromEnv(env: Env): (request: Request) => Promise<Response> {
  const loaded = loadConfig(env);
  if (!loaded.ok) {
    console.error(`Configuración inválida: ${loaded.problems.join("; ")}`);
    return async () => json(500, { error: "server_misconfigured" });
  }
  return createHandler(loaded.config);
}
