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
import { consentPage as renderConsent, messagePage, type Page } from "./pages.js";

export const SCOPE = "moodle:read";
// Direcciones de regreso de clientes MCP conocidos, tomadas de su documentación. Cualquier otra se agrega con
// EXTRA_REDIRECT_URIS. Los clientes de escritorio y de terminal (Claude Code, Cursor, VS Code, Gemini CLI, ...)
// también usan loopback (http://localhost o 127.0.0.1 en cualquier puerto).
const KNOWN_REDIRECTS: Record<string, string> = {
  "https://claude.ai/api/mcp/auth_callback": "Claude",
  "https://chatgpt.com/connector_platform_oauth_redirect": "ChatGPT",
  "https://vscode.dev/redirect": "VS Code",
  "https://insiders.vscode.dev/redirect": "VS Code Insiders",
  "cursor://anysphere.cursor-mcp/oauth/callback": "Cursor",
};
// ChatGPT usa una dirección por conector si el servidor no anuncia RFC 9207 (lo anunciamos, pero se acepta igual).
const CHATGPT_PER_CONNECTOR = /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{1,128}$/;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLoopback(u: URL): boolean {
  return u.protocol === "http:" && LOOPBACK_HOSTS.has(u.hostname);
}

/** Cómo se muestra el destino en la pantalla de aprobación: siempre el host real, y el nombre si es conocido. */
export function describeRedirect(uri: string): string {
  const u = new URL(uri);
  if (isLoopback(u)) return `una app en esta computadora (${u.host})`;
  const known = KNOWN_REDIRECTS[uri] ?? (CHATGPT_PER_CONNECTOR.test(uri) ? "ChatGPT" : undefined);
  if (u.protocol !== "https:") return known ? `${known} (app de escritorio)` : u.protocol.replace(":", "");
  return known ? `${u.host} (${known})` : u.host;
}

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

// eslint-disable-next-line no-control-regex
const stripControl = (s: string, max: number): string => s.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

const toHttp = (p: Page): HttpResult => ({ status: p.status, headers: p.headers, body: p.body });

const RESTART =
  "Volvé a tu agente de IA (Claude, ChatGPT, Cursor u otro) y conectá de nuevo. Si sigue pasando, quitá el conector y agregalo otra vez.";

export function createOAuth(cfg: OAuthConfig) {
  const now = cfg.now ?? (() => Math.floor(Date.now() / 1000));
  const resource = `${cfg.publicUrl}/mcp`;
  const fixedRedirects = new Set([...Object.keys(KNOWN_REDIRECTS), ...(cfg.extraRedirectUris ?? [])]);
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
    if (fixedRedirects.has(uri) || CHATGPT_PER_CONNECTOR.test(uri)) return true;
    return allowLoopback && isLoopback(u);
  }

  /** ¿La redirect_uri pedida es una de las registradas? En loopback el puerto puede cambiar (RFC 8252 §7.3). */
  function isRegistered(registered: string[], uri: string): boolean {
    if (registered.includes(uri)) return true;
    let u: URL;
    try {
      u = new URL(uri);
    } catch {
      return false;
    }
    if (!isLoopback(u)) return false;
    return registered.some((r) => {
      try {
        const v = new URL(r);
        return isLoopback(v) && v.hostname === u.hostname && v.pathname === u.pathname && v.search === u.search;
      } catch {
        return false;
      }
    });
  }

  const oauthError = (status: number, error: string, description: string): HttpResult => ({
    status,
    headers: { "cache-control": "no-store", pragma: "no-cache" },
    json: { error, error_description: description },
  });

  // Toda respuesta de autorización (éxito o error) lleva `iss` (RFC 9207): protege contra la mezcla de
  // servidores de autorización y es lo que ChatGPT pide para usar su dirección de regreso fija.
  function redirectTo(redirectUri: string, params: Record<string, string | undefined>): HttpResult {
    const u = new URL(redirectUri);
    u.searchParams.set("iss", cfg.publicUrl);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
    return { status: 303, headers: { location: u.toString(), "cache-control": "no-store" } };
  }

  function errorPage(body: string): HttpResult {
    return toHttp(messagePage(400, "No se pudo iniciar la conexión", body, RESTART));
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
        authorization_response_iss_parameter_supported: true,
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
      if (!client || !Array.isArray(client.ru)) return errorPage("El enlace está incompleto o pertenece a otra instalación de moodle-mcp.");
      const redirectUri = params.get("redirect_uri");
      if (!redirectUri || !isRegistered(client.ru, redirectUri) || !isAllowedRedirect(redirectUri)) {
        return errorPage("La dirección de regreso no coincide con la que registró la app.");
      }
      // A partir de acá la redirect_uri es de confianza: los errores vuelven al cliente.
      const state = params.get("state") ?? undefined;
      if (state && state.length > 512) return errorPage("El pedido trae más datos de los permitidos.");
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
      if (!req) {
        return toHttp(
          messagePage(
            400,
            "La solicitud venció",
            "Pasaron más de 10 minutos desde que se abrió la pantalla de aprobación, o el pedido no es válido.",
            "Volvé a tu agente de IA e iniciá la conexión otra vez.",
            "warn",
          ),
        );
      }
      const state = req.st ?? undefined;

      if (form.get("decision") === "deny") {
        return redirectTo(req.ru, { error: "access_denied", error_description: "El dueño rechazó la conexión", state });
      }

      const nowMs = Date.now();
      while (failures.length && nowMs - failures[0] > FAIL_WINDOW_MS) failures.shift();
      if (failures.length >= MAX_FAILS) {
        return toHttp(
          messagePage(
            429,
            "Demasiados intentos",
            "Después de 5 claves incorrectas, esta instancia frena las aprobaciones durante 10 minutos.",
            "Esperá y volvé a intentar desde tu agente de IA. Si no fuiste vos, alguien puede estar probando claves: revisá la guía de seguridad del proyecto.",
            "warn",
            { "retry-after": "600" },
          ),
        );
      }

      const given = createHmac("sha256", key("pass")).update(form.get("passphrase") ?? "").digest();
      const wanted = createHmac("sha256", key("pass")).update(cfg.ownerPassphrase).digest();
      if (!safeEqual(given, wanted)) {
        failures.push(nowMs);
        await new Promise((r) => setTimeout(r, 1000)); // frena fuerza bruta
        const client = open<Sealed & { n: string }>("client", req.cid);
        return consentPage(client?.n ?? "Cliente MCP", req.ru, form.get("req") as string, "La clave no es correcta. Revisala y probá de nuevo.", 401);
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
    return toHttp(renderConsent(clientName, describeRedirect(redirectUri), reqToken, error, status));
  }
}

export type OAuth = ReturnType<typeof createOAuth>;
