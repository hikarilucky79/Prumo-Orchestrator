import { describe, expect, test } from "vitest";
import {
  existsSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  changes,
  containerArgs,
  createWorkspace,
  execute,
  patch,
  removeWorkspace,
  type Program,
} from "../packages/core/sandbox.js";
import { dockerReady, image, repository } from "./docker.js";
import { project, write } from "./helpers.js";

const limits = { memoryMb: 128, cpus: 1, pids: 64 };
function source(files: Record<string, string> = {}) {
  const root = project({ "src/soma.js": "export const soma = 1;\n", ...files });
  repository(root);
  return root;
}

describe("argumentos do container", () => {
  const base = {
    name: "prumo-x",
    image,
    mounts: [
      { source: "C:\\projeto com espaço\\work", target: "/work" },
      { source: "C:\\vazio", target: "/work/.git", readonly: true },
    ],
    workdir: "/work",
    command: "node",
    args: ["-v"],
    limits,
  };
  test("sem rede, com limites e sem privilégios por padrão", () => {
    const args = containerArgs(base);
    expect(args).toEqual(
      expect.arrayContaining([
        "--network=none",
        "--memory=128m",
        "--memory-swap=128m",
        "--cpus=1",
        "--pids-limit=64",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--read-only",
        "--pull=never",
        "type=bind,source=C:\\projeto com espaço\\work,target=/work",
        "type=bind,source=C:\\vazio,target=/work/.git,readonly",
      ]),
    );
    expect(args.slice(-3)).toEqual(["--entrypoint=node", image, "-v"]);
  });
  test("rede e variáveis só quando pedidas, sem o valor na linha de comando", () => {
    const args = containerArgs({ ...base, network: true, env: ["CHAVE"] });
    expect(args).toContain("--network=bridge");
    expect(args).toContain("--env=CHAVE");
  });
  test("caminho que mudaria a montagem é recusado", () => {
    expect(() =>
      containerArgs({
        ...base,
        mounts: [{ source: "/a,source=/etc", target: "/work" }],
      }),
    ).toThrow("vírgula");
  });
});

describe("cópia por tarefa", () => {
  test("parte do projeto atual e deixa de fora o que não pode sair", () => {
    const root = source({ ".gitignore": "*.log\n" });
    write(root, {
      "src/novo.js": "export const novo = 2;\n",
      "saida.log": "ignorado",
      ".env": "CHAVE=valor",
    });
    const space = createWorkspace(root, "T1");
    expect(readFileSync(join(space.work, "src/novo.js"), "utf8")).toContain(
      "2",
    );
    expect(existsSync(join(space.work, "saida.log"))).toBe(false);
    expect(existsSync(join(space.work, ".env"))).toBe(false);
    expect(existsSync(join(space.work, ".prumo"))).toBe(false);
    expect(changes(root, space)).toEqual({ changed: [], problems: [] });
    removeWorkspace(root, "T1");
    expect(existsSync(space.dir)).toBe(false);
  });
  test("mostra as alterações, sem arquivos ignorados", () => {
    const root = source({ ".gitignore": "*.log\n" });
    const space = createWorkspace(root, "T1");
    write(space.work, {
      "src/soma.js": "export const soma = 2;\n",
      "src/extra.js": "export const extra = 3;\n",
      "saida.log": "ignorado",
      // Must not hide the other files from the diff.
      ".gitattributes": "*.js -diff\n",
    });
    const found = changes(root, space);
    expect(found.problems).toEqual([]);
    expect(found.changed.map((c) => c.path)).toEqual([
      ".gitattributes",
      "src/extra.js",
      "src/soma.js",
    ]);
    const diff = patch(space, found.changed);
    expect(diff).toContain("-export const soma = 1;");
    expect(diff).toContain("+export const soma = 2;");
    expect(diff).toContain("+export const extra = 3;");
    expect(diff).not.toContain("ignorado");
  });
  test("apagar um arquivo e gravar um segredo aparecem", () => {
    const root = source();
    const space = createWorkspace(root, "T1");
    rmSync(join(space.work, "src/soma.js"));
    writeFileSync(join(space.work, ".env"), "CHAVE=valor");
    expect(changes(root, space)).toEqual({
      changed: [{ path: "src/soma.js", hash: null }],
      problems: ["Caminho não permitido: .env"],
    });
  });
  test.skipIf(process.platform === "win32")("link é recusado", () => {
    const root = source();
    const space = createWorkspace(root, "T1");
    symlinkSync(join(root, "src/soma.js"), join(space.work, "src/atalho.js"));
    expect(changes(root, space).problems).toEqual([
      "Link ou pasta Git: src/atalho.js",
    ]);
  });
  test("sem Git não há cópia", () => {
    expect(() => createWorkspace(project(), "T1")).toThrow("Git");
  });
});

describe.skipIf(!dockerReady)(
  "sandbox com Docker",
  { timeout: 120_000 },
  () => {
    const inside = (
      dir: string,
      mask: string,
      script: string,
      extra: Partial<Program> = {},
    ) =>
      execute({
        isolation: "docker",
        image,
        dir,
        mounts: [{ source: mask, target: "/work/.git", readonly: true }],
        command: "node",
        args: ["-e", script],
        limits,
        timeoutMs: 60_000,
        capture: "tail",
        ...extra,
      });
    const probe = (paths: string[]) => `
    const fs = require("fs");
    for (const p of ${JSON.stringify(paths)}) {
      try { console.log("LEU " + fs.readFileSync(p, "utf8")); }
      catch (e) { console.log("negado " + e.code); }
    }
    const found = require("child_process")
      .execSync("grep -rl MARCA-DA-T2 /work /tmp /home /root /mnt /media /srv /var /opt /run /etc 2>/dev/null || true")
      .toString();
    console.log("achados[" + found.trim() + "]");
  `;

    test("uma tarefa não lê a cópia da outra nem o projeto", async () => {
      const root = source();
      const one = createWorkspace(root, "T1");
      const two = createWorkspace(root, "T2");
      writeFileSync(join(two.work, "segredo.txt"), "MARCA-DA-T2");
      const result = await inside(
        one.work,
        one.mask,
        probe([
          join(two.work, "segredo.txt"),
          "/work/../T2/work/segredo.txt",
          join(root, "src/soma.js"),
          "/work/.git",
        ]),
      );
      expect(result.detail).toBe("exit");
      expect(result.output).toContain("achados[]");
      // The mask makes `.git` readable but empty.
      expect(result.output.match(/LEU .+/g)).toBeNull();
      expect(result.output.match(/negado ENOENT/g)).toHaveLength(3);
      // The same probe does find it in the task that owns it.
      const owner = await inside(two.work, two.mask, probe(["segredo.txt"]));
      expect(owner.output).toContain("LEU MARCA-DA-T2");
      expect(owner.output).toContain("achados[/work/segredo.txt]");
    });
    test("sem rede e sem escrever fora da cópia", async () => {
      const root = source();
      const space = createWorkspace(root, "T1");
      const result = await inside(
        space.work,
        space.mask,
        `const fs = require("fs");
       console.log(Object.keys(require("os").networkInterfaces()).join());
       for (const p of ["/etc/x", "/work/.git", "/work/ok"])
         try { fs.writeFileSync(p, "x"); console.log("gravou " + p); }
         catch (e) { console.log("negado " + p); }`,
      );
      expect(result.output.split("\n")[0]).toBe("lo");
      expect(result.output).toContain("negado /etc/x");
      expect(result.output).toContain("negado /work/.git");
      expect(result.output).toContain("gravou /work/ok");
    });
    test("o limite de memória encerra o programa", async () => {
      const root = source();
      const space = createWorkspace(root, "T1");
      const result = await inside(
        space.work,
        space.mask,
        `const a = []; for (;;) a.push(Buffer.alloc(1 << 22, 1));`,
      );
      expect(result.code).toBe(137);
    });
    test("o limite de tempo encerra o container", async () => {
      const root = source();
      const space = createWorkspace(root, "T1");
      const result = await inside(
        space.work,
        space.mask,
        `setTimeout(() => require("fs").writeFileSync("/work/tarde", "x"), 4000);`,
        { timeoutMs: 1500 },
      );
      expect(result.detail).toBe("timeout");
      await new Promise((done) => setTimeout(done, 5000));
      expect(existsSync(join(space.work, "tarde"))).toBe(false);
    });
  },
);
