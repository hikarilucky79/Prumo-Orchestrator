#!/usr/bin/env node
// End-to-end scenarios A-H on throwaway projects. Usage:
//   node scripts/scenarios.mjs [--out FILE] [--only A,C] [--keep]
// Every command goes through the built MCP server (official client) or the CLI.
// The code edits a coding agent would make are scripted here, so this proves the
// orchestration and its gates, not the quality of any model.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    only: { type: "string" },
    keep: { type: "boolean" },
  },
});
const repo = resolve(import.meta.dirname, "..");
const entry = join(repo, "dist/apps/cli/index.js");
const module = (path) => pathToFileURL(join(repo, path)).href;
const run = promisify(execFile);

function put(root, files) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
}
const checks = (...list) =>
  JSON.stringify(
    list.map(([id, kind, ...args]) => ({ id, kind, args })),
    null,
    2,
  );

/** One MCP connection. `chars` counts what a model would have to read. */
class Host {
  chars = 0;
  skills = new Set();
  decisions = new Set();
  static async open(root, name = "scenario", command = process.execPath, args) {
    const host = new Host();
    host.root = root;
    host.client = new Client({ name, version: "1.0.0" });
    host.transport = new StdioClientTransport({
      command,
      args: args ?? [entry, "mcp", "--root", root],
    });
    await host.client.connect(host.transport);
    return host;
  }
  async call(op, args = {}) {
    const r = await this.client.callTool({
      name: "prumo_" + op,
      arguments: args,
    });
    this.chars += r.content[0].text.length;
    if (r.isError) throw Error(r.content[0].text);
    const { result } = r.structuredContent;
    if (op === "build")
      for (const a of result.assignments)
        for (const skill of a.skills) this.skills.add(skill);
    if (op === "report" && !args.error) this.decisions.add(args.decision);
    return result;
  }
  async refused(op, args, pattern) {
    await assert.rejects(this.call(op, args), pattern);
    return this.call(op, args).catch((e) => e.message);
  }
  /** Reserves the next task, applies the edit, validates and reports it. */
  async deliver(actor, files, decision, reason, evidence) {
    const { assignments } = await this.call("build", { actor });
    assert.equal(assignments.length, 1);
    put(this.root, files);
    if (assignments[0].requirements.some((r) => r.evidence === "check"))
      for (const c of await this.check()) {
        assert.ok(c.passed, JSON.stringify(c));
        this.checked = [...(this.checked ?? []), `${c.id}: aprovada`];
      }
    await this.call("report", {
      task: assignments[0].id,
      lease: assignments[0].lease,
      decision,
      reason,
      evidence,
    });
    return assignments[0];
  }
  async check() {
    const out = await run(process.execPath, [
      entry,
      "check",
      "--trust",
      "--root",
      this.root,
    ]).catch((e) => e);
    return JSON.parse(out.stdout);
  }
  close() {
    return this.client.close();
  }
}

const requirement = (id, description, check) => ({
  id,
  description,
  kind: "functional",
  acceptance: description,
  ...(check ? { evidence: "check", check } : { evidence: "artifact" }),
});
const task = (id, description, files, criteria, extra = {}) => ({
  id,
  description,
  inputs: [],
  outputs: files,
  files,
  dependsOn: [],
  criteria,
  ...extra,
});
const contract = (goal, requirements, tasks, extra = {}) => ({
  goal,
  projectType: "web",
  expected: goal,
  features: [goal],
  scope: [goal],
  constraints: [],
  technologies: [],
  behaviors: [goal],
  edgeCases: [],
  risks: [],
  missing: [],
  strategy: "Menor mudança verificável",
  testing: ["Verificações do projeto"],
  done: "Requisitos comprovados",
  requirements,
  tasks,
  checks: requirements.flatMap((r) => (r.check ? [r.check] : [])),
  ...extra,
});
const scenarios = {
  A: {
    title: "Landing page responsiva",
    expected:
      "Uma tarefa sem subagentes, página verificada em 390, 768 e 1440 px e plano concluído.",
    async run(root, log) {
      put(root, {
        "prumo.checks.json": checks([
          "layout",
          "responsive",
          "tests/layout.mjs",
        ]),
        "tests/layout.mjs": `import { chromium } from ${JSON.stringify(module("node_modules/@playwright/test/index.mjs"))};
import { pathToFileURL } from "node:url"; import { resolve } from "node:path"; import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
const base = process.env.LOCALAPPDATA && process.env.LOCALAPPDATA + "/ms-playwright";
const browser = await chromium.launch().catch(() => { const d = readdirSync(base).filter((x) => x.startsWith("chromium_headless_shell-")).sort().pop(); return chromium.launch({ executablePath: base + "/" + d + "/chrome-headless-shell-win64/chrome-headless-shell.exe" }); });
try {
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(pathToFileURL(resolve("index.html")).href);
    assert.equal(await page.locator("h1").count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "overflow em " + width);
    const cta = await page.locator("a.cta").first().boundingBox();
    assert.ok(cta.height >= 44 && cta.y + cta.height < 900, "CTA fora da primeira tela em " + width);
    const columns = await page.evaluate(() => getComputedStyle(document.querySelector(".grid")).gridTemplateColumns.split(" ").length);
    assert.equal(columns, width < 700 ? 1 : 3);
    await page.keyboard.press("Tab");
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), "none");
    await page.close();
  }
} finally { await browser.close(); }
`,
      });
      const host = await Host.open(root);
      await host.call("init");
      const goal =
        "Criar landing page responsiva para uma cafeteria com chamada para reserva";
      await host.call("plan", {
        contract: contract(
          goal,
          [
            requirement("R1", "Sem rolagem lateral em 390 a 1440 px", "layout"),
            requirement("R2", "Página com título, chamada e três destaques"),
          ],
          [task("T1", goal, ["index.html", "styles.css"], ["R1", "R2"])],
        ),
      });
      await host.deliver(
        "main",
        {
          "index.html": `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Café Aurora</title><link rel="stylesheet" href="styles.css"></head>
<body><main><header><h1>Café torrado no dia, a duas quadras da estação</h1><p>Mesas para trabalhar de manhã e conversar à tarde.</p><a class="cta" href="#reserva">Reservar uma mesa</a></header>
<section class="grid" aria-label="Destaques"><article><h2>Torra diária</h2><p>Lotes pequenos de produtores da Mantiqueira.</p></article><article><h2>Pão da casa</h2><p>Fornadas às 7h e às 15h.</p></article><article><h2>Mesas silenciosas</h2><p>Oito lugares com tomada e sem música.</p></article></section>
<section id="reserva"><h2>Reservas</h2><p>Pelo telefone (11) 5555-0100, das 8h às 18h.</p></section></main></body></html>
`,
          "styles.css": `*{box-sizing:border-box}body{margin:0;font:1.0625rem/1.6 Georgia,serif;color:#2b1d14;background:#fbf6ef}main{max-width:68rem;margin:auto;padding:2rem 1.25rem}h1{font-size:clamp(2rem,6vw,3.75rem);line-height:1.1;max-width:18ch}.cta{display:inline-flex;align-items:center;min-height:48px;padding:0 1.5rem;background:#7a2e12;color:#fff;text-decoration:none}.cta:focus-visible{outline:3px solid #2b1d14;outline-offset:3px}.grid{display:grid;gap:1.5rem;margin:3rem 0}@media(min-width:700px){.grid{grid-template-columns:repeat(3,1fr)}}
`,
        },
        "CREATE",
        "Projeto vazio, nada a reutilizar",
        [
          {
            criterion: "R2",
            file: "index.html",
            observation: "Título, chamada e três destaques",
          },
        ],
      );
      log.evidence.push(...host.checked);
      return host;
    },
  },

  B: {
    title: "Nova funcionalidade em projeto com componentes prontos",
    expected:
      "A análise aponta Button, Card e formatCurrency; a entrega os importa e não cria duplicatas.",
    async run(root, log) {
      const lib = [
        `import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { resolve, dirname, extname } from "node:path"; import { existsSync } from "node:fs";`,
        `const require = createRequire(${JSON.stringify(join(repo, "apps/dashboard/package.json"))});`,
        `const ts = createRequire(${JSON.stringify(join(repo, "package.json"))})("typescript");`,
        `const cache = new Map();`,
        `export function load(file) { if (cache.has(file)) return cache.get(file).exports; const m = { exports: {} }; cache.set(file, m); const js = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: 1, jsx: 4, target: 9 } }).outputText; const req = (n) => n[0] === "." ? load([".ts", ".tsx"].map((e) => resolve(dirname(file), n) + e).find(existsSync)) : require(n); new Function("require", "module", "exports", js)(req, m, m.exports); return m.exports; }`,
        `export const { renderToStaticMarkup } = require("react-dom/server"); export const { createElement } = require("react");`,
      ].join("\n");
      put(root, {
        "package.json": '{"name":"loja","dependencies":{"react":"19.0.0"}}',
        "src/components/Button.tsx":
          'export function Button({ children, disabled }: { children: string; disabled?: boolean }) {\n  return <button className="btn" disabled={disabled}>{children}</button>;\n}\n',
        "src/components/Card.tsx":
          'export function Card({ title, children }: { title: string; children: unknown }) {\n  return <article className="card"><h3>{title}</h3>{children as never}</article>;\n}\n',
        "src/lib/formatCurrency.ts":
          'const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });\nexport function formatCurrency(cents: number) {\n  return brl.format(cents / 100);\n}\n',
        "src/lib/slug.ts":
          'export function slug(text: string) {\n  return text.toLowerCase().replaceAll(" ", "-");\n}\n',
        "tests/render.mjs": lib,
        "tests/products.test.mjs": `import test from "node:test"; import assert from "node:assert/strict"; import { load, renderToStaticMarkup, createElement } from "./render.mjs";
test("lista produtos com preço e botão", () => { const { ProductList } = load("src/components/ProductList.tsx"); const html = renderToStaticMarkup(createElement(ProductList, { products: [{ id: "1", name: "Caneca", cents: 3990, stock: 2 }, { id: "2", name: "Bule", cents: 12000, stock: 0 }] })); assert.match(html, /R\\$\\s?39,90/); assert.match(html, /card/); assert.match(html, /<button class="btn">Comprar/); assert.match(html, /disabled="">Esgotado/); });
test("lista vazia", () => { const { ProductList } = load("src/components/ProductList.tsx"); assert.match(renderToStaticMarkup(createElement(ProductList, { products: [] })), /Nenhum produto/); });
`,
        "prumo.checks.json": checks([
          "test",
          "test",
          "--test",
          "tests/products.test.mjs",
        ]),
      });
      const host = await Host.open(root);
      await host.call("init");
      const found = await host.call("analyze", {
        query:
          "lista de produtos em cards com preço em reais e botão de compra",
      });
      const names = (found.candidates ?? []).join("\n");
      for (const name of ["Button", "Card", "formatCurrency"])
        assert.ok(names.includes(name), `${name} não sugerido: ${names}`);
      assert.ok(!names.includes("slug"), "sugestão sem relação: slug");
      log.reused = ["Button", "Card", "formatCurrency"];
      const before = found.duplicateGroups;
      const goal = "Adicionar lista de produtos com preço e botão de compra";
      await host.call("plan", {
        contract: contract(
          goal,
          [requirement("R1", "Lista, preço, esgotado e vazio", "test")],
          [task("T1", goal, ["src/components/ProductList.tsx"], ["R1"])],
        ),
      });
      await host.deliver(
        "main",
        {
          "src/components/ProductList.tsx": `import { formatCurrency } from "../lib/formatCurrency";
import { Button } from "./Button";
import { Card } from "./Card";

type Product = { id: string; name: string; cents: number; stock: number };
export function ProductList({ products }: { products: Product[] }) {
  if (!products.length) return <p>Nenhum produto disponível.</p>;
  return (
    <section>
      {products.map((p) => (
        <Card key={p.id} title={p.name}>
          <p>{formatCurrency(p.cents)}</p>
          <Button disabled={!p.stock}>{p.stock ? "Comprar" : "Esgotado"}</Button>
        </Card>
      ))}
    </section>
  );
}
`,
        },
        "REUSE",
        "Usa Button, Card e formatCurrency existentes",
        [],
      );
      const after = await host.call("analyze", {});
      assert.equal(after.duplicateGroups, before);
      log.evidence.push(
        ...host.checked,
        `grupos duplicados: ${before} antes, ${after.duplicateGroups} depois`,
      );
      return host;
    },
  },

  C: {
    title: "Correção de defeito com teste de regressão",
    expected:
      "O teste falha antes da correção, a entrega é recusada, e só passa depois de corrigir a causa.",
    async run(root, log) {
      put(root, {
        "src/cart.mjs":
          "export function total(items, discount = 0) {\n  const sum = items.reduce((t, i) => t + i.price * i.qty, 0);\n  return sum - (sum * discount) / 10;\n}\n",
        "tests/cart.test.mjs":
          'import test from "node:test"; import assert from "node:assert/strict"; import { total } from "../src/cart.mjs";\ntest("soma sem desconto", () => assert.equal(total([{ price: 1000, qty: 2 }]), 2000));\n',
        "prumo.checks.json": checks([
          "test",
          "test",
          "--test",
          "tests/cart.test.mjs",
        ]),
      });
      const host = await Host.open(root);
      await host.call("init");
      const goal =
        "Corrigir erro no cálculo do desconto do carrinho: 10% está zerando o total";
      await host.call("plan", {
        contract: contract(
          goal,
          [requirement("R1", "10% de 2000 resulta em 1800", "test")],
          [task("T1", goal, ["src/cart.mjs", "tests/cart.test.mjs"], ["R1"])],
        ),
      });
      const { assignments } = await host.call("build", { actor: "main" });
      put(root, {
        "tests/cart.test.mjs":
          readFileSync(join(root, "tests/cart.test.mjs"), "utf8") +
          'test("desconto é percentual", () => assert.equal(total([{ price: 1000, qty: 2 }], 10), 1800));\n',
      });
      const [red] = await host.check();
      assert.equal(red.passed, false);
      log.failures.push(
        "teste de regressão falhou antes da correção (esperado)",
      );
      put(root, {
        "src/cart.mjs": readFileSync(
          join(root, "src/cart.mjs"),
          "utf8",
        ).replace("/ 10;", "/ 100;"),
      });
      const report = {
        task: "T1",
        lease: assignments[0].lease,
        decision: "EXTEND",
        reason: "O divisor do percentual estava errado",
        evidence: [],
      };
      log.evidence.push(
        "entrega sem validar de novo recusada: " +
          (await host.refused("report", report, /Verificação exigida/)),
      );
      const [green] = await host.check();
      assert.equal(green.passed, true);
      await host.call("report", report);
      log.evidence.push("test: falhou antes, aprovada depois");
      return host;
    },
  },

  D: {
    title: "Interrupção e retomada",
    expected:
      "O servidor é encerrado à força no meio da segunda tarefa. Um novo processo retoma sem refazer a primeira.",
    async run(root, log) {
      const files = ["a.md", "b.md", "c.md"];
      const first = await Host.open(root, "antes");
      await first.call("init");
      await first.call("plan", {
        contract: contract(
          "Escrever três partes do manual em ordem",
          files.map((f, i) => requirement("R" + (i + 1), "Parte em " + f)),
          files.map((f, i) =>
            task("T" + (i + 1), "Escrever " + f, [f], ["R" + (i + 1)], {
              dependsOn: i ? ["T" + i] : [],
            }),
          ),
        ),
      });
      const proof = (n) => [
        { criterion: "R" + n, file: files[n - 1], observation: "Texto pronto" },
      ];
      await first.deliver(
        "main",
        { "a.md": "# A" },
        "CREATE",
        "Novo",
        proof(1),
      );
      const { assignments } = await first.call("build", { actor: "main" });
      put(root, { "b.md": "# B incompl" });
      process.kill(first.transport.pid, "SIGKILL");
      log.failures.push("processo encerrado com T2 reservada (provocado)");

      const host = await Host.open(root, "depois");
      const seen = await host.call("status");
      assert.deepEqual(
        seen.tasks.map((t) => t.state),
        ["DONE", "RUNNING", "PENDING"],
      );
      await host.call("resume");
      log.evidence.push(
        "entrega com a reserva antiga recusada: " +
          (await host.refused(
            "report",
            {
              task: "T2",
              lease: assignments[0].lease,
              decision: "CREATE",
              reason: "Novo",
              evidence: proof(2),
            },
            /./,
          )),
      );
      await host.deliver("main", { "b.md": "# B" }, "CREATE", "Novo", proof(2));
      await host.deliver("main", { "c.md": "# C" }, "CREATE", "Novo", proof(3));
      const { tasks } = await host.call("status", { view: "full" });
      assert.deepEqual(
        tasks.map((t) => t.attempts),
        [1, 2, 1],
      );
      log.evidence.push("tentativas por tarefa: 1, 2, 1 (T1 não foi refeita)");
      return host;
    },
  },

  E: {
    title: "Transferência entre dois adaptadores",
    expected:
      "O trabalho começa pela configuração gerada para o Codex e termina pela do Claude Code, com decisão e evidências preservadas.",
    async run(root, log) {
      await run(process.execPath, [entry, "configure", "all", "--root", root]);
      const toml = readFileSync(join(root, ".codex/config.toml"), "utf8");
      const value = (key) =>
        JSON.parse(new RegExp(`^${key} = (.+)$`, "m").exec(toml)[1]);
      const codex = await Host.open(
        root,
        "codex",
        value("command"),
        value("args"),
      );
      await codex.call("init");
      await codex.call("plan", {
        contract: contract(
          "Documentar a API e depois o exemplo de uso",
          [requirement("R1", "API"), requirement("R2", "Exemplo")],
          [
            task("T1", "Documentar a API", ["docs/api.md"], ["R1"]),
            task("T2", "Escrever exemplo de uso", ["docs/exemplo.md"], ["R2"], {
              dependsOn: ["T1"],
            }),
          ],
        ),
      });
      await codex.call("remember", {
        category: "decision",
        note: "Preços sempre em centavos inteiros",
      });
      await codex.deliver(
        "codex",
        { "docs/api.md": "# API\n\n`GET /preco` devolve centavos." },
        "CREATE",
        "Não havia documentação",
        [
          {
            criterion: "R1",
            file: "docs/api.md",
            observation: "Rota descrita",
          },
        ],
      );
      await codex.call("pause");
      await codex.close();

      const server = JSON.parse(readFileSync(join(root, ".mcp.json"), "utf8"))
        .mcpServers.prumo;
      const claude = await Host.open(
        root,
        "claude-code",
        server.command,
        server.args,
      );
      const { markdown } = await claude.call("handoff");
      assert.match(markdown, /centavos inteiros/);
      assert.match(markdown, /T2/);
      await claude.call("resume");
      const context = await claude.call("context", { task: "T2" });
      assert.match(JSON.stringify(context), /centavos/);
      await claude.deliver(
        "claude",
        { "docs/exemplo.md": "# Exemplo\n\n3990 equivale a R$ 39,90." },
        "CREATE",
        "Segue a decisão registrada",
        [
          {
            criterion: "R2",
            file: "docs/exemplo.md",
            observation: "Exemplo em centavos",
          },
        ],
      );
      log.evidence.push(
        `resumo transferido: ${markdown.length} caracteres`,
        "decisão presente no contexto de T2",
      );
      log.note =
        "Usa as configurações reais dos dois adaptadores com o cliente MCP oficial. Nenhuma sessão de modelo foi aberta.";
      return claude;
    },
  },

  F: {
    title: "Tarefas independentes em paralelo",
    expected:
      "Três tarefas sem arquivos em comum são reservadas juntas; a que divide arquivo espera. Quatro processos entregam sem conflito.",
    async run(root, log) {
      const host = await Host.open(root);
      await host.call("init");
      const parts = ["clientes", "pedidos", "estoque"];
      const plan = {
        contract: contract(
          "Criar três módulos independentes e um índice",
          [...parts, "indice"].map((p, i) => requirement("R" + (i + 1), p)),
          [
            ...parts.map((p, i) =>
              task(
                "T" + (i + 1),
                "Criar módulo " + p,
                [`src/${p}.mjs`],
                ["R" + (i + 1)],
              ),
            ),
            task(
              "T4",
              "Criar índice",
              ["src/index.mjs", "src/clientes.mjs"],
              ["R4"],
            ),
          ],
          { maxAgents: 3 },
        ),
        host: { subagents: true, authorized: true },
      };
      await host.call("plan", plan);
      const { executionMode } = await host.call("status");
      assert.equal(executionMode, "native-subagents");
      const { assignments } = await host.call("build", {
        actor: "main",
        parallel: true,
      });
      assert.deepEqual(assignments.map((a) => a.id).sort(), ["T1", "T2", "T3"]);
      const worker = (a) =>
        new Promise((done, fail) => {
          const file = a.files[0];
          const report = JSON.stringify({
            task: a.id,
            lease: a.lease,
            decision: "CREATE",
            reason: "Módulo novo",
            evidence: [
              {
                criterion: a.id.replace("T", "R"),
                file,
                observation: "Módulo criado",
              },
            ],
          });
          const script = `const fs=require("node:fs"),cp=require("node:child_process");const start=Date.now();fs.mkdirSync("src",{recursive:true});setTimeout(()=>{fs.writeFileSync(${JSON.stringify(file)},"export const nome=1;\\n");const r=cp.spawnSync(process.execPath,[${JSON.stringify(entry)},"report",${JSON.stringify(report)}],{encoding:"utf8"});console.log(JSON.stringify({start,end:Date.now(),status:r.status,err:r.stderr}))},300)`;
          const p = spawn(process.execPath, ["-e", script], { cwd: root });
          let out = "";
          p.stdout.on("data", (d) => (out += d));
          p.on("error", fail);
          p.on("close", () => done(JSON.parse(out)));
        });
      const times = await Promise.all(assignments.map(worker));
      for (const t of times) assert.equal(t.status, 0, t.err);
      const overlap =
        Math.min(...times.map((t) => t.end)) -
        Math.max(...times.map((t) => t.start));
      assert.ok(overlap > 0, "as tarefas não se sobrepuseram");
      await host.deliver(
        "main",
        { "src/index.mjs": 'export * from "./clientes.mjs";\n' },
        "CREATE",
        "Índice novo",
        [{ criterion: "R4", file: "src/index.mjs", observation: "Exporta" }],
      );
      log.agents = 3;
      log.evidence.push(
        `três processos simultâneos por ${overlap} ms, nenhuma entrega perdida`,
        "T4 só foi liberada depois de T1",
      );
      log.note =
        "Os três trabalhadores são processos locais, não agentes de um modelo.";
      return host;
    },
  },

  G: {
    title: "Pedido pequeno",
    expected: "Uma tarefa, nenhum subagente e no máximo duas skills.",
    async run(root, log) {
      put(root, {
        "index.html": "<h1>Bem vindo a loja</h1>",
        "package.json": '{"name":"loja"}',
      });
      const host = await Host.open(root);
      await host.call("init");
      const goal = "Corrigir a grafia do título para Bem-vindo à loja";
      const route = await host.call("route", {
        goal,
        platformSupportsSubagents: true,
        subagentsAuthorized: true,
        maxAgents: 8,
      });
      assert.equal(route.executionMode, "main-only");
      await host.call("plan", { goal });
      const s = await host.call("status", { view: "full" });
      assert.equal(s.tasks.length, 1);
      await host.deliver(
        "main",
        { "index.html": "<h1>Bem-vindo à loja</h1>" },
        "EXTEND",
        "Só o texto do título mudou",
        [
          {
            criterion: "R1",
            file: "index.html",
            observation: "Título corrigido",
          },
        ],
      );
      assert.ok(host.skills.size <= 2, [...host.skills].join());
      log.evidence.push(
        "main-only mesmo com subagentes disponíveis e autorizados",
      );
      return host;
    },
  },

  H: {
    title: "Falha de validação bloqueia a conclusão",
    expected:
      "Prova inexistente, verificação falhando e edição posterior impedem a conclusão.",
    async run(root, log) {
      put(root, {
        "src/idade.mjs": "export const maior = (n) => n > 18;\n",
        "tests/idade.test.mjs":
          'import test from "node:test"; import assert from "node:assert/strict"; import { maior } from "../src/idade.mjs";\ntest("18 anos é maior de idade", () => assert.equal(maior(18), true));\n',
        "prumo.checks.json": checks([
          "test",
          "test",
          "--test",
          "tests/idade.test.mjs",
        ]),
      });
      const host = await Host.open(root);
      await host.call("init");
      await host.call("plan", {
        contract: contract(
          "Validar maioridade e documentar a regra",
          [
            requirement("R1", "18 anos aceito", "test"),
            requirement("R2", "Regra documentada"),
          ],
          [
            task(
              "T1",
              "Validar maioridade e documentar a regra",
              ["src/idade.mjs", "docs/regra.md"],
              ["R1", "R2"],
            ),
          ],
        ),
      });
      const { assignments } = await host.call("build", { actor: "main" });
      const claim = {
        task: "T1",
        lease: assignments[0].lease,
        decision: "EXTEND",
        reason: "Regra existente",
        evidence: [
          { criterion: "R2", file: "docs/regra.md", observation: "Pronto" },
        ],
      };
      const refused = async (what, op, args, why) =>
        log.evidence.push(`${what}: ${await host.refused(op, args, why)}`);
      put(root, { "docs/regra.md": "Maior de idade: 18 anos ou mais." });
      const [failed] = await host.check();
      assert.equal(failed.passed, false);
      log.failures.push("verificação test falhou (provocado)");
      await refused(
        "entrega com verificação falhando",
        "report",
        claim,
        /Verificação exigida: test/,
      );
      await refused(
        "conclusão com tarefa aberta",
        "finish",
        {},
        /pendentes: T1/,
      );
      put(root, { "src/idade.mjs": "export const maior = (n) => n >= 18;\n" });
      assert.ok((await host.check())[0].passed);
      await refused(
        "prova em arquivo que não existe",
        "report",
        {
          ...claim,
          evidence: [{ ...claim.evidence[0], file: "docs/outra.md" }],
        },
        /ausente ou incompatível: R2/,
      );
      await host.call("report", claim);
      await refused("conclusão sem revisão", "finish", {}, /Revisão ausente/);
      await host.call("review", {
        actor: "main",
        observation: "Regra e teste conferidos",
      });
      put(root, { "src/idade.mjs": "export const maior = () => true;\n" });
      await refused(
        "conclusão após editar arquivo aprovado",
        "finish",
        {},
        /pendentes: T1/,
      );
      put(root, { "src/idade.mjs": "export const maior = (n) => n >= 18;\n" });
      const s = await host.call("status");
      if (s.tasks[0].state === "DONE")
        assert.ok((await host.check())[0].passed);
      else
        await host.deliver(
          "main",
          {},
          "EXTEND",
          "Versão aprovada restaurada",
          claim.evidence,
        );
      return host;
    },
  },
};

async function play(id) {
  const { title, expected, run: play } = scenarios[id];
  const root = mkdtempSync(join(tmpdir(), `prumo-cenario-${id}-`));
  const log = { agents: 0, reused: [], failures: [], evidence: [] };
  const started = performance.now();
  let host;
  try {
    host = await play(root, log);
    let s = await host.call("status");
    if (s.stage !== "REVIEWING")
      await host.call("review", {
        actor: "main",
        observation: `Cenário ${id}: requisitos e evidências conferidos pelo roteiro.`,
      });
    await host.call("finish");
    s = await host.call("status", { view: "full" });
    assert.equal(s.stage, "COMPLETED");
    assert.ok(s.requirements.every((r) => r.state === "VERIFIED"));
    return {
      id,
      title,
      expected,
      result: "passou",
      obtained: `${s.stage}, ${s.requirements.length} requisito(s) comprovado(s), modo ${s.executionMode}`,
      durationMs: Math.round(performance.now() - started),
      tasks: s.tasks.length,
      skills: [...host.skills],
      decisions: [...host.decisions],
      responseChars: host.chars,
      ...log,
    };
  } catch (e) {
    return {
      id,
      title,
      expected,
      result: "falhou",
      obtained: String(e?.stack ?? e),
      durationMs: Math.round(performance.now() - started),
      ...log,
    };
  } finally {
    await host?.close().catch(() => {});
    if (values.keep) console.error(id, root);
    else if (existsSync(root))
      rmSync(root, { recursive: true, force: true, maxRetries: 10 });
  }
}

const ids = values.only?.split(",") ?? Object.keys(scenarios);
const results = await Promise.all(ids.map(play));
const text =
  JSON.stringify({ node: process.version, scenarios: results }, null, 2) + "\n";
if (values.out) writeFileSync(values.out, text);
for (const r of results)
  console.log(
    `${r.id} ${r.result.padEnd(7)} ${String(r.durationMs).padStart(6)} ms  ${r.title}` +
      (r.result === "falhou" ? "\n" + r.obtained : ""),
  );
process.exit(results.every((r) => r.result === "passou") ? 0 : 1);
