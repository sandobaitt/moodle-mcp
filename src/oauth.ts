/**
 * OAuth 2.1 mínimo, SIN ESTADO y para UN SOLO USUARIO (el dueño del campus),
 * pensado para funciones serverless (Vercel) donde no hay disco ni base de datos.
 *
 * Todo (client_id, código de autorización, access token, refresh token) es un sobre firmado con
 * HMAC-SHA256 usando claves derivadas por propósito de OAUTH_SECRET. Quien no tiene OAUTH_SECRET
 * no puede fabricarlos. El dueño aprueba cada conexión escribiendo OWNER_PASSPHRASE.
 *
 * Limitaciones asumidas por no tener almacenamiento (documentadas en el README):
 *  - Un código de autorización podría reutilizarse durante sus 60 s de vida (sigue exigiendo PKCE).
 *  - Los refresh tokens rotan, pero el anterior no se invalida hasta que vence.
 *  - Revocar todo = cambiar OAUTH_SECRET.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SCOPE = "moodle:read";
const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const ACCESS_TTL = 3600; // 1 h
const REFRESH_TTL = 30 * 86_400; // 30 días
const CODE_TTL = 60; // 1 min
const REQUEST_TTL = 600; // 10 min para completar el consentimiento
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 10 * 60_000;

export interface OAuthConfig {
  secret: string;
  publicUrl: string; // origen sin barra final, p. ej. https://moodle-mcp.vercel.app
  ownerPassphrase: string;
  extraRedirectUris?: string[];
  allowLoopback?: boolean;
  now?: () => number; // epoch segundos (inyectable para tests)
}

export interface HttpResult {
  status: number;
  headers?: Record<string, string>;
  body?: string;
  json?: unknown;
}

interface Sealed {
  exp?: number;
  [k: string]: unknown;
}

const b64u = (v: Buffer | string): string => Buffer.from(v).toString("base64url");

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// eslint-disable-next-line no-control-regex
const stripControl = (s: string, max: number): string => s.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
};

function htmlPage(title: string, inner: string, status = 200): HttpResult {
  const body = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:30rem;margin:3rem auto;padding:0 1rem;color:#1a1a1a}
input,button{font:inherit;padding:.6rem;width:100%;box-sizing:border-box;margin:.4rem 0}
button{cursor:pointer}.deny{background:#fff;border:1px solid #888}.err{color:#b00020}.warn{border-left:4px solid #b00020;padding-left:.8rem}code{background:#f2f2f2;padding:0 .3rem}</style>
</head><body>${inner}</body></html>`;
  return { status, headers: PAGE_HEADERS, body };
}

export function createOAuth(cfg: OAuthConfig) {
  const now = cfg.now ?? (() => Math.floor(Date.now() / 1000));
  const resource = `${cfg.publicUrl}/mcp`;
  const fixedRedirects = new Set([CLAUDE_CALLBACK, ...(cfg.extraRedirectUris ?? [])]);
  const allowLoopback = cfg.allowLoopback ?? true;
  const failures: number[] = []; // marcas de tiempo (ms) de intentos fallidos de clave, por instancia

  const key = (purpose: string): Buffer =>
    createHmac("sha256", cfg.secret).update(`moodle-mcp:${purpose}`).digest();

  function seal(purpose: string, payload: Sealed): string {
    const body = b64u(JSON.stringify(payload));
    const sig = b64u(createHmac("sha256", key(purpose)).update(body).digest());
    return `${body}.${sig}`;
  }

  function open<T extends Sealed>(purpose: string, token: unknown): T | null {
    if (typeof token !== "string" || token.length === 0 || token.length > 4096) return null;
    const parts = token.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const expected = createHmac("sha256", key(purpose)).update(parts[0]).digest();
    if (!safeEqual(Buffer.from(parts[1], "base64url"), expected)) return null;
    let payload: unknown;
    try {
      payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    } catch {
      return null;
    }
    if (!payload || typeof payload !== "object") return null;
    const p = payload as T;
    if (typeof p.exp === "number" && p.exp < now()) return null;
    return p;
  }

  function isAllowedRedirect(uri: unknown): uri is string {
    if (typeof uri !== "string" || uri.length > 2048) return false;
    let u: URL;
    try {
      u = new URL(uri);
    } catch {
      return false;
    }
    if (u.hash || u.username || u.password) return false;
    if (fixedRedirects.has(uri)) return true;
    return allowLoopback && u.protocol === "http:" && LOOPBACK_HOSTS.has(u.hostname);
  }

  const oauthError = (status: number, error: string, description: string): HttpResult => ({
    status,
    headers: { "cache-control": "no-store", pragma: "no-cache" },
    json: { error, error_description: description },
  });

  function redirectTo(redirectUri: string, params: Record<string, string | undefined>): HttpResult {
    const u = new URL(redirectUri);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
    return { status: 303, headers: { location: u.toString(), "cache-control": "no-store" } };
  }

  function errorPage(message: string): HttpResult {
    return htmlPage("Solicitud inválida", `<h1>Solicitud inválida</h1><p class="err">${escapeHtml(message)}</p>`, 400);
  }

  return {
    resource,

    protectedResourceMetadata() {
      return {
        resource,
        authorization_servers: [cfg.publicUrl],
        scopes_supported: [SCOPE],
        bearer_methods_supported: ["header"],
        resource_name: "Moodle (solo lectura)",
      };
    },

    authorizationServerMetadata() {
      return {
        issuer: cfg.publicUrl,
        authorization_endpoint: `${cfg.publicUrl}/authorize`,
        token_endpoint: `${cfg.publicUrl}/token`,
        registration_endpoint: `${cfg.publicUrl}/register`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
        scopes_supported: [SCOPE],
      };
    },

    /** Registro dinámico de clientes (RFC 7591), sin almacenamiento: el client_id es un sobre firmado. */
    register(body: unknown): HttpResult {
      const bad = (d: string) => oauthError(400, "invalid_client_metadata", d);
      if (!body || typeof body !== "object" || Array.isArray(body)) return bad("Cuerpo JSON inválido");
      const b = body as Record<string, unknown>;
      const uris = b.redirect_uris;
      if (!Array.isArray(uris) || uris.length < 1 || uris.length > 5) {
        return oauthError(400, "invalid_redirect_uri", "redirect_uris debe tener entre 1 y 5 elementos");
      }
      for (const u of uris) {
        if (!isAllowedRedirect(u)) {
          return oauthError(400, "invalid_redirect_uri", "redirect_uri no permitida para este servidor");
        }
      }
      const method = b.token_endpoint_auth_method;
      if (method !== undefined && method !== "none") return bad("Solo se admite token_endpoint_auth_method=none");
      const grants = b.grant_types;
      if (grants !== undefined) {
        const ok = Array.isArray(grants) && grants.every((g) => g === "authorization_code" || g === "refresh_token");
        if (!ok) return bad("grant_types no admitidos");
      }
      const name = stripControl(typeof b.client_name === "string" ? b.client_name : "Cliente MCP", 100) || "Cliente MCP";
      const issued = now();
      const clientId = seal("client", { t: "client", ru: uris, n: name, iat: issued, r: b64u(randomBytes(9)) });
      return {
        status: 201,
        headers: { "cache-control": "no-store", pragma: "no-cache" },
        json: {
          client_id: clientId,
          client_id_issued_at: issued,
          client_name: name,
          redirect_uris: uris,
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
          scope: SCOPE,
        },
      };
    },

    /** GET /authorize: valida la solicitud y muestra la pantalla de consentimiento. */
    authorizeGet(params: URLSearchParams): HttpResult {
      const client = open<Sealed & { ru: string[]; n: string }>("client", params.get("client_id"));
      if (!client || !Array.isArray(client.ru)) return errorPage("client_id desconocido o inválido.");
      const redirectUri = params.get("redirect_uri");
      if (!redirectUri || !client.ru.includes(redirectUri) || !isAllowedRedirect(redirectUri)) {
        return errorPage("redirect_uri no coincide con la registrada para este cliente.");
      }
      // A partir de acá la redirect_uri es de confianza: los errores vuelven al cliente.
      const state = params.get("state") ?? undefined;
      if (state && state.length > 512) return errorPage("state demasiado largo.");
      const err = (error: string, description: string) =>
        redirectTo(redirectUri, { error, error_description: description, state });

      if (params.get("response_type") !== "code") return err("unsupported_response_type", "Solo response_type=code");
      const challenge = params.get("code_challenge") ?? "";
      if (params.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
        return err("invalid_request", "Se requiere PKCE con code_challenge_method=S256");
      }
      const scope = params.get("scope");
      if (scope && scope.split(/\s+/).some((s) => s && s !== SCOPE)) return err("invalid_scope", "Scope no admitido");
      const res = params.get("resource");
      if (res && res !== resource) return err("invalid_target", "resource no coincide con este servidor");

      const reqToken = seal("request", {
        t: "req",
        cid: params.get("client_id"),
        ru: redirectUri,
        cc: challenge,
        st: state ?? null,
        exp: now() + REQUEST_TTL,
      });
      return consentPage(client.n, redirectUri, reqToken);
    },

    /** POST /authorize: el dueño aprueba (con su clave) o rechaza. */
    async authorizePost(form: URLSearchParams): Promise<HttpResult> {
      const req = open<Sealed & { cid: string; ru: string; cc: string; st: string | null }>(
        "request",
        form.get("req"),
      );
      if (!req) return errorPage("La solicitud expiró o es inválida. Volvé a iniciar la conexión desde Claude.");
      const state = req.st ?? undefined;

      if (form.get("decision") === "deny") {
        return redirectTo(req.ru, { error: "access_denied", error_description: "El dueño rechazó la conexión", state });
      }

      const nowMs = Date.now();
      while (failures.length && nowMs - failures[0] > FAIL_WINDOW_MS) failures.shift();
      if (failures.length >= MAX_FAILS) {
        return {
          ...htmlPage("Demasiados intentos", `<h1>Demasiados intentos</h1><p class="err">Esperá unos minutos antes de volver a probar.</p>`, 429),
          headers: { ...PAGE_HEADERS, "retry-after": "600" },
        };
      }

      const given = createHmac("sha256", key("pass")).update(form.get("passphrase") ?? "").digest();
      const wanted = createHmac("sha256", key("pass")).update(cfg.ownerPassphrase).digest();
      if (!safeEqual(given, wanted)) {
        failures.push(nowMs);
        await new Promise((r) => setTimeout(r, 1000)); // frena fuerza bruta
        const client = open<Sealed & { n: string }>("client", req.cid);
        return consentPage(client?.n ?? "Cliente MCP", req.ru, form.get("req") as string, "Clave incorrecta.", 401);
      }
      failures.length = 0;

      const code = seal("code", {
        t: "code",
        cid: req.cid,
        ru: req.ru,
        cc: req.cc,
        n: b64u(randomBytes(12)),
        exp: now() + CODE_TTL,
      });
      return redirectTo(req.ru, { code, state });
    },

    /** POST /token: authorization_code (con PKCE) y refresh_token (con rotación). */
    token(form: URLSearchParams): HttpResult {
      const grant = form.get("grant_type");
      const clientId = form.get("client_id");
      if (!clientId || !open("client", clientId)) return oauthError(401, "invalid_client", "client_id inválido");

      const issue = (cid: string): HttpResult => {
        const t = now();
        return {
          status: 200,
          headers: { "cache-control": "no-store", pragma: "no-cache" },
          json: {
            access_token: seal("access", { t: "at", cid, aud: resource, exp: t + ACCESS_TTL }),
            token_type: "Bearer",
            expires_in: ACCESS_TTL,
            refresh_token: seal("refresh", { t: "rt", cid, n: b64u(randomBytes(12)), exp: t + REFRESH_TTL }),
            scope: SCOPE,
          },
        };
      };

      if (grant === "authorization_code") {
        const code = open<Sealed & { cid: string; ru: string; cc: string }>("code", form.get("code"));
        if (!code) return oauthError(400, "invalid_grant", "Código inválido o vencido");
        if (code.cid !== clientId) return oauthError(400, "invalid_grant", "El código es de otro cliente");
        if (form.get("redirect_uri") !== code.ru) return oauthError(400, "invalid_grant", "redirect_uri no coincide");
        const verifier = form.get("code_verifier") ?? "";
        if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return oauthError(400, "invalid_grant", "code_verifier inválido");
        const computed = createHash("sha256").update(verifier).digest();
        if (!safeEqual(computed, Buffer.from(code.cc, "base64url"))) {
          return oauthError(400, "invalid_grant", "Falló la verificación PKCE");
        }
        return issue(clientId);
      }

      if (grant === "refresh_token") {
        const rt = open<Sealed & { cid: string }>("refresh", form.get("refresh_token"));
        if (!rt || rt.cid !== clientId) return oauthError(400, "invalid_grant", "refresh_token inválido o vencido");
        return issue(clientId);
      }

      return oauthError(400, "unsupported_grant_type", "grant_type no admitido");
    },

    /** Devuelve las claims si el access token es válido y está dirigido a este recurso. */
    verifyAccess(token: string): { cid: string } | null {
      const p = open<Sealed & { cid: string; aud: string }>("access", token);
      return p && p.aud === resource ? { cid: p.cid } : null;
    },
  };

  function consentPage(clientName: string, redirectUri: string, reqToken: string, error?: string, status = 200): HttpResult {
    const host = new URL(redirectUri).host;
    return htmlPage(
      "Autorizar conexión",
      `<h1>Autorizar conexión</h1>
<p><strong>${escapeHtml(clientName)}</strong> quiere leer tus entregas, cuestionarios y calendario de Moodle (solo lectura).
El nombre lo informa el propio cliente y no está verificado.</p>
<p>Al aprobar, volverás a: <code>${escapeHtml(host)}</code></p>
<p class="warn"><strong>Aprobá solo si vos acabás de tocar «Conectar» en Claude.</strong>
Si llegaste por un link que te mandó otra persona, rechazá: podría estar intentando conectar
<em>su</em> cuenta a tus datos. Nunca le pases tu clave a nadie.</p>
${error ? `<p class="err">${escapeHtml(error)}</p>` : ""}
<form method="post" action="/authorize" autocomplete="off">
<input type="hidden" name="req" value="${escapeHtml(reqToken)}">
<label>Clave del dueño<input type="password" name="passphrase" autocomplete="off" required></label>
<button type="submit" name="decision" value="allow">Autorizar</button>
<button type="submit" name="decision" value="deny" class="deny" formnovalidate>Rechazar</button>
</form>`,
      status,
    );
  }
}

export type OAuth = ReturnType<typeof createOAuth>;
