import { CheckCircle2, XCircle } from "lucide-react";
import type { DashboardSnapshot } from "../types";
import { formatDuration, formatTimestamp, shortHash } from "../lib/format";
import {
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  RequirementsList,
  StatTile,
} from "../components/ui";

const labels: Record<string, string> = {
  functionality: "Funcionalidade",
  correctness: "Correção",
  performance: "Desempenho",
  architecture: "Arquitetura",
  organization: "Organização",
  reuse: "Reutilização",
  maintainability: "Manutenibilidade",
  security: "Segurança",
  accessibility: "Acessibilidade",
  responsive: "Responsividade",
  visual: "Consistência visual",
  testability: "Testabilidade",
  documentation: "Documentação",
  requirements: "Requisitos",
};
const details: Record<string, string> = {
  exit: "Concluída",
  timeout: "Tempo esgotado",
  cancelled: "Cancelada",
  "spawn error": "Não foi possível iniciar",
};
const checkDetail = (detail: string) => details[detail] ?? detail;

export function QualityPage({ snapshot }: { snapshot: DashboardSnapshot }) {
  const status = snapshot.status;

  if (!snapshot.initialized || !status) {
    return (
      <EmptyState
        title="Sem dados de qualidade"
        description="Requisitos, verificações e revisão aparecem aqui depois do primeiro plano."
      />
    );
  }

  const reqs = status.requirements;
  const verified = reqs.filter((r) => r.state === "VERIFIED").length;
  const failedReqs = reqs.filter((r) => r.state === "FAILED").length;
  const checks = status.checks;
  const passedChecks = checks.filter((c) => c.passed).length;
  const proofs = status.jobs.flatMap((j) =>
    j.proofs.map((p) => ({ ...p, taskId: j.id })),
  );
  const errors = status.jobs.flatMap((j) =>
    j.errors.map((e) => ({ taskId: j.id, error: e })),
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Requisitos comprovados"
          value={`${verified}/${reqs.length}`}
          sub={failedReqs > 0 ? `${failedReqs} com falha` : "Sem falhas"}
          tone={
            failedReqs > 0 ? "err" : verified === reqs.length ? "ok" : "blue"
          }
        />
        <StatTile
          label="Verificações aprovadas"
          value={checks.length ? `${passedChecks}/${checks.length}` : "—"}
          sub="De prumo.checks.json"
          tone={
            checks.some((c) => !c.passed)
              ? "err"
              : checks.length > 0
                ? "ok"
                : "neutral"
          }
        />
        <StatTile
          label="Evidências"
          value={proofs.length}
          sub="Arquivos e verificações"
          tone="violet"
        />
        <StatTile
          label="Revisão"
          value={
            status.review
              ? status.review.issues.length === 0
                ? "Aprovada"
                : `${status.review.issues.length} pendência(s)`
              : "Pendente"
          }
          sub={status.review?.actor ?? "Aguardando revisor"}
          tone={
            !status.review
              ? "warn"
              : status.review.issues.length > 0
                ? "err"
                : "ok"
          }
          mono={false}
        />
      </div>

      {/* Requirements table */}
      <Panel>
        <PanelHeader
          title="Requisitos"
          subtitle="Comprovados apenas enquanto os arquivos não mudarem"
        />
        <RequirementsList requirements={reqs} />
      </Panel>

      {status.quality && (
        <Panel>
          <PanelHeader
            title="Cobertura da revisão"
            subtitle="Cada dimensão mantém seu próprio resultado"
          />
          <ul className="divide-y divide-line text-ui">
            {status.quality.map((q) => (
              <li
                key={q.dimension}
                className="flex flex-wrap items-center gap-3 px-4 py-2"
              >
                <span className="w-40 font-medium">
                  {labels[q.dimension] ?? q.dimension}
                </span>
                <Badge
                  tone={
                    q.status === "PASSED"
                      ? "ok"
                      : q.status === "FAILED"
                        ? "err"
                        : q.status === "BLOCKED"
                          ? "warn"
                          : "neutral"
                  }
                >
                  {q.status}
                </Badge>
                <span className="break-all text-ink-muted">{q.evidence}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {status.jobs.some((j) => j.strategies?.length) && (
        <Panel>
          <PanelHeader title="Estratégias por tarefa" />
          {status.jobs.map((j) => (
            <p key={j.id} className="px-4 py-2 text-ui">
              {j.id} · {j.level} ·{" "}
              {j.strategies
                ?.map((id) => status.strategies?.[id] ?? id)
                .join(", ")}{" "}
              {j.worker && " · " + j.worker}
            </p>
          ))}
        </Panel>
      )}
      {/* Checks */}
      <Panel>
        <PanelHeader
          title="Verificações executadas"
          subtitle="Resultados da versão atual do projeto"
        />
        {checks.length === 0 ? (
          <div className="p-4 text-ui text-ink-muted">
            Nenhuma verificação executada para os arquivos atuais.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-ui">
              <thead className="border-b border-line bg-subtle text-xs text-ink-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Verificação</th>
                  <th className="px-4 py-2 font-medium">Resultado</th>
                  <th className="px-4 py-2 font-medium">Código</th>
                  <th className="px-4 py-2 font-medium">Duração</th>
                  <th className="px-4 py-2 font-medium">Detalhe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {checks.map((ck) => (
                  <tr key={ck.id} className="hover:bg-subtle">
                    <td className="px-4 py-2.5 font-mono-num font-medium text-ink">
                      {ck.id}
                      {ck.required && (
                        <span className="ml-1.5 text-xs text-ink-muted">
                          obrigatória
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={ck.passed ? "ok" : "err"}>
                        {ck.passed ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {ck.passed ? "Aprovada" : "Falhou"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-ink-soft">
                      {ck.code ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-ink-soft">
                      {formatDuration(ck.durationMs)}
                    </td>
                    <td className="px-4 py-2.5 text-ink-soft">
                      <div>{checkDetail(ck.detail)}</div>
                      <div className="text-xs font-mono-num text-ink-muted">
                        {formatTimestamp(ck.at)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Independent Review */}
        <Panel>
          <PanelHeader title="Revisão" />
          <div className="p-4 space-y-2.5 text-ui">
            {!status.review ? (
              <p className="text-ink-muted">
                Nenhuma revisão registrada até o momento.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="violet">{status.review.actor}</Badge>
                </div>
                <p className="text-ink">{status.review.observation}</p>
                {status.review.issues.length > 0 && (
                  <ul className="space-y-1">
                    {status.review.issues.map((issue, idx) => (
                      <li
                        key={idx}
                        className="rounded border border-err/35 bg-err/10 px-2.5 py-1.5 text-err-soft"
                      >
                        {issue}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </Panel>

        {/* Failures & Proofs */}
        <Panel>
          <PanelHeader title="Evidências e falhas" />
          <div className="p-4 space-y-3 text-ui">
            {errors.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs text-err">Falhas</div>
                {errors.map((e, i) => (
                  <div
                    key={i}
                    className="rounded border border-err/35 bg-err/10 px-2.5 py-1.5 text-err-soft"
                  >
                    <span className="font-mono-num font-medium">
                      {e.taskId}:
                    </span>{" "}
                    {e.error}
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-1.5">
              <div className="text-xs text-ink-muted">
                Evidências ({proofs.length})
              </div>
              {proofs.length === 0 ? (
                <p className="text-ink-muted">Nenhuma evidência registrada.</p>
              ) : (
                proofs.map((p, idx) => (
                  <div
                    key={`${p.taskId}-${p.criterion}-${idx}`}
                    className="rounded border border-line bg-canvas px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between font-mono-num text-xs">
                      <span className="text-ok-soft">
                        {p.taskId} · {p.criterion}
                      </span>
                      <span className="text-ink-muted">
                        {shortHash(p.hash)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {p.file ? `${p.file} — ` : ""}
                      {p.observation}
                      {p.updatedBy ? ` (atualizado por ${p.updatedBy})` : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
