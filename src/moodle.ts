/**
 * Cliente mínimo y de SOLO LECTURA para la API REST de Moodle.
 *
 * Decisiones de seguridad:
 *  - Allowlist de funciones: cualquier otra se rechaza antes de salir a la red.
 *  - El token viaja en el cuerpo del POST, nunca en la URL (no queda en logs de proxy).
 *  - HTTPS obligatorio (salvo localhost, para pruebas).
 *  - redirect: "error": un POST con token no se reenvía a otro host.
 *  - Todo mensaje de error se limpia del token antes de salir.
 */

export class MoodleError extends Error {
  constructor(
    message: string,
    public readonly code: string = "moodle",
  ) {
    super(message);
    this.name = "MoodleError";
  }
}

/** Únicas funciones que este conector puede invocar. Todas son de lectura. */
export const READ_ONLY_FUNCTIONS = [
  "core_webservice_get_site_info",
  "core_enrol_get_users_courses",
  "mod_assign_get_assignments",
  "mod_assign_get_submission_status",
  "mod_quiz_get_quizzes_by_courses",
  "mod_quiz_get_user_attempts",
  "core_calendar_get_action_events_by_timesort",
] as const;

export type ReadOnlyFunction = (typeof READ_ONLY_FUNCTIONS)[number];
const ALLOWED = new Set<string>(READ_ONLY_FUNCTIONS);

export interface MoodleClientOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface SiteInfo {
  sitename: string;
  fullname: string;
  userid: number;
  release?: string;
  functions: { name: string }[];
}

export interface Course {
  id: number;
  shortname: string;
  fullname: string;
  enddate: number;
}

export interface Assignment {
  id: number;
  cmid: number;
  courseId: number;
  courseName: string;
  name: string;
  duedate: number;
  nosubmissions: boolean;
  /** Entrega grupal (teamsubmission) */
  team: boolean;
}

export interface SubmissionStatus {
  /** new | draft | submitted | reopened | unknown (Moodle no devolvió lastattempt) */
  status: string;
  /** La respuesta trae entrega grupal */
  team: boolean;
  graded: boolean;
  gradingstatus: string;
  extensionduedate: number;
}

export interface Quiz {
  id: number;
  cmid: number;
  courseId: number;
  name: string;
  timeopen: number;
  timeclose: number;
  attempts: number;
}

export interface QuizAttempt {
  id: number;
  state: string;
  timestart: number;
  timefinish: number;
}

export interface ActionEvent {
  id: number;
  name: string;
  timesort: number;
  modulename: string;
  courseName: string;
  actionable: boolean;
}

type Primitive = string | number | boolean;
type Param = Primitive | Param[] | { [k: string]: Param } | undefined | null;

function flatten(prefix: string, value: Param, out: [string, string][]): void {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((v, i) => flatten(`${prefix}[${i}]`, v, out));
  } else if (typeof value === "object") {
    for (const [k, v] of Object.entries(value)) flatten(`${prefix}[${k}]`, v, out);
  } else {
    out.push([prefix, String(value)]);
  }
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const RESERVED_PARAM = /^(wstoken|wsfunction|moodlewsrestformat|moodlewssetting)/i;

export class MoodleClient {
  private readonly base: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private cachedSiteInfo?: SiteInfo;

  constructor(opts: MoodleClientOptions) {
    if (!opts.token) throw new MoodleError("Falta MOODLE_TOKEN", "config");
    let url: URL;
    try {
      url = new URL(opts.baseUrl);
    } catch {
      throw new MoodleError("MOODLE_URL no es una URL válida", "config");
    }
    const local = LOCAL_HOSTS.has(url.hostname);
    if (!(url.protocol === "https:" || (url.protocol === "http:" && local))) {
      throw new MoodleError("MOODLE_URL debe usar https://", "config");
    }
    this.base = url.origin + url.pathname.replace(/\/+$/, "");
    this.token = opts.token;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 20_000;
  }

  /** Quita el token (crudo y codificado) de cualquier texto. */
  scrub(text: string): string {
    return text
      .split(this.token)
      .join("[token]")
      .split(encodeURIComponent(this.token))
      .join("[token]");
  }

  async call<T = unknown>(fn: ReadOnlyFunction, params: Record<string, Param> = {}): Promise<T> {
    if (!ALLOWED.has(fn)) {
      throw new MoodleError(`Función no permitida: ${String(fn)}`, "blocked");
    }
    const flat: [string, string][] = [];
    for (const [k, v] of Object.entries(params)) flatten(k, v, flat);
    // PHP se queda con el ÚLTIMO valor de una clave repetida: un parámetro llamado "wsfunction"
    // reemplazaría la función ya validada. Se rechazan las claves reservadas y van al final.
    if (flat.some(([k]) => RESERVED_PARAM.test(k))) {
      throw new MoodleError("Parámetro reservado no permitido", "blocked");
    }
    const body = new URLSearchParams();
    for (const [k, v] of flat) body.append(k, v);
    body.set("wstoken", this.token);
    body.set("wsfunction", fn);
    body.set("moodlewsrestformat", "json");

    let res: Response;
    try {
      res = await this.fetchImpl(`${this.base}/webservice/rest/server.php`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new MoodleError(
        "No se pudo contactar al campus (red, redirección bloqueada o tiempo agotado)",
        "network",
      );
    }
    if (!res.ok) throw new MoodleError(`El campus respondió HTTP ${res.status}`, "http");

    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new MoodleError("Respuesta no válida del campus (no es JSON)", "badjson");
    }
    if (
      data &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      ("exception" in data || "errorcode" in data)
    ) {
      const d = data as { message?: unknown; errorcode?: unknown };
      throw new MoodleError(
        this.scrub(String(d.message ?? d.errorcode ?? "error de Moodle")),
        String(d.errorcode ?? "moodle"),
      );
    }
    return data as T;
  }

  async siteInfo(): Promise<SiteInfo> {
    if (!this.cachedSiteInfo) {
      const r = await this.call<Partial<SiteInfo>>("core_webservice_get_site_info");
      this.cachedSiteInfo = {
        sitename: String(r.sitename ?? ""),
        fullname: String(r.fullname ?? ""),
        userid: Number(r.userid),
        release: r.release ? String(r.release) : undefined,
        functions: Array.isArray(r.functions) ? r.functions : [],
      };
    }
    return this.cachedSiteInfo;
  }

  async courses(): Promise<Course[]> {
    const { userid } = await this.siteInfo();
    const r = await this.call<Partial<Course>[]>("core_enrol_get_users_courses", { userid });
    return (Array.isArray(r) ? r : []).map((c) => ({
      id: Number(c.id),
      shortname: String(c.shortname ?? ""),
      fullname: String(c.fullname ?? ""),
      enddate: Number(c.enddate ?? 0),
    }));
  }

  async assignments(courses: Course[]): Promise<Assignment[]> {
    if (courses.length === 0) return [];
    const r = await this.call<{
      courses?: {
        id: number;
        fullname?: string;
        assignments?: {
          id: number;
          cmid?: number;
          name?: string;
          duedate?: number;
          nosubmissions?: number;
          teamsubmission?: number;
        }[];
      }[];
    }>("mod_assign_get_assignments", { courseids: courses.map((c) => c.id) });
    const out: Assignment[] = [];
    for (const c of r.courses ?? []) {
      const known = courses.find((k) => k.id === c.id);
      for (const a of c.assignments ?? []) {
        out.push({
          id: Number(a.id),
          cmid: Number(a.cmid ?? 0),
          courseId: Number(c.id),
          courseName: known?.fullname ?? String(c.fullname ?? ""),
          name: String(a.name ?? ""),
          duedate: Number(a.duedate ?? 0),
          nosubmissions: Boolean(a.nosubmissions),
          team: Boolean(a.teamsubmission),
        });
      }
    }
    return out;
  }

  async submissionStatus(assignid: number): Promise<SubmissionStatus> {
    const { userid } = await this.siteInfo();
    const r = await this.call<{
      lastattempt?: {
        submission?: { status?: string } | null;
        teamsubmission?: { status?: string } | null;
        graded?: boolean;
        gradingstatus?: string;
        extensionduedate?: number | null;
      };
    }>("mod_assign_get_submission_status", { assignid, userid });
    const la = r.lastattempt;
    if (!la) {
      return { status: "unknown", team: false, graded: false, gradingstatus: "", extensionduedate: 0 };
    }
    return {
      status: combinedStatus(la.submission?.status, la.teamsubmission?.status),
      team: Boolean(la.teamsubmission),
      graded: Boolean(la.graded),
      gradingstatus: String(la.gradingstatus ?? ""),
      extensionduedate: Number(la.extensionduedate ?? 0),
    };
  }

  async quizzes(courses: Course[]): Promise<Quiz[]> {
    if (courses.length === 0) return [];
    const r = await this.call<{
      quizzes?: {
        id: number;
        coursemodule?: number;
        course: number;
        name?: string;
        timeopen?: number;
        timeclose?: number;
        attempts?: number;
      }[];
    }>("mod_quiz_get_quizzes_by_courses", { courseids: courses.map((c) => c.id) });
    return (r.quizzes ?? []).map((q) => ({
      id: Number(q.id),
      cmid: Number(q.coursemodule ?? 0),
      courseId: Number(q.course),
      name: String(q.name ?? ""),
      timeopen: Number(q.timeopen ?? 0),
      timeclose: Number(q.timeclose ?? 0),
      attempts: Number(q.attempts ?? 0),
    }));
  }

  async quizAttempts(quizid: number): Promise<QuizAttempt[]> {
    const { userid } = await this.siteInfo();
    const r = await this.call<{
      attempts?: { id: number; state?: string; timestart?: number; timefinish?: number }[];
    }>("mod_quiz_get_user_attempts", { quizid, userid, status: "all" });
    return (r.attempts ?? []).map((a) => ({
      id: Number(a.id),
      state: String(a.state ?? ""),
      timestart: Number(a.timestart ?? 0),
      timefinish: Number(a.timefinish ?? 0),
    }));
  }

  async actionEvents(from: number, to: number, limit: number): Promise<ActionEvent[]> {
    const r = await this.call<{
      events?: {
        id: number;
        name?: string;
        timesort?: number;
        modulename?: string;
        course?: { fullname?: string };
        action?: { actionable?: boolean };
      }[];
    }>("core_calendar_get_action_events_by_timesort", {
      timesortfrom: from,
      timesortto: to,
      limitnum: limit,
    });
    return (r.events ?? []).map((e) => ({
      id: Number(e.id),
      name: String(e.name ?? ""),
      timesort: Number(e.timesort ?? 0),
      modulename: String(e.modulename ?? ""),
      courseName: String(e.course?.fullname ?? ""),
      actionable: Boolean(e.action?.actionable),
    }));
  }
}

const STATUS_RANK: Record<string, number> = { submitted: 3, draft: 2, reopened: 1, new: 0 };

/**
 * En tareas grupales Moodle devuelve la entrega individual y la del grupo, y pueden no coincidir
 * (p. ej. individual "draft" y grupal "submitted" porque entregó otro integrante).
 * Se informa la más avanzada: submitted > draft > reopened > new.
 */
export function combinedStatus(individual?: string, team?: string): string {
  const found = [individual, team].filter((s): s is string => typeof s === "string" && s !== "");
  if (found.length === 0) return "new";
  return found.reduce((a, b) => ((STATUS_RANK[b] ?? -1) > (STATUS_RANK[a] ?? -1) ? b : a));
}

/** Ejecuta fn sobre items con un máximo de `limit` llamadas simultáneas, conservando el orden. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
