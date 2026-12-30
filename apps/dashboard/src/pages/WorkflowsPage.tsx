import { useState } from "react";
import { Loader2 } from "lucide-react";
import type {
  AdaptedWorkflowResponse,
  DashboardSnapshot,
  WorkflowDefinition,
} from "../types";
import { Badge, ErrorBanner, Panel, PanelHeader } from "../components/ui";

export function WorkflowsPage({
  snapshot,
  fetchWorkflowAdapted,
}: {
  snapshot: DashboardSnapshot;
  fetchWorkflowAdapted: (
    id: string,
    goal?: string,
  ) => Promise<AdaptedWorkflowResponse>;
}) {
  const [selectedId, setSelectedId] = useState<string>(
    () => snapshot.workflows[0]?.id ?? "",
  );
  const [goalInput, setGoalInput] = useState<string>(
    () => snapshot.status?.goal ?? "",
  );
  const [adapted, setAdapted] = useState<AdaptedWorkflowResponse | null>(null);
  const [adapting, setAdapting] = useState(false);
  const [adaptError, setAdaptError] = useState<string | null>(null);

  const selected: WorkflowDefinition | undefined = snapshot.workflows.find(
    (w) => w.id === selectedId,
  );

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setAdapted(null);
    setAdaptError(null);
  };

  const handleAdapt = async () => {
    if (!selected) return;
    setAdapting(true);
    setAdaptError(null);
    try {
      const res = await fetchWorkflowAdapted(selected.id, goalInput);
      setAdapted(res);
    } catch (err) {
      setAdaptError(
        err instanceof Error ? err.message : "Falha ao adaptar workflow",
      );
    } finally {
      setAdapting(false);
    }
  };

  const stages =
    adapted && adapted.workflow.id === selected?.id && adapted.adaptedStages
      ? adapted.adaptedStages
      : (selected?.stages ?? []);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Workflow selector list */}
      <Panel className="lg:col-span-1">
        <PanelHeader
          title="Workflows"
          subtitle={`${snapshot.workflows.length} disponíveis`}
        />
        <ul className="divide-y divide-line max-h-[680px] overflow-y-auto">
          {snapshot.workflows.map((wf) => {
            const active = wf.id === selectedId;
            return (
              <li key={wf.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(wf.id)}
                  aria-current={active || undefined}
                  className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                    active
                      ? "bg-elevated border-l-2 border-l-accent"
                      : "hover:bg-subtle border-l-2 border-l-transparent"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-ui font-semibold text-ink">
                      {wf.name}
                    </span>
                    <span className="font-mono-num text-xs text-ink-muted">
                      {wf.stages.length} etapas
                    </span>
                  </div>
                  <span className="truncate font-mono-num text-xs text-ink-muted">
                    {wf.id}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>

      {/* Workflow detail */}
      <div className="lg:col-span-2 space-y-4">
        {!selected ? (
          <Panel className="p-6 text-ui text-ink-muted">
            Selecione um workflow à esquerda para inspecionar suas etapas.
          </Panel>
        ) : (
          <>
            <Panel className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-ink">
                      {selected.name}
                    </h2>
                    <Badge tone="neutral" mono>
                      {selected.id}
                    </Badge>
                  </div>
                  <p className="text-ui text-ink-soft">
                    {selected.description}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {selected.projectTypes.map((pt) => (
                  <Badge key={pt} tone="neutral">
                    {pt}
                  </Badge>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <input
                  type="text"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder="Objetivo (opcional)"
                  aria-label="Objetivo para adaptar workflow"
                  className="flex-1 min-w-[200px] rounded-md border border-line bg-canvas px-3 py-1.5 text-ui text-ink placeholder:text-ink-muted focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => void handleAdapt()}
                  disabled={adapting}
                  className="inline-flex items-center gap-1.5 rounded-md border border-accent/45 bg-accent/15 px-3 py-1.5 text-ui font-medium text-ink transition-colors hover:bg-accent/25 disabled:opacity-60"
                >
                  {adapting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Adaptar ao projeto
                </button>
              </div>

              {adaptError && (
                <ErrorBanner
                  message={adaptError}
                  onRetry={() => void handleAdapt()}
                />
              )}
            </Panel>

            {adapted?.notes && adapted.notes.length > 0 && (
              <Panel className="border-info/35 bg-info/10 p-3.5 text-ui text-info-soft">
                <div className="mb-1 font-semibold text-ink">Observações</div>
                <ul className="list-disc space-y-0.5 pl-4">
                  {adapted.notes.map((n, idx) => (
                    <li key={idx}>{n}</li>
                  ))}
                </ul>
              </Panel>
            )}

            <Panel>
              <PanelHeader
                title={adapted ? "Etapas adaptadas" : "Etapas padrão"}
                subtitle={`${stages.length} etapa(s)`}
              />
              <ol className="divide-y divide-line">
                {stages.map((st, idx) => (
                  <li
                    key={st.id}
                    className={`p-4 space-y-2 ${st.skipped ? "opacity-55" : ""}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs text-ink-muted">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="text-sm font-semibold text-ink">
                          {st.name}
                        </span>
                        <Badge tone="violet">{st.agent}</Badge>
                        {st.parallelizable && (
                          <Badge tone="blue">paralelizável</Badge>
                        )}
                        {st.skipped && <Badge tone="warn">omitida</Badge>}
                      </div>
                      <span className="font-mono-num text-xs text-ink-muted">
                        {st.id}
                      </span>
                    </div>

                    <p className="text-ui text-ink-soft">
                      <span className="text-ink">Saída esperada:</span>{" "}
                      {st.expectedOutput}
                    </p>

                    {st.adaptationReason && (
                      <p className="rounded border border-line bg-canvas px-2.5 py-1.5 text-xs text-info-soft">
                        {st.adaptationReason}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      {st.skills.map((sk) => (
                        <Badge key={sk} tone="neutral" mono>
                          {sk}
                        </Badge>
                      ))}
                      {st.checks.map((ck) => (
                        <Badge key={ck} tone="ok" mono>
                          verificação {ck}
                        </Badge>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}
