import { describe, expect, test } from "vitest";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { dispatch } from "../packages/core/engine.js";
import { runChecks } from "../packages/core/quality.js";
import type { Job } from "../packages/core/schema.js";
import {
  approve,
  claim,
  deliver,
  plan,
  project,
  run,
  status,
  write,
} from "./helpers.js";

const cli = resolve("dist/apps/cli/index.js");

describe("tarefas que compartilham arquivos", () => {
  test.each([[["a.ts"]], [[]]])(
    "a tarefa seguinte pode alterar o que a anterior entregou (files=%j)",
    (files) => {
      const root = project();
      const contract = plan([
        { id: "T1", files },
        { id: "T2", files, dependsOn: ["T1"] },
      ]);
      run(root, "plan", { contract });
      const [first] = claim(root);
      write(root, { "a.ts": "export const a = 1;" });
      deliver(root, first!, "a.ts");
      const [second] = claim(root);
      write(root, { "a.ts": "export const a = 2;" });
      status(root);
      deliver(root, second!, "a.ts");
      const s = status(root);
      expect(s.tasks.map((t) => t.state)).toEqual(["DONE", "DONE"]);
      expect(s.jobs[0]!.proofs[0]!.updatedBy).toBe("T2");
      approve(root);
      run(root, "finish");
      expect(status(root).stage).toBe("COMPLETED");
    },
  );

  test("mudança sem dono reabre a tarefa e bloqueia a conclusão", () => {
    const root = project();
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    const [job] = claim(root);
    write(root, { "a.ts": "export const a = 1;" });
    deliver(root, job!, "a.ts");
    approve(root);
    write(root, { "a.ts": "export const a = 9;" });
    expect(() => run(root, "finish")).toThrow(/pendentes: T1/);
    expect(status(root)).toMatchObject({
      stage: "BLOCKED",
      tasks: [{ state: "PENDING" }],
    });
  });

  test("arquivo fora do escopo é apontado e muda a aprovação", () => {
    const root = project();
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    const [job] = claim(root);
    write(root, { "a.ts": "export const a = 1;", "index.html": "<p>1</p>" });
    const answer = deliver(root, job!, "a.ts") as { warnings: string[] };
    expect(answer.warnings[0]).toContain("index.html");
    approve(root);
    write(root, { "index.html": "<p>2</p>" });
    expect(() => run(root, "finish")).toThrow(/obsoleta/);
    approve(root);
    run(root, "finish");
  });

  test("tarefas simultâneas nunca recebem o mesmo arquivo", () => {
    const root = project();
    const contract = plan(
      [
        { id: "A", files: ["src/x.ts"] },
        { id: "B", files: ["SRC/X.ts"] },
        { id: "C", files: ["src/y.ts"] },
      ],
      { maxAgents: 3 },
    );
    for (const t of contract.tasks) t.skills = ["backend-development"];
    run(root, "plan", {
      contract,
      host: { subagents: true, authorized: true },
    });
    const jobs = claim(root, { parallel: true });
    expect(jobs.map((j) => j.id)).toEqual(["A", "C"]);
    expect(() => claim(root, { parallel: true })).toThrow(
      /B\. Aguardam dependências ou arquivos em uso por A, C/,
    );
  });
});

describe("recuperação", () => {
  test("evidência alterada na última tentativa ainda pode ser refeita", () => {
    const root = project();
    const contract = plan([{ id: "T1", files: ["a.ts"] }], { maxAttempts: 1 });
    run(root, "plan", { contract });
    const [job] = claim(root);
    write(root, { "a.ts": "export const a = 1;" });
    deliver(root, job!, "a.ts");
    write(root, { "a.ts": "export const a = 2;" });
    expect(status(root).stage).toBe("BLOCKED");
    deliver(root, claim(root)[0]!, "a.ts");
    expect(status(root).stage).toBe("VALIDATING");
  });

  test("plano esgotado só continua com autorização explícita e limitada", () => {
    const root = project();
    const contract = plan([{ id: "T1", files: ["a.ts"] }], { maxAttempts: 1 });
    run(root, "plan", { contract });
    const [job] = claim(root);
    run(root, "report", { task: "T1", lease: job!.lease, error: "falhou" });
    expect(status(root).stage).toBe("FAILED");
    expect(() => run(root, "resume")).toThrow(/extraAttempts/);
    expect(() => run(root, "resume", { extraAttempts: 9 })).toThrow();
    run(root, "resume", { extraAttempts: 1 });
    const [again] = claim(root);
    run(root, "report", { task: "T1", lease: again!.lease, error: "de novo" });
    expect(status(root).stage).toBe("FAILED");
  });

  test("cancelamento é definitivo e revoga reservas", () => {
    const root = project();
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    const [job] = claim(root);
    run(root, "cancel");
    write(root, { "a.ts": "export const a = 1;" });
    expect(() => deliver(root, job!, "a.ts")).toThrow();
    expect(() => run(root, "resume", { extraAttempts: 1 })).toThrow(
      /cancelado/,
    );
    run(root, "plan", { contract: plan([{ id: "T2" }]) });
    expect(status(root).stage).toBe("READY");
  });

  test("outro responsável assume depois de pausar e retomar", () => {
    const root = project();
    run(root, "plan", { contract: plan([{ id: "T1" }]) });
    const [job] = claim(root, { actor: "codex" });
    expect(() => claim(root, { actor: "claude" })).toThrow(/responsável/);
    run(root, "pause");
    run(root, "resume");
    const [next] = claim(root, { actor: "claude" });
    expect(next!.attempts).toBe(1);
    expect(next!.lease).not.toBe(job!.lease);
    write(root, { "a.ts": "export const a = 1;" });
    expect(() => deliver(root, job!, "a.ts")).toThrow(/Reserva inválida/);
  });

  test("processo encerrado à força não perde nem corrompe o checkpoint", async () => {
    const root = project();
    run(root, "plan", {
      contract: plan([{ id: "T1", files: ["a.ts"] }], { maxAttempts: 10 }),
    });
    for (const delay of [20, 120, 220, 320]) {
      const child = spawn(
        process.execPath,
        [cli, "remember", "decision", "nota " + delay, "--root", root],
        { stdio: "ignore" },
      );
      await new Promise((ok) => setTimeout(ok, delay));
      child.kill("SIGKILL");
      await new Promise((ok) =>
        child.exitCode === null && child.signalCode === null
          ? child.once("exit", ok)
          : ok(0),
      );
      expect(status(root)).toMatchObject({
        stage: "READY",
        goal: "Entregar as partes combinadas",
      });
    }
  });
});

describe("criação de agentes", () => {
  const independent = plan(
    [
      { id: "A", files: ["src/api/a.ts"], skills: ["backend-development"] },
      { id: "B", files: ["src/ui/b.tsx"], skills: ["frontend-design"] },
      { id: "C", files: ["docs/c.md"], skills: ["documentation"] },
    ],
    { maxAgents: 3 },
  );
  const host = { subagents: true, authorized: true };
  const mode = (contract: object, h?: object, profile?: string) => {
    const root = project();
    if (profile) run(root, "profile", { name: profile });
    run(root, "plan", { contract, ...(h ? { host: h } : {}) });
    const { executionMode, realDelegation } = status(root);
    return { executionMode, realDelegation };
  };

  test("pedido pequeno fica com o principal mesmo com subagentes disponíveis", () => {
    const small = plan([{ id: "T1", files: ["src/ui/Botao.tsx"] }], {
      maxAgents: 4,
    });
    expect(mode(small, host)).toEqual({
      executionMode: "main-only",
      realDelegation: false,
    });
  });
  test("delegação exige suporte, autorização e trabalho independente", () => {
    expect(mode(independent, host)).toEqual({
      executionMode: "native-subagents",
      realDelegation: true,
    });
    for (const h of [
      undefined,
      { subagents: true, authorized: false },
      { subagents: false, authorized: true },
    ])
      expect(mode(independent, h).realDelegation).toBe(false);
    const chain = structuredClone(independent);
    chain.tasks[1]!.dependsOn = ["A"];
    chain.tasks[2]!.dependsOn = ["B"];
    expect(mode(chain, host).realDelegation).toBe(false);
    expect(mode(independent, host, "ECONOMY").realDelegation).toBe(false);
  });
  test("perfil limita as reservas simultâneas", () => {
    const root = project();
    run(root, "profile", { name: "ECONOMY" });
    run(root, "plan", { contract: independent, host });
    expect(claim(root, { parallel: true })).toHaveLength(1);
  });
  test("ciclos de dependência são recusados", () => {
    const loop = plan([
      { id: "A", dependsOn: ["B"] },
      { id: "B", dependsOn: ["A"] },
    ]);
    expect(() => run(project(), "plan", { contract: loop })).toThrow();
  });
});

describe("portões de qualidade", () => {
  const check = (args: string) =>
    JSON.stringify([{ id: "teste", kind: "test", args: ["-e", args] }]);

  test.each(["ECONOMY", "BALANCED", "MAXIMUM"])(
    "falha de validação impede conclusão no perfil %s",
    async (name) => {
      const root = project({ "prumo.checks.json": check("process.exit(1)") });
      run(root, "profile", { name });
      run(root, "plan", {
        contract: plan([{ id: "T1", files: ["a.ts"] }], { checks: ["teste"] }),
      });
      const [job] = claim(root);
      write(root, { "a.ts": "export const a = 1;" });
      deliver(root, job!, "a.ts");
      expect(() => approve(root)).toThrow(/obrigatória/);
      await runChecks(root);
      expect(() => approve(root)).toThrow(/obrigatória/);
      expect(() => run(root, "finish")).toThrow(/obrigatória/);
      write(root, { "prumo.checks.json": check("process.exit(0)") });
      await runChecks(root);
      approve(root);
      run(root, "finish");
      expect(status(root).stage).toBe("COMPLETED");
    },
  );

  test("consultar o estado durante a verificação não descarta o resultado", async () => {
    const root = project({
      "prumo.checks.json": check("setTimeout(()=>{},600)"),
    });
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    const pending = runChecks(root);
    await new Promise((ok) => setTimeout(ok, 150));
    run(root, "remember", { category: "decision", note: "nota paralela" });
    expect((await pending)[0]).toMatchObject({ passed: true });
    expect(status(root).checks).toHaveLength(1);
  });

  test("arquivo alterado durante a verificação anula o resultado", async () => {
    const root = project({
      "prumo.checks.json": check("setTimeout(()=>{},600)"),
      "a.ts": "export const a = 1;",
    });
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    const pending = runChecks(root);
    await new Promise((ok) => setTimeout(ok, 150));
    write(root, { "a.ts": "export const a = 22;" });
    await expect(pending).rejects.toThrow(/a\.ts/);
  });

  test("perfil MAXIMUM exige revisor diferente quando há risco", () => {
    const root = project();
    run(root, "profile", { name: "MAXIMUM" });
    run(root, "plan", {
      contract: plan([{ id: "T1", files: ["src/auth/login.ts"] }]),
    });
    const [job] = claim(root);
    write(root, { "src/auth/login.ts": "export const a = 1;" });
    deliver(root, job!, "src/auth/login.ts");
    expect(() => approve(root, "Autor")).toThrow(/independente/);
    approve(root);
  });
});

test("respostas compactas ficam pequenas e a completa continua disponível", () => {
  const files = Object.fromEntries(
    Array.from({ length: 60 }, (_, i) => [
      `src/m${i}.ts`,
      `export function carregar${i}(x: number) {\n  if (x > ${i}) return x * 2;\n  for (let k = 0; k < x; k++) x += k;\n  return x;\n}\n`,
    ]),
  );
  const root = project(files);
  const contract = plan([{ id: "T1", files: ["src/m1.ts"] }]);
  const compact = dispatch(root, "plan", { contract }, { forModel: true });
  const [job] = (
    dispatch(root, "build", { actor: "autor" }, { forModel: true }) as {
      assignments: Job[];
    }
  ).assignments;
  expect(job!.lease).toBeTruthy();
  expect(JSON.stringify(compact).length).toBeLessThan(2500);
  const small = JSON.stringify(
    dispatch(root, "status", {}, { forModel: true }),
  );
  const full = JSON.stringify(
    dispatch(root, "status", { view: "full" }, { forModel: true }),
  );
  expect(small.length * 2).toBeLessThan(full.length);
  expect(full).toContain('"contract"');
});
