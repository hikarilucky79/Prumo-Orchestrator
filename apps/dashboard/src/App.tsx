import { Loader2 } from "lucide-react";
import { useDashboardData } from "./hooks/useDashboardData";
import { Shell } from "./components/Shell";
import { ErrorBanner } from "./components/ui";
import { OverviewPage } from "./pages/OverviewPage";
import { ProjectAnalysisPage } from "./pages/ProjectAnalysisPage";
import { TimelinePage } from "./pages/TimelinePage";
import { TaskGraphPage } from "./pages/TaskGraphPage";
import { AgentsPage } from "./pages/AgentsPage";
import { SkillsPage } from "./pages/SkillsPage";
import { WorkflowsPage } from "./pages/WorkflowsPage";
import { CodeIntelligencePage } from "./pages/CodeIntelligencePage";
import { ContextPage } from "./pages/ContextPage";
import { QualityPage } from "./pages/QualityPage";
import { PerformancePage } from "./pages/PerformancePage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";

export function App() {
  const {
    page,
    navigate,
    snapshot,
    loading,
    error,
    connection,
    lastUpdated,
    isDemoActive,
    demoEnabled,
    setDemoMode,
    refresh,
    fetchSkillBody,
    fetchContext,
    fetchWorkflowAdapted,
  } = useDashboardData();

  const renderContent = () => {
    if (error && !snapshot) {
      return (
        <div className="space-y-4">
          <ErrorBanner message={error} onRetry={() => void refresh()} />
          <div className="rounded-lg border border-line bg-panel p-5 text-ui text-ink-soft">
            Verifique se o servidor local está em execução (
            <code className="font-mono-num text-ink">prumo dashboard</code>) ou
            explore o painel com dados de exemplo.
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setDemoMode(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-warn/40 bg-warn/12 px-3 py-1.5 text-ui font-medium text-warn-soft transition-colors hover:bg-warn/20"
              >
                Abrir demonstração
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!snapshot) {
      return (
        <div
          role="status"
          className="flex min-h-[280px] items-center justify-center rounded-lg border border-line bg-panel text-sm text-ink-soft"
        >
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent" />
          {loading ? "Carregando o projeto…" : "Aguardando dados…"}
        </div>
      );
    }

    switch (page) {
      case "overview":
        return (
          <OverviewPage
            snapshot={snapshot}
            onNavigate={navigate}
            onEnableDemo={() => setDemoMode(true)}
          />
        );
      case "analysis":
        return <ProjectAnalysisPage snapshot={snapshot} />;
      case "timeline":
        return <TimelinePage snapshot={snapshot} />;
      case "graph":
        return <TaskGraphPage snapshot={snapshot} />;
      case "agents":
        return <AgentsPage snapshot={snapshot} />;
      case "skills":
        return (
          <SkillsPage snapshot={snapshot} fetchSkillBody={fetchSkillBody} />
        );
      case "workflows":
        return (
          <WorkflowsPage
            snapshot={snapshot}
            fetchWorkflowAdapted={fetchWorkflowAdapted}
          />
        );
      case "code-intelligence":
        return <CodeIntelligencePage snapshot={snapshot} />;
      case "context":
        return <ContextPage snapshot={snapshot} fetchContext={fetchContext} />;
      case "quality":
        return <QualityPage snapshot={snapshot} />;
      case "performance":
        return <PerformancePage snapshot={snapshot} />;
      case "history":
        return <HistoryPage snapshot={snapshot} />;
      case "settings":
        return (
          <SettingsPage
            snapshot={snapshot}
            demoEnabled={demoEnabled}
            onToggleDemo={setDemoMode}
          />
        );
      default:
        return (
          <OverviewPage
            snapshot={snapshot}
            onNavigate={navigate}
            onEnableDemo={() => setDemoMode(true)}
          />
        );
    }
  };

  return (
    <Shell
      page={page}
      onNavigate={navigate}
      root={snapshot?.root}
      version={snapshot?.version}
      connection={connection}
      isDemoActive={isDemoActive}
      lastUpdated={lastUpdated}
      onRefresh={() => void refresh()}
      onDisableDemo={() => setDemoMode(false)}
    >
      {error && snapshot && (
        <ErrorBanner message={error} onRetry={() => void refresh()} />
      )}
      {snapshot?.error && (
        <ErrorBanner message={snapshot.error} onRetry={() => void refresh()} />
      )}
      {renderContent()}
    </Shell>
  );
}
