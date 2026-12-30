import { describe, expect, test } from "vitest";
import { linkSync, rmSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { dispatch } from "../packages/core/engine.js";
import { stem, terms } from "../packages/core/text.js";
import { inArea } from "../packages/core/paths.js";
import { plan, project, run, write } from "./helpers.js";

type Analysis = {
  parsed: number;
  skipped: string[];
  duplicates: { match: string; locations: string[] }[];
  duplicateGroups: number;
  candidates: { name: string; file: string; line: number }[];
  libraries: { name: string; for: string }[];
  recommendation: string;
};
const analyze = (root: string, query?: string) =>
  run<Analysis>(root, "analyze", query ? { query } : {});

const total = (name: string, item: string) =>
  `export function ${name}(${item}s: { price: number; amount: number }[]) {
  let sum = 0;
  for (const ${item} of ${item}s) {
    if (${item}.amount > 0) sum += ${item}.price * ${item}.amount;
  }
  return Math.round(sum * 100) / 100;
}
`;

describe("reutilização", () => {
  test("encontra o símbolo certo apesar de acento, idioma e camelCase", () => {
    const root = project({
      "src/validarUsuario.ts":
        "export function validarUsuario(nome: string) { return nome.length > 2; }",
      "src/outros.ts":
        "export const getA = () => 1;\nexport const getB = () => 2;\nfunction z1() {}\nfunction z2() {}",
    });
    for (const query of ["Validar usuário", "validate user"]) {
      const a = analyze(root, query);
      expect(a.recommendation).toBe("REUSE");
      expect(a.candidates[0]).toMatchObject({
        name: "validarUsuario",
        file: "src/validarUsuario.ts",
        line: 1,
      });
      expect(a.duplicates).toEqual([]);
    }
    expect(analyze(root, "gerar relatório fiscal").recommendation).toBe(
      "CREATE",
    );
  });

  test("clones: cópia exata e renomeada sim, corpos triviais e testes não", () => {
    const root = project({
      "src/a.ts": total("cartTotal", "item"),
      "src/b.ts": total("orderTotal", "line"),
      "src/c.ts": total("invoiceTotal", "item"),
      "src/small.ts":
        "export const one = () => 1;\nexport const two = () => 2;\nexport const noop = () => {};",
      "src/a.test.ts": total("copyInTest", "item"),
    });
    const { duplicates } = analyze(root);
    const text = JSON.stringify(duplicates);
    expect(duplicates.map((d) => d.match).sort()).toEqual(["exact", "shape"]);
    expect(text).toContain("cartTotal");
    expect(text).toContain("orderTotal");
    expect(text).not.toMatch(/one|noop|copyInTest/);
  });

  test("mesma estrutura chamando funções diferentes não é clone", () => {
    const body = (name: string, call: string) =>
      `export function ${name}(id: string) {\n  const value = ${call}(id);\n  if (!value) throw new Error("x");\n  for (const v of value.list) ${call}Item(v);\n  return value;\n}\n`;
    const root = project({
      "src/a.ts": body("loadUser", "fetchUser"),
      "src/b.ts": body("removeOrder", "deleteOrder"),
    });
    expect(analyze(root).duplicates).toEqual([]);
  });

  test("sugere biblioteca apenas quando já está instalada", () => {
    const root = project({ "package.json": '{"dependencies":{"zod":"4"}}' });
    expect(
      analyze(root, "validar formulário").libraries.map((l) => l.name),
    ).toEqual(["zod"]);
    expect(analyze(root, "animar botão").libraries).toEqual([]);
  });

  test("a análise nunca altera o código do projeto", () => {
    const root = project({ "src/a.ts": total("a", "item") });
    const before = statSync(join(root, "src/a.ts")).mtimeMs;
    analyze(root, "total");
    expect(statSync(join(root, "src/a.ts")).mtimeMs).toBe(before);
  });
});

describe("índice incremental", () => {
  test("relê só o que mudou e percebe edição com mesma data e tamanho", () => {
    const root = project({
      "src/a.ts": "export const alpha = () => 1;",
      "src/b.ts": "export const beta = () => 1;",
    });
    expect(analyze(root).parsed).toBe(2);
    expect(analyze(root).parsed).toBe(0);
    const file = join(root, "src/a.ts");
    const { atime, mtime } = statSync(file);
    write(root, { "src/a.ts": "export const gamma = () => 1;" });
    utimesSync(file, atime, mtime);
    expect(analyze(root, "gamma").candidates[0]!.name).toBe("gamma");
    rmSync(join(root, "src/b.ts"));
    expect(analyze(root, "beta").candidates).toEqual([]);
  });

  test("hardlink, JSON inválido e nome suspeito não derrubam a análise", () => {
    const root = project({
      "src/ok.ts": "export const ok = () => 1;",
      "src/original.ts": "export const original = 1;",
      "pkg/package.json": "{quebrado",
    });
    linkSync(join(root, "src/original.ts"), join(root, "src/link.ts"));
    const a = analyze(root, "ok");
    expect(a.candidates[0]!.name).toBe("ok");
    expect(a.skipped).toEqual(
      expect.arrayContaining([
        "src/link.ts",
        "src/original.ts",
        "pkg/package.json",
      ]),
    );
  });
});

describe("contexto sob demanda", () => {
  const files = {
    "src/cart/total.ts": total("cartTotal", "item"),
    "src/cart/page.ts":
      'import { cartTotal } from "./total";\nexport function render() { return cartTotal([]); }',
    ...Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [
        `src/misc/m${i}.ts`,
        `export function weather${i}() { return ${i}; }`,
      ]),
    ),
  };
  type Page = {
    text: string;
    estimatedTokens: number;
    omittedFiles: number;
    next: number | null;
  };

  test("entrega os arquivos da tarefa, seus vizinhos e informa o que omitiu", () => {
    const root = project(files);
    run(root, "plan", {
      contract: plan([{ id: "T1", files: ["src/cart/total.ts"] }]),
    });
    const page = run<Page>(root, "context", { task: "T1" });
    expect(page.text).toContain("src/cart/total.ts: function cartTotal L1-");
    expect(page.text).toContain("src/cart/page.ts");
    expect(page.text).not.toContain("weather");
    expect(page.omittedFiles).toBe(30);
  });

  test("o orçamento vem do perfil e as páginas cobrem o texto inteiro", () => {
    const root = project(files);
    run(root, "plan", {
      contract: plan([{ id: "T1", description: "Ajustar weather" }]),
    });
    const sizes = ["ECONOMY", "BALANCED", "MAXIMUM"].map((name) => {
      run(root, "profile", { name });
      return run<Page>(root, "context").estimatedTokens;
    });
    expect(sizes[0]!).toBeLessThanOrEqual(700);
    expect(sizes[0]!).toBeLessThanOrEqual(sizes[2]!);
    let text = "";
    for (let offset: number | null = 0; offset !== null;) {
      const page: Page = run(root, "context", { budget: 100, offset });
      expect(page.text.length).toBeLessThanOrEqual(300);
      text += page.text;
      offset = page.next;
    }
    expect(text).toBe(run<Page>(root, "context", { budget: 50000 }).text);
  });

  test("limites do perfil são configuráveis e validados", () => {
    const root = project(files);
    run(root, "profile", { name: "ECONOMY", limits: { contextBudget: 64 } });
    expect(run<Page>(root, "context", {}).estimatedTokens).toBeLessThanOrEqual(
      64,
    );
    expect(() =>
      run(root, "profile", { limits: { contextBudget: 1 } }),
    ).toThrow();
    const { active } = run<{ active: { name: string; contextBudget: number } }>(
      root,
      "profile",
      { name: "BALANCED" },
    );
    expect(active).toMatchObject({ name: "BALANCED", contextBudget: 1500 });
  });
});

test("palavras e áreas são comparadas inteiras", () => {
  expect(stem("validações")).toBeTypeOf("string");
  expect(terms("prefixo")).not.toEqual(terms("fix"));
  expect(terms("autor")).not.toEqual(terms("autorização"));
  expect(terms("Corrigir defeito")).toEqual(terms("fix bug"));
  expect(inArea("src/capital/interest.ts", "server")).toBe(false);
  expect(inArea("src/api/user.ts", "server")).toBe(true);
  expect(inArea("src/latest.ts", "test")).toBe(false);
  expect(inArea("src/a.test.ts", "test")).toBe(true);
});
test("analisar com o formato de modelo respeita o limite do perfil", () => {
  const files = Object.fromEntries(
    Array.from({ length: 40 }, (_, i) => [
      `src/f${i}.ts`,
      total("total" + i, "item"),
    ]),
  );
  const root = project(files);
  const text = JSON.stringify(
    dispatch(root, "analyze", { query: "total" }, { forModel: true }),
  );
  expect(text.length).toBeLessThan(6000);
});

test("milhares de funções parecidas são agrupadas em poucos segundos", () => {
  const files: Record<string, string> = {};
  for (let f = 0; f < 60; f++) {
    let text = "";
    for (let i = 0; i < 50; i++) {
      // Same outline with a varying number and order of operators.
      const operator = ["+", "-", "*", "/", "%"][(f + i) % 5]!;
      const extra = "  if (r > 1) r -= v;\n".repeat((f * 7 + i) % 6);
      text += `export function f${f}x${i}(list: number[], k = 1) {\n  let r = 0;\n  for (const v of list) {\n    if (v > k) r += v ${operator} k;\n    else if (v === k) r -= k * 2;\n    while (r > 9000) r -= v;\n  }\n${extra}  return r;\n}\n`;
    }
    files[`src/m${f}.ts`] = text;
  }
  const root = project(files);
  const started = performance.now();
  const { duplicateGroups } = run(root, "analyze") as {
    duplicateGroups: number;
  };
  // The comparison used to be quadratic and took minutes at this size.
  expect(performance.now() - started).toBeLessThan(10_000);
  expect(duplicateGroups).toBeGreaterThan(0);
  expect(duplicateGroups).toBeLessThan(200);
});

test("um pedido longo ainda encontra os componentes citados", () => {
  const root = project({
    "src/Button.tsx":
      "export function Button({ text }: { text: string }) {\n  return <button>{text}</button>;\n}\n",
    "src/formatCurrency.ts":
      "export function formatCurrency(cents: number) {\n  return (cents / 100).toFixed(2);\n}\n",
    "src/slug.ts":
      "export function slug(text: string) {\n  return text.toLowerCase();\n}\n",
    "src/user.ts":
      "export function saveUser(name: string) {\n  return { name };\n}\n",
  });
  const names = analyze(
    root,
    "Adicionar lista de produtos com fotos, preço em reais, estoque e botão de compra",
  ).candidates.map((c) => c.name);
  expect(names.sort()).toEqual(["Button", "formatCurrency"]);
});
