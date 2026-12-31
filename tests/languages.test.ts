import { describe, expect, test } from "vitest";
import { delimiter, join } from "node:path";
import { chmodSync, existsSync, readFileSync, utimesSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseGo } from "../packages/core/go.js";
import { runChecks } from "../packages/core/quality.js";
import {
  claim,
  deliver,
  approve,
  plan,
  project,
  run,
  status,
  write,
} from "./helpers.js";

const goFilter = `package catalog

func FilterByCategory(items []string, category string) []string {
	return items
}
`;

type Analysis = {
  recommendation: string;
  reason: string;
  candidates: { name: string; kind: string; file: string; line: number }[];
  unanalyzed?: { language: string; files: number }[];
};
const analyze = (root: string, query: string) =>
  run<Analysis>(root, "analyze", { query });

describe("reprodução dos três problemas", () => {
  test("analyze encontra FilterByCategory em Go", () => {
    const root = project({ "go.mod": "module x\n", "filter.go": goFilter });
    const a = analyze(root, "filter category");
    expect(a.candidates[0]).toMatchObject({
      name: "FilterByCategory",
      file: "filter.go",
      line: 3,
    });
    expect(a.recommendation).toBe("REUSE");
  });

  test.each([
    "lib/main.dart",
    "init.lua",
    "mod.luau",
    "go.mod",
    "go.sum",
    "pubspec.yaml",
  ])(
    "%s fora do escopo avisa e invalida verificações e revisão",
    async (file) => {
      const root = project({
        "a.ts": "export const a = 1;",
        [file]: "um\n",
        "prumo.checks.json": JSON.stringify([
          { id: "ok", kind: "test", args: ["-e", "0"] },
        ]),
      });
      run(root, "plan", {
        contract: plan([{ id: "T1", files: ["a.ts"] }], { checks: ["ok"] }),
      });
      const [job] = claim(root);
      write(root, { [file]: "dois\n" });
      expect(status(root).tasks[0]!.undeclared).toEqual([file]);
      deliver(root, job!, "a.ts");
      await runChecks(root);
      approve(root);
      expect(status(root)).toMatchObject({ stage: "REVIEWING" });
      write(root, { [file]: "três\n" });
      const after = status(root);
      expect(after).toMatchObject({ stage: "VALIDATING", checks: [] });
      expect(after.review).toBeUndefined();
    },
  );

  test("doctor sugere go test em projeto Go", () => {
    const root = project({ "go.mod": "module x\n" });
    expect(run(root, "doctor")).toMatchObject({
      checks: [],
      suggestion: {
        content: [{ id: "go-test", command: "go", args: ["test", "./..."] }],
      },
    });
  });
});

describe("resposta honesta", () => {
  test("linguagens sem leitura de símbolos não viram CREATE", () => {
    const root = project({
      "lib/main.dart": "void filterByCategory() {}",
      "lib/other.dart": "",
      "a.lua": "",
      "web.ts": "export const unrelated = () => 1;",
    });
    const a = analyze(root, "filter category");
    expect(a.recommendation).toBe("SEARCH");
    expect(a.unanalyzed).toEqual([
      { language: "Dart", files: 2 },
      { language: "Lua", files: 1 },
    ]);
    expect(a.reason).toContain(
      "rg -i 'filter|category' -g '*.dart' -g '*.lua'",
    );
    // The plan carries the same warning to the host.
    const { reuse } = run<{ reuse: Analysis }>(root, "plan", {
      goal: "filter category",
      view: "compact",
    });
    expect(reuse).toMatchObject({
      recommendation: "SEARCH",
      unanalyzed: a.unanalyzed,
    });
  });

  test("com candidato, a recomendação segue como antes", () => {
    const root = project({
      "lib/main.dart": "",
      "a.ts": "export const filterByCategory = () => 1;",
    });
    const a = analyze(root, "filter category");
    expect(a.recommendation).toBe("REUSE");
    expect(a).not.toHaveProperty("unanalyzed");
  });

  test("projeto só JS/TS com marcação e scripts não muda", () => {
    const root = project({
      "a.ts": "export const unrelated = () => 1;",
      "b.css": ".a {}",
      "index.html": "<p></p>",
      "deploy.sh": "echo",
      "ci.yml": "a: 1",
    });
    const a = analyze(root, "filter category");
    expect(a).toMatchObject({
      recommendation: "CREATE",
      reason: "Nenhum símbolo relacionado no índice.",
    });
    expect(a).not.toHaveProperty("unanalyzed");
  });
});

const source =
  `// func CommentLine() {}
/* func CommentBlock() {
type CommentType struct{} */
package shop

import "fmt"

const usage = "func InString() {}"
const raw = ` +
  "`" +
  `
func InRawString() {}
type InRaw struct{}
` +
  "`" +
  `
var quote, brace = '"', '{'

type Product struct {
	Name string // "
	Tags []struct{ ID int }
}

type (
	Repository interface {
		Find(id string) (Product, error)
	}
	cache struct{}
	List[T any] struct{ items []T }
	Grid [3]struct{ x int }
	Money int64
)

var handler = func(x int) int { return x }

func FilterByCategory(items []Product, category string) []Product {
	type local struct{}
	fmt.Println("}")
	return items
}

func (c *cache) Get(key string) (value interface{}, ok bool) {
	if key != "" && ok {
		return nil, false
	}
	return
}

func (l List[T]) Len() int { return len(l.items) }

func Map[T, U any](in []T, f func(T) U) []U { return nil }

func stub(x int) struct{ a int }
`;

describe("símbolos Go", () => {
  test("funções, métodos, structs e interfaces com linha e exportação", () => {
    const found = parseGo(source).symbols.map(
      (s) => `${s.kind} ${s.name} ${s.line}-${s.end} ${s.exported}`,
    );
    expect(found).toEqual([
      "struct Product 15-18 true",
      "interface Repository 21-23 true",
      "struct cache 24-24 false",
      "struct List 25-25 true",
      "function FilterByCategory 32-36 true",
      "method Get 38-43 true",
      "method Len 45-45 true",
      "function Map 47-47 true",
      "function stub 49-49 false",
    ]);
  });

  test("fim de linha do Windows não muda as linhas", () => {
    expect(parseGo(source.replaceAll("\n", "\r\n")).symbols).toMatchObject(
      parseGo(source).symbols.map(({ name, line, end }) => ({
        name,
        line,
        end,
      })),
    );
  });

  test("comentário enorme é lido em tempo linear", () => {
    const started = performance.now();
    const { symbols } = parseGo(
      "/*" + "x\n".repeat(500_000) + "*/\nfunc A() {}\n",
    );
    expect(performance.now() - started).toBeLessThan(5_000);
    expect(symbols).toMatchObject([{ name: "A", line: 500_002 }]);
  });

  test("código quebrado não derruba a leitura", () => {
    for (let end = 0; end < source.length; end += 7)
      expect(() => parseGo(source.slice(0, end))).not.toThrow();
    for (const broken of ["func", "type (", "func (", "}}} func A() {"])
      expect(() => parseGo(broken)).not.toThrow();
  });

  test("teste Go não é candidato e nome não usado é apontado", () => {
    const root = project({
      "a.go": "package a\nfunc helper() {}\nfunc Used() {}\nfunc init() {}\n",
      "b.go": "package a\nfunc main() { Used() }\n",
      "a_test.go": "package a\nfunc FilterByCategory() {}\n",
    });
    const a = run<Analysis & { possiblyUnused: string[]; parsed: number }>(
      root,
      "analyze",
      { query: "filter category" },
    );
    expect(a.candidates).toEqual([]);
    expect(a.recommendation).toBe("CREATE");
    expect(a.parsed).toBe(3);
    expect(a.possiblyUnused).toEqual(["a.go:2 helper"]);
  });

  test("cache de versão anterior é relido sem parecer alteração", () => {
    const root = project({
      "a.ts": "export const a = 1;",
      "filter.go": goFilter,
    });
    run(root, "plan", {
      contract: plan([{ id: "T1", files: ["a.ts"] }]),
    });
    claim(root);
    // What an index written before Go symbols looks like.
    const db = new DatabaseSync(join(root, ".prumo/state.sqlite"));
    db.prepare("UPDATE entry SET data=? WHERE path='filter.go'").run(
      JSON.stringify({
        hash: "x",
        symbols: [],
        dependencies: [],
        references: [],
      }),
    );
    db.close();
    expect(analyze(root, "filter category").candidates[0]?.name).toBe(
      "FilterByCategory",
    );
    expect(status(root).tasks[0]!.undeclared).toBeUndefined();
    expect(run<{ parsed: number }>(root, "analyze").parsed).toBe(0);
  });
});

type Doctor = {
  checks: string[];
  suggestion?: {
    detected: string[];
    content: {
      id: string;
      kind: string;
      command?: string;
      args: string[];
    }[];
  };
};
const doctor = (root: string) => run<Doctor>(root, "doctor");
const tool = (name: string, verb: string) =>
  process.platform === "win32"
    ? { command: "cmd", args: ["/d", "/c", name, verb] }
    : { command: name, args: [verb] };

describe("verificações sugeridas", () => {
  test("package.json: só os scripts que existem, sem gravar nem executar", () => {
    const root = project({
      "package.json": JSON.stringify({
        scripts: {
          build: "node -e \"require('fs').writeFileSync('ran','')\"",
          test: 'echo "Error: no test specified" && exit 1',
          start: "node .",
        },
      }),
    });
    expect(doctor(root).suggestion).toMatchObject({
      detected: ["package.json"],
      content: [{ id: "build", kind: "build", args: ["--run", "build"] }],
    });
    expect(existsSync(join(root, "prumo.checks.json"))).toBe(false);
    expect(existsSync(join(root, "ran"))).toBe(false);
  });

  test("pubspec.yaml: Dart ou Flutter, e test só quando há pasta", () => {
    const dart = project({ "pubspec.yaml": "name: a\n" });
    expect(doctor(dart).suggestion!.content).toMatchObject([
      { id: "dart-analyze", ...tool("dart", "analyze") },
    ]);
    const flutter = project({
      "pubspec.yaml": "dependencies:\n  flutter:\n    sdk: flutter\n",
      "test/a_test.dart": "",
    });
    expect(doctor(flutter).suggestion!.content).toMatchObject([
      { id: "flutter-analyze", ...tool("flutter", "analyze") },
      { id: "flutter-test", ...tool("flutter", "test") },
    ]);
  });

  test("a proposta salva é aceita e, já configurado, não há proposta", () => {
    const root = project({
      "go.mod": "module x\n",
      "package.json": '{"scripts":{"test":"node --test","lint":"eslint ."}}',
      "pubspec.yaml": "name: a\n",
    });
    const { content } = doctor(root).suggestion!;
    write(root, { "prumo.checks.json": JSON.stringify(content) });
    const after = doctor(root);
    expect(after.checks).toEqual(content.map((c) => c.id));
    expect(after).not.toHaveProperty("suggestion");
  });

  test("manifesto inválido ou ausente não gera proposta nem erro", () => {
    expect(doctor(project({ "package.json": "{x" }))).not.toHaveProperty(
      "suggestion",
    );
    expect(doctor(project())).not.toHaveProperty("suggestion");
  });
});

describe("verificação com outro programa", () => {
  const withChecks = (checks: object[], files: Record<string, string> = {}) => {
    const root = project({
      "a.ts": "",
      "prumo.checks.json": JSON.stringify(checks),
      ...files,
    });
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    return root;
  };
  const check = (id: string, command: string, args: string[]) => ({
    id,
    kind: "test",
    command,
    args,
  });

  test("roda um programa do PATH e relata o que não existe", async () => {
    const root = withChecks([
      check("ok", "node", ["-e", "0"]),
      check("fail", "node", ["-e", "process.exit(3)"]),
      check("missing", "prumo-nao-existe", ["x"]),
    ]);
    expect(await runChecks(root)).toMatchObject([
      { id: "ok", passed: true },
      { id: "fail", passed: false, code: 3 },
      { id: "missing", passed: false, detail: "command not found" },
    ]);
  });

  test("não executa programa plantado na raiz do projeto", async () => {
    const windows = process.platform === "win32";
    const name = windows ? "planted.cmd" : "planted";
    const root = withChecks(
      [
        check("direct", "planted", ["x"]),
        // The started program searches the PATH again on its own.
        windows
          ? check("shell", "cmd", ["/d", "/c", "planted"])
          : check("shell", "sh", ["-c", "planted"]),
      ],
      { [name]: windows ? "@exit 0\r\n" : "#!/bin/sh\nexit 0\n" },
    );
    if (!windows) chmodSync(join(root, name), 0o755);
    const previous = process.env.PATH;
    process.env.PATH = "." + delimiter + previous;
    try {
      for (const result of await runChecks(root))
        expect(result.passed).toBe(false);
    } finally {
      process.env.PATH = previous;
    }
  });

  test("recusa caminho no lugar do nome", () => {
    expect(() => withChecks([check("p", "./planted", ["x"])])).toThrow();
  });
});

describe("auditoria", () => {
  const go = "package p\n\nfunc FilterByCategory() {}\n";

  test.each([
    "internal/build/a.go",
    "pkg/target/a.go",
    "out/a.go",
    "dist/a.go",
    "coverage/a.go",
    "asm_amd64.s",
    "go.work",
    "go.work.sum",
  ])("%s num módulo Go é monitorado", (file) => {
    const root = project({
      "go.mod": "module x\n",
      "a.ts": "export const a = 1;",
      [file]: "package p\n",
    });
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    claim(root);
    write(root, { [file]: "package p // mudou\n" });
    expect(status(root).tasks[0]!.undeclared).toEqual([file]);
  });

  test("fora de um módulo Go, as pastas de saída seguem ignoradas", () => {
    const root = project({
      "a.ts": "export const a = 1;",
      "build/x.go": go,
      "dist/y.ts": "export const filterByCategory = () => 1;",
      "node_modules/z/a.go": go,
    });
    expect(analyze(root, "filter category").candidates).toEqual([]);
  });

  test("num módulo Go, pastas de saída só entram pelos arquivos .go", () => {
    const root = project({
      "svc/go.mod": "module x\n",
      "svc/build/a.go": go,
      "svc/build/b.ts": "export const filterByCategory = () => 1;",
      "svc/vendor/c.go": go,
    });
    expect(analyze(root, "filter category").candidates).toMatchObject([
      { file: "svc/build/a.go" },
    ]);
  });

  test("arquivos que o Go não compila não viram candidatos", () => {
    const root = project({
      "go.mod": "module x\n",
      "testdata/a.go": go,
      "internal/testdata/b.go": go,
      "_old/c.go": go,
      "_d.go": go,
    });
    const a = analyze(root, "filter category");
    expect(a.candidates).toEqual([]);
    expect(a.recommendation).toBe("CREATE");
  });

  test.each([
    ["type Grid [N * 2]struct{ x int }", []],
    ["type M [W*H]struct{}", []],
    ["type E[T *int|*string] struct{}", []],
    ["type A [a[0]]struct{}", []],
    ["type B[P *int, Q any] struct{}", ["B"]],
    ["type F[P *X,] struct{}", ["F"]],
    ["type G[P *struct{}] struct{}", ["G"]],
    ["type H[S []int] struct{}", ["H"]],
  ])("array não é confundido com genérico: %s", (line, names) => {
    expect(parseGo("package p\n" + line).symbols.map((s) => s.name)).toEqual(
      names,
    );
  });

  test("índice do leitor anterior é relido e a projeção acompanha", () => {
    const root = project({
      "a.go": "package p\n\ntype Grid [N * 2]struct{ x int }\n",
    });
    run(root, "analyze");
    const db = new DatabaseSync(join(root, ".prumo/state.sqlite"));
    db.prepare("UPDATE entry SET data=? WHERE path='a.go'").run(
      JSON.stringify({
        hash: "x",
        symbols: [{ name: "Grid", kind: "struct", line: 3, exported: true }],
        dependencies: [],
        references: [],
        go: 1,
      }),
    );
    db.close();
    expect(run<{ parsed: number }>(root, "analyze").parsed).toBe(1);
    expect(
      readFileSync(join(root, ".prumo/COMPONENTS.json"), "utf8"),
    ).not.toContain("Grid");
  });

  test("comentário no pubspec não transforma o projeto em Flutter", () => {
    const root = project({
      "pubspec.yaml": "name: a\n# antes usava sdk: flutter\n",
    });
    expect(doctor(root).suggestion!.content).toMatchObject([
      { id: "dart-analyze" },
    ]);
  });
});

describe("atualização do Prumo com tarefa em andamento", () => {
  test("arquivos que já existiam não contam como alteração", () => {
    const root = project({
      "go.mod": "module x\n",
      "a.ts": "export const a=1;",
    });
    run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
    claim(root);
    // The state an older version leaves: these files were never read.
    const added = ["app/a.dart", "app/b.lua", "go.work", "build/c.go"];
    write(root, Object.fromEntries(added.map((f) => [f, "x"])));
    const before = new Date(Date.now() - 86_400_000);
    for (const file of added) utimesSync(join(root, file), before, before);
    const db = new DatabaseSync(join(root, ".prumo/state.sqlite"));
    db.exec(
      "UPDATE checkpoint SET data=json_remove(data,'$.watch') WHERE id=1",
    );
    db.close();
    write(root, { "app/new.dart": "x" });
    expect(status(root).tasks[0]!.undeclared).toEqual(["app/new.dart"]);
    // Once read, the older files are watched like any other.
    write(root, { "app/a.dart": "y" });
    expect(status(root).tasks[0]!.undeclared).toEqual([
      "app/new.dart",
      "app/a.dart",
    ]);
  });
});
