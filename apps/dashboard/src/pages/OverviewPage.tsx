import { AlertTriangle, ArrowRight } from "lucide-react";
import type { DashboardSnapshot, PageId, StatusPayload } from "../types";
import {
  complexityLabel,
  decisionLabel,
  executionModeLabel,
  formatDuration,
  formatTokens,
  stageLabel,
  stageTone,
  taskLabel,
  taskTone,
} from "../lib/format";
import {
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  ProgressBar,
  RequirementsList,
  StatTile,
  StatusDot,
} from "../components/ui";

/** Everything that stops the plan from being concluded, most urgent first. */
function pendencies(status: StatusPayload) {
  const list: { text: string; page: PageId }[] = [];
  for (const m of status.contract?.missing ?? [])
    list.push({ text: "Informação ausente: " + m, page: "overview" });
  for (const j of status.jobs) {
    const error = j.errors.at(-1);
    if (error && (j.state === "FAILED" || j.state === "PENDING"))
      list.push({
        text: `${j.id} precisa ser refeita: ${error}`,
        page: "graph",
      });
    if (j.undeclared?.length)
      list.push({
        text: `${j.id} alterou arquivos fora do escopo: ${j.undeclared.join(", ")}`,
        page: "quality",
      });
  }
  for (const c of status.checks)
    if (!c.passed)
      list.push({ text: `A verificação ${c.id} falhou`, page: "quality" });
  for (const issue of status.review?.issues ?? [])
    list.push({ text: "Pendência da revisão: " + issue, page: "quality" });
  return list;
}

function LinkButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded text-ui font-medium text-info-soft hover:underline"
    >
      {label}
      <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
    </button>
  );
}

export function OverviewPage({
  snapshot,
  onNavigate,
  onEnableDemo,
}: {
  snapshot: DashboardSnapshot;
  onNavigate: (p: PageId) => void;
  onEnableDemo: () => void;
}) {
  const status = snapshot.status;

  if (!snapshot.initialized || !status?.contract) {
    return (
      <EmptyState
        title={
          snapshot.initialized
            ? "Nenhum plano neste projeto"
            : "Projeto ainda não inicializado"
        }
        description={
          snapshot.initialized
            ? "Descreva um objetivo para criar o primeiro plano. O painel se atualiza sozinho."
            : "Inicialize a memória local na pasta do projeto e crie um plano. O painel se atualiza sozinho."
        }
        commands={[
          ...(snapshot.initialized ? [] : ["prumo init"]),
          'prumo plan "Descreva o objetivo"',
        ]}
        action={
          <button
            type="button"
            onClick={onEnableDemo}
            className="rounded-md border border-line-strong bg-elevated px-3 py-1.5 text-ui font-medium text-ink transition-colors hover:bg-subtle"
          >
            Ver com dados de exemplo
          </button>
        }
      />
    );
  }

  const { jobs, checks, requirements } = status;
  const done = jobs.filter((j) => j.state === "DONE").length;
  const verified = requirements.filter((r) => r.state === "VERIFIED").length;
  const passed = checks.filter((c) => c.passed).length;
  const failed = checks.length - passed;
  const tokens = status.telemetry?.measuredTokens;
  const duration = status.telemetry?.totalDurationMs ?? 0;
  const problems = pendencies(status);

  const skills = new Map<string, string | undefined>();
  for (const j of jobs)
    for (const name of j.skills)
      if (!skills.get(name)) skills.set(name, j.selectionReasons?.[name]);

  return (
    <div className="space-y-5">
      <Panel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={stageTone(status.stage)}>
            <StatusDot
              tone={stageTone(status.stage)}
              pulse={status.stage === "EXECUTING"}
            />
            {stageLabel(status.stage)}
          </Badge>
          {status.profile && <Badge>Perfil {status.profile}</Badge>}
        </div>
        <h2 className="mt-3 text-lg font-semibold leading-snug text-ink">
          {status.goal}
        </h2>
        {status.contract.expected !== status.goal && (
          <p className="mt-1 text-sm text-ink-soft">
            {status.contract.expected}
          </p>
        )}
        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-ui text-ink-soft">
            <span>Tarefas concluídas</span>
            <span className="font-mono-num text-ink">
              {done}/{jobs.length}
            </span>
          </div>
          <ProgressBar
            value={done}
            max={jobs.length}
            tone={done === jobs.length ? "ok" : "violet"}
            label="Tarefas concluídas"
          />
        </div>
        {status.next && (
          <div className="mt-4 border-t border-line pt-3">
            <div className="text-ui text-ink-muted">Próximo passo</div>
            <p className="mt-0.5 text-sm font-medium text-ink">{status.next}</p>
          </div>
        )}
      </Panel>

      {problems.length > 0 && (
        <Panel className="border-warn/40 bg-warn/10 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-warn-soft">
            <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
            {problems.length === 1
              ? "1 pendência"
              : `${problems.length} pendências`}
          </h2>
          <ul className="mt-2 space-y-1.5 text-ui text-ink">
            {problems.map((p, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4">
                <span className="min-w-0 break-words">{p.text}</span>
                {p.page !== "overview" && (
                  <LinkButton
                    label="Ver detalhes"
                    onClick={() => onNavigate(p.page)}
                  />
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Requisitos comprovados"
          value={`${verified}/${requirements.length}`}
          sub="Com evidência atual"
        />
        <StatTile
          label="Verificações aprovadas"
          value={checks.length ? `${passed}/${checks.length}` : "—"}
          sub={
            failed
              ? `${failed} com falha`
              : checks.length
                ? "Para os arquivos atuais"
                : "Nenhuma executada"
          }
          tone={failed ? "err" : "neutral"}
        />
        <StatTile
          label="Tempo das tarefas"
          value={duration ? formatDuration(duration) : "—"}
          sub="Da reserva à entrega"
        />
        <StatTile
          label="Tokens"
          value={
            tokens ? formatTokens(tokens.input + tokens.output) : "Não medido"
          }
          sub={
            tokens
              ? `Informado pelo host em ${tokens.measuredTasks} tarefa(s)`
              : "O host não informou o consumo"
          }
          mono={!!tokens}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="self-start lg:col-span-2">
          <PanelHeader
            title="Tarefas"
            action={
              <LinkButton
                label="Ver dependências"
                onClick={() => onNavigate("graph")}
              />
            }
          />
          <ul className="divide-y divide-line">
            {jobs.map((j) => (
              <li
                key={j.id}
                className="flex items-start justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm text-ink">
                    <span className="mr-2 font-mono-num text-ui text-ink-muted">
                      {j.id}
                    </span>
                    {j.description}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {[
                      j.owner === "main" ? "Agente principal" : j.owner,
                      j.decision && decisionLabel(j.decision),
                      j.durationMs !== undefined &&
                        formatDuration(j.durationMs),
                      j.attempts > 1 && `${j.attempts} tentativas`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <Badge tone={taskTone(j.state)}>{taskLabel(j.state)}</Badge>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Execução" />
            <dl className="space-y-2.5 p-4 text-ui">
              {(
                [
                  ["Modo", executionModeLabel(status.executionMode)],
                  ["Responsável", status.principal ?? "Ninguém reservou"],
                  ["Subagentes", status.realDelegation ? "Autorizados" : "Não"],
                  ["Complexidade", complexityLabel(status.complexity ?? "—")],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="text-right text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <PanelHeader
              title="Skills do plano"
              action={
                <LinkButton
                  label="Abrir"
                  onClick={() => onNavigate("skills")}
                />
              }
            />
            {skills.size === 0 ? (
              <p className="p-4 text-ui text-ink-muted">
                Nenhuma skill foi necessária.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {[...skills].map(([name, reason]) => (
                  <li key={name} className="px-4 py-2.5">
                    <div className="font-mono-num text-ui text-ink">{name}</div>
                    {reason && (
                      <p className="mt-0.5 text-xs text-ink-muted">{reason}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel>
        <PanelHeader
          title="Requisitos"
          action={
            <LinkButton
              label="Ver evidências"
              onClick={() => onNavigate("quality")}
            />
          }
        />
        <RequirementsList requirements={requirements} />
      </Panel>
    </div>
  );
}
