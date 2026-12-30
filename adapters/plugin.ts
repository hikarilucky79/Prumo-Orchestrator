import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { flows } from "../packages/core/flows.js";
import { skillTemplate } from "./capabilities.js";
import { version } from "../packages/core/version.js";

const catalog = ".claude-plugin/marketplace.json";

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
    "prumo/.claude-plugin/plugin.json": json({
      ...about,
      mcpServers: "./mcp_config.json",
    }),
    "prumo/README.md":
      "# Prumo Orchestrator\n\nAbra a pasta do projeto em um host com acesso ao Node.js e a esta instalação do Prumo. Use /prumo-build para implementar, /prumo-debug para investigar uma falha, /prumo-refator para simplificar ou /prumo-finish para auditar a entrega. As evidências ficam no diretório local .prumo. Verifique os scripts do projeto antes de executá-los.\n",
    "prumo/.codex-plugin/plugin.json": json({
      ...about,
      skills: "./skills/",
      mcpServers: "./mcp_config.json",
      interface: {
        displayName: "Prumo",
        shortDescription: about.description,
        developerName: "Prumo",
        category: "Productivity",
      },
    }),
    "prumo/plugin.json": json({ ...about, displayName: "Prumo" }),
    "prumo/mcp_config.json": json(servers),
    ...Object.fromEntries(
      flows.map((flow) => [
        "prumo/skills/prumo-" + flow + "/SKILL.md",
        skillTemplate(flow).replaceAll(
          "`prumo check --trust`",
          "`" + cli + " check --trust`",
        ),
      ]),
    ),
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
