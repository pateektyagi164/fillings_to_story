import { useEffect, useRef } from 'react';
import { formatDisplayDate, formatInr } from '../../core/format/index.ts';
import type { CompanyStoryModel } from '../../core/domain/index.ts';
import type { NormalizedFiling } from '../../core/normalizers/index.ts';
import type { SelectedProvenance } from '../../hooks/useCompanyStory.ts';
import { ExpandableText } from '../common/index.ts';

export interface ProvenancePopoverProps {
  readonly selected: SelectedProvenance | null;
  readonly model: CompanyStoryModel | null;
  readonly onClose: () => void;
}

function getRawSummary(filing: NormalizedFiling): string | null {
  if (filing.form === 'Accounts' && 'rawUnit' in filing) {
    return `Revenue ${filing.rawRevenue.toLocaleString('en-IN')} ${filing.rawUnit}, Profit ${filing.rawProfit.toLocaleString('en-IN')} ${filing.rawUnit}`;
  }
  if (filing.form === 'Incorporation' && 'capitalInr' in filing) {
    return `Capital ${formatInr(filing.capitalInr, 'exact')} · Directors: ${filing.directors.join(', ')}`;
  }
  if (filing.form === 'Share allotment' && 'shares' in filing) {
    return `${filing.shares.toLocaleString('en-IN')} shares · Raised ${formatInr(filing.raisedInr, 'exact')}`;
  }
  if ((filing.form === 'Loan registered' || filing.form === 'Loan repaid') && 'lender' in filing) {
    return `${filing.lender} · ${formatInr(filing.amountInr, 'exact')}`;
  }
  if (filing.form === 'Annual return' && 'shareholders' in filing) {
    return `${filing.shareholders} shareholders`;
  }
  if ((filing.form === 'Director joined' || filing.form === 'Director left') && 'name' in filing) {
    return filing.name;
  }
  return null;
}

function getCanonicalSummary(filing: NormalizedFiling): string | null {
  if (filing.form === 'Accounts' && 'revenueInr' in filing) {
    return `Revenue ${formatInr(filing.revenueInr, 'exact')} (${formatInr(filing.revenueInr, 'auto')}), Profit ${formatInr(filing.profitInr, 'exact')} (${formatInr(filing.profitInr, 'auto')})`;
  }
  return null;
}

export function ProvenancePopover({ selected, model, onClose }: ProvenancePopoverProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (selected === null) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Move focus to the close button for keyboard accessibility
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      // Restore focus to the triggering element on close
      previousFocusRef.current?.focus();
    };
  }, [selected, onClose]);

  if (selected === null) {
    return null;
  }

  const { label, valueDisplay, provenance } = selected;
  const sourceFilings: readonly NormalizedFiling[] =
    model !== null
      ? provenance.sourceIds
          .map((id) => model.normalized.filings.find((f) => f.id === id))
          .filter((f): f is NormalizedFiling => f !== undefined)
      : [];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="provenance-dialog-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close source provenance"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] cursor-pointer"
      />

      {/* Bottom sheet on mobile (<640px), centered editorial card on desktop */}
      <div className="relative z-10 w-full max-h-[85vh] overflow-y-auto rounded-t-[var(--fs-radius-lg)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] shadow-xl sm:max-w-lg sm:rounded-[var(--fs-radius-lg)]">
        {/* Handle bar on mobile */}
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[var(--fs-border-strong)]" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-[var(--fs-border)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Source Provenance
            </p>
            <h2
              id="provenance-dialog-title"
              className="safe-wrap mt-0.5 text-base font-semibold text-[var(--fs-ink)]"
            >
              {label}
            </h2>
            <p className="tabular-nums mt-1 text-lg font-bold text-[var(--fs-navy)]">
              {valueDisplay}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] text-sm font-medium text-[var(--fs-ink-muted)] hover:bg-[var(--fs-bg-subtle)] hover:text-[var(--fs-ink)] cursor-pointer"
            aria-label="Close provenance panel"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 px-5 py-4 text-sm">
          {/* Status / transformation badges */}
          <div className="flex flex-wrap items-center gap-2">
            {provenance.isAdjusted && (
              <span className="inline-flex items-center rounded-full border border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--fs-warning)]">
                Adjusted
              </span>
            )}
            {provenance.isCalculated && (
              <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--fs-link)]">
                Calculated
              </span>
            )}
            {!provenance.isAdjusted && !provenance.isCalculated && (
              <span className="inline-flex items-center rounded-full border border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--fs-positive)]">
                As filed
              </span>
            )}
          </div>

          {/* Formula / rule explanation */}
          <div className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Rule / Formula
            </p>
            <p className="safe-wrap mt-1 text-xs leading-relaxed text-[var(--fs-ink-muted)]">
              {provenance.formulaNote}
            </p>
          </div>

          {/* Underlying source filings */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Source Filing{sourceFilings.length === 1 ? '' : 's'} ({provenance.sourceIds.length})
            </p>

            {sourceFilings.length === 0 ? (
              <p className="text-xs text-[var(--fs-ink-muted)]">
                No underlying filing record exists for this entry.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {sourceFilings.map((filing) => {
                  const rawSummary = getRawSummary(filing);
                  const canonicalSummary = getCanonicalSummary(filing);
                  const dateChanged = filing.filedRaw !== filing.filedIso;

                  return (
                    <li
                      key={`${filing.id}-${filing.filedIso}-${filing.isActive ? 'active' : 'old'}`}
                      className="rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-surface)] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums rounded bg-[var(--fs-bg-subtle)] px-1.5 py-0.5 text-xs font-semibold text-[var(--fs-navy)]">
                            {filing.id}
                          </span>
                          <span className="font-medium text-[var(--fs-ink)]">{filing.form}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {filing.derivedFy && (
                            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--fs-link)]">
                              FY Calculated
                            </span>
                          )}
                          {!filing.isActive && filing.supersededBy !== undefined && (
                            <span className="rounded-full border border-[var(--fs-border-strong)] bg-[var(--fs-bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--fs-ink-muted)]">
                              Superseded by {filing.supersededBy}
                            </span>
                          )}
                        </div>
                      </div>

                      <dl className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-[var(--fs-ink-muted)] sm:grid-cols-2">
                        <div>
                          <dt className="text-[var(--fs-ink-subtle)]">Filing date</dt>
                          <dd className="tabular-nums font-medium text-[var(--fs-ink)]">
                            {formatDisplayDate(filing.filedIso)} ({filing.filedIso})
                            {dateChanged && (
                              <span className="block text-[11px] font-normal text-[var(--fs-ink-subtle)]">
                                Raw: {filing.filedRaw}
                              </span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--fs-ink-subtle)]">Financial year</dt>
                          <dd className="tabular-nums font-medium text-[var(--fs-ink)]">
                            FY {filing.financialYear}
                            {filing.derivedFy && (
                              <span className="block text-[11px] font-normal text-[var(--fs-link)]">
                                Raw: null → derived Apr 1–Mar 31
                              </span>
                            )}
                          </dd>
                        </div>
                      </dl>

                      {rawSummary !== null && (
                        <div className="mt-2 border-t border-[var(--fs-border)] pt-2 text-xs">
                          <p className="text-[var(--fs-ink-subtle)]">Original raw value</p>
                          <p className="safe-wrap tabular-nums font-medium text-[var(--fs-ink)]">
                            {rawSummary}
                          </p>
                        </div>
                      )}

                      {canonicalSummary !== null && (
                        <div className="mt-1.5 text-xs">
                          <p className="text-[var(--fs-ink-subtle)]">Canonical INR</p>
                          <p className="safe-wrap tabular-nums font-medium text-[var(--fs-navy)]">
                            {canonicalSummary}
                          </p>
                        </div>
                      )}

                      {filing.note !== undefined && filing.note.trim().length > 0 && (
                        <div className="mt-1.5 text-xs">
                          <p className="text-[var(--fs-ink-subtle)]">Note</p>
                          <p className="text-[var(--fs-ink-muted)]">
                            <ExpandableText text={filing.note} maxLength={160} />
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
