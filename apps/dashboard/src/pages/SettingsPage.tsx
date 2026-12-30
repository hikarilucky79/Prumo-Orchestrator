import { FlaskConical } from "lucide-react";
import type {
  CompatibilityRow,
  DashboardSnapshot,
  SupportLevel,
} from "../types";
import {
  formatDateTime,
  normalizeArray,
  supportLabel,
  supportTone,
} from "../lib/format";
import { Badge, Panel, PanelHeader, StatTile } from "../components/ui";

const CAP_KEYS = [
  { key: "mcpStdio", label: "MCP stdio" },
  { key: "skills", label: "Skills" },
  { key: "instructions", label: "Instruções" },
  { key: "rules", label: "Regras" },
  { key: "hooks", label: "Hooks" },
  { key: "subagents", label: "Subagentes" },
  { key: "twoPromptCommands", label: "Prompts" },
  { key: "manifest", label: "Manifesto" },
] as const;

function getCapLevel(row: CompatibilityRow, key: string): SupportLevel {
  const fromMap = row.capabilities?.[key];
  if (typeof fromMap === "string") return fromMap;
  if (fromMap && typeof fromMap === "object" && "level" in fromMap) {
    return fromMap.level;
  }
  const direct = (row as unknown as Record<string, unknown>)[key];
  if (
    direct === "implemented" ||
    direct === "tested" ||
    direct === "experimental" ||
    direct === "unsupported"
  ) {
    return direct;
  }
  return "unsupported";
}

const names: Record<string, string> = {
  node: "Node.js",
  os: "Sistema",
  pnpm: "pnpm",
  git: "Git",
  codex: "Codex CLI",
  claude: "Claude Code",
  checkedAt: "Conferido em",
};

export function SettingsPage({
  snapshot,
  demoEnabled,
  onToggleDemo,
}: {
  snapshot: DashboardSnapshot;
  demoEnabled: boolean;
  onToggleDemo: (enabled: boolean) => void;
}) {
  const doctor = snapshot.doctor;
  const profile = snapshot.profile;
  const env = snapshot.environment ?? {};

  const formatEnvValue = (val: unknown): string => {
    if (val === true) return "disponível";
    if (val === false) return "ausente";
    if (val === null || val === undefined) return "—";
    if (typeof val === "string" || typeof val === "number") return String(val);
    if (typeof val === "object") {
      const obj = val as Record<string, unknown>;
      if ("version" in obj && typeof obj.version === "string") {
        const suffix = obj.supported === false ? " (não suportado)" : "";
        return `${obj.version}${suffix}`;
      }
      if ("platform" in obj && typeof obj.platform === "string") {
        return [obj.platform, obj.release, obj.arch].filter(Boolean).join(" ");
      }
      if ("available" in obj) {
        if (!obj.available) return "ausente";
        return typeof obj.version === "string"
          ? obj.version
          : typeof obj.path === "string"
            ? obj.path
            : "disponível";
      }
      return Object.entries(obj)
        .map(([ek, ev]) => `${ek}: ${formatEnvValue(ev)}`)
        .join(" · ");
    }
    return String(val);
  };

  const nodeDisplay =
    doctor?.node ??
    (typeof env.node === "string"
      ? env.node
      : env.node && typeof env.node === "object" && "version" in env.node
        ? String((env.node as { version?: unknown }).version ?? "—")
        : "—");

  const platformDisplay =
    doctor?.platform ??
    (typeof env.platform === "string"
      ? env.platform
      : env.os && typeof env.os === "object" && "platform" in env.os
        ? String((env.os as { platform?: unknown }).platform ?? "—")
        : "—");

  const envEntries: Array<{ key: string; value: string }> = [];
  for (const [k, v] of Object.entries(env)) {
    if (k === "clients" && v && typeof v === "object") {
      for (const [ck, cv] of Object.entries(v as Record<string, unknown>)) {
        envEntries.push({ key: names[ck] ?? ck, value: formatEnvValue(cv) });
      }
    } else {
      envEntries.push({
        key: names[k] ?? k,
        value:
          k === "checkedAt" ? formatDateTime(String(v)) : formatEnvValue(v),
      });
    }
  }

  return (
    <div className="space-y-5">
      {profile && (
        <Panel>
          <PanelHeader
            title={"Perfil " + profile.active.name}
            subtitle={profile.active.description}
          />
          <dl className="grid grid-cols-2 gap-3 p-4 text-ui sm:grid-cols-3">
            {(
              [
                [
                  "Contexto por página",
                  profile.active.contextBudget + " tokens",
                ],
                ["Skills por tarefa", profile.active.maxSkills],
                ["Itens por análise", profile.active.findings],
                ["Notas no contexto", profile.active.notes],
                ["Tarefas simultâneas", profile.active.maxParallel],
                [
                  "Revisor diferente",
                  profile.active.strictReview
                    ? "Quando há risco"
                    : "Se o plano pedir",
                ],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-ink-muted">{label}</dt>
                <dd className="mt-0.5 text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line px-4 py-3 text-xs text-ink-muted">
            As verificações obrigatórias são iguais em todos os perfis. Para
            trocar, use{" "}
            <code className="font-mono-num text-ink-soft">
              prumo profile ECONOMY
            </code>
            , BALANCED ou MAXIMUM.
          </p>
        </Panel>
      )}

      {/* Doctor & Environment */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Node.js"
          value={nodeDisplay}
          sub={platformDisplay}
          tone="ok"
        />
        <StatTile
          label="Agentes"
          value={doctor?.agents ?? snapshot.agents.length}
          sub="Papéis no catálogo"
          tone="violet"
        />
        <StatTile
          label="Skills"
          value={doctor?.skills ?? snapshot.skills.length}
          sub="Lidas sob demanda"
          tone="blue"
        />
        <StatTile
          label="Workflows"
          value={doctor?.workflows ?? snapshot.workflows.length}
          sub="Etapas adaptáveis"
          tone="ok"
        />
      </div>

      {/* Environment details */}
      <Panel>
        <PanelHeader
          title="Ambiente"
          subtitle="Ferramentas encontradas neste computador"
        />
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3 text-ui">
          {envEntries.map(({ key, value }) => (
            <div
              key={key}
              className="flex items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3 py-2"
            >
              <span className="shrink-0 text-ink-soft">{key}</span>
              <span className="truncate font-mono-num text-ink" title={value}>
                {value}
              </span>
            </div>
          ))}
        </div>
        {doctor?.checks && doctor.checks.length > 0 && (
          <div className="border-t border-line px-4 py-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-ink-muted">
              Verificações configuradas:
            </span>
            {doctor.checks.map((c) => (
              <Badge key={c} tone="ok" mono>
                {c}
              </Badge>
            ))}
          </div>
        )}
      </Panel>

      {/* Compatibility Matrix */}
      <Panel>
        <PanelHeader
          title="Compatibilidade"
          subtitle="“Testado” significa executado de verdade; “Implementado”, apenas gerado e conferido"
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-ui">
            <thead className="border-b border-line bg-subtle text-xs text-ink-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Host</th>
                <th className="px-3 py-2.5 font-medium">Geral</th>
                {CAP_KEYS.map((ck) => (
                  <th key={ck.key} className="px-2.5 py-2.5 font-medium">
                    {ck.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {snapshot.capabilities.map((row) => (
                <tr key={row.host} className="hover:bg-subtle">
                  <td className="px-4 py-3 font-mono-num font-semibold text-ink">
                    {row.host}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={supportTone(row.overall)}>
                      {supportLabel(row.overall)}
                    </Badge>
                  </td>
                  {CAP_KEYS.map((ck) => {
                    const lvl = getCapLevel(row, ck.key);
                    return (
                      <td key={ck.key} className="px-2.5 py-3">
                        <Badge tone={supportTone(lvl)}>
                          {supportLabel(lvl)}
                        </Badge>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Limitations & Evidence */}
        <div className="divide-y divide-line border-t border-line">
          {snapshot.capabilities.map((row) => {
            const limitations = normalizeArray(row.limitations);
            const paths = normalizeArray(row.configPaths);
            if (!limitations.length && !paths.length) return null;
            return (
              <div
                key={`${row.host}-notes`}
                className="px-4 py-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num font-semibold text-ink">
                    {row.host}
                  </span>
                  {paths.map((p) => (
                    <Badge key={p} tone="neutral" mono>
                      {p}
                    </Badge>
                  ))}
                </div>
                {limitations.map((lim, i) => (
                  <p key={i} className="text-ink-soft">
                    • {lim}
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Explicit Demo Toggle */}
      <Panel
        className={
          demoEnabled || snapshot.mode === "demo"
            ? "border-warn/45 bg-warn/10 p-4 sm:p-5"
            : "p-4 sm:p-5"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-warn/35 bg-warn/15 text-warn">
              <FlaskConical className="h-4 w-4" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Dados de exemplo
                </h2>
                <Badge tone={demoEnabled ? "warn" : "neutral"}>
                  {demoEnabled ? "Ativo" : "Desativado"}
                </Badge>
              </div>
              <p className="max-w-2xl text-ui leading-relaxed text-ink-soft">
                Mostra um projeto de exemplo neste navegador. Nada é gravado no
                seu projeto.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={demoEnabled}
            aria-label="Mostrar dados de exemplo"
            onClick={() => onToggleDemo(!demoEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
              demoEnabled
                ? "border-warn bg-warn/80"
                : "border-line-strong bg-elevated"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                demoEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </Panel>
    </div>
  );
}
