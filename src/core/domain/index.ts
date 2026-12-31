/**
 * Domain builders matching FileSure's company page sections:
 * - Executive snapshot
 * - Dual-mode financials (asFiled vs. unitAdjusted)
 * - Year-by-year plain-English story chapters
 * - Charges / loans register
 * - Capital & shareholding summary
 * - Directors timeline
 * - Provenance metadata (sourceIds, isCalculated, formulaNote)
 *
 * Pure TypeScript only — zero React or DOM imports.
 */

import { auditDataset, type AuditReport } from '../auditors/index.ts';
import {
  formatDisplayDate,
  formatInr,
  formatMargin,
  formatYoYDelta,
  parseFilingDate,
  type YoYDelta,
} from '../format/index.ts';
import {
  normalizeDataset,
  parseFinancialYearStart,
  type NormalizedAccountsFiling,
  type NormalizedAnnualReturnFiling,
  type NormalizedDataset,
  type NormalizedDirectorEventFiling,
  type NormalizedFiling,
  type NormalizedIncorporationFiling,
  type NormalizedLoanFiling,
  type NormalizedShareAllotmentFiling,
} from '../normalizers/index.ts';
import type { FilingUnit, RawDataset } from '../schema/index.ts';

export type FinancialMode = 'asFiled' | 'unitAdjusted';

export interface ProvenanceMeta {
  readonly sourceIds: readonly string[];
  readonly isCalculated: boolean;
  readonly isAdjusted: boolean;
  readonly formulaNote: string;
}

export interface FinancialYearRow {
  readonly financialYear: string;
  readonly status: 'reported' | 'missing';
  readonly filingId: string | null;
  readonly filedIso: string | null;
  readonly rawUnit: FilingUnit | null;
  readonly rawRevenue: number | null;
  readonly rawProfit: number | null;
  readonly revenueInr: number | null;
  readonly profitInr: number | null;
  readonly netMarginPct: string;
  readonly revenueYoY: YoYDelta;
  readonly profitYoY: YoYDelta;
  readonly isRevised: boolean;
  readonly supersededId: string | null;
  readonly isUnitAdjusted: boolean;
  readonly unitMismatchWarning: boolean;
  readonly daysAfterFyEnd: number | null;
  readonly provenance: ProvenanceMeta;
}

export interface StoryChapter {
  readonly financialYear: string;
  readonly status: 'complete' | 'accounts-only' | 'events-only' | 'missing';
  readonly headline: string;
  readonly summary: string;
  readonly events: readonly {
    readonly id: string;
    readonly form: string;
    readonly filedIso: string;
    readonly displayDate: string;
    readonly description: string;
    readonly derivedFy: boolean;
    readonly hasWarning: boolean;
  }[];
  readonly sourceIds: readonly string[];
}

export interface ChargeEntry {
  readonly lender: string;
  readonly amountInr: number;
  readonly registeredId: string | null;
  readonly registeredDate: string | null;
  readonly repaidId: string | null;
  readonly repaidDate: string | null;
  readonly status: 'repaid' | 'open' | 'chronology-conflict';
  readonly warningMessage: string | null;
  readonly sourceIds: readonly string[];
}

export interface ShareAllotmentEntry {
  readonly id: string;
  readonly filedIso: string;
  readonly financialYear: string;
  readonly derivedFy: boolean;
  readonly shares: number;
  readonly raisedInr: number;
  readonly impliedIssuePricePerShare: number | null;
}

export interface ShareholderPoint {
  readonly id: string;
  readonly financialYear: string;
  readonly filedIso: string;
  readonly shareholders: number;
}

export interface CapitalSummary {
  readonly incorporationCapitalInr: number | null;
  readonly incorporationId: string | null;
  readonly totalRaisedInr: number;
  readonly totalSharesAllotted: number;
  readonly allotments: readonly ShareAllotmentEntry[];
  readonly shareholderHistory: readonly ShareholderPoint[];
  readonly provenance: ProvenanceMeta;
}

export interface DirectorRecord {
  readonly name: string;
  readonly joinedDate: string | null;
  readonly joinedFilingId: string | null;
  readonly leftDate: string | null;
  readonly leftFilingId: string | null;
  readonly status: 'active' | 'resigned';
}

export interface ExecutiveSnapshot {
  readonly company: string;
  readonly note?: string | undefined;
  readonly incorporatedDate: string | null;
  readonly latestFinancialYear: string | null;
  readonly latestRevenueInr: number | null;
  readonly latestProfitInr: number | null;
  readonly latestMargin: string;
  readonly activeDirectorsCount: number;
  readonly missingYearsCount: number;
  readonly annualReturnCoverage: {
    readonly filedYears: number;
    readonly totalYears: number;
  };
  readonly highSeverityIssuesCount: number;
  readonly totalFilingsRaw: number;
  readonly totalFilingsActive: number;
  readonly totalIssuesCount: number;
  readonly healthStatus: 'clean' | 'review-recommended' | 'attention-required';
}

export interface CompanyStoryModel {
  readonly normalized: NormalizedDataset;
  readonly audit: AuditReport;
  readonly snapshot: ExecutiveSnapshot;
  readonly financials: {
    readonly asFiled: readonly FinancialYearRow[];
    readonly unitAdjusted: readonly FinancialYearRow[];
  };
  readonly storyChapters: readonly StoryChapter[];
  readonly charges: readonly ChargeEntry[];
  readonly capital: CapitalSummary;
  readonly directors: readonly DirectorRecord[];
}

function computeDaysAfterFyEnd(fy: string, filedIso: string): number | null {
  const start = parseFinancialYearStart(fy);
  if (start === null) return null;
  const parsed = parseFilingDate(filedIso);
  if (!parsed.ok) return null;
  const fyEndMs = Date.UTC(start + 1, 2, 31);
  const filedMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  return Math.round((filedMs - fyEndMs) / 86_400_000);
}

function buildFinancialRows(
  normalized: NormalizedDataset,
  audit: AuditReport,
  mode: FinancialMode,
): readonly FinancialYearRow[] {
  const accountsByFy = new Map<string, NormalizedAccountsFiling>();
  for (const f of normalized.activeFilings) {
    if (f.form === 'Accounts' && 'rawUnit' in f) {
      accountsByFy.set(f.financialYear, f);
    }
  }

  const mismatchByFilingId = new Map(
    audit.suspectedUnitMismatches.map((m) => [m.filingId, m]),
  );

  const rows: FinancialYearRow[] = [];
  let prevRevenue: number | null = null;
  let prevProfit: number | null = null;

  for (const span of normalized.fySpan) {
    const acc = accountsByFy.get(span.financialYear);
    if (acc === undefined) {
      rows.push({
        financialYear: span.financialYear,
        status: 'missing',
        filingId: null,
        filedIso: null,
        rawUnit: null,
        rawRevenue: null,
        rawProfit: null,
        revenueInr: null,
        profitInr: null,
        netMarginPct: 'N/A',
        revenueYoY: { kind: 'no-prior', absoluteDelta: null, percentChange: null, label: 'Missing FY' },
        profitYoY: { kind: 'no-prior', absoluteDelta: null, percentChange: null, label: 'Missing FY' },
        isRevised: false,
        supersededId: null,
        isUnitAdjusted: false,
        unitMismatchWarning: false,
        daysAfterFyEnd: null,
        provenance: {
          sourceIds: [],
          isCalculated: false,
          isAdjusted: false,
          formulaNote: 'No Accounts filing present for this financial year; never interpolated as zero.',
        },
      });
      prevRevenue = null;
      prevProfit = null;
      continue;
    }

    const mismatch = mismatchByFilingId.get(acc.id);
    const applyAdjustment = mode === 'unitAdjusted' && mismatch !== undefined;

    const revenueInr = applyAdjustment ? mismatch.adjustedRevenueInr : acc.revenueInr;
    const profitInr = applyAdjustment ? mismatch.adjustedProfitInr : acc.profitInr;

    const revenueYoY = formatYoYDelta(revenueInr, prevRevenue, { isProfitMetric: false });
    const profitYoY = formatYoYDelta(profitInr, prevProfit, { isProfitMetric: true });

    const sourceIds = acc.revisionOf !== undefined ? [acc.id, acc.revisionOf] : [acc.id];
    const formulaNote = applyAdjustment
      ? `Adjusted scenario: ${acc.rawRevenue} ${acc.rawUnit} interpreted as crores (×100) based on neighbor scale.`
      : `Converted from ${acc.rawUnit} to canonical INR (filed on ${acc.filedIso}).`;

    rows.push({
      financialYear: span.financialYear,
      status: 'reported',
      filingId: acc.id,
      filedIso: acc.filedIso,
      rawUnit: acc.rawUnit,
      rawRevenue: acc.rawRevenue,
      rawProfit: acc.rawProfit,
      revenueInr,
      profitInr,
      netMarginPct: formatMargin(profitInr, revenueInr),
      revenueYoY,
      profitYoY,
      isRevised: acc.isRevised,
      supersededId: acc.revisionOf ?? null,
      isUnitAdjusted: applyAdjustment,
      unitMismatchWarning: mismatch !== undefined,
      daysAfterFyEnd: computeDaysAfterFyEnd(acc.financialYear, acc.filedIso),
      provenance: {
        sourceIds,
        isCalculated: acc.rawUnit !== 'rupees',
        isAdjusted: applyAdjustment,
        formulaNote,
      },
    });

    prevRevenue = revenueInr;
    prevProfit = profitInr;
  }

  return rows;
}

function buildCharges(
  normalized: NormalizedDataset,
  audit: AuditReport,
): readonly ChargeEntry[] {
  const warningSet = new Set(audit.chronologyWarningLoanIds);
  const loans = normalized.activeFilings.filter(
    (f): f is NormalizedLoanFiling => f.form === 'Loan registered' || f.form === 'Loan repaid',
  );

  const byKey = new Map<string, { reg?: NormalizedLoanFiling; rep?: NormalizedLoanFiling }>();
  for (const loan of loans) {
    const key = `${loan.lender.toLowerCase()}::${loan.amountInr}`;
    const entry = byKey.get(key) ?? {};
    if (loan.form === 'Loan registered') {
      entry.reg = loan;
    } else {
      entry.rep = loan;
    }
    byKey.set(key, entry);
  }

  const charges: ChargeEntry[] = [];
  for (const entry of byKey.values()) {
    const reg = entry.reg;
    const rep = entry.rep;
    const lender = reg?.lender ?? rep?.lender ?? 'Unknown lender';
    const amountInr = reg?.amountInr ?? rep?.amountInr ?? 0;
    const sourceIds = [reg?.id, rep?.id].filter((v): v is string => v !== undefined);

    const hasConflict =
      (reg !== undefined && warningSet.has(reg.id)) ||
      (rep !== undefined && warningSet.has(rep.id)) ||
      (reg !== undefined && rep !== undefined && rep.filedIso < reg.filedIso);

    let status: ChargeEntry['status'];
    let warningMessage: string | null = null;
    if (hasConflict) {
      status = 'chronology-conflict';
      warningMessage = `Repayment (${rep?.filedIso ?? 'unknown'}) is dated before registration (${reg?.filedIso ?? 'unknown'}).`;
    } else if (rep !== undefined) {
      status = 'repaid';
    } else {
      status = 'open';
    }

    charges.push({
      lender,
      amountInr,
      registeredId: reg?.id ?? null,
      registeredDate: reg?.filedIso ?? null,
      repaidId: rep?.id ?? null,
      repaidDate: rep?.filedIso ?? null,
      status,
      warningMessage,
      sourceIds,
    });
  }

  return charges;
}

function buildCapitalSummary(normalized: NormalizedDataset): CapitalSummary {
  const inc = normalized.activeFilings.find(
    (f): f is NormalizedIncorporationFiling => f.form === 'Incorporation',
  );
  const allotmentsRaw = normalized.activeFilings.filter(
    (f): f is NormalizedShareAllotmentFiling => f.form === 'Share allotment',
  );
  const returnsRaw = normalized.activeFilings.filter(
    (f): f is NormalizedAnnualReturnFiling => f.form === 'Annual return',
  );

  const allotments: ShareAllotmentEntry[] = allotmentsRaw.map((a) => ({
    id: a.id,
    filedIso: a.filedIso,
    financialYear: a.financialYear,
    derivedFy: a.derivedFy,
    shares: a.shares,
    raisedInr: a.raisedInr,
    impliedIssuePricePerShare: a.shares > 0 ? a.raisedInr / a.shares : null,
  }));

  const totalRaisedInr = allotments.reduce((sum, a) => sum + a.raisedInr, 0);
  const totalSharesAllotted = allotments.reduce((sum, a) => sum + a.shares, 0);

  const shareholderHistory: ShareholderPoint[] = returnsRaw
    .map((r) => ({
      id: r.id,
      financialYear: r.financialYear,
      filedIso: r.filedIso,
      shareholders: r.shareholders,
    }))
    .sort((a, b) => a.financialYear.localeCompare(b.financialYear));

  const sourceIds = [
    ...(inc !== undefined ? [inc.id] : []),
    ...allotments.map((a) => a.id),
    ...shareholderHistory.map((s) => s.id),
  ];

  return {
    incorporationCapitalInr: inc?.capitalInr ?? null,
    incorporationId: inc?.id ?? null,
    totalRaisedInr,
    totalSharesAllotted,
    allotments,
    shareholderHistory,
    provenance: {
      sourceIds,
      isCalculated: true,
      isAdjusted: false,
      formulaNote: 'Sum of Share allotment raised_inr plus Incorporation capital_inr reference.',
    },
  };
}

function buildDirectorsTimeline(normalized: NormalizedDataset): readonly DirectorRecord[] {
  const directorMap = new Map<string, DirectorRecord>();

  const inc = normalized.activeFilings.find(
    (f): f is NormalizedIncorporationFiling => f.form === 'Incorporation',
  );
  if (inc !== undefined) {
    for (const name of inc.directors) {
      directorMap.set(name, {
        name,
        joinedDate: inc.filedIso,
        joinedFilingId: inc.id,
        leftDate: null,
        leftFilingId: null,
        status: 'active',
      });
    }
  }

  const events = normalized.activeFilings
    .filter(
      (f): f is NormalizedDirectorEventFiling =>
        f.form === 'Director joined' || f.form === 'Director left',
    )
    .sort((a, b) => a.filedIso.localeCompare(b.filedIso));

  for (const ev of events) {
    const existing = directorMap.get(ev.name);
    if (ev.form === 'Director joined') {
      directorMap.set(ev.name, {
        name: ev.name,
        joinedDate: existing?.joinedDate ?? ev.filedIso,
        joinedFilingId: existing?.joinedFilingId ?? ev.id,
        leftDate: null,
        leftFilingId: null,
        status: 'active',
      });
    } else {
      directorMap.set(ev.name, {
        name: ev.name,
        joinedDate: existing?.joinedDate ?? null,
        joinedFilingId: existing?.joinedFilingId ?? null,
        leftDate: ev.filedIso,
        leftFilingId: ev.id,
        status: 'resigned',
      });
    }
  }

  return Array.from(directorMap.values());
}

function describeFiling(f: NormalizedFiling): string {
  switch (f.form) {
    case 'Incorporation': {
      const inc = f as NormalizedIncorporationFiling;
      return `Incorporated with capital ${formatInr(inc.capitalInr, 'lakhs')} and directors: ${inc.directors.join(', ')}.`;
    }
    case 'Accounts': {
      const acc = f as NormalizedAccountsFiling;
      const revTag = acc.isRevised ? ' (Revised)' : '';
      return `Accounts${revTag}: Revenue ${formatInr(acc.revenueInr, 'auto')}, Profit ${formatInr(acc.profitInr, 'auto')} (filed in ${acc.rawUnit}).`;
    }
    case 'Annual return': {
      const ar = f as NormalizedAnnualReturnFiling;
      return `Annual return filed reporting ${ar.shareholders} shareholders.`;
    }
    case 'Share allotment': {
      const sa = f as NormalizedShareAllotmentFiling;
      return `Allotted ${sa.shares.toLocaleString('en-IN')} shares raising ${formatInr(sa.raisedInr, 'lakhs')}.`;
    }
    case 'Loan registered': {
      const l = f as NormalizedLoanFiling;
      return `Loan registered with ${l.lender} for ${formatInr(l.amountInr, 'crores')}.`;
    }
    case 'Loan repaid': {
      const l = f as NormalizedLoanFiling;
      return `Loan repaid to ${l.lender} for ${formatInr(l.amountInr, 'crores')}.`;
    }
    case 'Director joined': {
      const d = f as NormalizedDirectorEventFiling;
      return `Director joined: ${d.name}.`;
    }
    case 'Director left': {
      const d = f as NormalizedDirectorEventFiling;
      return `Director resigned/left: ${d.name}.`;
    }
    default:
      return `Filed ${f.form}.`;
  }
}

function buildStoryChapters(
  normalized: NormalizedDataset,
  audit: AuditReport,
): readonly StoryChapter[] {
  const warningIds = new Set<string>([
    ...audit.chronologyWarningLoanIds,
    ...audit.suspectedUnitMismatches.map((m) => m.filingId),
  ]);

  return normalized.fySpan.map((span) => {
    const filingsInFy = normalized.activeFilings.filter(
      (f) => f.financialYear === span.financialYear,
    );

    if (span.status === 'missing' || filingsInFy.length === 0) {
      return {
        financialYear: span.financialYear,
        status: 'missing',
        headline: `FY ${span.financialYear}: Missing filings`,
        summary: 'No Accounts or Annual return records exist for this financial year. Values are not interpolated.',
        events: [],
        sourceIds: [],
      };
    }

    const accounts = filingsInFy.find(
      (f): f is NormalizedAccountsFiling => f.form === 'Accounts',
    );
    const headline =
      accounts !== undefined
        ? `FY ${span.financialYear}: ${formatInr(accounts.revenueInr, 'auto')} revenue, ${formatInr(accounts.profitInr, 'auto')} profit`
        : `FY ${span.financialYear}: ${filingsInFy.length} corporate event${filingsInFy.length === 1 ? '' : 's'}`;

    const summary = filingsInFy.map((f) => describeFiling(f)).join(' ');

    return {
      financialYear: span.financialYear,
      status: span.status,
      headline,
      summary,
      events: filingsInFy.map((f) => ({
        id: f.id,
        form: f.form,
        filedIso: f.filedIso,
        displayDate: formatDisplayDate(f.filedIso),
        description: describeFiling(f),
        derivedFy: f.derivedFy,
        hasWarning: warningIds.has(f.id),
      })),
      sourceIds: filingsInFy.map((f) => f.id),
    };
  });
}

/**
 * Primary entry point: transform a validated RawDataset into the complete
 * FileSure Company Story view model.
 */
export function buildCompanyStory(raw: RawDataset): CompanyStoryModel {
  const normalized = normalizeDataset(raw);
  const audit = auditDataset(normalized);

  const asFiled = buildFinancialRows(normalized, audit, 'asFiled');
  const unitAdjusted = buildFinancialRows(normalized, audit, 'unitAdjusted');
  const charges = buildCharges(normalized, audit);
  const capital = buildCapitalSummary(normalized);
  const directors = buildDirectorsTimeline(normalized);
  const storyChapters = buildStoryChapters(normalized, audit);

  const inc = normalized.activeFilings.find(
    (f): f is NormalizedIncorporationFiling => f.form === 'Incorporation',
  );
  const reportedRows = asFiled.filter((r) => r.status === 'reported');
  const latestReported = reportedRows[reportedRows.length - 1];

  const highCount = audit.countsBySeverity.high;
  const mediumCount = audit.countsBySeverity.medium;
  const healthStatus: ExecutiveSnapshot['healthStatus'] =
    highCount > 0
      ? 'attention-required'
      : mediumCount > 0
        ? 'review-recommended'
        : 'clean';

  const snapshotBase: ExecutiveSnapshot = {
    company: normalized.company,
    incorporatedDate: inc?.filedIso ?? null,
    latestFinancialYear: latestReported?.financialYear ?? null,
    latestRevenueInr: latestReported?.revenueInr ?? null,
    latestProfitInr: latestReported?.profitInr ?? null,
    latestMargin: latestReported?.netMarginPct ?? 'N/A',
    activeDirectorsCount: directors.filter((d) => d.status === 'active').length,
    missingYearsCount: normalized.missingYears.length,
    annualReturnCoverage: {
      filedYears: normalized.fySpan.filter((r) => r.hasAnnualReturn).length,
      totalYears: normalized.fySpan.length,
    },
    highSeverityIssuesCount: highCount,
    totalFilingsRaw: normalized.rawCount,
    totalFilingsActive: normalized.activeFilings.length,
    totalIssuesCount: audit.issues.length,
    healthStatus,
  };

  const snapshot: ExecutiveSnapshot =
    normalized.note !== undefined ? { ...snapshotBase, note: normalized.note } : snapshotBase;

  return {
    normalized,
    audit,
    snapshot,
    financials: {
      asFiled,
      unitAdjusted,
    },
    storyChapters,
    charges,
    capital,
    directors,
  };
}
