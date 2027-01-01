import type { LoopTokens } from "../types";
import { formatTokens } from "../lib/format";
import { Panel, PanelHeader, StatTile } from "./ui";

const unknown = "não informado";
const show = (value: number | string | null | undefined) =>
  typeof value === "string" ? value : formatTokens(value, unknown);

/** What the implementer and the judge of `prumo loop` reported. */
export function LoopTokensPanel({ data }: { data: LoopTokens | null }) {
  const c = data?.coverage;
  const rejected = data?.rejected;
  const approval = data?.approval;
  return (
    <Panel>
      <PanelHeader
        title="Tokens do loop"
        subtitle="Só o que o implementador e o juiz informaram, no plano atual"
      />
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatTile
          label="Total do loop"
          value={show(data?.total)}
          sub={
            data?.partial
              ? "Parcial: só o que foi informado"
              : `Implementador: ${show(data?.implementer)} · Juiz: ${show(data?.judge)}`
          }
        />
        <StatTile
          label="Média por tarefa"
          value={show(data?.averagePerTask)}
          sub={`${c?.informedTasks ?? 0} tarefa(s) com número`}
        />
        <StatTile
          label="Em rodadas reprovadas"
          value={
            rejected && !rejected.rounds ? "nenhuma" : show(rejected?.tokens)
          }
          sub={`${rejected?.informed ?? 0} de ${rejected?.rounds ?? 0} informaram`}
        />
        <StatTile
          label="Tentativas até aprovar"
          value={
            approval?.averageAttempts?.toLocaleString("pt-BR") ??
            "sem aprovação"
          }
          sub={`média de ${approval?.tasks ?? 0} tarefa(s) aprovada(s)`}
        />
        <StatTile
          label="Rodadas que informaram"
          value={`${c?.informed ?? 0} de ${c?.rounds ?? 0}`}
          sub={`${c?.incomplete ?? 0} sem um dos papéis · ${c?.unseparated ?? 0} sem separação`}
        />
      </div>
      {!data && (
        <div className="border-t border-line p-4 text-ui text-ink-muted">
          Nenhuma rodada do loop no plano atual.
        </div>
      )}
      {data?.tasks.map((task) => (
        <div
          key={task.id}
          role="region"
          aria-label={`Tokens de ${task.id}`}
          tabIndex={0}
          className="overflow-x-auto border-t border-line px-4 py-3"
        >
          <table className="w-full text-left text-xs font-mono-num text-ink">
            <caption className="pb-2 text-left text-ui text-ink-soft">
              {task.id} · total: {show(task.total)} ·{" "}
              {task.approved
                ? `aprovada em ${task.attempts} tentativa(s)`
                : `não aprovada, ${task.attempts} tentativa(s)`}
            </caption>
            <thead className="text-ink-muted">
              <tr>
                {["Rodada", "Veredito", "Implementador", "Juiz", "Total"].map(
                  (name) => (
                    <th
                      key={name}
                      scope="col"
                      className="py-1 pr-3 font-medium"
                    >
                      {name}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {task.rounds.map((r) => (
                <tr key={r.n}>
                  <td className="py-1 pr-3">{r.n}</td>
                  <td className="py-1 pr-3">{r.verdict}</td>
                  <td className="py-1 pr-3">{show(r.implementer)}</td>
                  <td className="py-1 pr-3">{show(r.judge)}</td>
                  <td className="py-1">
                    {show(r.total)}
                    {!r.separated && r.total !== null
                      ? " (sem separação por papel)"
                      : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </Panel>
  );
}
