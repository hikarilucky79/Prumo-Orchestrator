import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import {
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  statSync,
  watch,
  type FSWatcher,
} from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { dispatch, inspect } from "../../packages/core/engine.js";
import {
  adaptWorkflow,
  loadAgents,
  loadBuiltinSkills,
  loadWorkflows,
} from "../../packages/core/catalogs.js";
import { loadSkill } from "../../packages/core/planner.js";
import { commands } from "../../packages/core/schema.js";
import { describeError, id } from "../../packages/core/safety.js";
import { base as installation, version } from "../../packages/core/version.js";
import {
  compatibilityMatrix,
  detectEnvironment,
} from "../../adapters/capabilities.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/**
 * Binding to 127.0.0.1 does not stop a web page: with DNS rebinding a foreign
 * domain can point here. Only loopback names in Host are accepted, and other
 * origins are refused.
 */
function isLocalRequest(req: IncomingMessage) {
  const loopback = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;
  if (!loopback.test(req.headers.host ?? "")) return false;
  const { origin } = req.headers;
  if (origin && !loopback.test(origin.replace(/^https?:\/\//i, "")))
    return false;
  return req.headers["sec-fetch-site"] !== "cross-site";
}

function sendJson(res: ServerResponse, code: number, payload: unknown) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...securityHeaders,
  });
  res.end(body);
}

const maxClients = 16;

function resolveDistDir() {
  const candidates = [
    resolve(import.meta.dirname, "dist"),
    resolve(import.meta.dirname, "../../../apps/dashboard/dist"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0]!;
}

function isInitialized(root: string) {
  return existsSync(join(root, ".prumo", "state.sqlite"));
}

function stateFileSignature(root: string) {
  const dir = join(root, ".prumo");
  const parts: string[] = [];
  for (const file of ["state.sqlite", "state.sqlite-wal"]) {
    const p = join(dir, file);
    if (existsSync(p)) {
      try {
        const st = statSync(p);
        parts.push(`${file}:${st.size}:${st.mtimeMs}`);
      } catch {
        parts.push(`${file}:err`);
      }
    } else {
      parts.push(`${file}:absent`);
    }
  }
  return parts.join("|");
}

type Demo = {
  status: object;
  analysis: object;
  doctor: object;
  handoff: object;
  profile: object;
  context: { text: string };
};
let sample: Demo | undefined;
/** Sample data produced by the real core with scripts/make-demo.mjs. */
const demoData = () =>
  (sample ??= JSON.parse(
    readFileSync(join(installation, "examples/demo-snapshot.json"), "utf8"),
  ) as Demo);
function demoContext(budget: number, offset: number) {
  const { text } = demoData().context;
  const page = text.slice(offset, offset + budget * 3);
  const end = offset + page.length;
  return {
    text: page,
    estimatedTokens: Math.ceil(page.length / 3),
    actualTokens: null,
    omittedFiles: 0,
    next: end < text.length ? end : null,
  };
}

// Reading tool versions starts processes, so it is done once per server.
let environment: ReturnType<typeof detectEnvironment> | undefined;

function buildSnapshot(
  root: string,
  mode: "production" | "demo",
  serverStartedAt: string,
) {
  // The demo must not read the project.
  const initialized = mode === "demo" || isInitialized(root);
  const base = {
    mode,
    version,
    initialized,
    root: mode === "demo" ? "Projeto de exemplo" : root,
    serverStartedAt,
    capturedAt: new Date().toISOString(),
    agents: loadAgents(),
    skills: loadBuiltinSkills(),
    workflows: loadWorkflows(),
    capabilities: compatibilityMatrix(),
    environment: (environment ??= detectEnvironment()),
  };
  if (mode === "demo") {
    const { status, analysis, doctor, handoff, profile } = demoData();
    return { ...base, status, analysis, doctor, handoff, profile };
  }
  const empty = { status: null, analysis: null, doctor: null, handoff: null };
  if (!initialized) return { ...base, ...empty };
  try {
    const { status, analyze, doctor, handoff, skills, profile } = inspect(
      root,
      ["status", "analyze", "doctor", "handoff", "skills", "profile"],
    );
    return {
      ...base,
      skills,
      status: status as Record<string, unknown>,
      analysis: analyze as Record<string, unknown>,
      doctor: doctor as Record<string, unknown>,
      handoff: handoff as Record<string, unknown>,
      profile: profile as Record<string, unknown>,
    };
  } catch (err) {
    return { ...base, ...empty, error: describeError(err) };
  }
}

function snapshotVersionKey(snap: ReturnType<typeof buildSnapshot>) {
  const status = snap.status as { revision?: number; stage?: string } | null;
  return JSON.stringify({
    initialized: snap.initialized,
    revision: status?.revision ?? null,
    stage: status?.stage ?? null,
    error: "error" in snap ? snap.error : null,
  });
}

function serveStatic(
  req: IncomingMessage,
  res: ServerResponse,
  distDir: string,
  pathname: string,
) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: "Caminho inválido" });
    return;
  }
  const rel = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const rootResolved = resolve(distDir);
  const candidate = resolve(rootResolved, rel);
  const inside =
    candidate === rootResolved || candidate.startsWith(rootResolved + sep);
  if (!inside) {
    sendJson(res, 403, { error: "Acesso negado" });
    return;
  }

  let target = candidate;
  const hasFile =
    existsSync(target) &&
    !lstatSync(target).isSymbolicLink() &&
    lstatSync(target).isFile();

  if (!hasFile) {
    const ext = extname(rel);
    const wantsHtml = (req.headers.accept ?? "").includes("text/html");
    if (!ext || wantsHtml) {
      const indexFile = join(rootResolved, "index.html");
      if (!existsSync(indexFile)) {
        res.writeHead(503, {
          "Content-Type": "text/html; charset=utf-8",
          ...securityHeaders,
        });
        res.end(
          '<!doctype html><meta charset="utf-8"><title>Prumo Dashboard</title><p>Dashboard não compilado. Execute <code>pnpm build:dashboard</code>.</p>',
        );
        return;
      }
      target = indexFile;
    } else {
      sendJson(res, 404, { error: "Arquivo não encontrado" });
      return;
    }
  }

  const content = readFileSync(target);
  const mime =
    MIME[extname(target).toLowerCase()] ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": mime,
    "Cache-Control":
      extname(target).toLowerCase() === ".html"
        ? "no-store"
        : "public, max-age=3600",
    ...securityHeaders,
  });
  res.end(content);
}

export async function startDashboardServer(opts: {
  root: string;
  port?: number;
  demo?: boolean;
}): Promise<{ url: string; port: number; close: () => Promise<void> }> {
  const root = realpathSync.native(opts.root);
  const port = opts.port ?? 4317;
  const mode: "production" | "demo" = opts.demo ? "demo" : "production";
  const serverStartedAt = new Date().toISOString();
  const distDir = resolveDistDir();
  const sseClients = new Set<ServerResponse>();

  let lastSig = stateFileSignature(root);
  let lastVersionKey = "";
  let debounceTimer: NodeJS.Timeout | null = null;
  let watcher: FSWatcher | null = null;
  let rootWatcher: FSWatcher | null = null;

  function getSnapshot() {
    const snapshot = buildSnapshot(root, mode, serverStartedAt);
    lastVersionKey = snapshotVersionKey(snapshot);
    lastSig = stateFileSignature(root);
    return snapshot;
  }

  function broadcast() {
    if (!sseClients.size) return;
    const prevKey = lastVersionKey;
    const snap = getSnapshot();
    const key = snapshotVersionKey(snap);
    if (key === prevKey) return;
    const frame = `event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`;
    for (const client of sseClients) {
      if (!client.writableEnded) client.write(frame);
    }
  }

  function scheduleBroadcast() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      const nextSig = stateFileSignature(root);
      if (nextSig !== lastSig) {
        lastSig = nextSig;
        broadcast();
      }
    }, 80);
  }

  function ensurePrumoWatcher() {
    if (watcher) return;
    const prumoDir = join(root, ".prumo");
    if (!existsSync(prumoDir)) return;
    try {
      watcher = watch(prumoDir, { persistent: false }, () => {
        scheduleBroadcast();
      });
      watcher.on("error", () => {
        watcher?.close();
        watcher = null;
      });
    } catch {
      watcher = null;
    }
  }

  ensurePrumoWatcher();
  if (!watcher) {
    try {
      rootWatcher = watch(root, { persistent: false }, () => {
        if (!watcher && existsSync(join(root, ".prumo"))) {
          ensurePrumoWatcher();
          scheduleBroadcast();
        }
      });
      rootWatcher.on("error", () => {
        rootWatcher?.close();
        rootWatcher = null;
      });
    } catch {
      rootWatcher = null;
    }
  }

  const pollTimer = setInterval(() => {
    ensurePrumoWatcher();
    const nextSig = stateFileSignature(root);
    if (nextSig !== lastSig) {
      scheduleBroadcast();
    }
  }, 800);
  pollTimer.unref();

  const pingTimer = setInterval(() => {
    for (const client of sseClients) {
      if (!client.writableEnded) client.write(": ping\n\n");
    }
  }, 15_000);
  pingTimer.unref();

  const server = createServer((req, res) => {
    try {
      if (!isLocalRequest(req)) {
        sendJson(res, 403, { error: "Somente acesso local é permitido" });
        return;
      }
      const reqUrl = new URL(
        req.url ?? "/",
        `http://127.0.0.1:${port || 4317}`,
      );
      const pathname = reqUrl.pathname;
      const demo = mode === "demo" || reqUrl.searchParams.get("demo") === "1";

      if (req.method !== "GET" && req.method !== "HEAD") {
        sendJson(res, 405, { error: "Método não permitido" });
        return;
      }

      if (pathname === "/api/health") {
        sendJson(res, 200, { ok: true, version, mode, root });
        return;
      }

      if (pathname === "/api/snapshot") {
        sendJson(
          res,
          200,
          demo ? buildSnapshot(root, "demo", serverStartedAt) : getSnapshot(),
        );
        return;
      }

      if (pathname === "/api/events") {
        if (sseClients.size >= maxClients) {
          sendJson(res, 503, { error: "Muitas janelas do dashboard abertas" });
          return;
        }
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
          ...securityHeaders,
        });
        const snap = getSnapshot();
        res.write(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);
        sseClients.add(res);
        req.on("close", () => {
          sseClients.delete(res);
        });
        return;
      }

      const skillMatch = /^\/api\/skills\/([^/]+)$/.exec(pathname);
      if (skillMatch) {
        const name = id.parse(decodeURIComponent(skillMatch[1]!));
        if (!demo && isInitialized(root)) {
          const result = dispatch(root, "skills", { name }) as { body: string };
          sendJson(res, 200, { name, body: result.body });
        } else {
          sendJson(res, 200, { name, body: loadSkill(name, []) });
        }
        return;
      }

      if (pathname === "/api/context") {
        if (!demo && !isInitialized(root)) {
          sendJson(res, 409, {
            error: "Projeto não inicializado. Execute prumo init.",
          });
          return;
        }
        const taskParam = reqUrl.searchParams.get("task") || undefined;
        const budgetRaw = reqUrl.searchParams.get("budget");
        const offsetRaw = reqUrl.searchParams.get("offset");
        const args: Record<string, unknown> = {};
        if (taskParam) args.task = taskParam;
        if (budgetRaw !== null && budgetRaw !== "")
          args.budget = Number(budgetRaw);
        if (offsetRaw !== null && offsetRaw !== "")
          args.offset = Number(offsetRaw);
        if (demo) {
          const { budget, offset } = commands.context.parse(args);
          sendJson(res, 200, demoContext(budget ?? 1500, offset));
          return;
        }
        sendJson(res, 200, dispatch(root, "context", args));
        return;
      }

      const workflowMatch = /^\/api\/workflows\/([^/]+)$/.exec(pathname);
      if (workflowMatch) {
        const rawId = decodeURIComponent(workflowMatch[1]!);
        if (
          !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(rawId) ||
          Object.hasOwn(Object.prototype, rawId)
        ) {
          sendJson(res, 400, { error: "Identificador de workflow inválido" });
          return;
        }
        const wfId = rawId;
        const adaptParam = reqUrl.searchParams.get("adapt");
        const adapt = adaptParam === "1" || adaptParam === "true";
        const goal = reqUrl.searchParams.get("goal") || undefined;
        if (demo) {
          sendJson(
            res,
            200,
            adaptWorkflow(wfId, { index: {}, checks: ["test"], goal }),
          );
        } else if (isInitialized(root)) {
          const result = dispatch(root, "workflows", {
            id: wfId,
            adapt,
            ...(goal ? { goal } : {}),
          });
          sendJson(res, 200, result);
        } else if (!adapt) {
          const wf = loadWorkflows().find((w) => w.id === wfId);
          if (!wf) {
            sendJson(res, 404, { error: "Workflow desconhecido: " + wfId });
            return;
          }
          sendJson(res, 200, wf);
        } else {
          sendJson(res, 409, {
            error: "Projeto não inicializado. Execute prumo init.",
          });
        }
        return;
      }

      if (pathname.startsWith("/api/")) {
        sendJson(res, 404, { error: "Endpoint não encontrado" });
        return;
      }

      serveStatic(req, res, distDir, pathname);
    } catch (err) {
      sendJson(res, 400, { error: describeError(err) });
    }
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const url = `http://127.0.0.1:${actualPort}`;

  const close = async () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    clearInterval(pollTimer);
    clearInterval(pingTimer);
    watcher?.close();
    rootWatcher?.close();
    for (const client of sseClients) {
      client.end();
    }
    sseClients.clear();
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose());
      // Otherwise a connection that never sent a request holds it open.
      server.closeAllConnections();
    });
  };

  return { url, port: actualPort, close };
}
