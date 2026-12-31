import { formatDisplayDate, formatInr } from '../../core/format/index.ts';
import type {
  CompanyStoryModel,
  FinancialMode,
  FinancialYearRow,
} from '../../core/domain/index.ts';
import type { AppTab, SelectedProvenance } from '../../hooks/useCompanyStory.ts';
import { ExpandableText } from '../common/index.ts';

export interface OverviewSectionProps {
  readonly model: CompanyStoryModel;
  readonly unitMode: FinancialMode;
  readonly onSetUnitMode: (mode: FinancialMode) => void;
  readonly onSelectTab: (tab: AppTab) => void;
  readonly onSelectProvenance: (item: SelectedProvenance) => void;
}

function buildDynamicHeadline(
  model: CompanyStoryModel,
  activeRows: readonly FinancialYearRow[],
): string {
  const { snapshot, normalized, audit } = model;
  const reported = activeRows.filter((r) => r.status === 'reported');
  const firstReported = reported[0];
  const latestReported = reported[reported.length - 1];

  const spanStart = normalized.fySpan[0]?.financialYear;
  const spanEnd = normalized.fySpan[normalized.fySpan.length - 1]?.financialYear;

  const incClause =
    snapshot.incorporatedDate !== null
      ? `Incorporated on ${formatDisplayDate(snapshot.incorporatedDate)}`
      : 'Tracked across public filings';

  if (firstReported === undefined || latestReported === undefined) {
    return `${incClause} with ${snapshot.totalFilingsActive} active filing records.`;
  }

  const revStart =
    firstReported.revenueInr !== null ? formatInr(firstReported.revenueInr, 'auto') : 'N/A';
  const revEnd =
    latestReported.revenueInr !== null ? formatInr(latestReported.revenueInr, 'auto') : 'N/A';
  const profitEnd =
    latestReported.profitInr !== null ? formatInr(latestReported.profitInr, 'auto') : 'N/A';
  const profitVerb =
    (latestReported.profitInr ?? 0) >= 0 ? 'a net profit of' : 'a net loss of';

  const gapClause =
    snapshot.missingYearsCount > 0
      ? ` with ${snapshot.missingYearsCount} missing annual filing year${snapshot.missingYearsCount === 1 ? '' : 's'}`
      : '';
  const mismatchClause =
    audit.suspectedUnitMismatches.length > 0
      ? ` and ${audit.suspectedUnitMismatches.length} suspected unit mismatch`
      : '';

  return `${incClause}, revenue moved from ${revStart} (FY ${firstReported.financialYear}) to ${revEnd} (FY ${latestReported.financialYear}), with ${profitVerb} ${profitEnd} in FY ${latestReported.financialYear}${spanStart && spanEnd ? ` (coverage: FY ${spanStart}–${spanEnd}` : ''}${gapClause}${mismatchClause}${spanStart && spanEnd ? ')' : ''}.`;
}

export function OverviewSection({
  model,
  unitMode,
  onSetUnitMode,
  onSelectTab,
  onSelectProvenance,
}: OverviewSectionProps) {
  const { snapshot, normalized, audit } = model;
  const activeRows =
    unitMode === 'unitAdjusted' ? model.financials.unitAdjusted : model.financials.asFiled;
  const reportedRows = activeRows.filter((r) => r.status === 'reported');
  const latestRow = reportedRows[reportedRows.length - 1];

  const spanStart = normalized.fySpan[0]?.financialYear ?? '—';
  const spanEnd = normalized.fySpan[normalized.fySpan.length - 1]?.financialYear ?? '—';
  const headline = buildDynamicHeadline(model, activeRows);

  const primaryMismatch = audit.suspectedUnitMismatches[0];
  const latestRevision = normalized.revisions[normalized.revisions.length - 1];
  const chronologyConflict = model.charges.find((c) => c.status === 'chronology-conflict');
  const missingYears = normalized.missingYears;

  const isLatestLoss = (latestRow?.profitInr ?? 0) < 0;

  return (
    <div className="space-y-5">
      {/* 60-second headline & metadata strip */}
      <section className="fs-card min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              60-Second Executive Snapshot
            </p>
            <h2 className="safe-wrap mt-1 text-lg font-bold tracking-tight text-[var(--fs-ink)] sm:text-xl">
              <ExpandableText text={snapshot.company} maxLength={140} />
            </h2>
            <p className="safe-wrap mt-2 text-sm leading-relaxed text-[var(--fs-ink-muted)] sm:text-[15px]">
              {headline}
            </p>
          </div>
          <span
            className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
              snapshot.healthStatus === 'attention-required'
                ? 'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] text-[var(--fs-critical)]'
                : snapshot.healthStatus === 'review-recommended'
                  ? 'border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] text-[var(--fs-warning)]'
                  : 'border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)] text-[var(--fs-positive)]'
            }`}
          >
            {snapshot.healthStatus === 'attention-required'
              ? 'Attention required'
              : snapshot.healthStatus === 'review-recommended'
                ? 'Review recommended'
                : 'Clean filings'}
          </span>
        </div>

        {/* Metadata strip */}
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--fs-border)] pt-4 text-xs sm:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">FY span covered</dt>
            <dd className="tabular-nums mt-0.5 font-semibold text-[var(--fs-ink)]">
              FY {spanStart} – {spanEnd}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Filings (active / raw)</dt>
            <dd className="tabular-nums mt-0.5 font-semibold text-[var(--fs-ink)]">
              {snapshot.totalFilingsActive} / {snapshot.totalFilingsRaw}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Annual return coverage</dt>
            <dd className="tabular-nums mt-0.5 font-semibold text-[var(--fs-ink)]">
              {snapshot.annualReturnCoverage.filedYears} of{' '}
              {snapshot.annualReturnCoverage.totalYears} FYs
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--fs-ink-subtle)]">Active directors</dt>
            <dd className="tabular-nums mt-0.5 font-semibold text-[var(--fs-ink)]">
              {snapshot.activeDirectorsCount}
            </dd>
          </div>
        </dl>

        {snapshot.note !== undefined && snapshot.note.trim().length > 0 && (
          <p className="mt-3 border-t border-[var(--fs-border)] pt-3 text-xs text-[var(--fs-ink-subtle)]">
            <strong className="font-medium text-[var(--fs-ink-muted)]">Source note:</strong>{' '}
            <ExpandableText text={snapshot.note} maxLength={240} />
          </p>
        )}
      </section>

      {/* Inline suspected unit-mismatch banner with one-tap toggle */}
      {primaryMismatch !== undefined && (
        <section
          role="region"
          aria-label="Suspected unit mismatch notice"
          className="rounded-[var(--fs-radius-md)] border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] p-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--fs-warning)]">
                Suspected unit mismatch · FY {primaryMismatch.financialYear} ({primaryMismatch.filingId})
              </p>
              <p className="safe-wrap mt-1 text-sm text-[var(--fs-ink)]">
                Filed as{' '}
                <strong className="tabular-nums">
                  {formatInr(primaryMismatch.asFiledRevenueInr, 'lakhs')}
                </strong>{' '}
                revenue, which is ~100× below neighboring years. Compare{' '}
                <span className="font-medium">As filed</span> against{' '}
                <span className="font-medium">If unit corrected</span> (
                <strong className="tabular-nums">
                  {formatInr(primaryMismatch.adjustedRevenueInr, 'crores')}
                </strong>
                ) without overwriting source data.
              </p>
            </div>

            {/* Segmented mode toggle */}
            <div
              className="no-print inline-flex shrink-0 self-start rounded-[var(--fs-radius-sm)] border border-[var(--fs-warning-border)] bg-white p-0.5 sm:self-center"
              role="group"
              aria-label="Financial unit comparison mode"
            >
              <button
                type="button"
                aria-pressed={unitMode === 'asFiled'}
                onClick={() => onSetUnitMode('asFiled')}
                className={`min-h-[44px] rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  unitMode === 'asFiled'
                    ? 'bg-[var(--fs-navy)] text-white'
                    : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                As filed
              </button>
              <button
                type="button"
                aria-pressed={unitMode === 'unitAdjusted'}
                onClick={() => onSetUnitMode('unitAdjusted')}
                className={`min-h-[44px] rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  unitMode === 'unitAdjusted'
                    ? 'bg-[var(--fs-warning)] text-white'
                    : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                If unit corrected
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Responsive KPI grid */}
      <section aria-label="Key financial and data quality metrics">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Latest Revenue */}
          <button
            type="button"
            disabled={latestRow === undefined}
            onClick={() => {
              if (latestRow !== undefined) {
                onSelectProvenance({
                  label: `Latest Revenue (FY ${latestRow.financialYear})`,
                  valueDisplay:
                    latestRow.revenueInr !== null ? formatInr(latestRow.revenueInr, 'auto') : '—',
                  provenance: latestRow.provenance,
                });
              }
            }}
            className="fs-card min-w-0 p-4 text-left transition-colors hover:border-[var(--fs-navy)] cursor-pointer disabled:cursor-default"
          >
            <p className="text-xs font-medium text-[var(--fs-ink-muted)]">
              Latest Revenue {latestRow ? `(FY ${latestRow.financialYear})` : ''}
            </p>
            <p className="tabular-nums mt-1.5 text-2xl font-bold tracking-tight text-[var(--fs-ink)]">
              {latestRow?.revenueInr != null ? formatInr(latestRow.revenueInr, 'auto') : '—'}
            </p>
            <p className="tabular-nums mt-1 text-xs text-[var(--fs-ink-subtle)]">
              {latestRow ? `YoY: ${latestRow.revenueYoY.label}` : 'No reported accounts'}
              {latestRow?.filingId ? ` · ${latestRow.filingId}` : ''}
            </p>
          </button>

          {/* Latest Profit / Loss */}
          <button
            type="button"
            disabled={latestRow === undefined}
            onClick={() => {
              if (latestRow !== undefined) {
                onSelectProvenance({
                  label: `Latest Profit / Loss (FY ${latestRow.financialYear})`,
                  valueDisplay:
                    latestRow.profitInr !== null ? formatInr(latestRow.profitInr, 'auto') : '—',
                  provenance: latestRow.provenance,
                });
              }
            }}
            className="fs-card min-w-0 p-4 text-left transition-colors hover:border-[var(--fs-navy)] cursor-pointer disabled:cursor-default"
          >
            <p className="text-xs font-medium text-[var(--fs-ink-muted)]">
              Latest Profit / Loss
            </p>
            <p
              className={`tabular-nums mt-1.5 text-2xl font-bold tracking-tight ${
                isLatestLoss ? 'text-[var(--fs-critical)]' : 'text-[var(--fs-positive)]'
              }`}
            >
              {latestRow?.profitInr != null ? formatInr(latestRow.profitInr, 'auto') : '—'}
            </p>
            <p className="tabular-nums mt-1 text-xs text-[var(--fs-ink-subtle)]">
              {latestRow ? `YoY: ${latestRow.profitYoY.label}` : '—'}
            </p>
          </button>

          {/* Latest Net Margin */}
          <button
            type="button"
            disabled={latestRow === undefined}
            onClick={() => {
              if (latestRow !== undefined) {
                onSelectProvenance({
                  label: `Latest Net Margin (FY ${latestRow.financialYear})`,
                  valueDisplay: latestRow.netMarginPct,
                  provenance: {
                    sourceIds: latestRow.provenance.sourceIds,
                    isCalculated: true,
                    isAdjusted: latestRow.isUnitAdjusted,
                    formulaNote: `Net margin = (Profit INR ÷ Revenue INR) × 100 for FY ${latestRow.financialYear}. ${latestRow.provenance.formulaNote}`,
                  },
                });
              }
            }}
            className="fs-card min-w-0 p-4 text-left transition-colors hover:border-[var(--fs-navy)] cursor-pointer disabled:cursor-default"
          >
            <p className="text-xs font-medium text-[var(--fs-ink-muted)]">Latest Net Margin</p>
            <p className="tabular-nums mt-1.5 text-2xl font-bold tracking-tight text-[var(--fs-navy)]">
              {latestRow?.netMarginPct ?? 'N/A'}
            </p>
            <p className="mt-1 text-xs text-[var(--fs-link)]">Calculated · View formula</p>
          </button>

          {/* Data Anomalies Flagged */}
          <button
            type="button"
            onClick={() => onSelectTab('audit')}
            className="fs-card min-w-0 p-4 text-left transition-colors hover:border-[var(--fs-warning)] cursor-pointer"
          >
            <p className="text-xs font-medium text-[var(--fs-ink-muted)]">
              Data Anomalies Flagged
            </p>
            <p
              className={`tabular-nums mt-1.5 text-2xl font-bold tracking-tight ${
                audit.countsBySeverity.high > 0
                  ? 'text-[var(--fs-critical)]'
                  : 'text-[var(--fs-warning)]'
              }`}
            >
              {snapshot.totalIssuesCount}
            </p>
            <p className="tabular-nums mt-1 text-xs text-[var(--fs-link)]">
              {audit.countsBySeverity.high} high · {audit.countsBySeverity.medium} medium → Inspect
            </p>
          </button>
        </div>
      </section>

      {/* "What happened in one minute" highlight strip */}
      <section className="fs-card min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--fs-navy)]">
            What happened in one minute
          </h3>
          <button
            type="button"
            onClick={() => onSelectTab('story')}
            className="no-print text-xs font-medium text-[var(--fs-link)] hover:text-[var(--fs-navy)] cursor-pointer"
          >
            Open full timeline →
          </button>
        </div>

        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {missingYears.length > 0 && (
            <li className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3 text-sm">
              <p className="font-semibold text-[var(--fs-ink)]">
                Missing annual filing{missingYears.length === 1 ? '' : 's'}: FY{' '}
                {missingYears.join(', ')}
              </p>
              <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
                No Accounts or Annual return present. Treated strictly as a gap — never as zero.
              </p>
            </li>
          )}

          {latestRevision !== undefined && (
            <li className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3 text-sm">
              <button
                type="button"
                onClick={() =>
                  onSelectProvenance({
                    label: `Revised Accounts (FY ${latestRevision.financialYear})`,
                    valueDisplay: `${formatInr(latestRevision.revisedRevenueInr, 'auto')} rev`,
                    provenance: {
                      sourceIds: [latestRevision.revisedId, latestRevision.originalId],
                      isCalculated: false,
                      isAdjusted: false,
                      formulaNote: `${latestRevision.revisedId} (filed ${latestRevision.revisedFiledIso}) supersedes ${latestRevision.originalId} (filed ${latestRevision.originalFiledIso}).`,
                    },
                  })
                }
                className="w-full text-left cursor-pointer"
              >
                <p className="font-semibold text-[var(--fs-ink)]">
                  Revised accounts for FY {latestRevision.financialYear}
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-[var(--fs-ink-muted)]">
                  {latestRevision.revisedId} supersedes {latestRevision.originalId}. Tap to compare
                  source filings.
                </p>
              </button>
            </li>
          )}

          {primaryMismatch !== undefined && (
            <li className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] p-3 text-sm">
              <button
                type="button"
                onClick={() =>
                  onSelectProvenance({
                    label: `Unit Mismatch Candidate (${primaryMismatch.filingId})`,
                    valueDisplay: `${formatInr(primaryMismatch.asFiledRevenueInr, 'lakhs')} vs. ${formatInr(primaryMismatch.adjustedRevenueInr, 'crores')}`,
                    provenance: {
                      sourceIds: [primaryMismatch.filingId],
                      isCalculated: true,
                      isAdjusted: true,
                      formulaNote: primaryMismatch.reason,
                    },
                  })
                }
                className="w-full text-left cursor-pointer"
              >
                <p className="font-semibold text-[var(--fs-warning)]">
                  Suspected unit mislabel in FY {primaryMismatch.financialYear}
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-[var(--fs-ink-muted)]">
                  {primaryMismatch.filingId} filed as lakhs; 100× crores scenario matches adjacent
                  trajectory.
                </p>
              </button>
            </li>
          )}

          {chronologyConflict !== undefined && (
            <li className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] p-3 text-sm">
              <button
                type="button"
                onClick={() =>
                  onSelectProvenance({
                    label: `Loan Chronology Conflict (${chronologyConflict.lender})`,
                    valueDisplay: formatInr(chronologyConflict.amountInr, 'crores'),
                    provenance: {
                      sourceIds: chronologyConflict.sourceIds,
                      isCalculated: false,
                      isAdjusted: false,
                      formulaNote:
                        chronologyConflict.warningMessage ??
                        'Repayment date precedes registration date.',
                    },
                  })
                }
                className="w-full text-left cursor-pointer"
              >
                <p className="font-semibold text-[var(--fs-critical)]">
                  Loan date contradiction ({chronologyConflict.lender})
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-[var(--fs-ink-muted)]">
                  Repaid {chronologyConflict.repaidDate} before registered{' '}
                  {chronologyConflict.registeredDate}.
                </p>
              </button>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
