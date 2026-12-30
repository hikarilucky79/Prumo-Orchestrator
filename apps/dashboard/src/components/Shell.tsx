import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  Bot,
  Boxes,
  Clock,
  Code2,
  FlaskConical,
  FolderGit2,
  GitBranch,
  History,
  Layers,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
} from "lucide-react";
import type { ConnectionState, PageId } from "../types";
import { formatTimestamp } from "../lib/format";
import { StatusDot, useLayer } from "./ui";

export interface NavItem {
  id: PageId;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}

export const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Execução",
    items: [
      {
        id: "overview",
        label: "Visão geral",
        description: "Andamento, próximos passos e pendências",
        icon: LayoutDashboard,
      },
      {
        id: "graph",
        label: "Tarefas",
        description: "Dependências e detalhes de cada tarefa",
        icon: GitBranch,
      },
      {
        id: "timeline",
        label: "Linha do tempo",
        description: "Duração das tarefas e eventos",
        icon: Clock,
      },
    ],
  },
  {
    label: "Projeto e código",
    items: [
      {
        id: "analysis",
        label: "Projeto",
        description: "Tecnologias, arquivos e bibliotecas",
        icon: FolderGit2,
      },
      {
        id: "code-intelligence",
        label: "Código",
        description: "Reutilização, repetição e complexidade",
        icon: Code2,
      },
      {
        id: "context",
        label: "Contexto",
        description: "O que é enviado ao agente em cada página",
        icon: Layers,
      },
    ],
  },
  {
    label: "Catálogos",
    items: [
      {
        id: "agents",
        label: "Agentes",
        description: "Papéis especializados e suas tarefas",
        icon: Bot,
      },
      {
        id: "skills",
        label: "Skills",
        description: "Instruções carregadas sob demanda",
        icon: Sparkles,
      },
      {
        id: "workflows",
        label: "Workflows",
        description: "Etapas adaptáveis ao projeto",
        icon: Workflow,
      },
    ],
  },
  {
    label: "Resultado",
    items: [
      {
        id: "quality",
        label: "Qualidade",
        description: "Requisitos, verificações e revisão",
        icon: ShieldCheck,
      },
      {
        id: "performance",
        label: "Desempenho",
        description: "Durações e consumo informado",
        icon: Activity,
      },
      {
        id: "history",
        label: "Histórico",
        description: "Decisões e transferência de contexto",
        icon: History,
      },
      {
        id: "settings",
        label: "Configurações",
        description: "Perfil, ambiente e compatibilidade",
        icon: Settings,
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

function connectionMeta(state: ConnectionState) {
  switch (state) {
    case "live":
      return { label: "Ao vivo", tone: "ok" as const, pulse: true };
    case "demo":
      return { label: "Demo", tone: "warn" as const, pulse: false };
    case "reconnecting":
      return { label: "Reconectando", tone: "blue" as const, pulse: true };
    case "offline":
    default:
      return { label: "Offline", tone: "err" as const, pulse: false };
  }
}

export function Shell({
  page,
  onNavigate,
  root,
  version,
  connection,
  isDemoActive,
  lastUpdated,
  onRefresh,
  onDisableDemo,
  children,
}: {
  page: PageId;
  onNavigate: (p: PageId) => void;
  root: string | undefined;
  version: string | undefined;
  connection: ConnectionState;
  isDemoActive: boolean;
  lastUpdated: string | null;
  onRefresh: () => void;
  onDisableDemo: () => void;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const current = ALL_NAV_ITEMS.find((i) => i.id === page) ?? ALL_NAV_ITEMS[0]!;
  const conn = connectionMeta(connection);

  const drawer = useLayer(mobileOpen, () => setMobileOpen(false));

  useEffect(() => {
    document.title = current.label + " · Prumo";
  }, [current.label]);

  const handleSelect = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3.5">
        <a
          href="#/overview"
          onClick={(e) => {
            e.preventDefault();
            handleSelect("overview");
          }}
          className="flex items-center gap-2 text-ink"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-accent/40 bg-accent/15 text-accent-soft">
            <Boxes className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Prumo</span>
          <span className="rounded border border-line bg-elevated px-1 py-0 text-xs font-mono-num text-ink-soft">
            {version ? "v" + version : "…"}
          </span>
        </a>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Fechar menu de navegação"
          className="rounded p-1 text-ink-soft hover:bg-elevated hover:text-ink lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        aria-label="Navegação principal"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2 pb-1.5 text-xs font-medium text-ink-muted">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#/${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSelect(item.id);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={`group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-ui font-medium transition-colors ${
                        active
                          ? "bg-elevated text-ink ring-1 ring-inset ring-line"
                          : "text-ink-soft hover:bg-subtle hover:text-ink"
                      }`}
                    >
                      <Icon
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                          active
                            ? "text-accent"
                            : "text-ink-muted group-hover:text-ink-soft"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                      {active && (
                        <span
                          aria-hidden="true"
                          className="ml-auto h-1.5 w-1.5 rounded-full bg-accent"
                        />
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-line px-3 py-2.5 text-xs text-ink-muted">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-ink-soft">
            <StatusDot tone={conn.tone} pulse={conn.pulse} />
            {conn.label}
          </span>
          <span className="font-mono-num">
            {lastUpdated ? formatTimestamp(lastUpdated) : "—"}
          </span>
        </div>
        {root && (
          <div
            title={root}
            className="mt-1.5 truncate font-mono-num text-xs text-ink-muted"
          >
            {root}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-ui focus:font-medium focus:text-white"
      >
        Ir para o conteúdo principal
      </a>

      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:flex lg:w-[232px] lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-canvas lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            ref={drawer}
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navegação"
            className="flex h-full w-[260px] max-w-[82vw] flex-col border-r border-line bg-canvas"
          >
            {sidebarContent}
          </div>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {isDemoActive && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-warn/35 bg-warn/12 px-4 py-1.5 text-xs font-medium text-warn-soft"
          >
            <div className="flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5 shrink-0 text-warn" />
              <span>
                MODO DEMONSTRAÇÃO — dados ilustrativos isolados do seu projeto
              </span>
            </div>
            <button
              type="button"
              onClick={onDisableDemo}
              className="rounded border border-warn/40 bg-elevated px-2 py-0.5 text-xs font-medium text-warn-soft transition-colors hover:bg-elevated"
            >
              Sair da demo
            </button>
          </div>
        )}

        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu de navegação"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-panel text-ink-soft transition-colors hover:text-ink lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight text-ink">
                {current.label}
              </h1>
            </div>
            <span className="hidden text-ui text-ink-muted sm:inline">·</span>
            <p className="hidden truncate text-ui text-ink-soft sm:block">
              {current.description}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1 text-xs font-medium text-ink-soft"
              title="Conexão com o servidor local"
            >
              <StatusDot tone={conn.tone} pulse={conn.pulse} />
              <span>{conn.label}</span>
            </span>
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Atualizar dados"
              title="Atualizar dados"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-line bg-panel text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-7"
        >
          <div className="mx-auto w-full max-w-[1320px] space-y-5">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
