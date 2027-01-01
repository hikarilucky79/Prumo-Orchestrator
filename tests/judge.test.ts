import { describe, expect, test } from "vitest";
import { judge, parseVerdict, type Bundle } from "../packages/core/judge.js";
import type { Isolation } from "../packages/core/sandbox.js";
import { dockerReady, image } from "./docker.js";

const bundle: Bundle = {
  requirements: [
    {
      id: "R1",
      description: "Soma dois números",
      kind: "functional",
      acceptance: "soma(1, 2) é 3",
    },
  ],
  diff: "+export const soma = (a, b) => a + b;\n",
  tests: [
    {
      id: "tests",
      kind: "test",
      passed: true,
      code: 0,
      detail: "exit",
      durationMs: 5,
    },
  ],
};
const ask = (
  script: string,
  isolation: Isolation = "none",
  extra: object = {},
  data: Bundle = bundle,
) =>
  judge(data, {
    isolation,
    image,
    command: "node",
    args: ["-e", script],
    network: false,
    env: [],
    limits: { memoryMb: 128, cpus: 1, pids: 64 },
    timeoutMs: 60_000,
    ...extra,
  });
const approve = (reasons = "[]") =>
  `console.log(JSON.stringify({ verdict: "APROVADO", reasons: ${reasons} }))`;

/** Echoes everything the process can see back as reasons. */
const spy = `
  const fs = require("fs");
  const input = fs.readFileSync(0, "utf8");
  const seen = {
    keys: Object.keys(JSON.parse(input)).sort(),
    cwd: fs.readdirSync(".").sort(),
    history: Object.keys(process.env).filter((k) => k.startsWith("PRUMO_TESTE")),
    leaked: input.includes("CONVERSA-DO-IMPLEMENTADOR"),
  };
  console.log(JSON.stringify({ verdict: "REPROVADO", reasons: [JSON.stringify(seen)] }));
`;

describe("veredito", () => {
  test("aceita o formato pedido, inclusive após outras linhas", () => {
    expect(parseVerdict('{"verdict":"APROVADO"}')).toMatchObject({
      verdict: "APROVADO",
      reasons: [],
    });
    expect(
      parseVerdict('pensando\n{"verdict":"REPROVADO","reasons":["falta"]}\n'),
    ).toMatchObject({ verdict: "REPROVADO", reasons: ["falta"] });
  });
  test.each([
    "",
    "APROVADO",
    '{"verdict":"aprovado"}',
    '{"verdict":"REPROVADO","reasons":[]}',
    '{"verdict":"APROVADO","extra":1}',
    '{"verdict":"APROVADO"}\nmais texto',
  ])("não aprova %j", (output) => {
    expect(parseVerdict(output)).toBeNull();
  });
  test("não guarda segredo nos motivos", () => {
    expect(
      parseVerdict(
        '{"verdict":"REPROVADO","reasons":["senha=abc12345 no código"]}',
      )!.reasons,
    ).toEqual(["Motivo omitido: parecia conter um segredo"]);
  });
});

describe("juiz", () => {
  test("recebe só requisitos, diff e testes, sem o histórico", async () => {
    process.env.PRUMO_TESTE_HISTORICO = "CONVERSA-DO-IMPLEMENTADOR";
    try {
      // Extra fields, as a caller could hold by mistake, are not forwarded.
      const leaky = {
        ...bundle,
        history: "CONVERSA-DO-IMPLEMENTADOR",
        requirements: [
          { ...bundle.requirements[0]!, note: "CONVERSA-DO-IMPLEMENTADOR" },
        ],
      };
      const result = await ask(spy, "none", {}, leaky);
      expect(JSON.parse(result.reasons[0]!)).toEqual({
        keys: ["diff", "instructions", "requirements", "tests"],
        cwd: ["input.json"],
        history: [],
        leaked: false,
      });
    } finally {
      delete process.env.PRUMO_TESTE_HISTORICO;
    }
  });
  test("falha, demora ou resposta inválida nunca aprovam", async () => {
    for (const script of [approve() + "; process.exit(1)", "console.log('ok')"])
      expect((await ask(script)).verdict).toBe("ERRO");
    expect(
      (await ask("setTimeout(() => {}, 60000)", "none", { timeoutMs: 500 }))
        .verdict,
    ).toBe("ERRO");
    expect(
      (await ask(approve(), "none", { command: "não-existe" })).verdict,
    ).toBe("ERRO");
  });
});

describe.skipIf(!dockerReady)("juiz no Docker", { timeout: 120_000 }, () => {
  test("só leitura, sem rede e sem o histórico", async () => {
    process.env.PRUMO_TESTE_HISTORICO = "CONVERSA-DO-IMPLEMENTADOR";
    try {
      const result = await ask(
        spy.replace(
          "const seen = {",
          `const tried = [];
           for (const p of ["input.json", "novo", "/etc/x"])
             try { fs.writeFileSync(p, "x"); tried.push("gravou " + p); }
             catch (e) { tried.push(e.code); }
           const seen = { tried, nets: Object.keys(require("os").networkInterfaces()),`,
        ),
        "docker",
      );
      const seen = JSON.parse(result.reasons[0]!) as Record<string, unknown>;
      expect(seen).toMatchObject({
        cwd: ["input.json"],
        history: [],
        leaked: false,
        nets: ["lo"],
      });
      // Root inside the container gets EROFS; another user may get EACCES.
      expect(seen.tried).toHaveLength(3);
      expect((seen.tried as string[]).join()).not.toContain("gravou");
    } finally {
      delete process.env.PRUMO_TESTE_HISTORICO;
    }
  });
});
