import { useMemo, useState } from "react";
import { Bot } from "lucide-react";
import type { AgentDefinition, DashboardSnapshot } from "../types";
import { executionModeLabel } from "../lib/format";
import {
  Badge,
  Drawer,
  Panel,
  PanelHeader,
  SearchInput,
  StatusDot,
} from "../components/ui";

export function AgentsPage({ snapshot }: { snapshot: DashboardSnapshot }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AgentDefinition | null>(null);

  const jobs = snapshot.status?.jobs ?? [];
  const realDelegation = Boolean(snapshot.status?.realDelegation);

  const roleStatus = useMemo(() => {
    const map = new Map<
      string,
      { running: number; done: number; pending: number; failed: number }
    >();
    for (const j of jobs) {
      const cur = map.get(j.owner) ?? {
        running: 0,
        done: 0,
        pending: 0,
        failed: 0,
      };
      if (j.state === "RUNNING") cur.running += 1;
      else if (j.state === "DONE") cur.done += 1;
      else if (j.state === "FAILED") cur.failed += 1;
      else if (j.state === "PENDING") cur.pending += 1;
      map.set(j.owner, cur);
    }
    return map;
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return snapshot.agents;
    return snapshot.agents.filter(
      (a) =>
        a.id.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.specialty.toLowerCase().includes(q) ||
        a.skills.some((s) => s.toLowerCase().includes(q)),
    );
  }, [snapshot.agents, query]);

  return (
    <div className="space-y-4">
      <p className="text-ui text-ink-soft">
        <strong className="font-medium text-ink">
          {executionModeLabel(snapshot.status?.executionMode)}.
        </strong>{" "}
        {realDelegation
          ? "Delegação autorizada. Os cartões mostram tarefas por especialidade. A página Qualidade identifica executores informados pelo host."
          : "Estes papéis orientam o agente principal, que executa uma tarefa por vez. Nenhum subagente foi criado."}
      </p>

      {jobs
        .filter((j) => j.state === "RUNNING" && j.worker)
        .map((j) => (
          <p key={j.id} className="break-all text-ui">
            Executor confirmado · {j.worker} · {j.id}
          </p>
        ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Buscar por nome, especialidade ou skill…"
          label="Buscar agentes"
        />
        <Badge tone="neutral" mono>
          {filtered.length}/{snapshot.agents.length} papéis
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((agent) => {
          const st = roleStatus.get(agent.id);
          const isAssignedRunning = (st?.running ?? 0) > 0;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setSelected(agent)}
              className="flex min-w-0 flex-col rounded-lg border border-line bg-panel p-4 text-left transition-colors hover:border-line-strong hover:bg-subtle"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-elevated text-accent">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-ink">
                      {agent.name}
                    </div>
                    <div className="truncate font-mono-num text-xs text-ink-muted">
                      {agent.id}
                    </div>
                  </div>
                </div>
                {isAssignedRunning ? (
                  <Badge tone="blue">
                    <StatusDot tone="blue" pulse />
                    Tarefa em andamento
                  </Badge>
                ) : st && st.done > 0 ? (
                  <Badge tone="ok">{st.done} concluída(s)</Badge>
                ) : st && st.pending > 0 ? (
                  <Badge tone="neutral">{st.pending} pendente(s)</Badge>
                ) : (
                  <Badge tone="neutral">Disponível</Badge>
                )}
              </div>

              <p className="mt-2.5 line-clamp-2 text-ui leading-relaxed text-ink-soft">
                {agent.specialty}
              </p>

              <div className="mt-3 flex flex-wrap gap-1">
                {agent.skills.slice(0, 3).map((sk) => (
                  <Badge key={sk} tone="neutral" mono>
                    {sk}
                  </Badge>
                ))}
                {agent.skills.length > 3 && (
                  <Badge tone="neutral" mono>
                    +{agent.skills.length - 3}
                  </Badge>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <Drawer
        open={Boolean(selected)}
        title={selected ? `${selected.name} (${selected.id})` : ""}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-4 text-ui">
            <div>
              <div className="text-xs text-ink-muted">Especialidade</div>
              <p className="mt-1 text-ink">{selected.specialty}</p>
            </div>

            <Panel>
              <PanelHeader title="Responsabilidades" />
              <ul className="list-disc space-y-1 py-3 pl-7 pr-4 text-ink-soft">
                {selected.responsibilities.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </Panel>

            <div>
              <div className="mb-1 text-xs text-ink-muted">
                Condições de ativação
              </div>
              <ul className="space-y-1 text-ink-soft">
                {selected.activationConditions.map((c) => (
                  <li
                    key={c}
                    className="rounded border border-line bg-canvas px-2.5 py-1.5"
                  >
                    {c}
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 text-xs text-ink-muted">
                  Ferramentas permitidas
                </div>
                <div className="flex flex-wrap gap-1">
                  {selected.allowedTools.map((t) => (
                    <Badge key={t} tone="violet" mono>
                      {t}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs text-ink-muted">
                  Escopo de arquivos
                </div>
                <div className="flex flex-wrap gap-1">
                  {selected.fileScope.map((f) => (
                    <Badge key={f} tone="neutral" mono>
                      {f}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 text-xs text-ink-muted">
                Contexto necessário
              </div>
              <ul className="list-disc space-y-1 pl-5 text-ink-soft">
                {selected.requiredContext.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="text-xs text-ink-muted">Resultado esperado</div>
              <p className="mt-1 text-ink">{selected.expectedResult}</p>
            </div>

            <div>
              <div className="mb-1 text-xs text-ink-muted">
                Critérios de conclusão
              </div>
              <ul className="list-disc space-y-1 pl-5 text-ink-soft">
                {selected.completionCriteria.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-md border border-warn/30 bg-warn/10 p-3">
              <div className="text-xs text-warn-soft">Limites de execução</div>
              <p className="mt-1 text-warn-soft">{selected.executionLimits}</p>
            </div>

            <div>
              <div className="mb-1.5 text-xs text-ink-muted">
                Skills associadas
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.skills.map((s) => (
                  <Badge key={s} tone="blue" mono>
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
