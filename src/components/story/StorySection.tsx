import { useState } from 'react';
import { formatDisplayDate, formatInr } from '../../core/format/index.ts';
import type { CompanyStoryModel } from '../../core/domain/index.ts';
import type { DataIssue } from '../../core/auditors/index.ts';
import type { NormalizedFiling } from '../../core/normalizers/index.ts';
import type { SelectedProvenance, SortOrder } from '../../hooks/useCompanyStory.ts';
import { ExpandableText } from '../common/index.ts';

export interface StorySectionProps {
  readonly model: CompanyStoryModel;
  readonly sortOrder: SortOrder;
  readonly onSetSortOrder: (order: SortOrder) => void;
  readonly onSelectProvenance: (item: SelectedProvenance) => void;
}

function summarizeRawFiling(filing: NormalizedFiling): string {
  if (filing.form === 'Accounts' && 'rawUnit' in filing) {
    return `Rev ${filing.rawRevenue} / Profit ${filing.rawProfit} ${filing.rawUnit} (→ ${formatInr(filing.revenueInr, 'auto')} / ${formatInr(filing.profitInr, 'auto')})`;
  }
  if (filing.form === 'Incorporation' && 'capitalInr' in filing) {
    return `Capital ${formatInr(filing.capitalInr, 'lakhs')} · Directors: ${filing.directors.join(', ')}`;
  }
  if (filing.form === 'Share allotment' && 'shares' in filing) {
    return `${filing.shares.toLocaleString('en-IN')} shares · Raised ${formatInr(filing.raisedInr, 'lakhs')}`;
  }
  if ((filing.form === 'Loan registered' || filing.form === 'Loan repaid') && 'lender' in filing) {
    return `${filing.lender} · ${formatInr(filing.amountInr, 'crores')}`;
  }
  if (filing.form === 'Annual return' && 'shareholders' in filing) {
    return `${filing.shareholders} shareholders`;
  }
  if ((filing.form === 'Director joined' || filing.form === 'Director left') && 'name' in filing) {
    return filing.name;
  }
  return filing.form;
}

function getIssuesForFiling(
  issues: readonly DataIssue[],
  filingId: string,
): readonly DataIssue[] {
  return issues.filter(
    (issue) =>
      issue.category !== 'mixed-units' &&
      issue.category !== 'derived-fy' &&
      issue.category !== 'sparse-returns' &&
      issue.affectedIds.includes(filingId),
  );
}

const PAGE_SIZE = 20;

export function StorySection({
  model,
  sortOrder,
  onSetSortOrder,
  onSelectProvenance,
}: StorySectionProps) {
  const [expandedFys, setExpandedFys] = useState<ReadonlySet<string>>(new Set());
  const [rowPages, setRowPages] = useState<Readonly<Record<string, number>>>({});
  const [chapterPage, setChapterPage] = useState(1);

  const allChapters =
    sortOrder === 'newest'
      ? [...model.storyChapters].reverse()
      : [...model.storyChapters];

  const totalChapterPages = Math.max(1, Math.ceil(allChapters.length / PAGE_SIZE));
  const safeChapterPage = Math.min(chapterPage, totalChapterPages);
  const chapters = allChapters.slice(
    (safeChapterPage - 1) * PAGE_SIZE,
    safeChapterPage * PAGE_SIZE,
  );

  const setFyRowPage = (fy: string, nextPage: number) => {
    setRowPages((prev) => ({ ...prev, [fy]: nextPage }));
  };

  const toggleFy = (fy: string) => {
    setExpandedFys((prev) => {
      const next = new Set(prev);
      if (next.has(fy)) {
        next.delete(fy);
      } else {
        next.add(fy);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Header & sort toggle */}
      <section className="fs-card min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--fs-navy)]">
              Year-by-Year Story Timeline
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
              Every Indian financial year (Apr 1 – Mar 31) in order, including explicit gaps and
              superseded revisions.
            </p>
          </div>

          <div
            role="group"
            aria-label="Timeline sort order"
            className="no-print inline-flex shrink-0 rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] p-0.5"
          >
            <button
              type="button"
              aria-pressed={sortOrder === 'newest'}
              onClick={() => onSetSortOrder('newest')}
              className={`min-h-[44px] rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                sortOrder === 'newest'
                  ? 'bg-[var(--fs-navy)] text-white'
                  : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
              }`}
            >
              Newest first
            </button>
            <button
              type="button"
              aria-pressed={sortOrder === 'oldest'}
              onClick={() => onSetSortOrder('oldest')}
              className={`min-h-[44px] rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                sortOrder === 'oldest'
                  ? 'bg-[var(--fs-navy)] text-white'
                  : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
              }`}
            >
              Oldest first
            </button>
          </div>
        </div>
      </section>

      {/* Chapter cards */}
      <ol className="space-y-3">
        {chapters.map((chapter) => {
          const allFilingsInFy = model.normalized.filings.filter(
            (f) => f.financialYear === chapter.financialYear,
          );
          const hasAccounts = allFilingsInFy.some((f) => f.form === 'Accounts');
          const hasAnnualReturn = allFilingsInFy.some((f) => f.form === 'Annual return');
          const isGapYear = !hasAccounts && !hasAnnualReturn;
          const isExpanded = expandedFys.has(chapter.financialYear);

          const hasDerivedEvent = allFilingsInFy.some((f) => f.derivedFy);
          const hasRevision = allFilingsInFy.some((f) => !f.isActive && f.supersededBy !== undefined);

          return (
            <li
              key={chapter.financialYear}
              className={`fs-card min-w-0 p-4 sm:p-5 ${
                isGapYear
                  ? 'border-dashed border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)]/45'
                  : ''
              }`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums rounded bg-[var(--fs-navy)] px-2 py-0.5 text-xs font-semibold text-white">
                      FY {chapter.financialYear}
                    </span>
                    {isGapYear && (
                      <span className="rounded-full border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fs-warning)]">
                        Missing Accounts / Annual Return
                      </span>
                    )}
                    {hasRevision && (
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[var(--fs-link)]">
                        Includes revision
                      </span>
                    )}
                    {hasDerivedEvent && (
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[var(--fs-link)]">
                        Calculated FY event{allFilingsInFy.filter((f) => f.derivedFy).length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>

                  <h3 className="safe-wrap mt-2 text-sm font-semibold text-[var(--fs-ink)] sm:text-base">
                    {chapter.headline}
                  </h3>

                  <p className="mt-1 text-xs leading-relaxed text-[var(--fs-ink-muted)] sm:text-sm">
                    <ExpandableText
                      text={
                        isGapYear && allFilingsInFy.length > 0
                          ? `No Accounts or Annual return filing was present for FY ${chapter.financialYear}. However, ${allFilingsInFy.length} event filing${allFilingsInFy.length === 1 ? '' : 's'} landed in this FY by filing date (Apr 1 – Mar 31, tagged Calculated).`
                          : chapter.summary
                      }
                      maxLength={240}
                    />
                  </p>
                </div>

                {allFilingsInFy.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleFy(chapter.financialYear)}
                    className="no-print inline-flex min-h-[44px] shrink-0 self-start items-center rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 text-xs font-medium text-[var(--fs-navy)] transition-colors hover:bg-[var(--fs-bg-subtle)] cursor-pointer"
                  >
                    {isExpanded ? 'Hide' : 'Show'} {allFilingsInFy.length} source row
                    {allFilingsInFy.length === 1 ? '' : 's'}
                  </button>
                )}
              </div>

              {/* Expandable raw source rows (paginated 20 per page) */}
              {isExpanded && allFilingsInFy.length > 0 && (() => {
                const totalRowPages = Math.max(1, Math.ceil(allFilingsInFy.length / PAGE_SIZE));
                const currentRowPage = Math.min(rowPages[chapter.financialYear] ?? 1, totalRowPages);
                const visibleFilings = allFilingsInFy.slice(
                  (currentRowPage - 1) * PAGE_SIZE,
                  currentRowPage * PAGE_SIZE,
                );
                return (
                <div className="mt-4 border-t border-[var(--fs-border)] pt-3">
                  <ul className="space-y-2">
                    {visibleFilings.map((filing) => {
                      const filingIssues = getIssuesForFiling(model.audit.issues, filing.id);
                      const dateChanged = filing.filedRaw !== filing.filedIso;

                      return (
                        <li
                          key={`${filing.id}-${filing.filedIso}-${filing.isActive ? 'a' : 's'}`}
                          className={`rounded-[var(--fs-radius-sm)] border p-3 text-xs ${
                            !filing.isActive
                              ? 'border-[var(--fs-border-strong)] bg-[var(--fs-bg-subtle)]/70'
                              : 'border-[var(--fs-border)] bg-[var(--fs-bg-canvas)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectProvenance({
                                    label: `${filing.form} (${filing.id})`,
                                    valueDisplay: `FY ${filing.financialYear}`,
                                    provenance: {
                                      sourceIds:
                                        filing.revisionOf !== undefined
                                          ? [filing.id, filing.revisionOf]
                                          : filing.supersededBy !== undefined
                                            ? [filing.id, filing.supersededBy]
                                            : [filing.id],
                                      isCalculated: filing.derivedFy,
                                      isAdjusted: false,
                                      formulaNote: filing.derivedFy
                                        ? `Indian FY ${filing.financialYear} derived from filed date ${filing.filedIso} (Apr 1 – Mar 31).`
                                        : `Reported directly on ${filing.form} filing ${filing.id}.`,
                                    },
                                  })
                                }
                                className="tabular-nums rounded bg-white px-1.5 py-0.5 font-semibold text-[var(--fs-link)] border border-[var(--fs-border-strong)] hover:text-[var(--fs-navy)] cursor-pointer"
                              >
                                {filing.id}
                              </button>
                              <span className="font-semibold text-[var(--fs-ink)]">
                                {filing.form}
                              </span>
                              <span className="tabular-nums text-[var(--fs-ink-muted)]">
                                {formatDisplayDate(filing.filedIso)}
                                {dateChanged ? ` (raw: ${filing.filedRaw})` : ''}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {filing.derivedFy && (
                                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--fs-link)]">
                                  Calculated FY
                                </span>
                              )}
                              {!filing.isActive && filing.supersededBy !== undefined && (
                                <span className="rounded-full border border-[var(--fs-border-strong)] bg-white px-2 py-0.5 text-[10px] font-semibold text-[var(--fs-ink-muted)]">
                                  Superseded by {filing.supersededBy}
                                </span>
                              )}
                              {filing.revisionOf !== undefined && (
                                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--fs-link)]">
                                  Revised (replaces {filing.revisionOf})
                                </span>
                              )}
                            </div>
                          </div>

                          <p className="safe-wrap tabular-nums mt-1.5 text-[var(--fs-ink-muted)]">
                            {summarizeRawFiling(filing)}
                          </p>

                          {filing.note !== undefined && filing.note.trim().length > 0 && (
                            <p className="mt-1 text-[var(--fs-ink-subtle)]">
                              <strong className="font-medium text-[var(--fs-ink-muted)]">
                                Note:
                              </strong>{' '}
                              <ExpandableText text={filing.note} maxLength={240} />
                            </p>
                          )}

                          {filingIssues.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {filingIssues.map((issue) => (
                                <span
                                  key={issue.id}
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                    issue.severity === 'high'
                                      ? 'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] text-[var(--fs-critical)]'
                                      : issue.severity === 'medium'
                                        ? 'border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] text-[var(--fs-warning)]'
                                        : 'border-[var(--fs-border-strong)] bg-white text-[var(--fs-ink-muted)]'
                                  }`}
                                >
                                  {issue.category}
                                </span>
                              ))}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {totalRowPages > 1 && (
                    <div className="no-print mt-3 flex items-center justify-between gap-2 text-xs">
                      <span className="tabular-nums text-[var(--fs-ink-muted)]">
                        Rows page {currentRowPage} of {totalRowPages} ({allFilingsInFy.length} total)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentRowPage <= 1}
                          onClick={() => setFyRowPage(chapter.financialYear, currentRowPage - 1)}
                          className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-white px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={currentRowPage >= totalRowPages}
                          onClick={() => setFyRowPage(chapter.financialYear, currentRowPage + 1)}
                          className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-white px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                );
              })()}
            </li>
          );
        })}
      </ol>

      {totalChapterPages > 1 && (
        <nav
          aria-label="Story chapters pagination"
          className="no-print flex items-center justify-between gap-2 text-xs"
        >
          <span className="tabular-nums text-[var(--fs-ink-muted)]">
            Years page {safeChapterPage} of {totalChapterPages} ({allChapters.length} FYs)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeChapterPage <= 1}
              onClick={() => setChapterPage((p) => Math.max(1, p - 1))}
              className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safeChapterPage >= totalChapterPages}
              onClick={() => setChapterPage((p) => Math.min(totalChapterPages, p + 1))}
              className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
