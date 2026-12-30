#!/usr/bin/env node
import {
  readFileSync,
  realpathSync,
  existsSync,
  mkdirSync,
  lstatSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";
import {
  commands,
  contract,
  type Operation,
} from "../../packages/core/schema.js";
import { describeError, id, line, read } from "../../packages/core/safety.js";
import { version } from "../../packages/core/version.js";

const usage: [string, string][] = [
  ["init", "Cria a memória local do projeto em .prumo/"],
  ["doctor", "Mostra versões, perfil ativo e verificações configuradas"],
  ["profile [ECONOMY|BALANCED|MAXIMUM]", "Consulta ou troca o perfil de uso"],
  ["analyze [TERMOS]", "Indexa o projeto e procura código reutilizável"],
  ["plan OBJETIVO | --file plan.json", "Cria um plano simples ou completo"],
  ["plan ... --subagents --authorized", "Informa que o host pode delegar"],
  ["route [OBJETIVO]", "Indica modo de execução, agentes e skills"],
  ["status [--view compact]", "Mostra o andamento"],
  ["build [--actor ID] [--parallel]", "Reserva as próximas tarefas"],
  ["report --file report.json", "Registra evidências ou erro da reserva"],
  ["check --trust", "Executa as verificações de prumo.checks.json"],
  ["review OBSERVAÇÃO [--actor ID]", "Registra a revisão"],
  ["optimize TAREFA MOTIVO", "Reabre uma tarefa concluída"],
  ["finish", "Conclui se todas as evidências forem atuais"],
  ["pause | cancel | handoff", "Pausa, cancela ou resume para outro ambiente"],
  ["resume [--extra-attempts N]", "Retoma após pausa, queda ou falha"],
  ["context [TAREFA] [--budget N]", "Arquivos e linhas relevantes"],
  ["skills [NOME] | agents | workflows [ID]", "Consulta os catálogos"],
  ["remember CATEGORIA TEXTO", "Grava decision, conventions ou architecture"],
  ["replan --file replan.json", "Ajusta uma tarefa pendente"],
  ["prompts [build|finish]", "Mostra os dois prompts oficiais"],
  ["capabilities", "Matriz de compatibilidade e ambiente"],
  [
    "configure HOST|all [--dry-run] [--force]",
    "Conecta um ambiente ao projeto",
  ],
  ["unconfigure [--dry-run] [--remove-memory]", "Desfaz a conexão, com backup"],
  ["adapter HOST [--bundle]", "Só mostra a configuração, sem gravar"],
  ["dashboard [--port 4317] [--demo]", "Abre o painel local"],
  ["plugin PASTA", "Gera o plugin para Claude Code, Codex e Antigravity"],
  ["mcp [--global]", "Inicia o servidor MCP em stdio"],
  ["schema", "Esquema JSON do contrato"],
  ["import-skill DIR --trust", "Importa uma skill revisada"],
  ["library FILE --trust", "Registra bibliotecas aprovadas"],
  ["worktree TAREFA --trust", "Cria uma cópia Git isolada da tarefa"],
];
const help = () =>
  `Prumo Orchestrator ${version}\n\nUso: prumo COMANDO [opções]\n\n` +
  usage.map(([c, d]) => "  " + c.padEnd(44) + d).join("\n") +
  "\n\nOpções gerais:\n" +
  "  --root DIR     Projeto alvo (padrão: pasta atual)\n" +
  "  --file JSON    Lê os argumentos de um arquivo dentro do projeto\n" +
  "  --version      Mostra a versão\n\n" +
  "Argumentos também podem ser um objeto JSON. A saída é JSON.\n";

function json(text: string, origin: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw Error(
      "JSON inválido em " +
        origin +
        ". No PowerShell, prefira --file com um arquivo dentro do projeto.",
    );
  }
}

async function main() {
  const {
    positionals: [op, param, ...more],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      root: { type: "string" },
      file: { type: "string" },
      actor: { type: "string" },
      parallel: { type: "boolean" },
      trust: { type: "boolean" },
      bundle: { type: "boolean" },
      adapt: { type: "boolean" },
      goal: { type: "string" },
      files: { type: "string" },
      "max-agents": { type: "string" },
      subagents: { type: "boolean" },
      authorized: { type: "boolean" },
      port: { type: "string" },
      demo: { type: "boolean" },
      global: { type: "boolean" },
      "dry-run": { type: "boolean" },
      force: { type: "boolean" },
      "remove-memory": { type: "boolean" },
      view: { type: "string" },
      budget: { type: "string" },
      "extra-attempts": { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (values.version) return version;
  if (!op || op === "help" || values.help) return help();
  const target = values.root ?? process.cwd();
  if (!existsSync(target)) throw Error("Pasta não encontrada: " + target);
  const root = realpathSync.native(target);
  if (op === "mcp")
    return (await import("../../packages/mcp-server/index.js")).serve(
      values.global ? undefined : root,
    );
  if (op === "plugin") {
    if (!param) throw Error("Informe a pasta de destino: prumo plugin PASTA");
    const { writePlugin } = await import("../../adapters/plugin.js");
    return writePlugin(resolve(param), fileURLToPath(import.meta.url));
  }
  if (op === "dashboard") {
    const port = values.port ? Number(values.port) : 4317;
    if (!Number.isInteger(port) || port < 0 || port > 65535)
      throw Error("Porta inválida: " + values.port);
    const { startDashboardServer } = await import("../dashboard/server.js");
    const server = await startDashboardServer({
      root,
      port,
      demo: Boolean(values.demo),
    });
    console.log(
      JSON.stringify(
        {
          url: server.url,
          port: server.port,
          mode: values.demo ? "demo" : "production",
          root,
        },
        null,
        2,
      ),
    );
    await new Promise<void>((resolve) => {
      const shutdown = () => {
        void server.close().finally(resolve);
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    });
    return undefined;
  }
  if (op === "schema") return z.toJSONSchema(contract, { io: "input" });
  if (op === "adapter") {
    const { adapter, adapterBundle } = await import("../../adapters/index.js");
    const host = param ?? "mcp";
    const entry = fileURLToPath(import.meta.url);
    return values.bundle
      ? adapterBundle(host, entry, root)
      : adapter(host, entry, root);
  }
  if (op === "configure" || op === "unconfigure") {
    const { configure, unconfigure } = await import("../../adapters/index.js");
    const entry = fileURLToPath(import.meta.url);
    const dryRun = !!values["dry-run"];
    if (op === "unconfigure")
      return unconfigure(root, entry, {
        dryRun,
        memory: !!values["remove-memory"],
      });
    if (!param)
      throw Error(
        "Informe codex, claude-code, antigravity, chatgpt, mcp ou all",
      );
    return configure(root, param, entry, { dryRun, force: !!values.force });
  }
  if (
    ["check", "import-skill", "library", "worktree"].includes(op) &&
    !values.trust
  )
    throw Error("Revise o conteúdo local antes de usar --trust");
  if (op === "check") {
    const { runChecks } = await import("../../packages/core/quality.js");
    const results = await runChecks(root);
    if (
      results.some((c) => (!c.passed && c.required) || c.detail === "cancelled")
    )
      process.exitCode = 1;
    return results;
  }
  const { dispatch } = await import("../../packages/core/engine.js");
  const { transaction, event } = await import("../../packages/core/store.js");
  const { importSkill } = await import("../../packages/core/planner.js");
  if (op === "import-skill" && param)
    return transaction(root, false, (s) => {
      const skill = importSkill(realpathSync.native(param), s.imports);
      s.imports.push(skill);
      event(s, "import", skill.meta.name);
      return skill.meta;
    });
  if (op === "library" && param)
    return transaction(root, false, (s) => {
      const entry = z.strictObject({
        name: id,
        license: z.enum([
          "MIT",
          "Apache-2.0",
          "BSD-3-Clause",
          "ISC",
          "CC0-1.0",
        ]),
        source: line,
        description: line,
      });
      const list = z
        .array(entry)
        .max(500)
        .parse(JSON.parse(readFileSync(param, "utf8")));
      s.library = list;
      event(s, "library", String(list.length));
      return list;
    });
  if (op === "worktree" && param)
    return transaction(root, false, (s) => {
      const task = id.parse(param);
      if (!s.jobs.some((j) => j.id === task && j.state === "RUNNING"))
        throw Error("Reserve a tarefa antes de isolar");
      const parent = join(root, ".prumo", "worktrees");
      if (!existsSync(parent)) mkdirSync(parent);
      if (lstatSync(parent).isSymbolicLink() || existsSync(join(parent, task)))
        throw Error("Destino inválido ou ocupado");
      const target = join(parent, task);
      execFileSync("git", ["worktree", "add", "--detach", target, "HEAD"], {
        cwd: root,
        windowsHide: true,
      });
      event(s, "worktree", task);
      return { target };
    });
  if (!Object.hasOwn(commands, op))
    throw Error(`Comando desconhecido: ${op}. Veja prumo help.`);
  const args = values.file
    ? json(read(root, values.file), values.file)
    : param?.startsWith("{")
      ? json(param, "argumento")
      : {};
  const text = param?.startsWith("{") ? undefined : param;
  if (values.view) args.view = values.view;
  if (op === "plan") {
    const host =
      values.subagents || values.authorized
        ? {
            host: {
              subagents: !!values.subagents,
              authorized: !!values.authorized,
            },
          }
        : {};
    if ("requirements" in args)
      return dispatch(root, op, { contract: args, ...host });
    Object.assign(args, host);
    if (text) args.goal = [text, ...more].join(" ");
    else if (values.goal) args.goal = values.goal;
  }
  if (op === "build" || op === "review")
    args.actor = values.actor ?? args.actor ?? "main";
  if (op === "build" && values.parallel) args.parallel = true;
  if (op === "review" && text) args.observation = [text, ...more].join(" ");
  if (op === "remember" && text)
    Object.assign(args, { category: text, note: more.join(" ") });
  if (op === "optimize" && text)
    Object.assign(args, { task: text, reason: more.join(" ") });
  if (op === "analyze" && text) args.query = [text, ...more].join(" ");
  if (op === "skills" && text) args.name = text;
  if (op === "workflows") {
    if (text) args.id = text;
    if (values.adapt) args.adapt = true;
    if (values.goal) args.goal = values.goal;
  }
  if (op === "route") {
    if (text) args.goal = [text, ...more].join(" ");
    if (values.goal) args.goal = values.goal;
    if (values.files)
      args.files = values.files
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);
    if (values["max-agents"]) args.maxAgents = Number(values["max-agents"]);
    if (values.subagents) args.platformSupportsSubagents = true;
    if (values.authorized) args.subagentsAuthorized = true;
  }
  if (op === "prompts") {
    if (text) args.flow = text;
    if (values.goal) args.goal = values.goal;
  }
  if (op === "profile" && text) args.name = text.toUpperCase();
  if (op === "context") {
    if (text) args.task = text;
    if (values.budget) args.budget = Number(values.budget);
  }
  if (op === "resume" && values["extra-attempts"])
    args.extraAttempts = Number(values["extra-attempts"]);
  return dispatch(root, op as Operation, args);
}
try {
  const out = await main();
  if (out !== undefined)
    console.log(typeof out === "string" ? out : JSON.stringify(out, null, 2));
} catch (e) {
  console.error(JSON.stringify({ error: describeError(e) }));
  process.exitCode = 1;
}
