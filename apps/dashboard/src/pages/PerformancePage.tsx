import type { DashboardSnapshot } from "../types";
import { formatDuration, formatTokens } from "../lib/format";
import {
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  ProgressBar,
  StatTile,
} from "../components/ui";
import { LoopTokensPanel } from "../components/LoopTokensPanel";

export function PerformancePage({ snapshot }: { snapshot: DashboardSnapshot }) {
  const status = snapshot.status;

  if (!snapshot.initialized || !status) {
    return (
      <EmptyState
        title="Sem métricas de desempenho"
        description="As durações aparecem aqui depois da primeira tarefa."
      />
    );
  }

  const jobs = status.jobs ?? [];
  const checks = status.checks ?? [];
  const measuredTokens = status.telemetry?.measuredTokens ?? null;
  const taskDurations = jobs.filter((j) => (j.durationMs ?? 0) > 0);
  const checkDurations = checks.filter((c) => (c.durationMs ?? 0) > 0);

  const maxTaskMs = Math.max(1, ...taskDurations.map((j) => j.durationMs ?? 0));
  const maxCheckMs = Math.max(
    1,
    ...checkDurations.map((c) => c.durationMs ?? 0),
  );
  const totalTaskMs =
    status.telemetry?.totalDurationMs ??
    taskDurations.reduce((acc, j) => acc + (j.durationMs ?? 0), 0);
  const totalCheckMs = checkDurations.reduce(
    (acc, c) => acc + (c.durationMs ?? 0),
    0,
  );
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="Tempo das tarefas"
          value={totalTaskMs > 0 ? formatDuration(totalTaskMs) : "—"}
          sub={`${taskDurations.length} tarefa(s)`}
          tone="blue"
        />
        <StatTile
          label="Tempo das verificações"
          value={totalCheckMs > 0 ? formatDuration(totalCheckMs) : "—"}
          sub={`${checkDurations.length} verificação(ões)`}
          tone="ok"
        />
        <StatTile
          label="Tokens informados na entrega"
          value={
            measuredTokens
              ? formatTokens(measuredTokens.input + measuredTokens.output)
              : "Não medido"
          }
          sub={
            measuredTokens
              ? `${measuredTokens.measuredTasks} tarefa(s) com consumo informado`
              : "O host não informou o consumo"
          }
          tone={measuredTokens ? "violet" : "neutral"}
          mono={Boolean(measuredTokens)}
        />
      </div>

      <LoopTokensPanel data={status.telemetry?.loopTokens ?? null} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Task duration bars */}
        <Panel>
          <PanelHeader
            title="Por tarefa"
            subtitle="Da reserva à entrega, incluindo o tempo do agente"
          />
          <div className="divide-y divide-line">
            {taskDurations.length === 0 ? (
              <div className="p-4 text-ui text-ink-muted">
                Nenhuma tarefa entregue ainda.
              </div>
            ) : (
              taskDurations.map((j) => (
                <div key={j.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-ui">
                    <span className="font-mono-num text-ink truncate">
                      {j.id}
                    </span>
                    <span className="font-mono-num text-info-soft">
                      {formatDuration(j.durationMs)}
                    </span>
                  </div>
                  <ProgressBar
                    value={j.durationMs ?? 0}
                    max={maxTaskMs}
                    tone="blue"
                    label={`Duração de ${j.id}`}
                  />
                  {j.tokens && (
                    <div className="text-xs font-mono-num text-ink-muted">
                      tokens: {formatTokens(j.tokens.input, "—")} de entrada,{" "}
                      {formatTokens(j.tokens.output, "—")} de saída
                      {j.tokens.source ? ` (${j.tokens.source})` : ""}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Panel>

        {/* Check duration bars */}
        <Panel>
          <PanelHeader
            title="Por verificação"
            subtitle="Tempo do processo na última execução"
          />
          <div className="divide-y divide-line">
            {checkDurations.length === 0 ? (
              <div className="p-4 text-ui text-ink-muted">
                Nenhuma verificação executada.
              </div>
            ) : (
              checkDurations.map((c) => (
                <div key={c.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-ui">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-ink">{c.id}</span>
                      <Badge tone={c.passed ? "ok" : "err"}>
                        {c.passed ? "Aprovada" : "Falhou"}
                      </Badge>
                    </div>
                    <span className="font-mono-num text-ok-soft">
                      {formatDuration(c.durationMs)}
                    </span>
                  </div>
                  <ProgressBar
                    value={c.durationMs ?? 0}
                    max={maxCheckMs}
                    tone={c.passed ? "ok" : "err"}
                    label={`Duração da verificação ${c.id}`}
                  />
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
