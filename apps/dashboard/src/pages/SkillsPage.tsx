import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, GitBranch, Loader2 } from "lucide-react";
import type { DashboardSnapshot, SkillMetadata } from "../types";
import { categoryLabel } from "../lib/format";
import {
  Badge,
  Drawer,
  ErrorBanner,
  FilterPills,
  Panel,
  PanelHeader,
  SearchInput,
} from "../components/ui";

export function SkillsPage({
  snapshot,
  fetchSkillBody,
}: {
  snapshot: DashboardSnapshot;
  fetchSkillBody: (name: string) => Promise<{ name: string; body: string }>;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [activeSkill, setActiveSkill] = useState<SkillMetadata | null>(null);
  const [skillBody, setSkillBody] = useState<string | null>(null);
  const [loadingBody, setLoadingBody] = useState(false);
  const [bodyError, setBodyError] = useState<string | null>(null);

  const selectedInPlan = useMemo(() => {
    const map = new Map<string, { tasks: string[]; reasons: string[] }>();
    for (const j of snapshot.status?.jobs ?? []) {
      for (const sk of j.skills) {
        const entry = map.get(sk) ?? { tasks: [], reasons: [] };
        entry.tasks.push(j.id);
        const r = j.selectionReasons?.[sk];
        if (r && !entry.reasons.includes(r)) entry.reasons.push(r);
        map.set(sk, entry);
      }
    }
    return map;
  }, [snapshot.status?.jobs]);

  const conflicts = useMemo(() => {
    const chosen = new Set(selectedInPlan.keys());
    const found: Array<{ a: string; b: string }> = [];
    const seen = new Set<string>();
    for (const sk of snapshot.skills) {
      if (!chosen.has(sk.name)) continue;
      for (const c of sk.conflicts ?? []) {
        if (chosen.has(c)) {
          const key = [sk.name, c].sort().join("::");
          if (!seen.has(key)) {
            seen.add(key);
            found.push({ a: sk.name, b: c });
          }
        }
      }
    }
    return found;
  }, [snapshot.skills, selectedInPlan]);

  const missingDeps = useMemo(() => {
    const chosen = new Set(selectedInPlan.keys());
    const missing: Array<{ skill: string; dep: string }> = [];
    for (const sk of snapshot.skills) {
      if (!chosen.has(sk.name)) continue;
      for (const dep of sk.dependencies ?? []) {
        if (!chosen.has(dep)) missing.push({ skill: sk.name, dep });
      }
    }
    return missing;
  }, [snapshot.skills, selectedInPlan]);

  const categories = useMemo(
    () => [...new Set(snapshot.skills.map((s) => s.category))].sort(),
    [snapshot.skills],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.skills.filter((s) => {
      if (category === "selected" && !selectedInPlan.has(s.name)) return false;
      if (
        category !== "all" &&
        category !== "selected" &&
        s.category !== category
      )
        return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [snapshot.skills, query, category, selectedInPlan]);

  const openSkill = async (skill: SkillMetadata) => {
    setActiveSkill(skill);
    setSkillBody(null);
    setBodyError(null);
    setLoadingBody(true);
    try {
      const res = await fetchSkillBody(skill.name);
      setSkillBody(res.body);
    } catch (err) {
      setBodyError(
        err instanceof Error ? err.message : "Erro ao carregar SKILL.md",
      );
    } finally {
      setLoadingBody(false);
    }
  };

  return (
    <div className="space-y-4">
      {(conflicts.length > 0 || missingDeps.length > 0) && (
        <Panel className="border-warn/40 bg-warn/10 p-3.5 text-ui text-warn-soft space-y-1.5">
          {conflicts.length > 0 && (
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <div>
                <strong>Conflito(s) detectado(s) no plano:</strong>{" "}
                {conflicts.map((c) => `${c.a} ↔ ${c.b}`).join(", ")}
              </div>
            </div>
          )}
          {missingDeps.length > 0 && (
            <div className="flex items-start gap-2">
              <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <div>
                <strong>Dependência(s) recomendada(s) fora do plano:</strong>{" "}
                {missingDeps.map((m) => `${m.skill} → ${m.dep}`).join(", ")}
              </div>
            </div>
          )}
        </Panel>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Buscar skill por nome, descrição ou categoria…"
          label="Buscar skills"
        />
        <Badge tone="neutral" mono>
          {filtered.length}/{snapshot.skills.length} skills
        </Badge>
      </div>

      <FilterPills
        ariaLabel="Filtrar skills por categoria"
        value={category}
        onChange={setCategory}
        options={[
          { id: "all", label: "Todas", count: snapshot.skills.length },
          { id: "selected", label: "No plano", count: selectedInPlan.size },
          ...categories.map((cat) => ({
            id: cat,
            label: categoryLabel(cat),
            count: snapshot.skills.filter((s) => s.category === cat).length,
          })),
        ]}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((skill) => {
          const planInfo = selectedInPlan.get(skill.name);
          return (
            <button
              key={skill.name}
              type="button"
              onClick={() => void openSkill(skill)}
              className={`flex min-w-0 flex-col rounded-lg border p-4 text-left transition-colors hover:border-line-strong hover:bg-subtle ${
                planInfo ? "border-accent/35 bg-panel" : "border-line bg-panel"
              }`}
            >
              <div className="flex w-full items-start justify-between gap-2">
                <span className="truncate font-mono-num text-ui font-semibold text-ink">
                  {skill.name}
                </span>
                <div className="flex shrink-0 gap-1">
                  {planInfo && <Badge tone="violet">No plano</Badge>}
                  <Badge tone="neutral">{categoryLabel(skill.category)}</Badge>
                </div>
              </div>

              <p className="mt-2 line-clamp-2 text-ui leading-relaxed text-ink-soft">
                {skill.description}
              </p>

              {planInfo?.reasons[0] && (
                <div className="mt-2.5 rounded border border-accent/25 bg-accent/10 px-2 py-1 text-xs text-accent-soft">
                  {planInfo.reasons[0]}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                {skill.priority !== undefined && (
                  <span className="font-mono-num">
                    prioridade {skill.priority}
                  </span>
                )}
                {(skill.dependencies?.length ?? 0) > 0 && (
                  <Badge tone="blue" mono>
                    {skill.dependencies?.length} dependência(s)
                  </Badge>
                )}
                {(skill.conflicts?.length ?? 0) > 0 && (
                  <span className="min-w-0 break-words text-warn-soft">
                    conflita com {skill.conflicts?.join(", ")}
                  </span>
                )}
                <span className="ml-auto inline-flex items-center gap-1 text-ink-soft">
                  <BookOpen className="h-3 w-3" /> Ler
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <Drawer
        open={Boolean(activeSkill)}
        title={activeSkill ? activeSkill.name : ""}
        onClose={() => setActiveSkill(null)}
      >
        {activeSkill && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="neutral">
                {categoryLabel(activeSkill.category)}
              </Badge>
              {activeSkill.priority !== undefined && (
                <Badge tone="violet" mono>
                  prioridade {activeSkill.priority}
                </Badge>
              )}
              {(activeSkill.tools ?? []).map((t) => (
                <Badge key={t} tone="blue" mono>
                  {t}
                </Badge>
              ))}
            </div>

            {(activeSkill.dependencies?.length ?? 0) > 0 && (
              <div className="text-ui">
                <span className="text-ink-muted">Dependências: </span>
                <span className="font-mono-num text-ink">
                  {activeSkill.dependencies?.join(", ")}
                </span>
              </div>
            )}

            {(activeSkill.conflicts?.length ?? 0) > 0 && (
              <div className="text-ui">
                <span className="text-warn-soft">Conflitos declarados: </span>
                <span className="font-mono-num text-warn-soft">
                  {activeSkill.conflicts?.join(", ")}
                </span>
              </div>
            )}

            <Panel>
              <PanelHeader
                title="Instruções"
                subtitle="Lidas somente quando a skill é usada"
              />
              <div className="p-4">
                {loadingBody ? (
                  <div className="flex items-center gap-2 text-ui text-ink-soft">
                    <Loader2 className="h-4 w-4 animate-spin text-accent" />
                    Carregando instruções da skill…
                  </div>
                ) : bodyError ? (
                  <ErrorBanner
                    message={bodyError}
                    onRetry={() => void openSkill(activeSkill)}
                  />
                ) : (
                  <pre className="whitespace-pre-wrap break-words font-mono-num text-xs leading-relaxed text-ink">
                    {skillBody}
                  </pre>
                )}
              </div>
            </Panel>
          </div>
        )}
      </Drawer>
    </div>
  );
}
