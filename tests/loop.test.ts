import { describe, expect, test } from "vitest";
import {
  chmodSync,
  existsSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { runLoop } from "../packages/core/loop.js";
import { createWorkspace, workspacePaths } from "../packages/core/sandbox.js";
import { digest } from "../packages/core/safety.js";
import { transaction } from "../packages/core/store.js";
import type { Contract } from "../packages/core/schema.js";
import { dockerReady, image, repository } from "./docker.js";
import { claim, plan, project, run, status, write } from "./helpers.js";

const file = "src/soma.js";
const original = "export const soma = () => 0;\n";
const right = "export const soma = (a, b) => a + b;\n";
const checks = [
  {
    id: "tests",
    kind: "test",
    args: [
      "--input-type=module",
      "-e",
      "const { soma } = await import('data:text/javascript,' + encodeURIComponent((await import('node:fs')).readFileSync('src/soma.js','utf8'))); if (soma(1, 2) !== 3) { console.log('esperava 3'); process.exit(1); }",
    ],
  },
];
/** An implementer that gets the request of the loop as `input`. */
const implementer = (body: string) =>
  `const fs = require("fs");
   const input = JSON.parse(fs.readFileSync(0, "utf8"));
   ${body}`;
const writes = (text: string) =>
  `fs.writeFileSync("${file}", ${JSON.stringify(text)});`;
const judges = (body = `answer("APROVADO");`) =>
  `const input = require("fs").readFileSync(0, "utf8");
   const answer = (verdict, ...reasons) =>
     console.log(JSON.stringify({ verdict, reasons }));
   ${body}`;

type Setup = {
  implementer: string;
  judge?: string;
  budget?: object;
  contract?: Partial<Contract>;
  files?: string[];
  ignore?: string;
  checks?: object[];
  extra?: Record<string, string | Buffer>;
  /** A tracked link to `src`. */
  link?: string;
};
function setup(options: Setup) {
  const command = (script: string) => ({
    command: "node",
    args: ["-e", script],
  });
  const root = project({
    [file]: original,
    ...(options.checks?.length === 0
      ? {}
      : { "prumo.checks.json": JSON.stringify(options.checks ?? checks) }),
    ...(options.ignore ? { ".gitignore": options.ignore } : {}),
    "prumo.loop.json": JSON.stringify({
      image,
      implementer: command(options.implementer),
      judge: command(options.judge ?? judges()),
      budget: options.budget,
    }),
  });
  write(root, options.extra ?? {});
  if (options.link) symlinkSync("src", join(root, options.link));
  repository(root);
  run(root, "plan", {
    contract: plan([{ id: "T1", files: options.files ?? [file] }], {
      maxAttempts: 5,
      ...options.contract,
    }),
  });
  claim(root);
  return root;
}
const content = (root: string, path = file) =>
  readFileSync(join(root, path), "utf8");
const local = { noSandbox: true };
const loop = (root: string) => runLoop(root, "T1", local);

describe("loop de correção", { timeout: 120_000 }, () => {
  test("a falha dos testes volta ao implementador até passar", async () => {
    const root = setup({
      implementer: implementer(`
        const fixed = input.failures[0]?.output.includes("esperava 3")
          && input.feedback[0].startsWith("Verificação tests falhou");
        fs.writeFileSync("${file}", fixed ? ${JSON.stringify(right)} : "export const soma = () => 1;");
      `),
    });
    const result = await loop(root);
    expect(result).toMatchObject({
      approved: true,
      isolation: "none",
      files: [file],
      rounds: [{ verdict: "REPROVADO" }, { verdict: "APROVADO" }],
    });
    expect(result.warnings[0]).toContain("não é um sandbox");
    expect(content(root)).toBe(right);
    expect(existsSync(workspacePaths(root, "T1").dir)).toBe(false);
    // Delivery and review go on as usual.
    expect(status(root).stage).toBe("EXECUTING");
    expect(await loop(root)).toMatchObject({ approved: true });
  });
  test("os motivos do juiz voltam, e o juiz não os recebe de novo", async () => {
    const root = setup({
      implementer: implementer(`
        console.log("CONVERSA-DO-IMPLEMENTADOR");
        const again = input.feedback.includes("MOTIVO-DO-JUIZ");
        fs.writeFileSync("${file}", ${JSON.stringify(right)} + (again ? "// revisado" : ""));
      `),
      judge: judges(`
        if (/CONVERSA-DO-IMPLEMENTADOR|MOTIVO-DO-JUIZ|feedback|attempt/.test(input))
          answer("REPROVADO", "o juiz recebeu histórico");
        else if (input.includes("// revisado")) answer("APROVADO");
        else answer("REPROVADO", "MOTIVO-DO-JUIZ");
      `),
    });
    const result = await loop(root);
    expect(result.rounds).toEqual([
      { n: 1, verdict: "REPROVADO", reasons: ["MOTIVO-DO-JUIZ"] },
      { n: 2, verdict: "APROVADO", reasons: [] },
    ]);
  });
  test("para no limite de tentativas e o plano falha", async () => {
    const root = setup({
      implementer: implementer(
        `fs.writeFileSync("${file}", ${JSON.stringify(right)} + "// " + input.attempt);`,
      ),
      judge: judges(`answer("REPROVADO", "nunca basta");`),
    });
    const result = await loop(root);
    expect(result).toMatchObject({ approved: false, stopped: "limite" });
    expect(result.message).toContain("nunca basta");
    expect(result.rounds).toHaveLength(5);
    expect(content(root)).toBe(original);
    expect(status(root).stage).toBe("FAILED");
    // More attempts need an explicit approval, and continue the count.
    run(root, "resume", { extraAttempts: 1 });
    claim(root);
    const more = await loop(root);
    expect(more).toMatchObject({ stopped: "limite" });
    expect(more.rounds).toHaveLength(6);
  });
  test("para quando a tentativa não muda o que foi reprovado", async () => {
    const root = setup({
      implementer: implementer(writes("export const soma = () => 1;")),
    });
    const result = await loop(root);
    expect(result).toMatchObject({ stopped: "sem mudança" });
    expect(result.rounds).toHaveLength(2);
    expect(() => claim(root)).toThrow("replan");
  });
  test("para no fim do orçamento de tempo", async () => {
    const root = setup({
      implementer: implementer("setTimeout(() => {}, 60000);"),
      budget: { timeMs: 1000 },
    });
    const result = await loop(root);
    expect(result).toMatchObject({ stopped: "orçamento" });
    expect(result.rounds).toHaveLength(1);
    expect(status(root).stage).toBe("BLOCKED");
  });
  test("para no fim do orçamento de tokens informados", async () => {
    const root = setup({
      implementer: implementer(
        `console.log('{"tokens": 60}'); fs.writeFileSync("${file}", "// " + input.attempt);`,
      ),
      budget: { tokens: 100 },
    });
    const result = await loop(root);
    expect(result).toMatchObject({ stopped: "orçamento" });
    expect(result.rounds).toHaveLength(2);
  });
  test("alteração fora do escopo reprova sem chamar o juiz", async () => {
    const root = setup({
      implementer: implementer(
        writes(right) + `fs.writeFileSync("src/outro.js", "x");`,
      ),
    });
    const result = await loop(root);
    expect(result.rounds[0]!.reasons).toEqual([
      "Fora do escopo declarado: src/outro.js",
    ]);
    expect(existsSync(join(root, "src/outro.js"))).toBe(false);
  });
  test("juiz com defeito não aprova nem gasta a tarefa", async () => {
    const root = setup({
      implementer: implementer(writes(right)),
      judge: judges(`console.log("talvez");`),
    });
    const result = await loop(root);
    expect(result).toMatchObject({ approved: false, stopped: "erro" });
    expect(content(root)).toBe(original);
    expect(status(root).tasks[0]!.state).toBe("RUNNING");
  });
  test("não sobrescreve o que mudou no projeto durante o loop", async () => {
    const root = setup({ implementer: "" });
    const config = JSON.parse(
      readFileSync(join(root, "prumo.loop.json"), "utf8"),
    ) as { implementer: { args: string[] } };
    // Without isolation the command can reach the project itself.
    config.implementer.args[1] = implementer(
      writes(right) +
        `fs.writeFileSync(${JSON.stringify(join(root, file))}, "// editado por fora");`,
    );
    write(root, { "prumo.loop.json": JSON.stringify(config) });
    const result = await loop(root);
    expect(result).toMatchObject({ approved: false, stopped: "erro" });
    expect(result.message).toContain(file);
    expect(content(root)).toBe("// editado por fora");
  });
  test("sem Docker avisa e não roda sem pedido explícito", async () => {
    const root = setup({ implementer: implementer(writes(right)) });
    const path = process.env.PATH;
    process.env.PATH = "";
    try {
      await expect(runLoop(root, "T1")).rejects.toThrow("Sem sandbox");
    } finally {
      process.env.PATH = path;
    }
    expect(content(root)).toBe(original);
  });
});

/** Regressions found by the independent review. */
describe(
  "o que não pode ser aprovado nem escapar da contagem",
  {
    timeout: 120_000,
  },
  () => {
    const rejected = async (body: string, reason: string, files = [file]) => {
      const root = setup({
        implementer: implementer(body),
        contract: { maxAttempts: 1 },
        files,
      });
      const result = await loop(root);
      expect(result).toMatchObject({ approved: false, stopped: "limite" });
      expect(result.rounds[0]!.reasons.join("\n")).toContain(reason);
      expect(content(root)).toBe(original);
      return root;
    };
    test("byte NUL não esconde o código do juiz", async () => {
      await rejected(writes("// \0\nexport const soma = 1;"), "texto UTF-8");
    });
    test("texto que não é UTF-8 também não", async () => {
      await rejected(
        `fs.writeFileSync("${file}", Buffer.from([0x61, 0xff, 0x62]));`,
        "texto UTF-8",
      );
    });
    test("os testes não veem arquivo ignorado que não seria entregue", async () => {
      const root = setup({
        implementer: implementer(
          `fs.mkdirSync("dist", { recursive: true });
         fs.writeFileSync("dist/helper.js", "x");` + writes(right),
        ),
        contract: { maxAttempts: 1 },
        ignore: "dist/\n",
        checks: [
          {
            id: "tests",
            kind: "test",
            args: ["-e", "require('fs').readFileSync('dist/helper.js')"],
          },
        ],
      });
      const result = await loop(root);
      expect(result.rounds[0]!.reasons[0]).toContain(
        "Verificação tests falhou",
      );
    });
    test("pasta no lugar de arquivo é entregue", async () => {
      const root = setup({
        implementer: implementer(
          `fs.rmSync("${file}"); fs.mkdirSync("${file}");
         fs.writeFileSync("${file}/index.js", "export {};");`,
        ),
        files: [file, file + "/index.js"],
        checks: [],
      });
      expect(await loop(root)).toMatchObject({ approved: true });
      expect(content(root, file + "/index.js")).toBe("export {};");
    });
    test("não aplica pela metade quando há outro arquivo na pasta", async () => {
      const swap = `fs.rmSync("d", { recursive: true }); fs.writeFileSync("d", "x");`;
      const root = setup({
        implementer: implementer(swap),
        files: ["d/x", "d"],
        checks: [],
        ignore: "*.local\n",
        extra: { "d/x": "versionado", "d/user.local": "do usuário" },
      });
      for (let i = 0; i < 2; i++) {
        const result = await loop(root);
        expect(result).toMatchObject({ approved: false, stopped: "erro" });
        expect(result.message).toContain("outros arquivos");
        expect(content(root, "d/x")).toBe("versionado");
        expect(content(root, "d/user.local")).toBe("do usuário");
      }
    });
    test("verificação que não inicia não gasta tentativa", async () => {
      const root = setup({
        implementer: implementer(writes(right)),
        checks: [
          { id: "tests", kind: "test", command: "nao-existe", args: ["x"] },
        ],
      });
      expect(await loop(root)).toMatchObject({
        stopped: "erro",
        rounds: [{ verdict: "ERRO" }],
      });
    });
    test.each(["prumo.checks.json", "prumo.loop.json"])(
      "sem arquivos declarados, %s continua protegido",
      async (name) => {
        await rejected(
          writes(right) + `fs.writeFileSync("${name}", "[]");`,
          "Configuração do Prumo",
          [],
        );
      },
    );
    test("trocar só maiúsculas é recusado", async () => {
      await rejected(
        `fs.renameSync("${file}", "src/Soma.js");`,
        "maiúsculas",
        [],
      );
    });
    test.skipIf(process.platform === "win32")(
      "mantém a permissão do arquivo",
      async () => {
        const root = setup({ implementer: implementer(writes(right)) });
        chmodSync(join(root, file), 0o755);
        expect(await loop(root)).toMatchObject({ approved: true });
        expect(statSync(join(root, file)).mode & 0o777).toBe(0o755);
      },
    );
    test("arquivo grande ou binário que ninguém tocou não atrapalha", async () => {
      const root = setup({
        implementer: implementer(writes(right)),
        extra: { "video.bin": Buffer.alloc(17_000_000) },
      });
      expect(await loop(root)).toMatchObject({ approved: true });
    });
    test("o juiz que falha gasta orçamento, não tentativa", async () => {
      const root = setup({
        implementer: implementer(writes(right)),
        judge: "setTimeout(() => {}, 60000);",
        budget: { timeMs: 1500 },
      });
      const result = await loop(root);
      expect(result).toMatchObject({
        stopped: "orçamento",
        rounds: [{ verdict: "ERRO" }],
      });
    });
    test("comando que não existe não gasta a tarefa", async () => {
      const root = setup({ implementer: implementer(writes(right)) });
      const path = join(root, "prumo.loop.json");
      const config = JSON.parse(readFileSync(path, "utf8")) as {
        implementer: { command: string };
      };
      config.implementer.command = "nao-existe";
      writeFileSync(path, JSON.stringify(config));
      for (let i = 0; i < 2; i++)
        expect(await loop(root)).toMatchObject({ stopped: "erro" });
      expect(status(root).tasks[0]!.state).toBe("RUNNING");
    });
    // Names and links that Windows and macOS do not allow to be made like this.
    test.runIf(process.platform === "linux")(
      "nome inválido não interrompe a contagem",
      async () => {
        await rejected(
          writes(right) +
            `fs.writeFileSync(Buffer.from([0x73, 0x72, 0x63, 0x2f, 0x66, 0xff]), "x");`,
          "Nome inválido",
          [],
        );
      },
    );
    test.runIf(process.platform === "linux")(
      "pasta com o nome de um link do projeto é recusada",
      async () => {
        const root = setup({
          implementer: implementer(
            `fs.mkdirSync("atalho"); fs.writeFileSync("atalho/x.js", "x");`,
          ),
          contract: { maxAttempts: 1 },
          files: [],
          link: "atalho",
        });
        const result = await loop(root);
        expect(result).toMatchObject({ stopped: "limite" });
        expect(result.rounds[0]!.reasons.join()).toContain("link");
      },
    );
    test("não aprova sobre uma cópia velha do projeto", async () => {
      const root = setup({
        implementer: implementer(writes(right)),
        judge: judges(`console.log("defeito");`),
        extra: { "src/base.js": "ok" },
        checks: [
          {
            id: "tests",
            kind: "test",
            args: [
              "-e",
              "process.exit(require('fs').readFileSync('src/base.js','utf8') === 'ok' ? 0 : 1)",
            ],
          },
        ],
      });
      expect(await loop(root)).toMatchObject({ stopped: "erro" });
      write(root, { "src/base.js": "quebrado" });
      const result = await loop(root);
      expect(result.rounds.at(-1)!.reasons[0]).toContain(
        "Verificação tests falhou",
      );
    });
    test("o resultado sem isolamento continua marcado assim", async () => {
      const root = setup({ implementer: implementer(writes(right)) });
      await loop(root);
      if (!dockerReady) return;
      const again = await runLoop(root, "T1");
      expect(again.isolation).toBe("none");
      expect(again.warnings[0]).toContain("não é um sandbox");
    });
  },
);

describe("recuperação do loop", { timeout: 120_000 }, () => {
  test("termina de aplicar uma aprovação interrompida", async () => {
    const root = setup({
      // Running it again would show: the approval must not be redone.
      implementer: "process.exit(1)",
    });
    const space = createWorkspace(root, "T1");
    write(space.work, { [file]: right });
    transaction(root, false, (s) => {
      const lease = s.jobs[0]!.lease!;
      s.loops = {
        T1: {
          status: "APPROVED",
          isolation: "none",
          lease,
          pid: 2 ** 22 + 1,
          rounds: [],
          apply: [
            { path: file, before: digest(original), after: digest(right) },
          ],
        },
      };
    });
    expect(await loop(root)).toMatchObject({ approved: true, rounds: [] });
    expect(content(root)).toBe(right);
  });
  test("retoma um loop interrompido sem perder as tentativas", async () => {
    const root = setup({
      implementer: implementer(
        `fs.writeFileSync("${file}", ${JSON.stringify(right)} + "// " + input.attempt + input.feedback);`,
      ),
    });
    createWorkspace(root, "T1");
    transaction(root, false, (s) => {
      const lease = s.jobs[0]!.lease!;
      s.loops = {
        T1: {
          status: "RUNNING",
          isolation: "none",
          lease,
          pid: 2 ** 22 + 1,
          rounds: [
            {
              n: 1,
              lease,
              verdict: "REPROVADO",
              reasons: ["anterior"],
              diff: "x",
              durationMs: 1,
              at: new Date().toISOString(),
            },
          ],
        },
      };
    });
    const result = await loop(root);
    expect(result.rounds.map((r) => r.n)).toEqual([1, 2]);
    expect(content(root)).toContain("// 2anterior");
  });
  test("recusa um segundo loop na mesma tarefa", async () => {
    const root = setup({ implementer: implementer(writes(right)) });
    transaction(root, false, (s) => {
      s.loops = {
        T1: {
          status: "RUNNING",
          isolation: "none",
          lease: s.jobs[0]!.lease!,
          pid: process.ppid,
          rounds: [],
        },
      };
    });
    await expect(loop(root)).rejects.toThrow("em andamento");
  });
});

describe.skipIf(!dockerReady)("loop no Docker", { timeout: 180_000 }, () => {
  test("implementa, testa e julga dentro de containers", async () => {
    const root = setup({
      implementer: implementer(`
        let leaked = "";
        try { leaked = fs.readFileSync(${JSON.stringify("PROJETO")}, "utf8"); } catch {}
        fs.writeFileSync("${file}", input.attempt === 1 || leaked ? "export const soma = () => 1;" : ${JSON.stringify(right)});
      `),
    });
    const path = join(root, "prumo.loop.json");
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace("PROJETO", join(root, file)),
    );
    const result = await runLoop(root, "T1");
    expect(result).toMatchObject({
      approved: true,
      isolation: "docker",
      warnings: [],
      rounds: [{ verdict: "REPROVADO" }, { verdict: "APROVADO" }],
    });
    expect(content(root)).toBe(right);
  });
});
