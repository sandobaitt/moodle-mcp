/**
 * Servidor HTTP local para probar el modo remoto (npm run dev:remote) y para los tests.
 * Adapta Node http a Request/Response. En Vercel no se usa: allí se exporta `fetch` directamente.
 */
import { createServer, type Server } from "node:http";

export function startNodeServer(
  handler: (request: Request) => Promise<Response>,
  origin: string,
  port: number,
): Promise<Server> {
  const server = createServer(async (req, res) => {
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
      else if (v !== undefined) headers.set(k, v);
    }
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const chunks: Buffer[] = [];
    if (hasBody) for await (const c of req) chunks.push(c as Buffer);
    const request = new Request(new URL(req.url ?? "/", origin), {
      method: req.method,
      headers,
      body: hasBody ? new Uint8Array(Buffer.concat(chunks)) : undefined,
    });
    const response = await handler(request);
    const out: Record<string, string> = {};
    response.headers.forEach((v, k) => (out[k] = v));
    res.writeHead(response.status, out);
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

// Ejecución directa: node dist/dev-server.js
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { handlerFromEnv } = await import("./remote.js");
  if (!process.env.PUBLIC_URL) process.env.PUBLIC_URL = "http://localhost:8787";
  const port = Number(new URL(process.env.PUBLIC_URL).port || 8787);
  await startNodeServer(handlerFromEnv(process.env), process.env.PUBLIC_URL, port);
  console.error(`Servidor remoto local en ${process.env.PUBLIC_URL}`);
}
