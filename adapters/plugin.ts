import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { getPromptTemplate } from "./capabilities.js";
import { version } from "../packages/core/version.js";

const catalog = ".claude-plugin/marketplace.json";
const flows = {
  build:
    "Planeja, implementa e valida uma mudança com o Prumo. Use quando o usuário pedir PRUMO BUILD, ou para continuar um plano do Prumo. Não use para pedidos pequenos ou perguntas.",
  finish:
    "Revisa e conclui um plano do Prumo somente com evidências atuais. Use quando o usuário pedir PRUMO FINISH. Não use sem um plano em andamento.",
};

/**
 * One local catalog with one plugin that Claude Code, Codex and Antigravity can
 * install. It points at this installation, so it is only valid on this machine.
 */
export function writePlugin(target: string, entry: string) {
  const cli = `node "${entry.replaceAll("\\", "/")}"`;
  const about = {
    name: "prumo",
    version,
    description:
      "Planos, evidências e retomada para mudanças de código, no seu computador",
    author: { name: "Prumo Orchestrator contributors" },
    license: "MIT",
  };
  const servers = {
    mcpServers: {
      prumo: { command: process.execPath, args: [entry, "mcp", "--global"] },
    },
  };
  const skill = (flow: "build" | "finish") => {
    const { text } = getPromptTemplate(flow, {
      goal: "o que o usuário pediu junto com este comando",
      root: "a pasta aberta neste ambiente",
    });
    return (
      `---\nname: prumo-${flow}\ndescription: ${flows[flow]}\n---\n\n` +
      text
        .replace(
          "## Regras\n\n",
          "## Regras\n\n- Se uma ferramenta pedir `root`, envie em todas as chamadas o caminho completo do projeto.\n",
        )
        .replaceAll("`prumo check --trust`", "`" + cli + " check --trust`")
    );
  };
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  const files: Record<string, string> = {
    [catalog]: json({
      name: "prumo",
      owner: about.author,
      metadata: { description: "Catálogo local do Prumo Orchestrator" },
      plugins: [
        {
          name: "prumo",
          source: "./prumo",
          description: about.description,
        },
      ],
    }),
    "prumo/.claude-plugin/plugin.json": json(about),
    "prumo/.codex-plugin/plugin.json": json({
      ...about,
      skills: "./skills/",
      mcpServers: "./.mcp.json",
      interface: {
        displayName: "Prumo",
        shortDescription: about.description,
        developerName: "Prumo",
        category: "Productivity",
      },
    }),
    "prumo/plugin.json": json({ ...about, displayName: "Prumo" }),
    "prumo/.mcp.json": json(servers),
    "prumo/mcp_config.json": json(servers),
    "prumo/skills/prumo-build/SKILL.md": skill("build"),
    "prumo/skills/prumo-finish/SKILL.md": skill("finish"),
  };
  if (existsSync(target) && readdirSync(target).length) {
    const own = join(target, catalog);
    if (
      !existsSync(own) ||
      (JSON.parse(readFileSync(own, "utf8")) as { name?: string }).name !==
        "prumo"
    )
      throw Error("A pasta de destino já tem outros arquivos: " + target);
    rmSync(join(target, "prumo"), { recursive: true, force: true });
  }
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(target, path)), { recursive: true });
    writeFileSync(join(target, path), content);
  }
  return {
    marketplace: target,
    plugin: join(target, "prumo"),
    version,
    files: Object.keys(files),
  };
}
