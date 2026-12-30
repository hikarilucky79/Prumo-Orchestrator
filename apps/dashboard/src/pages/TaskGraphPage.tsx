import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileCode2, Layers, X } from "lucide-react";
import type { DashboardSnapshot, Job } from "../types";
import {
  decisionLabel,
  formatDuration,
  shortHash,
  taskLabel,
  taskTone,
} from "../lib/format";
import {
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  StatusDot,
} from "../components/ui";

interface NodePos {
  job: Job;
  wave: number;
  x: number;
  y: number;
}

const NODE_W = 216;
const NODE_H = 84;
const COL_GAP = 64;
const ROW_GAP = 24;
const PAD_X = 32;
const PAD_Y = 36;

function computeWaves(jobs: Job[], declaredWaves?: string[][]): Job[][] {
  if (declaredWaves && declaredWaves.length > 0) {
    const byId = new Map(jobs.map((j) => [j.id, j]));
    const used = new Set<string>();
    const waves: Job[][] = [];
    for (const waveIds of declaredWaves) {
      const list: Job[] = [];
      for (const id of waveIds) {
        const j = byId.get(id);
        if (j) {
          list.push(j);
          used.add(id);
        }
      }
      if (list.length > 0) waves.push(list);
    }
    const leftovers = jobs.filter((j) => !used.has(j.id));
    if (leftovers.length > 0) waves.push(leftovers);
    return waves;
  }

  const map = new Map(jobs.map((j) => [j.id, j]));
  const depthMemo = new Map<string, number>();

  const depth = (id: string, visiting = new Set<string>()): number => {
    if (depthMemo.has(id)) return depthMemo.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const j = map.get(id);
    if (!j || j.dependsOn.length === 0) {
      depthMemo.set(id, 0);
      return 0;
    }
    const d =
      1 +
      Math.max(
        ...j.dependsOn.map((dep) =>
          map.has(dep) ? depth(dep, new Set(visiting)) : 0,
        ),
      );
    depthMemo.set(id, d);
    return d;
  };

  const buckets = new Map<number, Job[]>();
  for (const j of jobs) {
    const w = depth(j.id);
    const list = buckets.get(w) ?? [];
    list.push(j);
    buckets.set(w, list);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list);
}

function stateStroke(state: Job["state"], selected: boolean): string {
  if (selected) return "var(--color-accent)";
  switch (state) {
    case "DONE":
      return "var(--color-ok)";
    case "RUNNING":
      return "var(--color-info)";
    case "FAILED":
    case "CANCELLED":
      return "var(--color-err)";
    case "PENDING":
    default:
      return "var(--color-line-strong)";
  }
}

export function TaskGraphPage({ snapshot }: { snapshot: DashboardSnapshot }) {
  const jobs = useMemo(
    () => snapshot.status?.jobs ?? [],
    [snapshot.status?.jobs],
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    () => jobs[0]?.id ?? null,
  );

  const layout = useMemo(() => {
    const waves = computeWaves(jobs, snapshot.status?.parallelWaves);
    const maxRows = Math.max(1, ...waves.map((w) => w.length));
    const totalHeight = Math.max(
      260,
      PAD_Y * 2 + maxRows * NODE_H + (maxRows - 1) * ROW_GAP + 24,
    );
    const totalWidth = Math.max(
      540,
      PAD_X * 2 +
        waves.length * NODE_W +
        Math.max(0, waves.length - 1) * COL_GAP,
    );

    const nodes: NodePos[] = [];
    const byId = new Map<string, NodePos>();

    waves.forEach((waveJobs, wIdx) => {
      const colHeight =
        waveJobs.length * NODE_H + (waveJobs.length - 1) * ROW_GAP;
      const startY = Math.round((totalHeight - colHeight) / 2);
      waveJobs.forEach((job, rIdx) => {
        const node: NodePos = {
          job,
          wave: wIdx,
          x: PAD_X + wIdx * (NODE_W + COL_GAP),
          y: startY + rIdx * (NODE_H + ROW_GAP),
        };
        nodes.push(node);
        byId.set(job.id, node);
      });
    });

    const edges: Array<{ from: NodePos; to: NodePos }> = [];
    for (const node of nodes) {
      for (const dep of node.job.dependsOn) {
        const from = byId.get(dep);
        if (from) edges.push({ from, to: node });
      }
    }

    return { waves, nodes, edges, width: totalWidth, height: totalHeight };
  }, [jobs, snapshot.status?.parallelWaves]);

  if (!snapshot.initialized || !snapshot.status || jobs.length === 0) {
    return (
      <EmptyState
        title="Nenhuma tarefa"
        description="As tarefas e suas dependências aparecem aqui depois do primeiro plano."
        commands={["prumo init", 'prumo plan "Descreva seu plano"']}
      />
    );
  }

  const selected = jobs.find((j) => j.id === selectedId) ?? null;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Panel className="self-start overflow-hidden xl:col-span-2">
        <PanelHeader
          title="Ordem das tarefas"
          subtitle={`${jobs.length} tarefa(s) em ${layout.waves.length} etapa(s). Selecione uma para ver detalhes`}
          action={
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
              <span className="inline-flex items-center gap-1">
                <StatusDot tone="ok" /> Concluída
              </span>
              <span className="inline-flex items-center gap-1">
                <StatusDot tone="blue" /> Em execução
              </span>
              <span className="inline-flex items-center gap-1">
                <StatusDot tone="err" /> Falhou
              </span>
              <span className="inline-flex items-center gap-1">
                <StatusDot tone="neutral" /> Pendente
              </span>
            </div>
          }
        />

        <div className="overflow-x-auto bg-canvas">
          <svg
            width={layout.width}
            height={layout.height}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="group"
            aria-label="Tarefas em ordem de dependência"
            className="block"
          >
            <defs>
              <marker
                id="arrow-dim"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path
                  d="M 0 1 L 10 5 L 0 9 z"
                  fill="var(--color-line-strong)"
                />
              </marker>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--color-accent)" />
              </marker>
            </defs>

            {/* Wave labels */}
            {layout.waves.map((_, wIdx) => (
              <text
                key={`wave-${wIdx}`}
                x={PAD_X + wIdx * (NODE_W + COL_GAP) + NODE_W / 2}
                y={22}
                textAnchor="middle"
                fill="var(--color-ink-muted)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                Etapa {wIdx + 1}
              </text>
            ))}

            {/* Edges */}
            {layout.edges.map(({ from, to }) => {
              const x1 = from.x + NODE_W;
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const dx = Math.max(28, (x2 - x1) * 0.5);
              const active =
                selectedId === from.job.id || selectedId === to.job.id;
              return (
                <path
                  key={`${from.job.id}->${to.job.id}`}
                  d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={
                    active ? "var(--color-accent)" : "var(--color-line-strong)"
                  }
                  strokeWidth={active ? 2 : 1.4}
                  markerEnd={active ? "url(#arrow-active)" : "url(#arrow-dim)"}
                  opacity={selectedId && !active ? 0.35 : 0.95}
                />
              );
            })}

            {/* Nodes */}
            {layout.nodes.map((node) => {
              const isSelected = node.job.id === selectedId;
              const stroke = stateStroke(node.job.state, isSelected);
              return (
                <g
                  key={node.job.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Tarefa ${node.job.id}, ${taskLabel(node.job.state)}, ${node.job.owner}: ${node.job.description}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(node.job.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(node.job.id);
                    }
                  }}
                  className="graph-node cursor-pointer"
                >
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx={8}
                    fill={
                      isSelected
                        ? "var(--color-elevated)"
                        : "var(--color-panel)"
                    }
                    stroke={stroke}
                    strokeWidth={isSelected ? 1.8 : 1.2}
                  />
                  <rect
                    x={0}
                    y={12}
                    width={3}
                    height={NODE_H - 24}
                    rx={1.5}
                    fill={stroke}
                  />
                  <text
                    x={14}
                    y={24}
                    fill="var(--color-ink)"
                    fontSize="14"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {node.job.id.length > 22
                      ? `${node.job.id.slice(0, 21)}…`
                      : node.job.id}
                  </text>
                  <text
                    x={14}
                    y={44}
                    fill="var(--color-ink-soft)"
                    fontSize="12"
                    fontFamily="var(--font-sans)"
                  >
                    {node.job.owner}
                  </text>
                  <text
                    x={14}
                    y={66}
                    fill="var(--color-ink-muted)"
                    fontSize="12"
                    fontFamily="var(--font-mono)"
                  >
                    {taskLabel(node.job.state)}
                    {node.job.durationMs
                      ? ` · ${formatDuration(node.job.durationMs)}`
                      : ""}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </Panel>

      {/* Side Inspector */}
      <Panel className="flex flex-col">
        <PanelHeader
          title={selected ? selected.id : "Detalhes"}
          subtitle={selected ? `Responsável: ${selected.owner}` : undefined}
          action={
            selected && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Limpar seleção"
                className="rounded p-1 text-ink-soft hover:bg-elevated hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )
          }
        />

        {!selected ? (
          <div className="p-5 text-ui text-ink-muted">
            Selecione uma tarefa para ver arquivos, skills, critérios, erros e
            evidências.
          </div>
        ) : (
          <div className="space-y-4 p-4 text-ui">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={taskTone(selected.state)}>
                {taskLabel(selected.state)}
              </Badge>
              <Badge tone="neutral">{selected.owner}</Badge>
              {selected.decision && (
                <Badge tone="violet" mono>
                  {decisionLabel(selected.decision)}
                </Badge>
              )}
              <Badge tone="neutral" mono>
                {selected.attempts} tentativa(s)
              </Badge>
            </div>

            <div>
              <div className="text-xs text-ink-muted">Descrição</div>
              <p className="mt-1 leading-relaxed text-ink">
                {selected.description}
              </p>
            </div>

            {(selected.reason || selected.agentReason) && (
              <div className="rounded-md border border-line bg-canvas p-3 space-y-2">
                {selected.reason && (
                  <div>
                    <div className="text-xs text-ink-muted">
                      Motivo da decisão
                    </div>
                    <p className="mt-0.5 text-ink-soft">{selected.reason}</p>
                  </div>
                )}
                {selected.agentReason && (
                  <div>
                    <div className="text-xs text-ink-muted">
                      Motivo do responsável
                    </div>
                    <p className="mt-0.5 text-ink-soft">
                      {selected.agentReason}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                <Layers className="h-3 w-3" /> Skills ({selected.skills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.skills.map((sk) => (
                  <Badge key={sk} tone="blue" mono>
                    {sk}
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                <FileCode2 className="h-3 w-3" /> Arquivos (
                {selected.files.length})
              </div>
              {selected.files.length === 0 ? (
                <span className="text-ink-muted">
                  Nenhum arquivo declarado.
                </span>
              ) : (
                <ul className="space-y-1 font-mono-num text-xs text-ink-soft">
                  {selected.files.map((f) => (
                    <li
                      key={f}
                      className="truncate rounded border border-line bg-canvas px-2 py-1"
                    >
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="mb-1.5 text-xs text-ink-muted">
                Critérios ({selected.criteria.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.criteria.map((c) => (
                  <Badge key={c} tone="neutral" mono>
                    {c}
                  </Badge>
                ))}
              </div>
            </div>

            {selected.proofs.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                  <CheckCircle2 className="h-3 w-3 text-ok" /> Evidências (
                  {selected.proofs.length})
                </div>
                <ul className="space-y-1.5">
                  {selected.proofs.map((p, idx) => (
                    <li
                      key={`${p.criterion}-${idx}`}
                      className="rounded border border-ok/25 bg-ok/10 p-2 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono-num">
                        <span className="text-ok-soft">{p.criterion}</span>
                        <span className="text-ink-muted">
                          {shortHash(p.hash)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-ink-soft">{p.observation}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selected.errors.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs text-err">
                  <AlertCircle className="h-3 w-3" /> Erros (
                  {selected.errors.length})
                </div>
                <ul className="space-y-1">
                  {selected.errors.map((err, i) => (
                    <li
                      key={i}
                      className="rounded border border-err/35 bg-err/10 p-2 text-err-soft"
                    >
                      {err}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
