import type { ReactNode } from 'react';
import type { AppTab } from '../../hooks/useCompanyStory.ts';

export interface AppShellProps {
  readonly companyName: string;
  readonly isBundledSample: boolean;
  readonly activeTab: AppTab;
  readonly issueCount: number;
  readonly onSelectTab: (tab: AppTab) => void;
  readonly onOpenTestJson: () => void;
  readonly onPrint: () => void;
  readonly children: ReactNode;
}

interface TabDef {
  readonly id: AppTab;
  readonly label: string;
}

const TABS: readonly TabDef[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'story', label: 'Story & Filings' },
  { id: 'financials', label: 'Financials' },
  { id: 'registry', label: 'Capital & Loans' },
  { id: 'audit', label: 'Data Quality' },
];

export function AppShell({
  companyName,
  isBundledSample,
  activeTab,
  issueCount,
  onSelectTab,
  onOpenTestJson,
  onPrint,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--fs-bg-canvas)] text-[var(--fs-ink)]">
      {/* Top editorial bar */}
      <header className="sticky top-0 z-20 bg-[var(--fs-bg-surface)] border-b border-[var(--fs-border)]">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            {/* Brand + active company */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--fs-radius-sm)] bg-[var(--fs-navy)] text-xs font-bold tracking-tight text-white"
                  aria-hidden="true"
                >
                  FS
                </span>
                <span className="text-sm font-semibold tracking-tight text-[var(--fs-navy)] whitespace-nowrap">
                  fillings_to_story
                </span>
              </div>

              <span className="hidden h-5 w-px shrink-0 bg-[var(--fs-border)] sm:inline-block" aria-hidden="true" />

              <div className="flex min-w-0 flex-1 items-center gap-2">
                <h1
                  className="safe-wrap truncate text-sm font-semibold text-[var(--fs-ink)] sm:text-base"
                  title={companyName}
                >
                  {companyName}
                </h1>
                {isBundledSample && (
                  <span className="hidden shrink-0 items-center rounded-full border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--fs-warning)] md:inline-flex">
                    Made-up sample data
                  </span>
                )}
              </div>
            </div>

            {/* Action buttons */}
            <div className="no-print flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onOpenTestJson}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 text-xs font-medium text-[var(--fs-ink)] transition-colors hover:bg-[var(--fs-bg-subtle)] sm:text-sm cursor-pointer"
              >
                Test JSON
              </button>
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--fs-radius-sm)] bg-[var(--fs-navy)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--fs-navy-hover)] sm:text-sm cursor-pointer"
              >
                Print report
              </button>
            </div>
          </div>

          {/* Mobile sample badge */}
          {isBundledSample && (
            <div className="pb-2 md:hidden">
              <span className="inline-flex items-center rounded-full border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--fs-warning)]">
                Made-up sample data
              </span>
            </div>
          )}

          {/* Responsive section navigation tabs with 44px tap targets */}
          <nav
            aria-label="Company report sections"
            className="no-print tab-scroll-strip -mb-px flex items-center gap-1"
          >
            {TABS.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-3.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[var(--fs-navy)] text-[var(--fs-navy)]'
                      : 'border-transparent text-[var(--fs-ink-muted)] hover:border-[var(--fs-border-strong)] hover:text-[var(--fs-ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === 'audit' && issueCount > 0 && (
                    <span
                      className={`tabular-nums inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                        isActive
                          ? 'bg-[var(--fs-navy)] text-white'
                          : 'bg-[var(--fs-warning-bg)] text-[var(--fs-warning)] border border-[var(--fs-warning-border)]'
                      }`}
                    >
                      {issueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main section container */}
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>

      {/* Minimal print & editorial footer */}
      <footer className="border-t border-[var(--fs-border)] bg-[var(--fs-bg-surface)] py-4">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-[var(--fs-ink-muted)] sm:px-6">
          <span className="safe-wrap">
            fillings_to_story · FileSure-style audit &amp; filings intelligence
          </span>
          <span className="tabular-nums">
            {issueCount} data quality {issueCount === 1 ? 'note' : 'notes'} detected
          </span>
        </div>
      </footer>
    </div>
  );
}
