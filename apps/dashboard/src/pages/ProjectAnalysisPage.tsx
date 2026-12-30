import type { DashboardSnapshot } from "../types";
import { decisionLabel, recommendationTone, shortHash } from "../lib/format";
import {
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  StatTile,
} from "../components/ui";

export function ProjectAnalysisPage({
  snapshot,
}: {
  snapshot: DashboardSnapshot;
}) {
  const analysis = snapshot.analysis;
  const jobs = snapshot.status?.jobs ?? [];

  if (!analysis) {
    return (
      <EmptyState
        title="Análise indisponível"
        description="Inicialize o projeto para ver dependências, arquivos e recomendações de reutilização."
      />
    );
  }

  const changedFiles = jobs.flatMap((j) =>
    j.files.map((f) => ({
      file: f,
      taskId: j.id,
      state: j.state,
      hash: j.fileHashes?.[f],
      decision: j.decision,
    })),
  );

  return (
    <div className="space-y-5">
      {/* Recommendation banner */}
      <Panel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-ink-muted">
                Recomendação
              </span>
              <Badge tone={recommendationTone(analysis.recommendation)} mono>
                {decisionLabel(analysis.recommendation)}
              </Badge>
            </div>
            <p className="text-sm text-ink">{analysis.reason}</p>
          </div>
        </div>
      </Panel>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Arquivos indexados"
          value={analysis.files}
          sub={`${analysis.parsed} lido(s) de novo na última leitura`}
          tone="blue"
        />
        <StatTile
          label="Dependências"
          value={analysis.dependencies.length}
          sub="Pacotes e importações"
          tone="violet"
        />
        <StatTile
          label="Tipos de símbolo"
          value={analysis.patterns.length}
          sub="Componentes, hooks, funções…"
          tone="ok"
        />
        <StatTile
          label="Ignorados"
          value={analysis.skipped.length}
          sub="Não lidos na análise"
          tone={analysis.skipped.length > 0 ? "warn" : "neutral"}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Dependencies */}
        <Panel>
          <PanelHeader
            title="Dependências"
            subtitle={`${analysis.dependencies.length} pacote(s)`}
          />
          <div className="flex flex-wrap gap-1.5 p-4">
            {analysis.dependencies.length === 0 ? (
              <span className="text-ui text-ink-muted">
                Nenhuma dependência registrada.
              </span>
            ) : (
              analysis.dependencies.map((dep) => (
                <Badge key={dep} tone="neutral" mono>
                  {dep}
                </Badge>
              ))
            )}
          </div>
        </Panel>

        {/* Patterns */}
        <Panel>
          <PanelHeader
            title="Tipos de símbolo encontrados"
            subtitle="O que existe no código e pode ser reutilizado"
          />
          <div className="flex flex-wrap gap-1.5 p-4">
            {analysis.patterns.length === 0 ? (
              <span className="text-ui text-ink-muted">
                Nenhum símbolo encontrado.
              </span>
            ) : (
              analysis.patterns.map((p) => (
                <Badge key={p} tone="violet" mono>
                  {p}
                </Badge>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* Changed files & hashes */}
      <Panel>
        <PanelHeader
          title="Arquivos das tarefas"
          subtitle="A impressão digital permite saber se o arquivo mudou depois da entrega"
        />
        {changedFiles.length === 0 ? (
          <div className="p-4 text-ui text-ink-muted">
            Nenhum arquivo atribuído às tarefas do plano atual.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-ui">
              <thead className="border-b border-line bg-subtle text-xs text-ink-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Arquivo</th>
                  <th className="px-4 py-2 font-medium">Tarefa</th>
                  <th className="px-4 py-2 font-medium">Decisão</th>
                  <th className="px-4 py-2 font-medium">Impressão digital</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {changedFiles.map((row, idx) => (
                  <tr
                    key={`${row.taskId}-${row.file}-${idx}`}
                    className="hover:bg-subtle"
                  >
                    <td className="px-4 py-2 font-mono-num text-ink">
                      {row.file}
                    </td>
                    <td className="px-4 py-2 font-mono-num text-ink-soft">
                      {row.taskId}
                    </td>
                    <td className="px-4 py-2">
                      {row.decision ? (
                        <Badge
                          tone={recommendationTone(
                            row.decision as
                              | "REUSE"
                              | "EXTRACT"
                              | "ADAPT"
                              | "EXTEND"
                              | "REFACTOR"
                              | "CREATE",
                          )}
                          mono
                        >
                          {decisionLabel(row.decision)}
                        </Badge>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2 font-mono-num text-ink-soft">
                      {shortHash(row.hash)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Reusable Library */}
        <Panel>
          <PanelHeader
            title="Biblioteca reutilizável"
            subtitle="Bibliotecas aprovadas para o projeto"
          />
          <div className="divide-y divide-line">
            {analysis.library.length === 0 ? (
              <div className="p-4 text-ui text-ink-muted">
                Nenhuma biblioteca registrada.
              </div>
            ) : (
              analysis.library.map((lib) => (
                <div key={lib.name} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-ui font-medium text-ink">
                      {lib.name}
                    </span>
                    <div className="flex gap-1.5">
                      <Badge tone="ok" mono>
                        {lib.license}
                      </Badge>
                      <Badge tone="neutral">{lib.source}</Badge>
                    </div>
                  </div>
                  <p className="mt-1 text-ui text-ink-soft">
                    {lib.description}
                  </p>
                </div>
              ))
            )}
          </div>
        </Panel>

        {/* Skipped files */}
        <Panel>
          <PanelHeader
            title="Arquivos ignorados"
            subtitle="Muito grandes, com links ou com sintaxe inválida"
          />
          <div className="p-4">
            {analysis.skipped.length === 0 ? (
              <span className="text-ui text-ink-muted">
                Nenhum arquivo ignorado.
              </span>
            ) : (
              <ul className="space-y-1.5 font-mono-num text-ui text-ink-soft">
                {analysis.skipped.map((f) => (
                  <li
                    key={f}
                    className="rounded border border-line bg-canvas px-2.5 py-1.5"
                  >
                    {f}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
