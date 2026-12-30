import { AlertTriangle } from "lucide-react";
import type { DashboardSnapshot } from "../types";
import { matchLabel } from "../lib/format";
import {
  Badge,
  EmptyState,
  Panel,
  PanelHeader,
  ProgressBar,
  StatTile,
} from "../components/ui";

export function CodeIntelligencePage({
  snapshot,
}: {
  snapshot: DashboardSnapshot;
}) {
  const analysis = snapshot.analysis;

  if (!analysis) {
    return (
      <EmptyState
        title="Análise de código indisponível"
        description="Inicialize o projeto para encontrar código reutilizável, repetido ou complexo."
        commands={["prumo init", "prumo analyze"]}
      />
    );
  }

  const maxComplexity = Math.max(
    1,
    ...analysis.mostComplex.map((s) => s.complexity),
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Grupos repetidos"
          value={analysis.duplicateGroups}
          sub="Trechos com a mesma lógica"
          tone={analysis.duplicateGroups > 0 ? "warn" : "ok"}
        />
        <StatTile
          label="Maior complexidade"
          value={analysis.mostComplex[0]?.complexity ?? 0}
          sub={analysis.mostComplex[0]?.name ?? "—"}
          tone={
            (analysis.mostComplex[0]?.complexity ?? 0) >= 12 ? "warn" : "blue"
          }
        />
        <StatTile
          label="Talvez sem uso"
          value={analysis.possiblyUnused.length}
          sub="Sem referência no projeto"
          tone="neutral"
        />
        <StatTile
          label="Reutilizáveis"
          value={analysis.candidates.length}
          sub="Relacionados ao objetivo"
          tone="violet"
        />
      </div>

      {/* Duplicates */}
      <Panel>
        <PanelHeader
          title="Código repetido"
          subtitle="Confirme o comportamento e cubra com testes antes de unificar"
        />
        {analysis.duplicates.length === 0 ? (
          <div className="p-4 text-ui text-ok-soft">
            Nenhuma repetição relevante encontrada.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {analysis.duplicates.map((dup, i) => (
              <div key={`${dup.match}-${i}`} className="p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-warn" />
                  <Badge tone="warn">{matchLabel(dup.match)}</Badge>
                  <span className="text-ui text-ink-soft">
                    {dup.locations.length} ocorrências
                  </span>
                </div>
                <ul className="space-y-1 font-mono-num text-xs text-ink">
                  {dup.locations.map((loc) => (
                    <li
                      key={loc}
                      className="rounded border border-line bg-canvas px-2.5 py-1.5"
                    >
                      {loc}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Most Complex */}
        <Panel>
          <PanelHeader
            title="Funções mais complexas"
            subtitle="Quantidade aproximada de caminhos de decisão"
          />
          <div className="divide-y divide-line">
            {analysis.mostComplex.length === 0 ? (
              <div className="p-4 text-ui text-ink-muted">
                Nenhuma função acima de 5 caminhos.
              </div>
            ) : (
              analysis.mostComplex.map((sym) => (
                <div
                  key={`${sym.file}:${sym.line}:${sym.name}`}
                  className="px-4 py-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono-num text-ui font-medium text-ink">
                        {sym.name}
                      </span>{" "}
                      <Badge tone="neutral">{sym.kind}</Badge>
                    </div>
                    <Badge tone={sym.complexity >= 12 ? "warn" : "blue"} mono>
                      {sym.complexity}
                    </Badge>
                  </div>
                  <ProgressBar
                    value={sym.complexity}
                    max={maxComplexity}
                    tone={sym.complexity >= 12 ? "warn" : "blue"}
                    label={`Complexidade de ${sym.name}`}
                  />
                  <div className="truncate font-mono-num text-xs text-ink-muted">
                    {sym.file}:{sym.line}
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>

        {/* Reuse candidates */}
        <Panel>
          <PanelHeader
            title="Código para reutilizar"
            subtitle="Leia estes trechos antes de criar algo novo"
          />
          <div className="divide-y divide-line">
            {analysis.candidates.length === 0 ? (
              <div className="p-4 text-ui text-ink-muted">
                Nada relacionado ao objetivo atual.
              </div>
            ) : (
              analysis.candidates.map((cand) => (
                <div
                  key={`${cand.file}:${cand.line}:${cand.name}`}
                  className="px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-ui font-medium text-ink">
                      {cand.name}
                    </span>
                    <Badge tone="violet">{cand.kind}</Badge>
                  </div>
                  <div className="mt-1 truncate font-mono-num text-xs text-ink-muted">
                    {cand.file}:{cand.line}
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* Possibly unused */}
      <Panel>
        <PanelHeader
          title="Talvez sem uso"
          subtitle="A análise não vê usos dinâmicos nem externos. Confirme antes de remover"
        />
        <div className="p-4">
          {analysis.possiblyUnused.length === 0 ? (
            <span className="text-ui text-ok-soft">
              Nenhum símbolo sem referência.
            </span>
          ) : (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {analysis.possiblyUnused.map((item) => (
                <div
                  key={item}
                  className="truncate rounded border border-line bg-canvas px-2.5 py-1.5 font-mono-num text-xs text-ink-soft"
                >
                  {item}
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
