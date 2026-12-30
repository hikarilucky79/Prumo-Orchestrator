import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import type { ContextResponse, DashboardSnapshot } from "../types";
import { formatTokens, taskLabel } from "../lib/format";
import {
  CopyButton,
  EmptyState,
  ErrorBanner,
  Panel,
  PanelHeader,
  StatTile,
} from "../components/ui";

export function ContextPage({
  snapshot,
  fetchContext,
}: {
  snapshot: DashboardSnapshot;
  fetchContext: (params: {
    task?: string;
    budget: number;
    offset: number;
  }) => Promise<ContextResponse>;
}) {
  const [task, setTask] = useState<string>("");
  const [budget, setBudget] = useState<number>(
    () => snapshot.profile?.active.contextBudget ?? 1500,
  );
  const [offset, setOffset] = useState<number>(0);
  const [data, setData] = useState<ContextResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!snapshot.initialized) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchContext({
        task: task || undefined,
        budget,
        offset,
      });
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao consultar /api/context",
      );
    } finally {
      setLoading(false);
    }
  }, [snapshot.initialized, fetchContext, task, budget, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!snapshot.initialized) {
    return (
      <EmptyState
        title="Contexto indisponível"
        description="Inicialize o projeto para ver o que seria enviado a um agente."
        commands={["prumo init", 'prumo plan "Seu objetivo"']}
      />
    );
  }

  const jobs = snapshot.status?.jobs ?? [];

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-ink-soft">
            <span>Tarefa (opcional)</span>
            <select
              value={task}
              onChange={(e) => {
                setTask(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-ui text-ink focus:border-accent"
            >
              <option value="">Plano inteiro</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.id} · {taskLabel(j.state)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs text-ink-soft">
            <span>Limite por página (tokens estimados)</span>
            <input
              type="number"
              min={64}
              max={10000}
              step={100}
              value={budget}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 64) {
                  setBudget(Math.min(10000, v));
                  setOffset(0);
                }
              }}
              className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 font-mono-num text-ui text-ink focus:border-accent"
            />
          </label>

          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex h-[34px] flex-1 items-center justify-center gap-1.5 rounded-md border border-accent/45 bg-accent/15 px-3 text-ui font-medium text-ink transition-colors hover:bg-accent/25"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Atualizar
            </button>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="Tokens estimados"
          value={data ? formatTokens(data.estimatedTokens) : "—"}
          sub="Cerca de 3 caracteres por token"
          tone="blue"
        />
        <StatTile
          label="Arquivos omitidos"
          value={data?.omittedFiles ?? "—"}
          sub="Sem relação com a tarefa"
        />
        <StatTile
          label="Posição"
          value={offset}
          sub={
            data?.next !== null && data?.next !== undefined
              ? "Há mais páginas"
              : "Última página"
          }
          tone="violet"
        />
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      <Panel>
        <PanelHeader
          title="Contexto enviado ao agente"
          subtitle="Arquivos em ordem de relevância, com as linhas de cada símbolo"
          action={
            <div className="flex items-center gap-2">
              {data?.text && <CopyButton text={data.text} label="Copiar" />}
              <button
                type="button"
                disabled={offset <= 0}
                onClick={() =>
                  setOffset((prev) => Math.max(0, prev - budget * 3))
                }
                aria-label="Página anterior"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-line bg-elevated text-ink-soft hover:text-ink disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={data?.next === null || data?.next === undefined}
                onClick={() => {
                  if (data?.next !== null && data?.next !== undefined) {
                    setOffset(data.next);
                  }
                }}
                aria-label="Próxima página"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-line bg-elevated text-ink-soft hover:text-ink disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          }
        />
        <div className="p-4">
          {loading && !data ? (
            <div className="flex items-center gap-2 text-ui text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              Consultando contexto…
            </div>
          ) : (
            <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-canvas p-3.5 font-mono-num text-xs leading-relaxed text-ink">
              {data?.text || "Nenhum conteúdo retornado para este filtro."}
            </pre>
          )}
        </div>
      </Panel>
    </div>
  );
}
