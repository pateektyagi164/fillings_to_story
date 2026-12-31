import { useMemo, useState } from 'react';
import type { DataIssue, IssueCategory, IssueSeverity } from '../../core/auditors/index.ts';
import type { CompanyStoryModel, FinancialMode } from '../../core/domain/index.ts';
import type { SelectedProvenance } from '../../hooks/useCompanyStory.ts';
import { ExpandableText } from '../common/index.ts';

export interface DataQualitySectionProps {
  readonly model: CompanyStoryModel;
  readonly unitMode: FinancialMode;
  readonly onSetUnitMode: (mode: FinancialMode) => void;
  readonly onSelectProvenance: (item: SelectedProvenance) => void;
}

type SeverityFilter = 'all' | 'critical' | 'warning' | 'info';

const CATEGORY_LABELS: Readonly<Record<IssueCategory, string>> = {
  'unit-mismatch': 'Unit mismatch',
  'mixed-units': 'Mixed units',
  chronology: 'Chronology conflict',
  'sequence-inversion': 'ID/date inversion',
  duplicate: 'Duplicate filing',
  revision: 'Revised accounts',
  'missing-year': 'Missing FY',
  'filing-timing': 'Filing timing',
  'sparse-returns': 'Sparse returns',
  'director-turnover': 'Director turnover',
  'capital-ambiguity': 'Capital ambiguity',
  'shareholder-jump': 'Shareholder jump',
  'date-format': 'Date format',
  'unexpected-schema': 'Unexpected schema',
  'financial-outlier': 'Financial outlier',
  'derived-fy': 'Derived FY',
};

const ISSUE_TITLES: Readonly<Record<IssueCategory, string>> = {
  'unit-mismatch': 'Suspected unit mislabel in accounts',
  'mixed-units': 'Mixed monetary units normalized to INR',
  chronology: 'Loan repayment dated before registration',
  'sequence-inversion': 'Filing ID order differs from filing date',
  duplicate: 'Duplicate filing ID collapsed',
  revision: 'Revised accounts supersede earlier filing',
  'missing-year': 'Missing annual filings for financial year',
  'filing-timing': 'Accounts filed later than usual company cadence',
  'sparse-returns': 'Partial annual return coverage across span',
  'director-turnover': 'Same-day director exit and appointment',
  'capital-ambiguity': 'Allotment issue price lacks face value / premium split',
  'shareholder-jump': 'Shareholder count changed between annual returns',
  'date-format': 'Invalid filing date preserved without coercion',
  'unexpected-schema': 'Unrecognized filing form or extra JSON keys',
  'financial-outlier': 'Negative profit / loss-making financial year',
  'derived-fy': 'Indian financial year derived from filing date',
};

function mapSeverityBucket(severity: IssueSeverity): Exclude<SeverityFilter, 'all'> {
  if (severity === 'high') return 'critical';
  if (severity === 'medium' || severity === 'low') return 'warning';
  return 'info';
}

function getSeverityBadgeMeta(severity: IssueSeverity): {
  readonly label: string;
  readonly className: string;
} {
  if (severity === 'high') {
    return {
      label: 'Critical',
      className:
        'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] text-[var(--fs-critical)]',
    };
  }
  if (severity === 'medium' || severity === 'low') {
    return {
      label: severity === 'medium' ? 'Warning' : 'Warning · Low',
      className:
        'border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] text-[var(--fs-warning)]',
    };
  }
  return {
    label: 'Info',
    className: 'border-blue-200 bg-blue-50 text-[var(--fs-link)]',
  };
}

const PAGE_SIZE = 20;

export function DataQualitySection({
  model,
  unitMode,
  onSetUnitMode,
  onSelectProvenance,
}: DataQualitySectionProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | 'all'>('all');
  const [page, setPage] = useState(1);

  const { audit, normalized } = model;

  const bucketCounts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let info = 0;
    for (const issue of audit.issues) {
      const bucket = mapSeverityBucket(issue.severity);
      if (bucket === 'critical') critical += 1;
      else if (bucket === 'warning') warning += 1;
      else info += 1;
    }
    return { critical, warning, info };
  }, [audit.issues]);

  const categoriesPresent = useMemo<readonly IssueCategory[]>(() => {
    const seen = new Set<IssueCategory>();
    for (const issue of audit.issues) {
      seen.add(issue.category);
    }
    return Array.from(seen);
  }, [audit.issues]);

  const filteredIssues = useMemo<readonly DataIssue[]>(() => {
    return audit.issues.filter((issue) => {
      if (severityFilter !== 'all' && mapSeverityBucket(issue.severity) !== severityFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [audit.issues, severityFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleIssues = filteredIssues.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSeverityChange = (next: SeverityFilter) => {
    setSeverityFilter(next);
    setPage(1);
  };

  const handleCategoryChange = (next: IssueCategory | 'all') => {
    setCategoryFilter(next);
    setPage(1);
  };

  const openFilingProvenance = (issue: DataIssue, filingId: string) => {
    const filing = normalized.filings.find((f) => f.id === filingId);
    onSelectProvenance({
      label: filing !== undefined ? `${filing.form} (${filing.id})` : `Filing ${filingId}`,
      valueDisplay: CATEGORY_LABELS[issue.category],
      provenance: {
        sourceIds: [filingId],
        isCalculated: issue.category === 'derived-fy',
        isAdjusted: issue.category === 'unit-mismatch' && unitMode === 'unitAdjusted',
        formulaNote: issue.ruleApplied,
      },
    });
  };

  const severityPills: readonly { readonly id: SeverityFilter; readonly label: string; readonly count: number }[] = [
    { id: 'all', label: 'All', count: audit.issues.length },
    { id: 'critical', label: 'Critical', count: bucketCounts.critical },
    { id: 'warning', label: 'Warning', count: bucketCounts.warning },
    { id: 'info', label: 'Info', count: bucketCounts.info },
  ];

  return (
    <div className="space-y-4">
      {/* Summary header strip */}
      <section className="fs-card min-w-0 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--fs-navy)]">
          Data Quality &amp; Anomaly Diff Ledger
        </h2>
        <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
          Every anomaly, normalization, revision, and calculated field detected automatically across
          the active dataset. Raw values are never silently overwritten.
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--fs-border)] pt-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Raw / Active rows</dt>
            <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--fs-ink)]">
              {normalized.rawCount} / {normalized.activeFilings.length}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Revisions retained</dt>
            <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--fs-ink)]">
              {normalized.revisions.length}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Calculated FYs</dt>
            <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--fs-link)]">
              {normalized.derivedFyIds.length}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Critical</dt>
            <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--fs-critical)]">
              {bucketCounts.critical}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Warning</dt>
            <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--fs-warning)]">
              {bucketCounts.warning}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Info</dt>
            <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--fs-navy)]">
              {bucketCounts.info}
            </dd>
          </div>
        </dl>
      </section>

      {/* Accessible filters */}
      <section className="fs-card no-print min-w-0 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filter issues by severity"
            className="flex flex-wrap items-center gap-2"
          >
            {severityPills.map((pill) => {
              const active = severityFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSeverityChange(pill.id)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--fs-navy)] bg-[var(--fs-navy)] text-white'
                      : 'border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] text-[var(--fs-ink-muted)] hover:bg-[var(--fs-bg-subtle)] hover:text-[var(--fs-ink)]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="tabular-nums opacity-85">{pill.count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <label
              htmlFor="audit-category-filter"
              className="shrink-0 text-xs font-medium text-[var(--fs-ink-muted)]"
            >
              Category
            </label>
            <select
              id="audit-category-filter"
              value={categoryFilter}
              onChange={(e) => handleCategoryChange(e.target.value as IssueCategory | 'all')}
              className="min-h-[44px] w-full min-w-0 rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 text-xs font-medium text-[var(--fs-ink)] sm:w-auto"
            >
              <option value="all">All categories ({categoriesPresent.length})</option>
              {categoriesPresent.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Audit diff cards */}
      {visibleIssues.length === 0 ? (
        <section className="fs-card p-6 text-center text-sm text-[var(--fs-ink-muted)]">
          No audit notes match the current filter.
        </section>
      ) : (
        <ul className="space-y-3">
          {visibleIssues.map((issue) => {
            const badge = getSeverityBadgeMeta(issue.severity);
            const isUnitMismatch = issue.category === 'unit-mismatch';

            return (
              <li key={issue.id} className="fs-card min-w-0 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="rounded-full border border-[var(--fs-border)] bg-[var(--fs-bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fs-ink-muted)]">
                        {CATEGORY_LABELS[issue.category]}
                      </span>
                    </div>
                    <h3 className="safe-wrap mt-2 text-sm font-semibold text-[var(--fs-ink)] sm:text-base">
                      {ISSUE_TITLES[issue.category]}
                    </h3>
                  </div>

                  {isUnitMismatch && (
                    <button
                      type="button"
                      onClick={() =>
                        onSetUnitMode(unitMode === 'asFiled' ? 'unitAdjusted' : 'asFiled')
                      }
                      className="no-print inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--fs-radius-sm)] border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] px-3 text-xs font-semibold text-[var(--fs-warning)] hover:bg-amber-100 cursor-pointer"
                    >
                      {unitMode === 'asFiled' ? 'Preview: If unit corrected' : 'Switch back: As filed'}
                    </button>
                  )}
                </div>

                {/* Clickable affected filing IDs */}
                {issue.affectedIds.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[var(--fs-ink-subtle)]">
                      Filing IDs:
                    </span>
                    {issue.affectedIds.slice(0, 12).map((fid) => (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => openFilingProvenance(issue, fid)}
                        className="tabular-nums rounded border border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fs-link)] hover:bg-[var(--fs-bg-subtle)] hover:text-[var(--fs-navy)] cursor-pointer"
                      >
                        {fid}
                      </button>
                    ))}
                    {issue.affectedIds.length > 12 && (
                      <span className="text-[11px] text-[var(--fs-ink-subtle)]">
                        +{issue.affectedIds.length - 12} more
                      </span>
                    )}
                  </div>
                )}

                {/* Side-by-side Raw vs. Cleaned diff */}
                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <div className="min-w-0 rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
                      Raw input
                    </p>
                    <p className="tabular-nums mt-1 text-xs leading-relaxed text-[var(--fs-ink)]">
                      <ExpandableText text={issue.rawDisplay} maxLength={240} />
                    </p>
                  </div>
                  <div className="min-w-0 rounded-[var(--fs-radius-sm)] border border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)]/60 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--fs-positive)]">
                      Cleaned / handled output
                    </p>
                    <p className="tabular-nums mt-1 text-xs leading-relaxed text-[var(--fs-ink)]">
                      <ExpandableText text={issue.resolvedDisplay} maxLength={240} />
                    </p>
                  </div>
                </div>

                {/* Rule applied & why it matters */}
                <dl className="mt-3 grid grid-cols-1 gap-2 text-xs md:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="font-semibold text-[var(--fs-navy)]">Rule applied</dt>
                    <dd className="safe-wrap mt-0.5 text-[var(--fs-ink-muted)]">
                      <ExpandableText text={issue.ruleApplied} maxLength={240} />
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-semibold text-[var(--fs-navy)]">Why it matters</dt>
                    <dd className="safe-wrap mt-0.5 text-[var(--fs-ink-muted)]">
                      <ExpandableText text={issue.whyItMatters} maxLength={240} />
                    </dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pagination when > 20 issues */}
      {totalPages > 1 && (
        <nav
          aria-label="Audit ledger pagination"
          className="no-print flex items-center justify-between gap-2 pt-1 text-xs"
        >
          <span className="tabular-nums text-[var(--fs-ink-muted)]">
            Page {safePage} of {totalPages} ({filteredIssues.length} items)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
