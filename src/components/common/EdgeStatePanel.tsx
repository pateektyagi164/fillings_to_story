import type { ParseResult } from '../../core/schema/index.ts';

export interface EdgeStatePanelProps {
  readonly parseResult: Exclude<ParseResult, { readonly status: 'ok' }>;
  readonly onResetBundled: () => void;
  readonly onOpenInputLab: () => void;
}

export function EdgeStatePanel({
  parseResult,
  onResetBundled,
  onOpenInputLab,
}: EdgeStatePanelProps) {
  const isEmpty = parseResult.status === 'empty';

  return (
    <section
      role="alert"
      className="fs-card min-w-0 p-6 sm:p-8"
    >
      <div className="max-w-2xl">
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            isEmpty
              ? 'border-[var(--fs-border-strong)] bg-[var(--fs-bg-subtle)] text-[var(--fs-ink-muted)]'
              : 'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] text-[var(--fs-critical)]'
          }`}
        >
          {isEmpty ? 'Empty input' : 'Validation error'}
        </span>

        <h2 className="mt-3 text-lg font-bold text-[var(--fs-ink)]">
          {isEmpty ? 'No filings dataset loaded' : 'Unable to parse filings JSON'}
        </h2>

        <p className="safe-wrap mt-2 text-sm leading-relaxed text-[var(--fs-ink-muted)]">
          {parseResult.message}
        </p>

        {!isEmpty && parseResult.errors.length > 0 && (
          <div className="mt-4 rounded-[var(--fs-radius-sm)] border border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)]/50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-critical)]">
              Details ({parseResult.errors.length})
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--fs-ink)]">
              {parseResult.errors.slice(0, 8).map((err, idx) => (
                <li key={`${err.path}-${idx}`} className="safe-wrap">
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--fs-navy)] border border-[var(--fs-border)]">
                    {err.path}
                  </code>{' '}
                  <span className="text-[var(--fs-ink-muted)]">{err.message}</span>
                </li>
              ))}
              {parseResult.errors.length > 8 && (
                <li className="text-[var(--fs-ink-subtle)]">
                  +{parseResult.errors.length - 8} more validation errors
                </li>
              )}
            </ul>
          </div>
        )}

        <div className="no-print mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onResetBundled}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--fs-radius-sm)] bg-[var(--fs-navy)] px-4 text-sm font-medium text-white hover:bg-[var(--fs-navy-hover)] cursor-pointer"
          >
            Reset to bundled company
          </button>
          <button
            type="button"
            onClick={onOpenInputLab}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-4 text-sm font-medium text-[var(--fs-ink)] hover:bg-[var(--fs-bg-subtle)] cursor-pointer"
          >
            Open Input Lab
          </button>
        </div>
      </div>
    </section>
  );
}
