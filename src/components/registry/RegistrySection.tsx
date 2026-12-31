import { useState } from 'react';
import { formatDisplayDate, formatInr } from '../../core/format/index.ts';
import type { CompanyStoryModel } from '../../core/domain/index.ts';
import type { SelectedProvenance } from '../../hooks/useCompanyStory.ts';

export interface RegistrySectionProps {
  readonly model: CompanyStoryModel;
  readonly onSelectProvenance: (item: SelectedProvenance) => void;
}

const PAGE_SIZE = 20;

export function RegistrySection({ model, onSelectProvenance }: RegistrySectionProps) {
  const { charges, capital, directors, snapshot, audit, normalized } = model;
  const [directorsPage, setDirectorsPage] = useState(1);

  const shareholderJumpIssues = audit.issues.filter((i) => i.category === 'shareholder-jump');
  const turnoverIssues = audit.issues.filter((i) => i.category === 'director-turnover');
  const capitalAmbiguityIds = new Set<string>(
    audit.issues
      .filter((i) => i.category === 'capital-ambiguity')
      .flatMap((i) => i.affectedIds),
  );

  const activeDirectors = directors.filter((d) => d.status === 'active');
  const pastDirectors = directors.filter((d) => d.status === 'resigned');

  const directorsTotalPages = Math.max(1, Math.ceil(directors.length / PAGE_SIZE));
  const safeDirectorsPage = Math.min(directorsPage, directorsTotalPages);
  const visibleDirectors = directors.slice(
    (safeDirectorsPage - 1) * PAGE_SIZE,
    safeDirectorsPage * PAGE_SIZE,
  );

  // Build chronological director event log from normalized filings
  const directorEvents = normalized.activeFilings.filter(
    (f) => f.form === 'Incorporation' || f.form === 'Director joined' || f.form === 'Director left',
  );

  return (
    <div className="space-y-5">
      {/* 1. Charges / Loans Register */}
      <section className="fs-card min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--fs-navy)]">
              Charges &amp; Loans Register
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
              Loan registrations and repayments matched by lender and amount. Filing dates are
              preserved verbatim without fabrication.
            </p>
          </div>
          <span className="tabular-nums text-xs font-medium text-[var(--fs-ink-subtle)]">
            {charges.length} facility record{charges.length === 1 ? '' : 's'}
          </span>
        </div>

        {charges.length === 0 ? (
          <p className="mt-4 rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] px-4 py-3 text-sm text-[var(--fs-ink-muted)]">
            No loan or charge filings recorded in this dataset.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {charges.map((charge) => {
              const isConflict = charge.status === 'chronology-conflict';
              return (
                <article
                  key={`${charge.lender}-${charge.amountInr}-${charge.registeredId ?? 'none'}`}
                  className={`rounded-[var(--fs-radius-sm)] border p-4 ${
                    isConflict
                      ? 'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)]/50'
                      : 'border-[var(--fs-border)] bg-[var(--fs-bg-canvas)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="safe-wrap text-sm font-semibold text-[var(--fs-ink)]">
                        {charge.lender}
                      </h3>
                      <p className="tabular-nums mt-0.5 text-sm font-bold text-[var(--fs-navy)]">
                        {formatInr(charge.amountInr, 'auto')}{' '}
                        <span className="text-xs font-normal text-[var(--fs-ink-muted)]">
                          ({formatInr(charge.amountInr, 'exact')} exact)
                        </span>
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        isConflict
                          ? 'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] text-[var(--fs-critical)]'
                          : charge.status === 'repaid'
                            ? 'border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)] text-[var(--fs-positive)]'
                            : 'border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] text-[var(--fs-warning)]'
                      }`}
                    >
                      {isConflict
                        ? 'Chronology conflict'
                        : charge.status === 'repaid'
                          ? 'Repaid'
                          : 'Open'}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[var(--fs-ink-subtle)]">Registration date</dt>
                      <dd className="tabular-nums mt-0.5 font-medium text-[var(--fs-ink)]">
                        {charge.registeredDate !== null
                          ? `${formatDisplayDate(charge.registeredDate)} (${charge.registeredDate})`
                          : 'Not recorded'}
                        {charge.registeredId !== null && (
                          <>
                            {' · '}
                            <button
                              type="button"
                              onClick={() =>
                                onSelectProvenance({
                                  label: `Loan Registered (${charge.registeredId})`,
                                  valueDisplay: formatInr(charge.amountInr, 'exact'),
                                  provenance: {
                                    sourceIds: charge.sourceIds,
                                    isCalculated: false,
                                    isAdjusted: false,
                                    formulaNote: `Original loan registration record from ${charge.lender}.`,
                                  },
                                })
                              }
                              className="font-semibold text-[var(--fs-link)] underline underline-offset-2 cursor-pointer"
                            >
                              {charge.registeredId}
                            </button>
                          </>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--fs-ink-subtle)]">Repayment date</dt>
                      <dd className="tabular-nums mt-0.5 font-medium text-[var(--fs-ink)]">
                        {charge.repaidDate !== null
                          ? `${formatDisplayDate(charge.repaidDate)} (${charge.repaidDate})`
                          : 'Not recorded'}
                        {charge.repaidId !== null && (
                          <>
                            {' · '}
                            <button
                              type="button"
                              onClick={() =>
                                onSelectProvenance({
                                  label: `Loan Repaid (${charge.repaidId})`,
                                  valueDisplay: formatInr(charge.amountInr, 'exact'),
                                  provenance: {
                                    sourceIds: charge.sourceIds,
                                    isCalculated: false,
                                    isAdjusted: false,
                                    formulaNote:
                                      charge.warningMessage ??
                                      `Original loan repayment record for ${charge.lender}.`,
                                  },
                                })
                              }
                              className="font-semibold text-[var(--fs-link)] underline underline-offset-2 cursor-pointer"
                            >
                              {charge.repaidId}
                            </button>
                          </>
                        )}
                      </dd>
                    </div>
                  </dl>

                  {isConflict && charge.warningMessage !== null && (
                    <div
                      role="alert"
                      className="mt-3 rounded-[var(--fs-radius-sm)] border border-[var(--fs-critical-border)] bg-white px-3 py-2 text-xs text-[var(--fs-critical)]"
                    >
                      <strong>Chronology warning:</strong> {charge.warningMessage} Original dates
                      are preserved verbatim — verify charge satisfaction filings before relying on
                      debt status.
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Capital & Shareholding */}
      <section className="fs-card min-w-0 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--fs-navy)]">
          Capital &amp; Shareholding
        </h2>
        <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
          Incorporation capital and share allotment proceeds are reported separately because face
          value vs. securities premium is not specified in allotment filings.
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3">
            <dt className="text-xs text-[var(--fs-ink-subtle)]">Incorporation capital</dt>
            <dd className="tabular-nums mt-1 text-lg font-bold text-[var(--fs-ink)]">
              {capital.incorporationCapitalInr !== null
                ? formatInr(capital.incorporationCapitalInr, 'auto')
                : '—'}
            </dd>
            {capital.incorporationId !== null && (
              <dd className="mt-0.5 text-[11px] text-[var(--fs-ink-muted)]">
                Exact:{' '}
                <span className="tabular-nums">
                  {formatInr(capital.incorporationCapitalInr ?? 0, 'exact')}
                </span>{' '}
                ·{' '}
                <button
                  type="button"
                  onClick={() =>
                    onSelectProvenance({
                      label: `Incorporation Capital (${capital.incorporationId})`,
                      valueDisplay: formatInr(capital.incorporationCapitalInr ?? 0, 'exact'),
                      provenance: {
                        sourceIds: capital.incorporationId ? [capital.incorporationId] : [],
                        isCalculated: false,
                        isAdjusted: false,
                        formulaNote: 'Reported capital_inr on Incorporation filing.',
                      },
                    })
                  }
                  className="font-medium text-[var(--fs-link)] underline underline-offset-2 cursor-pointer"
                >
                  {capital.incorporationId}
                </button>
              </dd>
            )}
          </div>

          <div className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3">
            <dt className="text-xs text-[var(--fs-ink-subtle)]">Total raised via allotments</dt>
            <dd className="tabular-nums mt-1 text-lg font-bold text-[var(--fs-navy)]">
              {formatInr(capital.totalRaisedInr, 'auto')}
            </dd>
            <dd className="tabular-nums mt-0.5 text-[11px] text-[var(--fs-ink-muted)]">
              {capital.totalSharesAllotted.toLocaleString('en-IN')} shares allotted
            </dd>
          </div>

          <div className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3">
            <dt className="text-xs text-[var(--fs-ink-subtle)]">Annual return coverage</dt>
            <dd className="tabular-nums mt-1 text-lg font-bold text-[var(--fs-ink)]">
              {snapshot.annualReturnCoverage.filedYears} of{' '}
              {snapshot.annualReturnCoverage.totalYears} FYs
            </dd>
            <dd className="mt-0.5 text-[11px] text-[var(--fs-ink-muted)]">
              Shareholder count shown only where filed
            </dd>
          </div>
        </dl>

        {/* Share allotments table */}
        {capital.allotments.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Share allotments ({capital.allotments.length})
            </h3>
            <div className="overflow-x-auto rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)]">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
                    <th className="px-3 py-2.5">Filing</th>
                    <th className="px-3 py-2.5">Date &amp; FY</th>
                    <th className="px-3 py-2.5 text-right">Shares</th>
                    <th className="px-3 py-2.5 text-right">Raised (INR)</th>
                    <th className="px-3 py-2.5 text-right">Implied Price / Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fs-border)]">
                  {capital.allotments.map((allot) => {
                    const hasAmbiguity = capitalAmbiguityIds.has(allot.id);
                    return (
                      <tr key={allot.id}>
                        <td className="tabular-nums px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              onSelectProvenance({
                                label: `Share Allotment (${allot.id})`,
                                valueDisplay: formatInr(allot.raisedInr, 'exact'),
                                provenance: {
                                  sourceIds: [allot.id],
                                  isCalculated: true,
                                  isAdjusted: false,
                                  formulaNote:
                                    allot.impliedIssuePricePerShare !== null
                                      ? `Implied issue price = ${formatInr(allot.raisedInr, 'exact')} ÷ ${allot.shares.toLocaleString('en-IN')} shares = ₹${allot.impliedIssuePricePerShare.toLocaleString('en-IN', { maximumFractionDigits: 2 })}/share. Face value vs. securities premium is unspecified.`
                                      : 'Share allotment filing.',
                                },
                              })
                            }
                            className="font-semibold text-[var(--fs-link)] underline underline-offset-2 cursor-pointer"
                          >
                            {allot.id}
                          </button>
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-[var(--fs-ink-muted)]">
                          {formatDisplayDate(allot.filedIso)} · FY {allot.financialYear}{' '}
                          {allot.derivedFy && (
                            <span className="ml-1 rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--fs-link)]">
                              Calculated
                            </span>
                          )}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-right font-medium text-[var(--fs-ink)]">
                          {allot.shares.toLocaleString('en-IN')}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-right font-medium text-[var(--fs-ink)]">
                          {formatInr(allot.raisedInr, 'exact')}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-right">
                          {allot.impliedIssuePricePerShare !== null ? (
                            <span className="inline-flex items-center gap-1.5">
                              <strong className="text-[var(--fs-navy)]">
                                ₹
                                {allot.impliedIssuePricePerShare.toLocaleString('en-IN', {
                                  maximumFractionDigits: 2,
                                })}
                              </strong>
                              <span className="rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--fs-link)]">
                                Calculated
                              </span>
                            </span>
                          ) : (
                            '—'
                          )}
                          {hasAmbiguity && (
                            <span className="block text-[10px] text-[var(--fs-ink-subtle)]">
                              Face value vs. premium unspecified
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Shareholder progression */}
        {capital.shareholderHistory.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Shareholder count progression (filed Annual returns)
            </h3>
            <div className="flex flex-wrap gap-2">
              {capital.shareholderHistory.map((pt) => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() =>
                    onSelectProvenance({
                      label: `Annual Return — Shareholders (FY ${pt.financialYear})`,
                      valueDisplay: `${pt.shareholders} shareholders`,
                      provenance: {
                        sourceIds: [pt.id],
                        isCalculated: false,
                        isAdjusted: false,
                        formulaNote: `Reported shareholders count on Annual return ${pt.id} filed ${pt.filedIso}.`,
                      },
                    })
                  }
                  className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] px-3 py-2 text-left text-xs hover:border-[var(--fs-navy)] cursor-pointer"
                >
                  <span className="tabular-nums font-semibold text-[var(--fs-ink)]">
                    FY {pt.financialYear}
                  </span>
                  <span className="tabular-nums block text-sm font-bold text-[var(--fs-navy)]">
                    {pt.shareholders} shareholders
                  </span>
                  <span className="tabular-nums text-[10px] text-[var(--fs-link)]">{pt.id}</span>
                </button>
              ))}
            </div>

            {shareholderJumpIssues.map((issue) => (
              <p
                key={issue.id}
                className="mt-2.5 rounded-[var(--fs-radius-sm)] border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] px-3 py-2 text-xs text-[var(--fs-ink-muted)]"
              >
                <strong className="text-[var(--fs-warning)]">Gap note:</strong> {issue.rawDisplay}.{' '}
                {issue.resolvedDisplay}.
              </p>
            ))}
          </div>
        )}
      </section>

      {/* 3. Directors Timeline */}
      <section className="fs-card min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--fs-navy)]">Directors Timeline</h2>
            <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
              Current and past directors derived strictly from incorporation, appointment, and
              resignation filings.
            </p>
          </div>
          <span className="tabular-nums text-xs font-medium text-[var(--fs-ink-subtle)]">
            {activeDirectors.length} active · {pastDirectors.length} past
          </span>
        </div>

        {/* Same-day turnover callouts */}
        {turnoverIssues.map((issue) => (
          <div
            key={issue.id}
            className="mt-3 rounded-[var(--fs-radius-sm)] border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-[var(--fs-ink)]"
          >
            <strong className="text-[var(--fs-navy)]">Same-day board turnover:</strong>{' '}
            {issue.rawDisplay}. {issue.resolvedDisplay}.
          </div>
        ))}

        {/* Director cards */}
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleDirectors.map((dir) => (
            <li
              key={dir.name}
              className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="safe-wrap text-sm font-semibold text-[var(--fs-ink)]">{dir.name}</p>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    dir.status === 'active'
                      ? 'border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)] text-[var(--fs-positive)]'
                      : 'border-[var(--fs-border-strong)] bg-white text-[var(--fs-ink-muted)]'
                  }`}
                >
                  {dir.status === 'active' ? 'Active' : 'Resigned'}
                </span>
              </div>
              <dl className="mt-2 space-y-1 text-xs text-[var(--fs-ink-muted)]">
                <div>
                  <dt className="inline text-[var(--fs-ink-subtle)]">Joined: </dt>
                  <dd className="tabular-nums inline font-medium text-[var(--fs-ink)]">
                    {dir.joinedDate ? formatDisplayDate(dir.joinedDate) : 'Unknown'}
                    {dir.joinedFilingId ? ` (${dir.joinedFilingId})` : ''}
                  </dd>
                </div>
                {dir.leftDate !== null && (
                  <div>
                    <dt className="inline text-[var(--fs-ink-subtle)]">Left: </dt>
                    <dd className="tabular-nums inline font-medium text-[var(--fs-ink)]">
                      {formatDisplayDate(dir.leftDate)}
                      {dir.leftFilingId ? ` (${dir.leftFilingId})` : ''}
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ul>

        {directorsTotalPages > 1 && (
          <nav
            aria-label="Directors list pagination"
            className="no-print mt-3 flex items-center justify-between gap-2 text-xs"
          >
            <span className="tabular-nums text-[var(--fs-ink-muted)]">
              Page {safeDirectorsPage} of {directorsTotalPages} ({directors.length} directors)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeDirectorsPage <= 1}
                onClick={() => setDirectorsPage((p) => Math.max(1, p - 1))}
                className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safeDirectorsPage >= directorsTotalPages}
                onClick={() => setDirectorsPage((p) => Math.min(directorsTotalPages, p + 1))}
                className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-3 font-medium text-[var(--fs-ink)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                Next
              </button>
            </div>
          </nav>
        )}

        {/* Chronological board event strip */}
        {directorEvents.length > 0 && directorEvents.length <= 25 && (
          <div className="mt-4 border-t border-[var(--fs-border)] pt-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Board event log
            </h3>
            <ol className="space-y-1.5 text-xs text-[var(--fs-ink-muted)]">
              {directorEvents.map((ev) => (
                <li key={ev.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="tabular-nums font-semibold text-[var(--fs-ink)]">
                    {formatDisplayDate(ev.filedIso)}
                  </span>
                  <span className="tabular-nums rounded bg-[var(--fs-bg-subtle)] px-1.5 py-0.5 font-medium text-[var(--fs-navy)]">
                    {ev.id}
                  </span>
                  <span>
                    {ev.form}
                    {'name' in ev ? `: ${ev.name}` : ''}
                    {'directors' in ev ? `: ${ev.directors.join(', ')}` : ''}
                  </span>
                  <span className="tabular-nums text-[var(--fs-ink-subtle)]">
                    FY {ev.financialYear}
                  </span>
                  {ev.derivedFy && (
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--fs-link)]">
                      Calculated FY
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}
