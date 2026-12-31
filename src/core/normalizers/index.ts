/**
 * Pure deterministic normalizers for:
 * - Date parsing (ISO YYYY-MM-DD and DD/MM/YYYY -> canonical ISO YYYY-MM-DD)
 * - Currency unit conversion (rupees / lakhs / crores -> canonical INR)
 * - Duplicate filing ID deduplication
 * - Revised accounts resolution (superseding earlier filings for the same FY)
 * - Indian Financial Year derivation (Apr 1 – Mar 31)
 * - Continuous FY span generation (preserving missing years explicitly as gaps)
 *
 * Pure TypeScript only — zero React or DOM imports.
 */

import {
  INR_PER_CRORE,
  INR_PER_LAKH,
  parseFilingDate,
  type DateFormatDetected,
} from '../format/index.ts';
import type {
  FilingUnit,
  RawAccountsFiling,
  RawAnnualReturnFiling,
  RawDataset,
  RawDirectorEventFiling,
  RawFiling,
  RawIncorporationFiling,
  RawLoanFiling,
  RawOtherFiling,
  RawShareAllotmentFiling,
} from '../schema/index.ts';

export interface NormalizedFilingBase {
  readonly id: string;
  readonly form: string;
  readonly filedRaw: string;
  readonly filedIso: string;
  readonly dateFormat: DateFormatDetected | 'invalid';
  readonly financialYear: string;
  readonly financialYearRaw: string | null;
  readonly derivedFy: boolean;
  readonly note?: string | undefined;
  readonly isActive: boolean;
  readonly supersededBy?: string | undefined;
  readonly revisionOf?: string | undefined;
}

export interface NormalizedIncorporationFiling extends NormalizedFilingBase {
  readonly form: 'Incorporation';
  readonly directors: readonly string[];
  readonly capitalInr: number;
}

export interface NormalizedAccountsFiling extends NormalizedFilingBase {
  readonly form: 'Accounts';
  readonly rawUnit: FilingUnit;
  readonly rawRevenue: number;
  readonly rawProfit: number;
  readonly revenueInr: number;
  readonly profitInr: number;
  readonly isRevised: boolean;
}

export interface NormalizedAnnualReturnFiling extends NormalizedFilingBase {
  readonly form: 'Annual return';
  readonly shareholders: number;
}

export interface NormalizedShareAllotmentFiling extends NormalizedFilingBase {
  readonly form: 'Share allotment';
  readonly shares: number;
  readonly raisedInr: number;
}

export interface NormalizedLoanFiling extends NormalizedFilingBase {
  readonly form: 'Loan registered' | 'Loan repaid';
  readonly lender: string;
  readonly amountInr: number;
}

export interface NormalizedDirectorEventFiling extends NormalizedFilingBase {
  readonly form: 'Director joined' | 'Director left';
  readonly name: string;
}

export interface NormalizedOtherFiling extends NormalizedFilingBase {
  readonly form: string;
  readonly extra: Readonly<Record<string, unknown>>;
}

export type NormalizedFiling =
  | NormalizedIncorporationFiling
  | NormalizedAccountsFiling
  | NormalizedAnnualReturnFiling
  | NormalizedShareAllotmentFiling
  | NormalizedLoanFiling
  | NormalizedDirectorEventFiling
  | NormalizedOtherFiling;

export interface DuplicateGroup {
  readonly id: string;
  readonly keptFiledIso: string;
  readonly keptFiledRaw: string;
  readonly droppedEntries: readonly {
    readonly filedRaw: string;
    readonly filedIso: string;
    readonly dateFormat: DateFormatDetected | 'invalid';
    readonly identicalPayload: boolean;
  }[];
}

export interface RevisionRecord {
  readonly financialYear: string;
  readonly originalId: string;
  readonly originalFiledIso: string;
  readonly originalRevenueInr: number;
  readonly originalProfitInr: number;
  readonly revisedId: string;
  readonly revisedFiledIso: string;
  readonly revisedRevenueInr: number;
  readonly revisedProfitInr: number;
  readonly revenueDeltaInr: number;
  readonly profitDeltaInr: number;
}

export interface FinancialYearSpanEntry {
  readonly financialYear: string;
  readonly startYear: number;
  readonly status: 'complete' | 'accounts-only' | 'events-only' | 'missing';
  readonly hasAccounts: boolean;
  readonly hasAnnualReturn: boolean;
  readonly filingIds: readonly string[];
}

export interface InvalidDateRecord {
  readonly id: string;
  readonly form: string;
  readonly filedRaw: string;
  readonly reason: string;
}

export interface NormalizedDataset {
  readonly company: string;
  readonly note?: string | undefined;
  readonly rawCount: number;
  readonly filings: readonly NormalizedFiling[];
  readonly activeFilings: readonly NormalizedFiling[];
  readonly duplicates: readonly DuplicateGroup[];
  readonly revisions: readonly RevisionRecord[];
  readonly fySpan: readonly FinancialYearSpanEntry[];
  readonly missingYears: readonly string[];
  readonly invalidDates: readonly InvalidDateRecord[];
  readonly derivedFyIds: readonly string[];
}

/**
 * Convert a monetary amount from its declared filing unit into canonical INR.
 */
export function convertToInr(value: number, unit: FilingUnit): number {
  switch (unit) {
    case 'rupees':
      return Math.round(value);
    case 'lakhs':
      return Math.round(value * INR_PER_LAKH);
    case 'crores':
      return Math.round(value * INR_PER_CRORE);
  }
}

/**
 * Derive Indian Financial Year (Apr 1 – Mar 31) from an ISO YYYY-MM-DD date.
 * - Apr–Dec 2019 -> "2019-20"
 * - Jan–Mar 2020 -> "2019-20"
 */
export function deriveIndianFinancialYear(isoDate: string): string | null {
  const parsed = parseFilingDate(isoDate);
  if (!parsed.ok) {
    return null;
  }
  const startYear = parsed.month >= 4 ? parsed.year : parsed.year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

const FY_RE = /^(\d{4})-(\d{2})$/;

export function parseFinancialYearStart(fy: string): number | null {
  const match = FY_RE.exec(fy.trim());
  if (match === null) {
    return null;
  }
  return Number(match[1]);
}

export function formatFinancialYearFromStart(startYear: number): string {
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

function normalizeSingleRaw(
  raw: RawFiling,
  invalidDates: InvalidDateRecord[],
): NormalizedFiling {
  const parsedDate = parseFilingDate(raw.filed);
  const filedIso = parsedDate.ok ? parsedDate.iso : raw.filed;
  const dateFormat: DateFormatDetected | 'invalid' = parsedDate.ok
    ? parsedDate.sourceFormat
    : 'invalid';

  if (!parsedDate.ok) {
    invalidDates.push({
      id: raw.id,
      form: raw.form,
      filedRaw: raw.filed,
      reason: parsedDate.reason,
    });
  }

  let financialYear = raw.financial_year ?? '';
  let derivedFy = false;

  if (raw.financial_year === null || raw.financial_year.trim().length === 0) {
    const derived = parsedDate.ok ? deriveIndianFinancialYear(parsedDate.iso) : null;
    financialYear = derived ?? 'Unknown';
    derivedFy = derived !== null;
  }

  const base: NormalizedFilingBase =
    raw.note !== undefined
      ? {
          id: raw.id,
          form: raw.form,
          filedRaw: raw.filed,
          filedIso,
          dateFormat,
          financialYear,
          financialYearRaw: raw.financial_year,
          derivedFy,
          note: raw.note,
          isActive: true,
        }
      : {
          id: raw.id,
          form: raw.form,
          filedRaw: raw.filed,
          filedIso,
          dateFormat,
          financialYear,
          financialYearRaw: raw.financial_year,
          derivedFy,
          isActive: true,
        };

  switch (raw.form) {
    case 'Incorporation': {
      const f = raw as RawIncorporationFiling;
      return {
        ...base,
        form: 'Incorporation',
        directors: [...f.directors],
        capitalInr: f.capital_inr,
      };
    }
    case 'Accounts': {
      const f = raw as RawAccountsFiling;
      const isRevised = (f.note ?? '').toLowerCase().includes('revised');
      return {
        ...base,
        form: 'Accounts',
        rawUnit: f.unit,
        rawRevenue: f.revenue,
        rawProfit: f.profit,
        revenueInr: convertToInr(f.revenue, f.unit),
        profitInr: convertToInr(f.profit, f.unit),
        isRevised,
      };
    }
    case 'Annual return': {
      const f = raw as RawAnnualReturnFiling;
      return {
        ...base,
        form: 'Annual return',
        shareholders: f.shareholders,
      };
    }
    case 'Share allotment': {
      const f = raw as RawShareAllotmentFiling;
      return {
        ...base,
        form: 'Share allotment',
        shares: f.shares,
        raisedInr: f.raised_inr,
      };
    }
    case 'Loan registered':
    case 'Loan repaid': {
      const f = raw as RawLoanFiling;
      return {
        ...base,
        form: f.form,
        lender: f.lender,
        amountInr: f.amount_inr,
      };
    }
    case 'Director joined':
    case 'Director left': {
      const f = raw as RawDirectorEventFiling;
      return {
        ...base,
        form: f.form,
        name: f.name,
      };
    }
    default: {
      const f = raw as RawOtherFiling;
      return {
        ...base,
        extra: { ...f.extra },
      };
    }
  }
}

function payloadSignature(filing: NormalizedFiling): string {
  const {
    filedRaw: _filedRaw,
    dateFormat: _dateFormat,
    ...rest
  } = filing;
  return JSON.stringify(rest);
}

/**
 * Full deterministic normalization pipeline.
 * Does not mutate input objects.
 */
export function normalizeDataset(dataset: RawDataset): NormalizedDataset {
  const invalidDates: InvalidDateRecord[] = [];
  const normalizedAll = dataset.filings.map((raw) => normalizeSingleRaw(raw, invalidDates));

  // 1. Deduplicate by filing ID (prefer ISO-formatted entry if present)
  const groupedById = new Map<string, NormalizedFiling[]>();
  for (const item of normalizedAll) {
    const bucket = groupedById.get(item.id);
    if (bucket !== undefined) {
      bucket.push(item);
    } else {
      groupedById.set(item.id, [item]);
    }
  }

  const deduped: NormalizedFiling[] = [];
  const duplicates: DuplicateGroup[] = [];

  for (const [id, group] of groupedById.entries()) {
    if (group.length === 1) {
      const only = group[0];
      if (only !== undefined) {
        deduped.push(only);
      }
      continue;
    }

    // Prefer ISO source format as canonical kept entry
    const preferredIdx = group.findIndex((g) => g.dateFormat === 'ISO');
    const keepIndex = preferredIdx >= 0 ? preferredIdx : 0;
    const kept = group[keepIndex]!;
    const keptSig = payloadSignature(kept);

    const droppedEntries = group
      .filter((_, idx) => idx !== keepIndex)
      .map((entry) => ({
        filedRaw: entry.filedRaw,
        filedIso: entry.filedIso,
        dateFormat: entry.dateFormat,
        identicalPayload: payloadSignature(entry) === keptSig,
      }));

    duplicates.push({
      id,
      keptFiledIso: kept.filedIso,
      keptFiledRaw: kept.filedRaw,
      droppedEntries,
    });
    deduped.push(kept);
  }

  // 2. Resolve revised Accounts filings for the same FY
  const accountsByFy = new Map<string, NormalizedAccountsFiling[]>();
  for (const item of deduped) {
    if (item.form === 'Accounts' && 'rawUnit' in item) {
      const fy = item.financialYear;
      const list = accountsByFy.get(fy);
      if (list !== undefined) {
        list.push(item);
      } else {
        accountsByFy.set(fy, [item]);
      }
    }
  }

  const supersededMap = new Map<string, string>();
  const revisionOfMap = new Map<string, string>();
  const revisions: RevisionRecord[] = [];

  for (const [fy, accounts] of accountsByFy.entries()) {
    if (accounts.length < 2) {
      continue;
    }
    // Sort chronologically by ISO date, then by isRevised flag, then by id
    const sorted = [...accounts].sort((a, b) => {
      if (a.filedIso !== b.filedIso) {
        return a.filedIso.localeCompare(b.filedIso);
      }
      if (a.isRevised !== b.isRevised) {
        return a.isRevised ? 1 : -1;
      }
      return a.id.localeCompare(b.id);
    });

    const latest = sorted[sorted.length - 1]!;
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const older = sorted[i]!;
      supersededMap.set(older.id, latest.id);
      if (i === sorted.length - 2) {
        revisionOfMap.set(latest.id, older.id);
      }
      revisions.push({
        financialYear: fy,
        originalId: older.id,
        originalFiledIso: older.filedIso,
        originalRevenueInr: older.revenueInr,
        originalProfitInr: older.profitInr,
        revisedId: latest.id,
        revisedFiledIso: latest.filedIso,
        revisedRevenueInr: latest.revenueInr,
        revisedProfitInr: latest.profitInr,
        revenueDeltaInr: latest.revenueInr - older.revenueInr,
        profitDeltaInr: latest.profitInr - older.profitInr,
      });
    }
  }

  const finalizedFilings: NormalizedFiling[] = deduped
    .map((item) => {
      const supersededBy = supersededMap.get(item.id);
      const revisionOf = revisionOfMap.get(item.id);
      if (supersededBy !== undefined) {
        return { ...item, isActive: false, supersededBy };
      }
      if (revisionOf !== undefined) {
        return { ...item, isActive: true, revisionOf };
      }
      return item;
    })
    .sort((a, b) => {
      if (a.filedIso !== b.filedIso) {
        return a.filedIso.localeCompare(b.filedIso);
      }
      return a.id.localeCompare(b.id);
    });

  const activeFilings = finalizedFilings.filter((f) => f.isActive);

  // 3. Build continuous Indian FY span (min FY -> max FY) preserving gaps
  const fyStarts: number[] = [];
  for (const item of activeFilings) {
    const start = parseFinancialYearStart(item.financialYear);
    if (start !== null) {
      fyStarts.push(start);
    }
  }

  const fySpan: FinancialYearSpanEntry[] = [];
  const missingYears: string[] = [];

  if (fyStarts.length > 0) {
    const minStart = Math.min(...fyStarts);
    const maxStart = Math.max(...fyStarts);

    for (let start = minStart; start <= maxStart; start += 1) {
      const fy = formatFinancialYearFromStart(start);
      const filingsInFy = activeFilings.filter((f) => f.financialYear === fy);
      const hasAccounts = filingsInFy.some((f) => f.form === 'Accounts');
      const hasAnnualReturn = filingsInFy.some((f) => f.form === 'Annual return');

      let status: FinancialYearSpanEntry['status'];
      if (hasAccounts && hasAnnualReturn) {
        status = 'complete';
      } else if (hasAccounts) {
        status = 'accounts-only';
      } else if (filingsInFy.length > 0) {
        status = 'events-only';
      } else {
        status = 'missing';
      }

      if (!hasAccounts && !hasAnnualReturn && filingsInFy.length === 0) {
        missingYears.push(fy);
      } else if (!hasAccounts && !hasAnnualReturn) {
        // Only non-annual events (e.g., director/loan) in this FY — still missing annual filings
        missingYears.push(fy);
      }

      fySpan.push({
        financialYear: fy,
        startYear: start,
        status,
        hasAccounts,
        hasAnnualReturn,
        filingIds: filingsInFy.map((f) => f.id),
      });
    }
  }

  const derivedFyIds = activeFilings.filter((f) => f.derivedFy).map((f) => f.id);

  const result: NormalizedDataset =
    dataset.note !== undefined
      ? {
          company: dataset.company,
          note: dataset.note,
          rawCount: dataset.filings.length,
          filings: finalizedFilings,
          activeFilings,
          duplicates,
          revisions,
          fySpan,
          missingYears,
          invalidDates,
          derivedFyIds,
        }
      : {
          company: dataset.company,
          rawCount: dataset.filings.length,
          filings: finalizedFilings,
          activeFilings,
          duplicates,
          revisions,
          fySpan,
          missingYears,
          invalidDates,
          derivedFyIds,
        };

  return result;
}
