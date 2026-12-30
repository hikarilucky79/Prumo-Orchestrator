import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Copy, RefreshCw, Search, X } from "lucide-react";
import { requirementLabel, type Tone } from "../lib/format";
import type { RequirementStatus } from "../types";

const TONE_BADGE: Record<Tone, string> = {
  neutral: "bg-elevated text-ink-soft border-line",
  violet: "bg-accent/12 text-accent-soft border-accent/35",
  blue: "bg-info/12 text-info-soft border-info/35",
  ok: "bg-ok/12 text-ok-soft border-ok/30",
  warn: "bg-warn/12 text-warn-soft border-warn/35",
  err: "bg-err/12 text-err-soft border-err/35",
};

const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-ink-muted",
  violet: "bg-accent",
  blue: "bg-info",
  ok: "bg-ok",
  warn: "bg-warn",
  err: "bg-err",
};

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-line bg-panel ${className}`}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 ${className}`}
    >
      <div className="min-w-0">
        <h2 className="text-sm font-semibold tracking-tight text-ink">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-ui text-ink-soft">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  mono = false,
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-xs font-medium leading-4 whitespace-nowrap ${TONE_BADGE[tone]} ${mono ? "font-mono-num" : ""} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusDot({
  tone = "neutral",
  pulse = false,
}: {
  tone?: Tone;
  pulse?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[tone]} ${pulse ? "animate-pulse-soft" : ""}`}
    />
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = "neutral",
  mono = true,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  mono?: boolean;
}) {
  const color =
    tone === "err"
      ? "text-err-soft"
      : tone === "warn"
        ? "text-warn-soft"
        : "text-ink";
  return (
    <div className="rounded-lg border border-line bg-panel p-3.5">
      <div className="text-ui text-ink-soft">{label}</div>
      <div
        className={`mt-1 text-xl font-semibold leading-tight ${color} ${mono ? "font-mono-num" : ""}`}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-ink-muted">{sub}</div>}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  tone = "violet",
  label,
}: {
  value: number;
  max: number;
  tone?: "violet" | "blue" | "ok" | "warn" | "err";
  label?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const fill =
    tone === "ok"
      ? "bg-ok"
      : tone === "blue"
        ? "bg-info"
        : tone === "warn"
          ? "bg-warn"
          : tone === "err"
            ? "bg-err"
            : "bg-accent";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-elevated"
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${fill}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function CopyButton({
  text,
  label = "Copiar",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={label}
      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-elevated"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-ok" />
          Copiado
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-ink-soft" />
          {label}
        </>
      )}
    </button>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className="relative flex-1 min-w-[200px]">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-ui text-ink placeholder:text-ink-muted transition-colors hover:border-line-strong focus:border-accent"
      />
    </div>
  );
}

export function FilterPills({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ id: string; label: string; count?: number }>;
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-1.5"
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              active
                ? "border-accent/50 bg-accent/15 text-ink"
                : "border-line bg-panel text-ink-soft hover:border-line-strong hover:text-ink"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="font-mono-num text-xs text-ink-muted">
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-err/40 bg-err/10 px-4 py-3 text-ui text-err-soft"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-err" />
        <div>
          <div className="font-medium text-ink">
            Erro ao carregar dados do servidor local
          </div>
          <div className="mt-0.5 text-err-soft">{message}</div>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-md border border-err/40 bg-elevated px-3 py-1.5 text-ui font-medium text-ink transition-colors hover:bg-elevated"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  commands,
  action,
}: {
  title: string;
  description: string;
  commands?: string[];
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong bg-panel p-6 sm:p-8">
      <div className="max-w-xl">
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        <p className="mt-1.5 text-ui leading-relaxed text-ink-soft">
          {description}
        </p>
        {commands && commands.length > 0 && (
          <div className="mt-4 space-y-2">
            {commands.map((cmd) => (
              <div
                key={cmd}
                className="flex items-center justify-between gap-3 rounded-md border border-line bg-canvas px-3 py-2"
              >
                <code className="overflow-x-auto font-mono-num text-ui text-ink">
                  {cmd}
                </code>
                <CopyButton text={cmd} label="Copiar" />
              </div>
            ))}
          </div>
        )}
        {action && <div className="mt-5 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

/** Keeps Tab inside an open layer, closes it with Esc and restores the focus. */
export function useLayer(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const items = () =>
      [
        ...(ref.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not(:disabled), input, select, [tabindex='0']",
        ) ?? []),
      ].filter((el) => el.tabIndex >= 0);
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      const list = items();
      const edge = e.shiftKey ? list[0] : list.at(-1);
      if (
        document.activeElement === edge ||
        !ref.current?.contains(document.activeElement)
      ) {
        e.preventDefault();
        (e.shiftKey ? list.at(-1) : list[0])?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [open]);
  return ref;
}

export function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useLayer(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div aria-hidden="true" onClick={onClose} className="flex-1" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-full w-full max-w-lg flex-col border-l border-line bg-panel"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-md border border-line bg-elevated p-1.5 text-ink-soft transition-colors hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function RequirementsList({
  requirements,
}: {
  requirements: RequirementStatus[];
}) {
  return (
    <ul className="divide-y divide-line">
      {requirements.map((r) => (
        <li
          key={r.id}
          className="flex items-start justify-between gap-3 px-4 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm text-ink">
              <span className="mr-2 font-mono-num text-ui text-ink-muted">
                {r.id}
              </span>
              {r.description}
            </p>
            <p className="mt-0.5 text-ui text-ink-soft">{r.acceptance}</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              {r.state === "VERIFIED" ? "Comprovado por " : "Exige "}
              {r.evidence === "check"
                ? "verificação aprovada: " + r.check
                : "arquivo entregue"}
            </p>
          </div>
          <Badge
            tone={
              r.state === "VERIFIED"
                ? "ok"
                : r.state === "FAILED"
                  ? "err"
                  : "neutral"
            }
          >
            {requirementLabel(r.state)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
