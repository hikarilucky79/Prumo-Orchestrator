import { expect, test } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runLoop } from "../packages/core/loop.js";
import type { LoopRecord, Round } from "../packages/core/schema.js";
import { transaction } from "../packages/core/store.js";
import { loopTokens } from "../packages/core/tokens.js";
import { instructions } from "../packages/core/judge.js";
import { repository } from "./docker.js";
import { claim, plan, project, run, status, write } from "./helpers.js";

const round = (n: number, extra: Partial<Round>): Round => ({
  n,
  lease: "l",
  verdict: "REPROVADO",
  reasons: [],
  diff: "",
  durationMs: 1,
  at: "2027-01-01T00:00:00.000Z",
  ...extra,
});
const record = (status: LoopRecord["status"], rounds: Round[]): LoopRecord => ({
  status,
  rounds,
  isolation: "none",
  lease: "l",
});
const both = (implementer: number, judge: number) => ({
  tokens: implementer + judge,
  roles: { implementer, judge },
});

test("soma por tarefa, rodada e papel", () => {
  const result = loopTokens({
    T1: record("APPLIED", [
      round(1, both(100, 10)),
      round(2, { verdict: "APROVADO", ...both(200, 20) }),
    ]),
    T2: record("STOPPED", [
      round(1, { tokens: 50, roles: { implementer: 50 } }),
    ]),
  })!;
  expect(result).toMatchObject({
    total: 380,
    partial: false,
    implementer: 350,
    judge: 30,
    unseparated: null,
    averagePerTask: 190,
    rejected: { rounds: 2, informed: 2, tokens: 160 },
    approval: { tasks: 1, averageAttempts: 2 },
    coverage: { rounds: 3, informed: 3, tasks: 2, informedTasks: 2 },
  });
  // The checks rejected it, so the judge was never called.
  expect(result.tasks[1]!.rounds[0]!.judge).toBe("não chamado");
});

test("dado ausente não vira zero", () => {
  const result = loopTokens({
    T1: record("APPLIED", [
      round(1, { roles: { implementer: null, judge: null } }),
      round(2, {
        verdict: "APROVADO",
        tokens: 30,
        roles: { implementer: null, judge: 30 },
      }),
    ]),
    T2: record("STOPPED", [round(1, { roles: { implementer: null } })]),
  })!;
  expect(result).toMatchObject({
    total: 30,
    partial: true,
    implementer: null,
    judge: 30,
    averagePerTask: 30,
    rejected: { rounds: 2, informed: 0, tokens: null },
    coverage: { rounds: 3, informed: 1, incomplete: 1, informedTasks: 1 },
  });
  expect(result.tasks[1]!.total).toBeNull();
  expect(result.tasks[0]!.rounds[0]).toMatchObject({
    implementer: "não informado",
    judge: "não informado",
    total: null,
  });
});

test("zero informado continua zero, e ERRO não é tentativa", () => {
  const result = loopTokens({
    T1: record("APPLIED", [
      round(1, { verdict: "ERRO", ...both(5, 0) }),
      round(2, { verdict: "APROVADO", ...both(0, 0) }),
    ]),
  })!;
  expect(result).toMatchObject({
    total: 5,
    judge: 0,
    rejected: { rounds: 0, tokens: null },
    approval: { averageAttempts: 1 },
  });
});

test("loop antigo, sem separação por papel", () => {
  const result = loopTokens({
    T1: record("APPLIED", [
      round(1, { tokens: 900 }),
      round(2, { verdict: "APROVADO" }),
    ]),
  })!;
  expect(result).toMatchObject({
    total: 900,
    partial: true,
    implementer: null,
    judge: null,
    unseparated: 900,
    coverage: { informed: 1, unseparated: 1 },
  });
  expect(result.tasks[0]!.rounds[0]).toMatchObject({
    implementer: "não informado",
    judge: "não informado",
    separated: false,
  });
});

test("sem rodadas não há métricas", () => {
  expect(loopTokens(undefined)).toBeNull();
  expect(loopTokens({ T1: record("RUNNING", []) })).toBeNull();
});

/** The first attempt is wrong and reports tokens; only the judge may not. */
function setup() {
  const script = (body: string) => ({ command: "node", args: ["-e", body] });
  const root = project({
    "src/a.js": "export const a = 0;\n",
    "prumo.loop.json": JSON.stringify({
      implementer: script(
        `const fs = require("fs");
         const { attempt } = JSON.parse(fs.readFileSync(0, "utf8"));
         fs.writeFileSync("src/a.js", "export const a = " + attempt + ";\\n");
         console.log('{"tokens": ' + attempt * 100 + '}');`,
      ),
      judge: script(
        `const { diff } = JSON.parse(require("fs").readFileSync(0, "utf8"));
         console.log(JSON.stringify(diff.includes("+export const a = 2")
           ? { verdict: "APROVADO" }
           : { verdict: "REPROVADO", reasons: ["a não é 2"], tokens: 7 }));`,
      ),
    }),
  });
  repository(root);
  run(root, "plan", { contract: plan([{ id: "T1", files: ["src/a.js"] }]) });
  claim(root);
  return root;
}
const expected = {
  total: 307,
  partial: true,
  implementer: 300,
  judge: 7,
  rejected: { rounds: 1, tokens: 107 },
  approval: { tasks: 1, averageAttempts: 2 },
};

test("rodadas de antes de uma queda, antigas ou não, são mantidas", async () => {
  const root = setup();
  const good = readFileSync(join(root, "prumo.loop.json"), "utf8");
  const config = JSON.parse(good) as { judge: { args: string[] } };
  config.judge.args = ["-e", "process.exit(1)"];
  write(root, { "prumo.loop.json": JSON.stringify(config) });
  expect((await runLoop(root, "T1", { noSandbox: true })).stopped).toBe("erro");
  // As an older version stored it: one number and no roles.
  transaction(root, false, (s) => {
    delete s.loops!.T1!.rounds[0]!.roles;
  });
  write(root, { "prumo.loop.json": good });
  await runLoop(root, "T1", { noSandbox: true });
  expect(status(root).telemetry.loopTokens).toMatchObject({
    total: 300,
    implementer: 200,
    judge: null,
    unseparated: 100,
    coverage: { rounds: 2, informed: 2, unseparated: 1 },
  });
});

test("o cliente MCP recebe as métricas no status", async () => {
  const root = setup();
  await runLoop(root, "T1", { noSandbox: true });
  const client = new Client({ name: "teste", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join("dist", "apps", "cli", "index.js"), "mcp", "--root", root],
    }),
  );
  try {
    const answer = await client.callTool({
      name: "prumo-build",
      arguments: { action: "status", input: { view: "full" } },
    });
    const [content] = answer.content as { text: string }[];
    expect(JSON.parse(content!.text)).toMatchObject({
      telemetry: { loopTokens: expected },
    });
  } finally {
    await client.close();
  }
});

/** Script bodies for one loop over `src/a.js`. */
function custom(implementer: string, judge: string, budget?: object) {
  const script = (body: string) => ({ command: "node", args: ["-e", body] });
  const root = project({
    "src/a.js": "export const a = 0;\n",
    "prumo.loop.json": JSON.stringify({
      implementer: script(implementer),
      judge: script(judge),
      ...(budget ? { budget } : {}),
    }),
  });
  repository(root);
  run(root, "plan", { contract: plan([{ id: "T1", files: ["src/a.js"] }]) });
  claim(root);
  return root;
}
const writes = `require("fs").writeFileSync("src/a.js", "export const a = 1;\\n");`;
const answers = (value: object) =>
  `console.log(${JSON.stringify(JSON.stringify(value))})`;
const loop = (root: string) => runLoop(root, "T1", { noSandbox: true });
const rounds = (root: string) => status(root).telemetry.loopTokens!.tasks[0]!;

// The last reason is accepted whole, but looks like a secret once cut.
const cut = (pad: number) => [
  "a".repeat(500),
  "b".repeat(500),
  "c".repeat(500),
  "x".repeat(pad) + " senha: minimo de tudo",
];

test.each([336, 340, 342])(
  "um corte que parece segredo não duplica a rodada (%i)",
  async (pad) => {
    const root = custom(
      writes + `console.log('{"tokens": 100}')`,
      answers({ verdict: "REPROVADO", reasons: cut(pad) }),
    );
    expect((await loop(root)).stopped).toBe("sem mudança");
    expect(rounds(root).rounds.map((r) => r.n)).toEqual([1, 2]);
    expect(status(root).telemetry.loopTokens!.total).toBe(200);
  },
);

test.each([
  ["resposta fora do formato", answers({ verdict: "REPROVADO", tokens: 999 })],
  [
    "saída com erro",
    answers({ verdict: "APROVADO", tokens: 999 }) + "; process.exit(1)",
  ],
])("conta o juiz recusado: %s", async (_, judge) => {
  const root = custom(writes, judge);
  expect((await loop(root)).stopped).toBe("erro");
  expect(rounds(root).rounds[0]).toMatchObject({ judge: 999, total: 999 });
});

test("a linha de tokens vale mesmo antes de muita saída", async () => {
  const root = custom(
    writes + `process.stdout.write('{"tokens": 100}\\n' + "x".repeat(20000))`,
    answers({ verdict: "APROVADO" }),
  );
  await loop(root);
  expect(rounds(root).rounds[0]).toMatchObject({
    implementer: 100,
    judge: "não informado",
  });
});

test("replan descarta a aprovação que não foi aplicada", async () => {
  const root = custom(writes, answers({ verdict: "APROVADO" }));
  await loop(root);
  write(root, { "src/a.js": "export const a = 0;\n" });
  transaction(root, false, (s) => {
    const record = s.loops!.T1!;
    record.status = "APPROVED";
    const job = s.jobs[0]!;
    job.state = "PENDING";
    delete job.lease;
  });
  run(root, "replan", { task: "T1", description: "Outra", reason: "mudou" });
  expect(transaction(root, false, (s) => s.loops!.T1!)).toMatchObject({
    status: "STOPPED",
  });
});

test("as instruções do juiz não sugerem um número", () => {
  expect(instructions).not.toMatch(/"tokens"\s*:/);
});

// Plain, the value is too short to be a secret; escaped in JSON it is not.
test.each(['remova o token=id" do codigo', "remova o token=id\\ do codigo"])(
  "um motivo que só parece segredo em JSON não trava o loop: %s",
  async (reason) => {
    const root = custom(
      writes + `console.log('{"tokens": 100}')`,
      answers({ verdict: "REPROVADO", reasons: [reason] }),
    );
    expect((await loop(root)).stopped).toBe("sem mudança");
    expect(status(root).telemetry.loopTokens!.total).toBe(200);
  },
);

// Each text is harmless alone; the state around them completes the pattern.
const long = ["a".repeat(500), "b".repeat(500), "c".repeat(500)];
test.each([
  [
    "dois motivos",
    ["falta o cabecalho -----BEGIN RSA", "e o bloco PRIVATE KEY"],
  ],
  ["endereço partido", ["veja ://host:", "@x"]],
  ["corte em bearer", [...long, "x".repeat(340) + " bearer z"]],
  ["motivo terminado em bearer", ["x".repeat(492) + " bearer z"]],
])("rodadas e tokens não se perdem: %s", async (_, reasons) => {
  const root = custom(
    writes + `console.log('{"tokens": 100}')`,
    answers({ verdict: "REPROVADO", reasons }),
  );
  expect((await loop(root)).stopped).toBe("sem mudança");
  expect(rounds(root).rounds.map((r) => r.total)).toEqual([100, 100]);
});

test("nome de arquivo que parece segredo reprova sem perder a rodada", async () => {
  const root = custom(
    `require("fs").writeFileSync("bearer auth.md", "x");
     console.log('{"tokens": 100}')`,
    answers({ verdict: "APROVADO", tokens: 5 }),
  );
  transaction(root, false, (s) => {
    s.jobs[0]!.files = [];
  });
  const result = await loop(root);
  expect(result.approved).toBe(false);
  expect(rounds(root).rounds[0]).toMatchObject({
    verdict: "REPROVADO",
    total: 105,
  });
  expect(existsSync(join(root, "bearer auth.md"))).toBe(false);
});
