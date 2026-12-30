// Runs one repository size in a clean process. Called by run.mjs.
import { spawn } from "node:child_process";
import { appendFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [dist, root] = process.argv.slice(2);
const load = (p) => import(pathToFileURL(join(dist, p)).href);
const { dispatch } = await load("packages/core/engine.js");
const round = (n) => Math.round(n * 10) / 10;
const median = (list) => round(list.sort((a, b) => a - b)[list.length >> 1]);
const once = (fn) => {
  const t = performance.now();
  const value = fn();
  return [performance.now() - t, value];
};
// Slow operations stop after three samples, once they have used two seconds.
const many = (n, fn) => {
  const times = [];
  const started = performance.now();
  for (let i = 0; i < n; i++) {
    if (i >= 3 && performance.now() - started > 2000) break;
    times.push(once(() => fn(i))[0]);
  }
  return median(times);
};
const chars = (v) => JSON.stringify(v).length;
const out = {};

globalThis.gc?.();
const rssBefore = process.memoryUsage().rss;
dispatch(root, "init");
const [cold, first] = once(() => dispatch(root, "analyze"));
out.indexColdMs = round(cold);
out.indexed = first.files;
out.indexUnchangedMs = many(7, () => dispatch(root, "analyze"));
const touched = join(root, "src/area2/services");
const { readdirSync } = await import("node:fs");
const file = join(touched, readdirSync(touched)[0]);
out.indexOneChangedMs = many(7, (i) => {
  appendFileSync(file, `export const bench${i} = ${i};\n`);
  return dispatch(root, "analyze");
});
out.searchMs = many(7, (i) =>
  dispatch(root, "analyze", { query: "validate Invoice " + i }),
);
out.persistMs = many(9, (i) =>
  dispatch(root, "remember", { category: "decision", note: "Nota " + i }),
);

// A plan of 8 independent tasks.
const { draft, builtins } = await load("packages/core/planner.js");
const c = draft("Corrigir validação de pagamento", {}, builtins);
const task = c.tasks[0];
const req = c.requirements[0];
c.tasks = [];
c.requirements = [];
for (let i = 1; i <= 8; i++) {
  c.requirements.push({ ...req, id: "R" + i });
  c.tasks.push({
    ...task,
    id: "T" + i,
    criteria: ["R" + i],
    files: [`src/new${i}.ts`],
  });
}
c.maxAgents = 8;
const [planMs, plan] = once(() => dispatch(root, "plan", { contract: c }));
const planModel = chars(
  dispatch(root, "plan", { contract: c }, { forModel: true }),
);
out.planMs = round(planMs);
out.statusMs = many(9, () => dispatch(root, "status"));
out.contextMs = many(9, () => dispatch(root, "context", { task: "T1" }));
const payload = {
  analyze: chars(dispatch(root, "analyze")),
  plan: chars(plan),
  status: chars(dispatch(root, "status")),
  skillsList: chars(dispatch(root, "skills")),
  agents: chars(dispatch(root, "agents")),
  workflows: chars(dispatch(root, "workflows")),
};

// What a model receives through MCP. Version 0.1.0 ignores the last argument
// and sends the same text as `payloadChars`.
const model = (op, args = {}) =>
  chars(dispatch(root, op, args, { forModel: true }));
out.mcpChars = {
  plan: planModel,
  analyze: model("analyze"),
  analyzeQuery: model("analyze", { query: "validate Invoice" }),
  status: model("status"),
  skillsList: model("skills"),
  agents: model("agents"),
  workflows: model("workflows"),
};

// The default profile caps open reservations at 4; this test needs 8.
try {
  dispatch(root, "profile", { name: "MAXIMUM" });
} catch {
  // 0.1.0 has no profiles.
}
// Concurrency: 8 processes contend for the same database.
const cli = join(dist, "apps/cli/index.js");
const t = performance.now();
const codes = await Promise.all(
  Array.from(
    { length: 8 },
    (_, i) =>
      new Promise((ok) => {
        spawn(
          process.execPath,
          [
            cli,
            "build",
            JSON.stringify({
              actor: "bench",
              task: "T" + (i + 1),
              parallel: true,
            }),
            "--root",
            root,
          ],
          { stdio: "ignore" },
        ).on("close", ok);
      }),
  ),
);
out.concurrentClaims8Ms = round(performance.now() - t);
out.concurrentClaimsOk = codes.filter((code) => code === 0).length;
dispatch(root, "pause");
dispatch(root, "resume");
try {
  dispatch(root, "profile", { name: "BALANCED" });
} catch {
  // 0.1.0 has no profiles.
}
out.mcpChars.build = model("build", { actor: "bench" });
dispatch(root, "pause");
dispatch(root, "resume");
payload.build = chars(dispatch(root, "build", { actor: "bench" }));
payload.reportAck = chars(
  dispatch(root, "remember", { category: "decision", note: "fim" }),
);
out.payloadChars = payload;

const { startDashboardServer } = await load("apps/dashboard/server.js");
const server = await startDashboardServer({ root, port: 0 });
const snaps = [];
for (let i = 0; i < 4; i++) {
  const s = performance.now();
  const body = await (await fetch(server.url + "/api/snapshot")).text();
  snaps.push(performance.now() - s);
  out.dashboardSnapshotChars = body.length;
}
out.dashboardSnapshotMs = median(snaps.slice(1));
// Latency from a persisted change to the frame that reaches the browser.
const abort = new AbortController();
const res = await fetch(server.url + "/api/events", { signal: abort.signal });
const reader = res.body.getReader();
const decoder = new TextDecoder();
let buf = "";
const nextFrame = async () => {
  for (;;) {
    const i = buf.indexOf("\n\n");
    if (i >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (frame.startsWith("event: snapshot")) return frame;
      continue;
    }
    const { value, done } = await reader.read();
    if (done) throw Error("SSE encerrado");
    buf += decoder.decode(value, { stream: true });
  }
};
await nextFrame();
const push = [];
for (let i = 0; i < 3; i++) {
  await new Promise((r) => setTimeout(r, 400));
  const s = performance.now();
  dispatch(root, "remember", { category: "decision", note: "Push " + i });
  await nextFrame();
  push.push(performance.now() - s);
}
out.dashboardPushMs = median(push);
abort.abort();
await server.close();
globalThis.gc?.();
out.rssGrowthMb = round((process.memoryUsage().rss - rssBefore) / 2 ** 20);
out.stateDbKb = round(statSync(join(root, ".prumo/state.sqlite")).size / 1024);
console.log(JSON.stringify(out));
process.exit(0);
