import type { DashboardSnapshot } from "../types";
import {
  decisionLabel,
  noteCategories,
  recommendationTone,
} from "../lib/format";
import {
  Badge,
  CopyButton,
  EmptyState,
  Panel,
  PanelHeader,
} from "../components/ui";

export function HistoryPage({ snapshot }: { snapshot: DashboardSnapshot }) {
  const status = snapshot.status;
  if (!snapshot.initialized || !status) {
    return (
      <EmptyState
        title="Sem histórico disponível"
        description="Decisões e o resumo para outro ambiente aparecem aqui depois do primeiro plano."
      />
    );
  }

  const notes = status.notes ?? [];
  const decisionsFromJobs = status.jobs.filter((j) => j.decision || j.reason);
  const handoffMarkdown = snapshot.handoff?.markdown ?? "";

  return (
    <div className="space-y-5">
      {/* Technical decisions */}
      <Panel>
        <PanelHeader
          title="Decisões"
          subtitle="Notas do projeto e motivo de cada entrega"
        />
        <div className="divide-y divide-line">
          {notes.length === 0 && decisionsFromJobs.length === 0 ? (
            <div className="p-4 text-ui text-ink-muted">
              Nenhuma decisão registrada.
            </div>
          ) : (
            <>
              {notes.map((n, idx) => (
                <div
                  key={`note-${idx}`}
                  className="flex flex-wrap items-start gap-2.5 px-4 py-3"
                >
                  <Badge
                    tone={n.category === "decision" ? "violet" : "neutral"}
                  >
                    {noteCategories[n.category] ?? n.category}
                  </Badge>
                  <p className="flex-1 text-ui text-ink">{n.note}</p>
                </div>
              ))}
              {decisionsFromJobs.map((j) => (
                <div
                  key={`job-${j.id}`}
                  className="flex flex-wrap items-start gap-2.5 px-4 py-3"
                >
                  <Badge tone="neutral" mono>
                    {j.id}
                  </Badge>
                  {j.decision && (
                    <Badge
                      tone={recommendationTone(
                        j.decision as
                          | "REUSE"
                          | "EXTRACT"
                          | "ADAPT"
                          | "EXTEND"
                          | "REFACTOR"
                          | "CREATE",
                      )}
                      mono
                    >
                      {decisionLabel(j.decision)}
                    </Badge>
                  )}
                  <p className="flex-1 text-ui text-ink-soft">{j.reason}</p>
                </div>
              ))}
            </>
          )}
        </div>
      </Panel>

      {/* Handoff Markdown */}
      <Panel>
        <PanelHeader
          title="Continuar em outro ambiente"
          subtitle="Cole este resumo ou abra .prumo/HANDOFF.md no outro agente"
          action={
            handoffMarkdown ? (
              <CopyButton text={handoffMarkdown} label="Copiar resumo" />
            ) : undefined
          }
        />
        <div className="p-4">
          {handoffMarkdown ? (
            <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-canvas p-3.5 font-mono-num text-xs leading-relaxed text-ink">
              {handoffMarkdown}
            </pre>
          ) : (
            <p className="text-ui text-ink-muted">
              O resumo ainda não foi gerado.
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}
