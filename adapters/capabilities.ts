import { flows, descriptions, type Flow } from "../packages/core/flows.js";
import { existsSync, readFileSync } from "node:fs";
import { arch, platform, release } from "node:os";
import { delimiter, join } from "node:path";
import { spawnSync } from "node:child_process";
import { base, version } from "../packages/core/version.js";

export type SupportLevel =
  "implemented" | "tested" | "experimental" | "unsupported";

export type HostId =
  "codex" | "claude-code" | "antigravity" | "chatgpt" | "mcp";

export type CapabilityKey =
  | "mcpStdio"
  | "skills"
  | "instructions"
  | "rules"
  | "hooks"
  | "subagents"
  | "fourPromptCommands"
  | "manifest";

export interface CapabilityEntry {
  level: SupportLevel;
  note: string;
}

export interface CompatibilityRow {
  host: HostId;
  displayName: string;
  overall: SupportLevel;
  capabilities: Record<CapabilityKey, CapabilityEntry>;
  configPaths: string[];
  evidence: string[];
  limitations: string[];
}

export interface BinaryStatus {
  available: boolean;
  path: string | null;
}

export interface ToolVersionStatus {
  available: boolean;
  version: string | null;
}

export interface EnvironmentInfo {
  node: {
    version: string;
    major: number;
    minor: number;
    supported: boolean;
    execPath: string;
  };
  os: {
    platform: string;
    release: string;
    arch: string;
  };
  pnpm: ToolVersionStatus;
  git: ToolVersionStatus;
  clients: {
    codex: BinaryStatus;
    claude: BinaryStatus;
  };
  checkedAt: string;
}

export interface PromptTemplate {
  id: `prumo-${Flow}`;
  title: string;
  steps: string[];
  text: string;
}

export interface AdapterBundleFile {
  relativePath: string;
  format: "toml" | "json" | "markdown";
  content: string;
  mergeStrategy: "merge" | "create-only" | "review";
}

export interface AdapterBundle {
  host: HostId;
  overall: SupportLevel;
  files: AdapterBundleFile[];
  mcpConfig: unknown;
  prompts: Record<Flow, PromptTemplate>;
  notes: string[];
}

export const hostIds: readonly HostId[] = [
  "codex",
  "claude-code",
  "antigravity",
  "chatgpt",
  "mcp",
];

function isHostId(value: string): value is HostId {
  return (hostIds as readonly string[]).includes(value);
}

const template = (path: string) =>
  readFileSync(join(base, "adapters", path), "utf8").replaceAll("\r\n", "\n");

function findOnPath(name: string): BinaryStatus {
  const envPath = process.env.PATH ?? "";
  if (!envPath) return { available: false, path: null };
  const dirs = envPath.split(delimiter).filter(Boolean);
  const candidates =
    process.platform === "win32"
      ? [name + ".exe", name + ".cmd", name + ".ps1", name + ".bat", name]
      : [name];
  for (const dir of dirs) {
    for (const candidate of candidates) {
      const fullPath = join(dir, candidate);
      if (existsSync(fullPath)) {
        return { available: true, path: fullPath };
      }
    }
  }
  return { available: false, path: null };
}

function readVersion(command: string, args: string[]): ToolVersionStatus {
  const found = findOnPath(command);
  if (!found.available || !found.path) {
    return { available: false, version: null };
  }
  try {
    const isScript =
      process.platform === "win32" && /\.(cmd|bat|ps1)$/i.test(found.path);
    const result = isScript
      ? spawnSync(
          "cmd.exe",
          ["/d", "/s", "/c", `${command} ${args.join(" ")}`],
          {
            encoding: "utf8",
            timeout: 2500,
            windowsHide: true,
          },
        )
      : spawnSync(found.path, args, {
          encoding: "utf8",
          timeout: 2500,
          windowsHide: true,
        });
    if (result.status !== 0) {
      return { available: true, version: null };
    }
    const output = (result.stdout || "").trim().split(/\r?\n/)[0]?.trim();
    return { available: true, version: output || null };
  } catch {
    return { available: true, version: null };
  }
}

export function isSupportedNodeVersion(version: string): boolean {
  const clean = version.replace(/^v/, "");
  const parts = clean.split(".");
  const major = Number.parseInt(parts[0] ?? "0", 10);
  const minor = Number.parseInt(parts[1] ?? "0", 10);
  return (major === 24 && minor >= 12) || major === 26;
}

export function compatibilityMatrix(): CompatibilityRow[] {
  return [
    {
      host: "codex",
      displayName: "OpenAI Codex CLI",
      overall: "implemented",
      capabilities: {
        mcpStdio: {
          level: "implemented",
          note: "Bloco [mcp_servers.prumo] para .codex/config.toml (projeto confiável).",
        },
        skills: {
          level: "implemented",
          note: "Quatro skills de projeto em .agents/skills e catálogo interno sob demanda.",
        },
        instructions: {
          level: "implemented",
          note: "Snippet pronto para mesclar em AGENTS.md sem sobrescrever regras locais.",
        },
        rules: {
          level: "unsupported",
          note: "Codex usa AGENTS.md em vez de diretório separado de regras.",
        },
        hooks: {
          level: "experimental",
          note: "Hooks existem no host, mas não são habilitados automaticamente pelo Prumo.",
        },
        subagents: {
          level: "experimental",
          note: "Delegação nativa depende da versão do Codex, política do workspace e autorização.",
        },
        fourPromptCommands: {
          level: "implemented",
          note: "Bloco em AGENTS.md aponta para os prompts MCP.",
        },
        manifest: {
          level: "implemented",
          note: "plugin.json portátil compatível na raiz do repositório.",
        },
      },
      configPaths: [".codex/config.toml", "AGENTS.md", "plugin.json"],
      evidence: [
        "Codex CLI 0.178.0 reconheceu o servidor stdio em um projeto descartável com CODEX_HOME isolado.",
        "Codex CLI 0.178.0 leu a configuração gerada: `codex mcp list` e `codex mcp get prumo`.",
        "Gravação, atualização e remoção cobertas em tests/install.test.ts.",
      ],
      limitations: [
        "Nenhuma sessão nativa interativa do Codex CLI foi executada nesta validação.",
        "Configuração de projeto .codex/config.toml exige workspace marcado como confiável.",
        "Hooks automáticos e subagentes nativos não são ativados por padrão.",
      ],
    },
    {
      host: "claude-code",
      displayName: "Claude Code",
      overall: "implemented",
      capabilities: {
        mcpStdio: {
          level: "implemented",
          note: 'Entrada mcpServers.prumo com type: "stdio" para .mcp.json.',
        },
        skills: {
          level: "implemented",
          note: "Disponíveis pelo plugin local ou pelos comandos do projeto.",
        },
        instructions: {
          level: "implemented",
          note: "Snippet pronto para mesclar em CLAUDE.md.",
        },
        rules: {
          level: "implemented",
          note: "Bloco em CLAUDE.md. Nenhum arquivo em .claude/rules/ é criado.",
        },
        hooks: {
          level: "experimental",
          note: "Não habilitados automaticamente; documentados para revisão manual.",
        },
        subagents: {
          level: "implemented",
          note: "Três agentes de leitura e teste em .claude/agents/. O uso exige autorização.",
        },
        fourPromptCommands: {
          level: "implemented",
          note: "Quatro comandos em .claude/commands/.",
        },
        manifest: {
          level: "tested",
          note: "Validado localmente com `claude plugin validate --strict .`.",
        },
      },
      configPaths: [
        ".claude-plugin/plugin.json",
        ".mcp.json",
        "CLAUDE.md",
        ...flows.map((f) => ".claude/commands/prumo-" + f + ".md"),
        ".claude/agents/",
      ],
      evidence: [
        "Manifesto aprovado por `claude plugin validate --strict .` (apenas aviso opcional de ícone).",
        "O validador estrito do Claude Code 2.1.358 reconheceu as quatro skills e o servidor do plugin gerado.",
        "Claude Code 2.1.358 leu o servidor: `claude mcp get prumo` (aguardando a aprovação do usuário).",
        "Comandos e agentes gerados aprovados por `claude plugin validate`.",
        "Gravação, atualização e remoção cobertas em tests/install.test.ts.",
      ],
      limitations: [
        "Nenhuma sessão nativa interativa do Claude Code foi executada nesta validação.",
        "Hooks permanecem desativados por padrão.",
        "O aviso ICON_MISSING é opcional para publicação em diretório externo.",
      ],
    },
    {
      host: "antigravity",
      displayName: "Google Antigravity",
      overall: "implemented",
      capabilities: {
        mcpStdio: {
          level: "implemented",
          note: "Bloco mcpServers.prumo para revisão manual no caminho mcp_config.json da edição instalada.",
        },
        skills: {
          level: "implemented",
          note: "Quatro skills de projeto em .agents/skills e catálogo interno sob demanda.",
        },
        instructions: {
          level: "implemented",
          note: "Regra estruturada em adapters/antigravity/rules/prumo.md.",
        },
        rules: {
          level: "implemented",
          note: "Template pronto para .agents/rules/prumo.md.",
        },
        hooks: {
          level: "experimental",
          note: "Existem no host, mas nada é instalado.",
        },
        subagents: {
          level: "experimental",
          note: "Depende da edição, política e autorização explícita; não presume comando de swarm ou cota.",
        },
        fourPromptCommands: {
          level: "implemented",
          note: "Fluxos dos quatro comandos incluídos nas regras e prompts MCP.",
        },
        manifest: {
          level: "implemented",
          note: "Manifesto portátil plugin.json na raiz.",
        },
      },
      configPaths: ["plugin.json", "mcp_config.json", ".agents/rules/prumo.md"],
      evidence: [
        "Gravação, atualização e remoção cobertas em tests/install.test.ts.",
        "agy plugin validate --strict reconheceu quatro skills e um servidor no plugin gerado.",
        "O trecho gerado usa o formato de mcp_config.json, distinto do mcp.json portátil.",
      ],
      limitations: [
        "Nenhuma conversa com modelo foi executada no Antigravity nesta validação.",
        "Não altera automaticamente ~/.gemini/config/mcp_config.json.",
        "A janela do aplicativo não foi aberta; os testes usaram o agy pelo terminal.",
      ],
    },
    {
      host: "chatgpt",
      displayName: "ChatGPT Desktop (Local MCP)",
      overall: "experimental",
      capabilities: {
        mcpStdio: {
          level: "experimental",
          note: "MCP stdio depende de pacote local no ChatGPT Desktop; web custom MCP exige outro transporte.",
        },
        skills: {
          level: "experimental",
          note: "Suporte varia conforme plano, cliente desktop e política da conta.",
        },
        instructions: {
          level: "implemented",
          note: "Bloco manual de instruções INSTRUCTIONS.md com fluxos dos quatro comandos.",
        },
        rules: {
          level: "unsupported",
          note: "Sem arquivo local de regras equivalente garantido.",
        },
        hooks: {
          level: "unsupported",
          note: "Sem suporte garantido a hooks locais no ChatGPT.",
        },
        subagents: {
          level: "unsupported",
          note: "Sem delegação nativa garantida para subagentes locais.",
        },
        fourPromptCommands: {
          level: "implemented",
          note: "Instruções manuais em INSTRUCTIONS.md.",
        },
        manifest: {
          level: "experimental",
          note: "Par plugin.json + mcp.json gerado separadamente para empacotamento local experimental.",
        },
      },
      configPaths: ["plugin.json", "mcp.json", "INSTRUCTIONS.md"],
      evidence: [
        "Gravação, atualização e remoção cobertas em tests/install.test.ts.",
        "Requisitos separados de desktop vs web separados por produto.",
      ],
      limitations: [
        "Integração explicitamente experimental — não testada em sessão real do ChatGPT Desktop.",
        "Sem servidor HTTP remoto, túnel, publicação automática, hooks ou subagentes.",
        "Caminhos absolutos gerados valem apenas para a máquina local selecionada.",
      ],
    },
    {
      host: "mcp",
      displayName: "MCP Stdio (Genérico)",
      overall: "tested",
      capabilities: {
        mcpStdio: {
          level: "tested",
          note: "Negociação stdio e chamadas de ferramentas validadas com @modelcontextprotocol/sdk.",
        },
        skills: {
          level: "tested",
          note: "Catálogo de metadados e procedimentos sob demanda.",
        },
        instructions: {
          level: "implemented",
          note: "Instruções entregues via prompts MCP e Handoff Markdown.",
        },
        rules: {
          level: "unsupported",
          note: "Regras de workspace dependem do host conectado.",
        },
        hooks: {
          level: "unsupported",
          note: "Protocolo MCP local não registra hooks de shell no host.",
        },
        subagents: {
          level: "unsupported",
          note: "Orquestração nativa de subagentes pertence ao cliente MCP.",
        },
        fourPromptCommands: {
          level: "implemented",
          note: "Quatro prompts e quatro ferramentas homônimas.",
        },
        manifest: {
          level: "unsupported",
          note: "Clientes genéricos recebem comando e argumentos diretamente.",
        },
      },
      configPaths: ["dist/apps/cli/index.js mcp --root <projeto>"],
      evidence: [
        "tests/protocol.test.ts testa Client + StdioClientTransport em fluxo completo.",
      ],
      limitations: [
        "Stdout é exclusivo do transporte JSON-RPC stdio.",
        "Execução de scripts (`check --trust`) não é exposta via MCP.",
      ],
    },
  ];
}

export function detectEnvironment(): EnvironmentInfo {
  const version = process.versions.node;
  const parts = version.split(".");
  const major = Number.parseInt(parts[0] ?? "0", 10);
  const minor = Number.parseInt(parts[1] ?? "0", 10);
  return {
    node: {
      version: "v" + version,
      major,
      minor,
      supported: isSupportedNodeVersion(version),
      execPath: process.execPath,
    },
    os: {
      platform: platform(),
      release: release(),
      arch: arch(),
    },
    pnpm: readVersion("pnpm", ["--version"]),
    git: readVersion("git", ["--version"]),
    clients: {
      codex: findOnPath("codex"),
      claude: findOnPath("claude"),
    },
    checkedAt: new Date().toISOString(),
  };
}

function extractSteps(markdown: string): string[] {
  const steps: string[] = [];
  for (const line of markdown.split("\n")) {
    const match = /^\d+\.\s+\*\*([^*]+)\*\*/.exec(line.trim());
    if (match?.[1]) {
      steps.push(match[1].trim());
    }
  }
  return steps;
}

export function getPromptTemplate(
  flow: Flow,
  vars?: { goal?: string; root?: string },
): PromptTemplate {
  if (!flows.includes(flow)) throw Error("Fluxo desconhecido");
  const filename = "prumo-" + flow + ".md";
  const filePath = join(base, "prompts", filename);
  if (!existsSync(filePath)) {
    throw Error("Template de prompt ausente: " + filename);
  }
  const raw = [filePath, join(base, "prompts/common.md")]
    .map((f) => readFileSync(f, "utf8").replaceAll("\r\n", "\n"))
    .join("\n");
  const goal = vars?.goal?.trim() || "<descreva o objetivo>";
  const root = vars?.root?.trim() || "<caminho do projeto>";
  const text = raw.replace(/{{(GOAL|ROOT|FLOW)}}/g, (_, key) =>
    key === "GOAL" ? goal : key === "FLOW" ? flow : root,
  );
  return {
    id: `prumo-${flow}`,
    title: descriptions[flow],
    steps: extractSteps(raw),
    text,
  };
}

const unknownHost = () =>
  Error("Host: codex | claude-code | antigravity | chatgpt | mcp");

export function mcpConfig(host: string, entry: string, root: string): unknown {
  const server = {
    command: process.execPath,
    args: [entry, "mcp", "--root", root],
  };
  switch (host) {
    case "codex":
      return (
        "[mcp_servers.prumo]\ncommand = " +
        JSON.stringify(server.command) +
        "\nargs = " +
        JSON.stringify(server.args)
      );
    case "claude-code":
      return { mcpServers: { prumo: { type: "stdio", ...server } } };
    case "antigravity":
      return { mcpServers: { prumo: server } };
    case "chatgpt":
      return {
        "plugin.json": {
          $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
          name: "prumo",
          version,
          description: "Local project workflow via MCP",
        },
        "mcp.json": {
          $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
          mcpServers: { prumo: { type: "stdio", ...server } },
        },
      };
    case "mcp":
      return server;
    default:
      throw unknownHost();
  }
}

type Strategy = AdapterBundleFile["mergeStrategy"];
const text = (
  relativePath: string,
  content: string,
  mergeStrategy: Strategy,
): AdapterBundleFile => ({
  relativePath,
  format: relativePath.endsWith(".toml") ? "toml" : "markdown",
  content,
  mergeStrategy,
});
const data = (
  relativePath: string,
  value: unknown,
  mergeStrategy: Strategy,
): AdapterBundleFile => ({
  relativePath,
  format: "json",
  content: JSON.stringify(value, null, 2) + "\n",
  mergeStrategy,
});

export function skillTemplate(flow: Flow) {
  const { text } = getPromptTemplate(flow, {
    goal: "pedido do usuário junto ao comando",
    root: "pasta aberta no ambiente",
  });
  return `---\nname: prumo-${flow}\ndescription: ${descriptions[flow]}\n---\n\n${text}`;
}
function claudeCommand(flow: Flow) {
  const description = descriptions[flow],
    hint = "[objetivo]";
  const prompt = getPromptTemplate(flow, {
    goal: "$ARGUMENTS",
    root: "pasta atual",
  });
  return `---\ndescription: ${description} com o Prumo\nargument-hint: "${hint}"\n---\n\n${prompt.text}`;
}

/** Files and notes of each host. `configure` applies exactly this list. */
function hostFiles(
  host: HostId,
  config: unknown,
): Pick<AdapterBundle, "files" | "notes"> {
  switch (host) {
    case "codex":
      return {
        files: [
          text(
            ".codex/config.toml",
            `# prumo:start\n${config as string}\n# prumo:end\n`,
            "merge",
          ),
          ...flows.map((f) =>
            text(
              ".agents/skills/prumo-" + f + "/SKILL.md",
              skillTemplate(f),
              "create-only",
            ),
          ),
          text("AGENTS.md", template("codex/AGENTS.snippet.md"), "merge"),
        ],
        notes: [
          "O Codex só carrega .codex/config.toml em projetos marcados como confiáveis.",
        ],
      };
    case "claude-code":
      return {
        files: [
          data(".mcp.json", config, "merge"),
          text("CLAUDE.md", template("claude-code/CLAUDE.snippet.md"), "merge"),
          ...flows.map((flow) =>
            text(
              `.claude/commands/prumo-${flow}.md`,
              claudeCommand(flow),
              "create-only",
            ),
          ),
          ...["architect", "reviewer", "qa"].map((role) =>
            text(
              `.claude/agents/prumo-${role}.md`,
              template(`claude-code/agents/prumo-${role}.md`),
              "create-only",
            ),
          ),
        ],
        notes: [
          "O Claude Code pede aprovação do servidor na primeira vez que abre o projeto.",
          "Nenhum hook é instalado.",
        ],
      };
    case "antigravity":
      return {
        files: [
          ...flows.map((f) =>
            text(
              ".agents/skills/prumo-" + f + "/SKILL.md",
              skillTemplate(f),
              "create-only",
            ),
          ),
          text(
            ".agents/rules/prumo.md",
            template("antigravity/rules/prumo.md"),
            "create-only",
          ),
          data(
            ".prumo-integration/antigravity/mcp_config.snippet.json",
            config,
            "review",
          ),
        ],
        notes: [
          "Copie o servidor prumo do snippet para o mcp_config.json do Antigravity. O arquivo global não é alterado.",
        ],
      };
    case "chatgpt": {
      const files = config as Record<string, unknown>;
      const dir = ".prumo-integration/chatgpt/";
      return {
        files: [
          ...flows.map((f) =>
            text(
              dir + "skills/prumo-" + f + "/SKILL.md",
              skillTemplate(f),
              "create-only",
            ),
          ),
          data(dir + "plugin.json", files["plugin.json"], "review"),
          data(dir + "mcp.json", files["mcp.json"], "review"),
          text(
            dir + "INSTRUCTIONS.md",
            template("chatgpt/INSTRUCTIONS.md"),
            "create-only",
          ),
        ],
        notes: [
          "Experimental: MCP local só se aplica ao aplicativo de computador. O MCP personalizado remoto requer conexão separada.",
        ],
      };
    }
    case "mcp":
      return {
        files: [data(".prumo-integration/mcp/server.json", config, "review")],
        notes: ["Use command e args no seu cliente MCP com transporte stdio."],
      };
  }
}

export function adapterBundle(
  host: string,
  entry: string,
  root: string,
): AdapterBundle {
  if (!isHostId(host)) throw unknownHost();
  const config = mcpConfig(host, entry, root);
  return {
    host,
    overall: compatibilityMatrix().find((row) => row.host === host)!.overall,
    mcpConfig: config,
    prompts: Object.fromEntries(
      flows.map((f) => [f, getPromptTemplate(f, { root })]),
    ) as Record<Flow, PromptTemplate>,
    ...hostFiles(host, config),
  };
}
