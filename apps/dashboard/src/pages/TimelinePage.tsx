import { useMemo, useState } from "react";
import { Clock } from "lucide-react";
import type { DashboardSnapshot } from "../types";
import {
  eventDetail,
  eventLabel,
  formatDateTime,
  formatDuration,
  formatTimestamp,
  taskLabel,
  taskTone,
} from "../lib/format";
import {
  Badge,
  EmptyState,
  FilterPills,
  Panel,
  PanelHeader,
  SearchInput,
  StatusDot,
} from "../components/ui";

export function TimelinePage({ snapshot }: { snapshot: DashboardSnapshot }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const status = snapshot.status;

  const events = useMemo(() => {
    const raw = status?.events ?? snapshot.handoff?.events ?? [];
    return [...raw].sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
    );
  }, [status?.events, snapshot.handoff?.events]);

  const tasksWithTimes = useMemo(() => {
    return [...(status?.jobs ?? [])].sort((a, b) => {
      const ta = a.startedAt ? new Date(a.startedAt).getTime() : 0;
      const tb = b.startedAt ? new Date(b.startedAt).getTime() : 0;
      return tb - ta;
    });
  }, [status?.jobs]);

  if (!snapshot.initialized || !status) {
    return (
      <EmptyState
        title="Sem eventos registrados"
        description="A linha do tempo mostra reservas, entregas e verificações do projeto."
        commands={["prumo init", 'prumo plan "Seu objetivo"']}
      />
    );
  }

  const eventTypes = [...new Set(events.map((e) => e.event))];
  const wanted = query.trim().toLowerCase();
  const filteredEvents = events.filter(
    (e) =>
      (filter === "all" || e.event === filter) &&
      (e.event + " " + eventLabel(e.event) + " " + e.detail)
        .toLowerCase()
        .includes(wanted),
  );

  const eventTone = (name: string) => {
    switch (name) {
      case "failure":
      case "cancel":
        return "err" as const;
      case "report":
      case "review":
        return "ok" as const;
      case "claim":
      case "plan":
        return "blue" as const;
      case "stage":
        return "violet" as const;
      default:
        return "neutral" as const;
    }
  };

  return (
    <div className="space-y-5">
      {/* Task execution timeline bars */}
      <Panel>
        <PanelHeader title="Tarefas" subtitle="Da reserva até a entrega" />
        {tasksWithTimes.length === 0 ? (
          <div className="p-4 text-ui text-ink-muted">
            Nenhuma tarefa no plano atual.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {tasksWithTimes.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusDot
                      tone={taskTone(t.state)}
                      pulse={t.state === "RUNNING"}
                    />
                    <span className="font-mono-num text-ui font-medium text-ink">
                      {t.id}
                    </span>
                    <Badge tone="neutral">{t.owner}</Badge>
                    <Badge tone={taskTone(t.state)}>{taskLabel(t.state)}</Badge>
                  </div>
                  <p className="truncate text-ui text-ink-soft">
                    {t.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-ink-soft">
                  <span>Início: {formatTimestamp(t.startedAt)}</span>
                  <span>Fim: {formatTimestamp(t.finishedAt)}</span>
                  <Badge tone={t.durationMs ? "blue" : "neutral"} mono>
                    <Clock className="h-3 w-3" />
                    {formatDuration(t.durationMs)}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Chronological event stream */}
      <Panel>
        <PanelHeader
          title="Eventos"
          subtitle={`${filteredEvents.length} de ${events.length} evento(s)`}
        />
        <div className="space-y-2.5 border-b border-line px-4 py-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Buscar nos eventos…"
            label="Buscar nos eventos"
          />
          <FilterPills
            ariaLabel="Filtrar eventos por tipo"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: "Todos", count: events.length },
              ...eventTypes.map((et) => ({
                id: et,
                label: eventLabel(et),
                count: events.filter((e) => e.event === et).length,
              })),
            ]}
          />
        </div>
        <div className="p-4">
          {filteredEvents.length === 0 ? (
            <p className="text-ui text-ink-muted">
              Nenhum evento corresponde ao filtro selecionado.
            </p>
          ) : (
            <ol className="relative space-y-3 border-l border-line pl-4">
              {filteredEvents.map((ev, i) => (
                <li key={`${ev.at}-${ev.event}-${i}`} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-canvas bg-accent"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={eventTone(ev.event)} mono>
                        {eventLabel(ev.event)}
                      </Badge>
                      <span className="text-ui text-ink">
                        {eventDetail(ev.event, ev.detail)}
                      </span>
                    </div>
                    <time className="font-mono-num text-xs text-ink-muted">
                      {formatDateTime(ev.at)}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Panel>
    </div>
  );
}
