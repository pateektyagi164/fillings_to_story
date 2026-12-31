import { useState } from 'react';
import { formatInr } from '../../core/format/index.ts';
import type {
  CompanyStoryModel,
  FinancialMode,
  FinancialYearRow,
} from '../../core/domain/index.ts';
import type { SelectedProvenance } from '../../hooks/useCompanyStory.ts';

export interface FinancialsSectionProps {
  readonly model: CompanyStoryModel;
  readonly unitMode: FinancialMode;
  readonly onSetUnitMode: (mode: FinancialMode) => void;
  readonly onSelectProvenance: (item: SelectedProvenance) => void;
}

type ViewMode = 'chart' | 'table';

function buildSegments(
  rows: readonly FinancialYearRow[],
  getValue: (row: FinancialYearRow) => number | null,
  toX: (index: number) => number,
  toY: (value: number) => number,
): readonly string[] {
  const segments: string[] = [];
  let current: string[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    const val = row.status === 'reported' ? getValue(row) : null;
    if (val === null) {
      if (current.length > 0) {
        segments.push(current.join(' '));
        current = [];
      }
      continue;
    }
    const cmd = current.length === 0 ? 'M' : 'L';
    current.push(`${cmd} ${toX(i).toFixed(1)} ${toY(val).toFixed(1)}`);
  }

  if (current.length > 0) {
    segments.push(current.join(' '));
  }
  return segments;
}

function getRowStatusBadges(
  row: FinancialYearRow,
  lateFilingIds: ReadonlySet<string>,
): readonly { readonly label: string; readonly tone: 'positive' | 'warning' | 'info' | 'muted' }[] {
  if (row.status === 'missing') {
    return [{ label: 'Missing', tone: 'muted' }];
  }
  const badges: { label: string; tone: 'positive' | 'warning' | 'info' | 'muted' }[] = [];
  if (row.isRevised) {
    badges.push({ label: 'Revised', tone: 'info' });
  } else {
    badges.push({ label: 'Active', tone: 'positive' });
  }
  if (row.unitMismatchWarning) {
    badges.push({ label: row.isUnitAdjusted ? 'Unit adjusted' : 'Unit flagged', tone: 'warning' });
  }
  if (row.filingId !== null && lateFilingIds.has(row.filingId)) {
    badges.push({ label: 'Late/extended', tone: 'warning' });
  }
  return badges;
}

export function FinancialsSection({
  model,
  unitMode,
  onSetUnitMode,
  onSelectProvenance,
}: FinancialsSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('chart');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const rows =
    unitMode === 'unitAdjusted' ? model.financials.unitAdjusted : model.financials.asFiled;

  const lateFilingIds = new Set<string>(
    model.audit.issues
      .filter((i) => i.category === 'filing-timing')
      .flatMap((i) => i.affectedIds),
  );

  // Chart geometry
  const width = 760;
  const height = 310;
  const padLeft = 66;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 60;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const numericValues: number[] = [];
  for (const r of rows) {
    if (r.revenueInr !== null) numericValues.push(r.revenueInr);
    if (r.profitInr !== null) numericValues.push(r.profitInr);
  }
  const rawMin = numericValues.length > 0 ? Math.min(0, ...numericValues) : 0;
  const rawMax = numericValues.length > 0 ? Math.max(100_000, ...numericValues) : 100_000;
  const span = Math.max(1, rawMax - rawMin);
  const yMin = rawMin < 0 ? rawMin - span * 0.08 : 0;
  const yMax = rawMax + span * 0.1;

  const toX = (idx: number): number => {
    if (rows.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (rows.length - 1)) * plotW;
  };
  const toY = (val: number): number => {
    const ratio = (val - yMin) / (yMax - yMin);
    return padTop + plotH - ratio * plotH;
  };

  const zeroY = toY(0);
  const yTicks = [yMin, yMin + (yMax - yMin) * 0.33, yMin + (yMax - yMin) * 0.66, yMax];
  const revSegments = buildSegments(rows, (r) => r.revenueInr, toX, toY);
  const profitSegments = buildSegments(rows, (r) => r.profitInr, toX, toY);

  const hoveredRow = hoveredIndex !== null ? rows[hoveredIndex] : undefined;
  const hasAnyMismatch = model.audit.suspectedUnitMismatches.length > 0;

  return (
    <div className="space-y-4">
      {/* Header & synced controls */}
      <section className="fs-card min-w-0 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--fs-navy)]">
              Revenue &amp; Profit Trajectory
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fs-ink-muted)]">
              All values normalized to canonical INR (en-IN). Lines break cleanly across missing
              years. Tap any point or cell to inspect source filings.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {hasAnyMismatch && (
              <div
                role="group"
                aria-label="Unit normalization mode"
                className="inline-flex rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={unitMode === 'asFiled'}
                  onClick={() => onSetUnitMode('asFiled')}
                  className={`min-h-[44px] rounded-[4px] px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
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
                  className={`min-h-[44px] rounded-[4px] px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    unitMode === 'unitAdjusted'
                      ? 'bg-[var(--fs-warning)] text-white'
                      : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
                  }`}
                >
                  If unit corrected
                </button>
              </div>
            )}

            <div
              role="group"
              aria-label="Financials view mode"
              className="inline-flex rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'chart'}
                onClick={() => setViewMode('chart')}
                className={`min-h-[44px] rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'chart'
                    ? 'bg-[var(--fs-bg-surface)] text-[var(--fs-navy)] shadow-xs'
                    : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                Chart
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`min-h-[44px] rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[var(--fs-bg-surface)] text-[var(--fs-navy)] shadow-xs'
                    : 'text-[var(--fs-ink-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                Table
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Chart view */}
      {viewMode === 'chart' && (
        <section className="fs-card min-w-0 p-4 sm:p-5">
          {/* Legend */}
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--fs-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--fs-navy)]" />
              Revenue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--fs-positive)]" />
              Profit / Loss
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[var(--fs-link)] bg-white" />
              Revised filing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[var(--fs-warning)]" />
              Unit flagged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-3 border-l border-r border-dashed border-slate-400 bg-slate-100" />
              Missing accounts
            </span>
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Revenue and profit trajectory chart in ${unitMode === 'unitAdjusted' ? 'unit adjusted' : 'as filed'} mode`}
              className="block h-auto w-full"
            >
              {/* Grid lines */}
              {yTicks.map((tick, idx) => {
                const y = toY(tick);
                return (
                  <g key={`tick-${idx}`}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="#64748B"
                      fontSize="10.5"
                      className="tabular-nums"
                    >
                      {formatInr(tick, 'auto')}
                    </text>
                  </g>
                );
              })}

              {/* Zero baseline */}
              <line
                x1={padLeft}
                y1={zeroY}
                x2={width - padRight}
                y2={zeroY}
                stroke="#94A3B8"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />

              {/* Missing year vertical gap zones */}
              {rows.map((row, idx) => {
                if (row.status !== 'missing') return null;
                const x = toX(idx);
                return (
                  <g key={`gap-${row.financialYear}`}>
                    <rect
                      x={x - 18}
                      y={padTop}
                      width="36"
                      height={plotH}
                      fill="#F1F5F9"
                      opacity="0.85"
                    />
                    <line
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={padTop + plotH}
                      stroke="#CBD5E1"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={x}
                      y={padTop + plotH / 2 - 4}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="9"
                      fontWeight="600"
                    >
                      No
                    </text>
                    <text
                      x={x}
                      y={padTop + plotH / 2 + 8}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="9"
                      fontWeight="600"
                    >
                      accounts
                    </text>
                  </g>
                );
              })}

              {/* Revenue broken line segments */}
              {revSegments.map((d, idx) => (
                <path
                  key={`rev-seg-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#1E3A5F"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}

              {/* Profit broken line segments */}
              {profitSegments.map((d, idx) => (
                <path
                  key={`prof-seg-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#047857"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}

              {/* Interactive data points */}
              {rows.map((row, idx) => {
                const x = toX(idx);
                const isHovered = hoveredIndex === idx;
                const openProvenance = () =>
                  onSelectProvenance({
                    label: `FY ${row.financialYear} Financials`,
                    valueDisplay:
                      row.revenueInr !== null
                        ? `${formatInr(row.revenueInr, 'auto')} rev · ${formatInr(row.profitInr ?? 0, 'auto')} profit`
                        : 'Missing accounts',
                    provenance: row.provenance,
                  });

                return (
                  <g key={`pt-${row.financialYear}`}>
                    {/* X-axis label */}
                    <text
                      x={x}
                      y={height - 32}
                      textAnchor="middle"
                      fill={row.status === 'missing' ? '#B45309' : '#475569'}
                      fontSize="10.5"
                      fontWeight={isHovered || row.unitMismatchWarning ? '700' : '500'}
                      className="tabular-nums"
                    >
                      {row.financialYear}
                    </text>
                    {row.status === 'missing' && (
                      <text
                        x={x}
                        y={height - 17}
                        textAnchor="middle"
                        fill="#B45309"
                        fontSize="8.5"
                        fontWeight="600"
                      >
                        Missing
                      </text>
                    )}
                    {row.isRevised && (
                      <text
                        x={x}
                        y={height - 17}
                        textAnchor="middle"
                        fill="#1D4ED8"
                        fontSize="8.5"
                        fontWeight="600"
                      >
                        Rev.
                      </text>
                    )}
                    {row.unitMismatchWarning && (
                      <text
                        x={x}
                        y={height - 17}
                        textAnchor="middle"
                        fill="#B45309"
                        fontSize="8.5"
                        fontWeight="600"
                      >
                        {row.isUnitAdjusted ? 'Adj.' : 'Flag'}
                      </text>
                    )}

                    {/* Revenue marker */}
                    {row.revenueInr !== null && (
                      <g
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect FY ${row.financialYear} revenue ${formatInr(row.revenueInr, 'auto')}`}
                        onMouseEnter={() => setHoveredIndex(idx)}
                        onMouseLeave={() => setHoveredIndex(null)}
                        onFocus={() => setHoveredIndex(idx)}
                        onBlur={() => setHoveredIndex(null)}
                        onClick={openProvenance}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openProvenance();
                          }
                        }}
                        className="cursor-pointer"
                      >
                        {row.unitMismatchWarning ? (
                          <rect
                            x={x - 5.5}
                            y={toY(row.revenueInr) - 5.5}
                            width="11"
                            height="11"
                            transform={`rotate(45 ${x} ${toY(row.revenueInr)})`}
                            fill="#B45309"
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                        ) : (
                          <circle
                            cx={x}
                            cy={toY(row.revenueInr)}
                            r={isHovered ? 6 : 4.5}
                            fill={row.isRevised ? '#FFFFFF' : '#1E3A5F'}
                            stroke={row.isRevised ? '#1D4ED8' : '#FFFFFF'}
                            strokeWidth={row.isRevised ? 2.5 : 1.5}
                          />
                        )}
                      </g>
                    )}

                    {/* Profit marker */}
                    {row.profitInr !== null && (
                      <circle
                        cx={x}
                        cy={toY(row.profitInr)}
                        r={isHovered ? 5 : 3.5}
                        fill={row.profitInr < 0 ? '#BE123C' : '#047857'}
                        stroke="#FFFFFF"
                        strokeWidth="1.2"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredIndex(idx)}
                        onMouseLeave={() => setHoveredIndex(null)}
                        onClick={openProvenance}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Interactive hover / focus readout strip */}
          <div className="mt-3 rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] px-3.5 py-2.5 text-xs">
            {hoveredRow === undefined ? (
              <p className="text-[var(--fs-ink-subtle)]">
                Hover or focus any chart marker to preview figures; click to open full source
                provenance.
              </p>
            ) : hoveredRow.status === 'missing' ? (
              <p className="font-medium text-[var(--fs-warning)]">
                FY {hoveredRow.financialYear}: Missing accounts filing — line intentionally broken.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold text-[var(--fs-navy)]">
                  FY {hoveredRow.financialYear} ({hoveredRow.filingId})
                </span>
                <span className="tabular-nums text-[var(--fs-ink)]">
                  Rev: <strong>{formatInr(hoveredRow.revenueInr ?? 0, 'auto')}</strong> (
                  {hoveredRow.revenueYoY.label})
                </span>
                <span
                  className={`tabular-nums ${
                    (hoveredRow.profitInr ?? 0) < 0
                      ? 'text-[var(--fs-critical)]'
                      : 'text-[var(--fs-positive)]'
                  }`}
                >
                  Profit: <strong>{formatInr(hoveredRow.profitInr ?? 0, 'auto')}</strong> (
                  {hoveredRow.profitYoY.label})
                </span>
                <span className="tabular-nums text-[var(--fs-ink-muted)]">
                  Margin: <strong>{hoveredRow.netMarginPct}</strong>
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Accessible table view */}
      {viewMode === 'table' && (
        <section className="fs-card min-w-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--fs-border)] bg-[var(--fs-bg-canvas)] text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
                  <th className="px-4 py-3">FY</th>
                  <th className="px-3 py-3">Source ID</th>
                  <th className="px-3 py-3">Original Unit &amp; Raw</th>
                  <th className="px-3 py-3 text-right">Norm. Revenue</th>
                  <th className="px-3 py-3 text-right">Norm. Profit</th>
                  <th className="px-3 py-3 text-right">Profit YoY</th>
                  <th className="px-3 py-3 text-right">Net Margin</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fs-border)]">
                {rows.map((row) => {
                  const badges = getRowStatusBadges(row, lateFilingIds);
                  return (
                    <tr
                      key={row.financialYear}
                      className={
                        row.status === 'missing'
                          ? 'bg-[var(--fs-bg-subtle)]/60 text-[var(--fs-ink-muted)]'
                          : 'hover:bg-[var(--fs-bg-canvas)]'
                      }
                    >
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 font-semibold text-[var(--fs-ink)]">
                        FY {row.financialYear}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-3">
                        {row.filingId !== null ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectProvenance({
                                label: `FY ${row.financialYear} Accounts (${row.filingId})`,
                                valueDisplay: formatInr(row.revenueInr ?? 0, 'auto'),
                                provenance: row.provenance,
                              })
                            }
                            className="font-medium text-[var(--fs-link)] underline underline-offset-2 hover:text-[var(--fs-navy)] cursor-pointer"
                          >
                            {row.filingId}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-xs text-[var(--fs-ink-muted)]">
                        {row.status === 'missing'
                          ? 'No filing'
                          : `${row.rawRevenue} / ${row.rawProfit} ${row.rawUnit}`}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-3 text-right font-medium text-[var(--fs-ink)]">
                        {row.revenueInr !== null ? formatInr(row.revenueInr, 'auto') : '—'}
                      </td>
                      <td
                        className={`tabular-nums whitespace-nowrap px-3 py-3 text-right font-medium ${
                          (row.profitInr ?? 0) < 0
                            ? 'text-[var(--fs-critical)]'
                            : 'text-[var(--fs-positive)]'
                        }`}
                      >
                        {row.profitInr !== null ? formatInr(row.profitInr, 'auto') : '—'}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-3 text-right text-xs text-[var(--fs-ink-muted)]">
                        {row.status === 'reported' && row.filingId !== null ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectProvenance({
                                label: `FY ${row.financialYear} Profit YoY Change`,
                                valueDisplay: row.profitYoY.label,
                                provenance: {
                                  sourceIds: row.provenance.sourceIds,
                                  isCalculated: true,
                                  isAdjusted: row.isUnitAdjusted,
                                  formulaNote: `YoY directional/percentage delta comparing FY ${row.financialYear} profit against prior reported FY. Handles zero and negative prior bases safely without NaN% or Infinity%.`,
                                },
                              })
                            }
                            className="font-medium text-[var(--fs-link)] underline decoration-dotted underline-offset-2 hover:text-[var(--fs-navy)] cursor-pointer"
                          >
                            {row.profitYoY.label}
                          </button>
                        ) : (
                          row.profitYoY.label
                        )}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-3 py-3 text-right font-medium text-[var(--fs-navy)]">
                        {row.status === 'reported' && row.filingId !== null ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectProvenance({
                                label: `FY ${row.financialYear} Net Margin`,
                                valueDisplay: row.netMarginPct,
                                provenance: {
                                  sourceIds: row.provenance.sourceIds,
                                  isCalculated: true,
                                  isAdjusted: row.isUnitAdjusted,
                                  formulaNote: `Net margin = (Profit INR ÷ Revenue INR) × 100 for FY ${row.financialYear}. ${row.provenance.formulaNote}`,
                                },
                              })
                            }
                            className="font-semibold text-[var(--fs-navy)] underline decoration-dotted underline-offset-2 hover:text-[var(--fs-link)] cursor-pointer"
                          >
                            {row.netMarginPct}
                          </button>
                        ) : (
                          row.netMarginPct
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {badges.map((b) => (
                            <span
                              key={b.label}
                              className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                b.tone === 'positive'
                                  ? 'border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)] text-[var(--fs-positive)]'
                                  : b.tone === 'warning'
                                    ? 'border-[var(--fs-warning-border)] bg-[var(--fs-warning-bg)] text-[var(--fs-warning)]'
                                    : b.tone === 'info'
                                      ? 'border-blue-200 bg-blue-50 text-[var(--fs-link)]'
                                      : 'border-[var(--fs-border-strong)] bg-[var(--fs-bg-subtle)] text-[var(--fs-ink-muted)]'
                              }`}
                            >
                              {b.label}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
