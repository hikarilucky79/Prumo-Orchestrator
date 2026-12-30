import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AdaptedWorkflowResponse,
  ConnectionState,
  ContextResponse,
  DashboardSnapshot,
  PageId,
} from "../types";

const VALID_PAGES = new Set<PageId>([
  "overview",
  "analysis",
  "timeline",
  "graph",
  "agents",
  "skills",
  "workflows",
  "code-intelligence",
  "context",
  "quality",
  "performance",
  "history",
  "settings",
]);

function readHashPage(): PageId {
  const raw = window.location.hash.replace(/^#\/?/, "").split("?")[0] ?? "";
  return VALID_PAGES.has(raw as PageId) ? (raw as PageId) : "overview";
}

function readInitialDemoFlag(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") return true;
    if (params.get("demo") === "0") return false;
    return window.localStorage.getItem("prumo:demo") === "1";
  } catch {
    return false;
  }
}

async function getJson<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { cache: "no-store" });
  } catch {
    throw new Error(
      "O servidor local não respondeu. Confirme se `prumo dashboard` continua em execução.",
    );
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      `${body.error ?? "Resposta inesperada do servidor"} (HTTP ${res.status})`,
    );
  }
  return (await res.json()) as T;
}

export function useDashboardData() {
  const [page, setPage] = useState<PageId>(readHashPage);
  const [demoEnabled, setDemoEnabled] = useState(readInitialDemoFlag);
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>("reconnecting");
  const latest = useRef(0);

  const navigate = useCallback((next: PageId) => {
    window.location.hash = `#/${next}`;
    setPage(next);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onHash = () => setPage(readHashPage());
    window.addEventListener("hashchange", onHash);
    if (!window.location.hash)
      window.history.replaceState(null, "", "#/overview");
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const setDemoMode = useCallback((enabled: boolean) => {
    try {
      window.localStorage.setItem("prumo:demo", enabled ? "1" : "0");
    } catch {
      // Private windows may refuse storage; the choice lasts until reload.
    }
    setSnapshot(null);
    setDemoEnabled(enabled);
  }, []);

  const accept = useCallback((data: DashboardSnapshot) => {
    setSnapshot(data);
    setConnection(data.mode === "demo" ? "demo" : "live");
    setError(null);
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const data = await getJson<DashboardSnapshot>(
        demoEnabled ? "/api/snapshot?demo=1" : "/api/snapshot",
      );
      if (request === latest.current) accept(data);
    } catch (err) {
      if (request !== latest.current) return;
      setError((err as Error).message);
      setConnection("offline");
      setLoading(false);
    }
  }, [demoEnabled, accept]);

  useEffect(() => {
    if (demoEnabled) {
      void refresh();
      return;
    }
    let source: EventSource | undefined;
    let timer: number | undefined;
    let attempt = 0;
    const connect = () => {
      // The stream starts with a complete snapshot.
      source = new EventSource("/api/events");
      source.addEventListener("snapshot", (ev) => {
        attempt = 0;
        latest.current++;
        accept(
          JSON.parse((ev as MessageEvent<string>).data) as DashboardSnapshot,
        );
      });
      source.onerror = () => {
        source?.close();
        attempt++;
        setConnection(attempt > 3 ? "offline" : "reconnecting");
        // A plain request explains the reason, which the stream does not.
        if (attempt === 1) void refresh();
        timer = window.setTimeout(
          connect,
          Math.min(10_000, 1000 * 2 ** Math.min(attempt - 1, 3)),
        );
      };
    };
    connect();
    return () => {
      source?.close();
      window.clearTimeout(timer);
    };
  }, [demoEnabled, accept, refresh]);

  const isDemoActive = demoEnabled || snapshot?.mode === "demo";
  const api = useCallback(
    <T>(path: string, params: Record<string, string | undefined> = {}) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params))
        if (value) query.set(key, value);
      if (isDemoActive) query.set("demo", "1");
      const text = query.toString();
      return getJson<T>("/api/" + path + (text ? "?" + text : ""));
    },
    [isDemoActive],
  );

  const fetchSkillBody = useCallback(
    (name: string) =>
      api<{ name: string; body: string }>("skills/" + encodeURIComponent(name)),
    [api],
  );
  const fetchContext = useCallback(
    (params: { task?: string; budget: number; offset: number }) =>
      api<ContextResponse>("context", {
        task: params.task,
        budget: String(params.budget),
        offset: String(params.offset),
      }),
    [api],
  );
  const fetchWorkflowAdapted = useCallback(
    (id: string, goal?: string) =>
      api<AdaptedWorkflowResponse>("workflows/" + encodeURIComponent(id), {
        adapt: "1",
        goal: goal?.trim(),
      }),
    [api],
  );

  return {
    page,
    navigate,
    snapshot,
    loading,
    error,
    connection,
    lastUpdated: snapshot?.capturedAt ?? null,
    isDemoActive,
    demoEnabled,
    setDemoMode,
    refresh,
    fetchSkillBody,
    fetchContext,
    fetchWorkflowAdapted,
  };
}
