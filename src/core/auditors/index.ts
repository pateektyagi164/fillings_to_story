/**
 * Generic anomaly detectors emitting typed DataIssue items.
 * Zero hardcoded company names or filing IDs — every rule runs on any valid JSON.
 * Pure TypeScript only — zero React or DOM imports.
 */

import { formatInr, formatInrDelta, INR_PER_CRORE, parseFilingDate } from '../format/index.ts';
import {
  parseFinancialYearStart,
  type NormalizedAccountsFiling,
  type NormalizedAnnualReturnFiling,
  type NormalizedDataset,
  type NormalizedDirectorEventFiling,
  type NormalizedLoanFiling,
  type NormalizedOtherFiling,
  type NormalizedShareAllotmentFiling,
} from '../normalizers/index.ts';

export type IssueSeverity = 'high' | 'medium' | 'low' | 'info';

export type IssueCategory =
  | 'unit-mismatch'
  | 'mixed-units'
  | 'chronology'
  | 'sequence-inversion'
  | 'duplicate'
  | 'revision'
  | 'missing-year'
  | 'filing-timing'
  | 'sparse-returns'
  | 'director-turnover'
  | 'capital-ambiguity'
  | 'shareholder-jump'
  | 'date-format'
  | 'unexpected-schema'
  | 'financial-outlier'
  | 'derived-fy';

export interface DataIssue {
  readonly id: string;
  readonly severity: IssueSeverity;
  readonly category: IssueCategory;
  readonly affectedIds: readonly string[];
  readonly rawDisplay: string;
  readonly resolvedDisplay: string;
  readonly ruleApplied: string;
  readonly whyItMatters: string;
}

export interface SuspectedUnitMismatch {
  readonly filingId: string;
  readonly financialYear: string;
  readonly rawUnit: string;
  readonly suggestedUnit: 'crores';
  readonly factor: 100;
  readonly asFiledRevenueInr: number;
  readonly asFiledProfitInr: number;
  readonly adjustedRevenueInr: number;
  readonly adjustedProfitInr: number;
  readonly reason: string;
}

export interface SequenceInversion {
  readonly earlierId: string;
  readonly earlierDate: string;
  readonly earlierForm: string;
  readonly laterId: string;
  readonly laterDate: string;
  readonly laterForm: string;
}

export interface AuditReport {
  readonly issues: readonly DataIssue[];
  readonly suspectedUnitMismatches: readonly SuspectedUnitMismatch[];
  readonly chronologyWarningLoanIds: readonly string[];
  readonly sequenceInversions: readonly SequenceInversion[];
  readonly countsBySeverity: Readonly<Record<IssueSeverity, number>>;
}

function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    const a = sorted[mid - 1] ?? 0;
    const b = sorted[mid] ?? 0;
    return (a + b) / 2;
  }
  return sorted[mid] ?? 0;
}

function isAccounts(f: NormalizedDataset['activeFilings'][number]): f is NormalizedAccountsFiling {
  return f.form === 'Accounts' && 'rawUnit' in f;
}

function isLoan(f: NormalizedDataset['activeFilings'][number]): f is NormalizedLoanFiling {
  return (f.form === 'Loan registered' || f.form === 'Loan repaid') && 'lender' in f;
}

function isAnnualReturn(
  f: NormalizedDataset['activeFilings'][number],
): f is NormalizedAnnualReturnFiling {
  return f.form === 'Annual return' && 'shareholders' in f;
}

function isDirectorEvent(
  f: NormalizedDataset['activeFilings'][number],
): f is NormalizedDirectorEventFiling {
  return (f.form === 'Director joined' || f.form === 'Director left') && 'name' in f;
}

function isShareAllotment(
  f: NormalizedDataset['activeFilings'][number],
): f is NormalizedShareAllotmentFiling {
  return f.form === 'Share allotment' && 'shares' in f;
}

function isOtherFiling(f: NormalizedDataset['activeFilings'][number]): f is NormalizedOtherFiling {
  return 'extra' in f;
}

function extractNumericId(id: string): { readonly prefix: string; readonly num: number } | null {
  const match = /^([A-Za-z_-]*)(\d+)$/.exec(id.trim());
  if (match === null) {
    return null;
  }
  return { prefix: match[1] ?? '', num: Number(match[2]) };
}

function daysBetweenIso(startIso: string, endIso: string): number | null {
  const s = parseFilingDate(startIso);
  const e = parseFilingDate(endIso);
  if (!s.ok || !e.ok) {
    return null;
  }
  const sMs = Date.UTC(s.year, s.month - 1, s.day);
  const eMs = Date.UTC(e.year, e.month - 1, e.day);
  return Math.round((eMs - sMs) / 86_400_000);
}

/**
 * Audit a normalized dataset for data quality issues, structural anomalies,
 * and analytical observations. Fully generic across any uploaded JSON.
 */
export function auditDataset(normalized: NormalizedDataset): AuditReport {
  const issues: DataIssue[] = [];
  const suspectedUnitMismatches: SuspectedUnitMismatch[] = [];
  const chronologyWarningLoanIds: string[] = [];
  const sequenceInversions: SequenceInversion[] = [];

  const activeAccounts = normalized.activeFilings
    .filter(isAccounts)
    .sort((a, b) => a.financialYear.localeCompare(b.financialYear));

  // 1. Mixed monetary units across Accounts filings
  const unitsSeen = new Set(activeAccounts.map((a) => a.rawUnit));
  if (unitsSeen.size > 1) {
    const unitBreakdown = Array.from(unitsSeen).join(', ');
    issues.push({
      id: 'ISSUE-MIXED-UNITS',
      severity: 'medium',
      category: 'mixed-units',
      affectedIds: activeAccounts.map((a) => a.id),
      rawDisplay: `Units mixed across Accounts: ${unitBreakdown}`,
      resolvedDisplay:
        'Normalized internally to canonical INR (1 L = ₹1,00,000; 1 Cr = ₹1,00,00,000)',
      ruleApplied:
        'Unit-aware canonical INR conversion while preserving raw unit, revenue, and profit for provenance.',
      whyItMatters:
        'Comparing raw numbers across rupees, lakhs, and crores without normalization causes 100x–1,00,000x chart and YoY distortion.',
    });
  }

  // 2. Suspected 100x unit mismatch (e.g., crores mislabeled as lakhs)
  for (let i = 0; i < activeAccounts.length; i += 1) {
    const curr = activeAccounts[i]!;
    if (curr.rawUnit !== 'lakhs' || curr.revenueInr <= 0) {
      continue;
    }
    const prev = i > 0 ? activeAccounts[i - 1] : undefined;
    const next = i < activeAccounts.length - 1 ? activeAccounts[i + 1] : undefined;
    const neighbors = [prev?.revenueInr, next?.revenueInr].filter(
      (v): v is number => typeof v === 'number' && v > 0,
    );

    if (neighbors.length === 0) {
      continue;
    }

    const neighborBaseline = median(neighbors);
    const asFiledRatio = neighborBaseline / curr.revenueInr;
    const adjustedRevenueInr = Math.round(curr.rawRevenue * INR_PER_CRORE);
    const adjustedProfitInr = Math.round(curr.rawProfit * INR_PER_CRORE);
    const adjustedRatio =
      neighborBaseline > adjustedRevenueInr
        ? neighborBaseline / adjustedRevenueInr
        : adjustedRevenueInr / neighborBaseline;

    if (asFiledRatio >= 20 && asFiledRatio <= 200 && adjustedRatio <= 3) {
      const marginPct = ((curr.rawProfit / curr.rawRevenue) * 100).toFixed(2);
      const reason =
        `FY ${curr.financialYear} (${curr.id}) was filed as "${curr.rawUnit}" (${curr.rawRevenue} revenue, ${curr.rawProfit} profit; margin ${marginPct}%). ` +
        `Adjacent years are ~${formatInr(neighborBaseline, 'crores')}. Treating it as crores (100x) produces ${formatInr(adjustedRevenueInr, 'crores')}, aligning with trajectory and margin.`;

      suspectedUnitMismatches.push({
        filingId: curr.id,
        financialYear: curr.financialYear,
        rawUnit: curr.rawUnit,
        suggestedUnit: 'crores',
        factor: 100,
        asFiledRevenueInr: curr.revenueInr,
        asFiledProfitInr: curr.profitInr,
        adjustedRevenueInr,
        adjustedProfitInr,
        reason,
      });

      issues.push({
        id: `ISSUE-UNIT-MISMATCH-${curr.id}`,
        severity: 'high',
        category: 'unit-mismatch',
        affectedIds: [curr.id],
        rawDisplay: `${curr.rawRevenue} ${curr.rawUnit} rev / ${curr.rawProfit} ${curr.rawUnit} profit (${formatInr(curr.revenueInr, 'lakhs')})`,
        resolvedDisplay: `As filed kept (${formatInr(curr.revenueInr, 'lakhs')}); Adjusted scenario: ${formatInr(adjustedRevenueInr, 'crores')} rev / ${formatInr(adjustedProfitInr, 'crores')} profit`,
        ruleApplied:
          'Never overwrite reported figures silently. Expose both "As filed" and "If unit corrected (100x)" modes.',
        whyItMatters:
          'A mislabeled unit creates a false 98%+ revenue crash followed by a fake 12,000%+ rebound, misleading credit and valuation reviews.',
      });
    }
  }

  // 3. Impossible loan chronology (repayment dated before registration)
  const loans = normalized.activeFilings.filter(isLoan);
  const registrations = loans.filter((l) => l.form === 'Loan registered');
  const repayments = loans.filter((l) => l.form === 'Loan repaid');

  for (const repaid of repayments) {
    const match = registrations.find(
      (reg) =>
        reg.lender.toLowerCase() === repaid.lender.toLowerCase() &&
        reg.amountInr === repaid.amountInr,
    );
    if (match !== undefined && repaid.filedIso < match.filedIso) {
      chronologyWarningLoanIds.push(match.id, repaid.id);
      issues.push({
        id: `ISSUE-CHRONOLOGY-${match.id}-${repaid.id}`,
        severity: 'high',
        category: 'chronology',
        affectedIds: [match.id, repaid.id],
        rawDisplay: `${repaid.id} repaid ${repaid.filedIso} before ${match.id} registered ${match.filedIso} (${repaid.lender}, ${formatInr(repaid.amountInr, 'exact')})`,
        resolvedDisplay: 'Preserved original filing dates; flagged with chronology warning badge',
        ruleApplied: 'Flag contradiction without fabricating or swapping filing dates.',
        whyItMatters:
          'A loan cannot be repaid before it is registered. Legal and audit teams must verify the charge satisfaction certificate before relying on debt status.',
      });
    }
  }

  // 4. ID vs. filing-date sequence inversions (generic across same-prefix numeric IDs)
  const withNumericIds = normalized.activeFilings
    .map((f) => ({ filing: f, parsedId: extractNumericId(f.id) }))
    .filter(
      (
        entry,
      ): entry is {
        readonly filing: NormalizedDataset['activeFilings'][number];
        readonly parsedId: { readonly prefix: string; readonly num: number };
      } => entry.parsedId !== null && parseFilingDate(entry.filing.filedIso).ok,
    );

  const invertedByLaterId = new Map<string, SequenceInversion[]>();
  for (let i = 0; i < withNumericIds.length; i += 1) {
    for (let j = 0; j < withNumericIds.length; j += 1) {
      if (i === j) continue;
      const a = withNumericIds[i]!;
      const b = withNumericIds[j]!;
      if (a.parsedId.prefix !== b.parsedId.prefix) continue;
      if (a.parsedId.num < b.parsedId.num && a.filing.filedIso > b.filing.filedIso) {
        const inv: SequenceInversion = {
          earlierId: a.filing.id,
          earlierDate: a.filing.filedIso,
          earlierForm: a.filing.form,
          laterId: b.filing.id,
          laterDate: b.filing.filedIso,
          laterForm: b.filing.form,
        };
        sequenceInversions.push(inv);
        const list = invertedByLaterId.get(b.filing.id);
        if (list !== undefined) {
          list.push(inv);
        } else {
          invertedByLaterId.set(b.filing.id, [inv]);
        }
      }
    }
  }

  if (sequenceInversions.length > 0 && invertedByLaterId.size <= 10) {
    for (const [laterId, list] of invertedByLaterId.entries()) {
      const sample = list[0]!;
      const earlierList = list.map((x) => `${x.earlierId} (${x.earlierDate})`).slice(0, 4);
      const moreCount = list.length > 4 ? ` +${list.length - 4} more` : '';
      issues.push({
        id: `ISSUE-SEQUENCE-${laterId}`,
        severity: 'low',
        category: 'sequence-inversion',
        affectedIds: Array.from(new Set([laterId, ...list.map((x) => x.earlierId)])),
        rawDisplay: `${laterId} (${sample.laterForm}, ${sample.laterDate}) predates ${list.length} lower-ID filing${list.length === 1 ? '' : 's'}: ${earlierList.join(', ')}${moreCount}`,
        resolvedDisplay: 'Displayed chronologically by normalized ISO date; filing ID order retained as provenance',
        ruleApplied: 'Compare same-prefix numeric ID order against normalized ISO filed dates.',
        whyItMatters:
          'Out-of-order filing IDs can point to backdated entries, delayed batch numbering, or typos in the filed date.',
      });
    }
  } else if (sequenceInversions.length > 0) {
    issues.push({
      id: 'ISSUE-SEQUENCE-SUMMARY',
      severity: 'low',
      category: 'sequence-inversion',
      affectedIds: Array.from(invertedByLaterId.keys()).slice(0, 12),
      rawDisplay: `${sequenceInversions.length} ID-vs-date sequence inversions across ${invertedByLaterId.size} filings`,
      resolvedDisplay: 'All events sorted chronologically by ISO filed date',
      ruleApplied: 'Summarized batch sequence inversions to keep the audit ledger readable.',
      whyItMatters:
        'Non-monotonic IDs relative to filing dates may indicate batch imports or backdated events.',
    });
  }

  // 5. Duplicate filing IDs & mixed date formats
  for (const dup of normalized.duplicates) {
    const rawDates = [dup.keptFiledRaw, ...dup.droppedEntries.map((d) => d.filedRaw)].join(' vs. ');
    issues.push({
      id: `ISSUE-DUPLICATE-${dup.id}`,
      severity: 'medium',
      category: 'duplicate',
      affectedIds: [dup.id],
      rawDisplay: `ID ${dup.id} appeared ${dup.droppedEntries.length + 1} times (dates: ${rawDates})`,
      resolvedDisplay: `Deduplicated to 1 active filing dated ${dup.keptFiledIso}`,
      ruleApplied:
        'Normalize YYYY-MM-DD and DD/MM/YYYY to ISO, collapse identical duplicates, and log dropped rows.',
      whyItMatters:
        'Counting a duplicate filing twice inflates filing counts and can corrupt totals or timeline narratives.',
    });
  }

  // 6. Revised accounts superseding earlier filings
  for (const rev of normalized.revisions) {
    issues.push({
      id: `ISSUE-REVISION-${rev.originalId}-${rev.revisedId}`,
      severity: 'medium',
      category: 'revision',
      affectedIds: [rev.originalId, rev.revisedId],
      rawDisplay: `${rev.originalId} (${rev.originalFiledIso}): ${formatInr(rev.originalRevenueInr, 'lakhs')} rev / ${formatInr(rev.originalProfitInr, 'lakhs')} profit`,
      resolvedDisplay:
        `${rev.revisedId} active (${rev.revisedFiledIso}): ${formatInr(rev.revisedRevenueInr, 'lakhs')} rev (${formatInrDelta(rev.revenueDeltaInr, 'lakhs')}) / ` +
        `${formatInr(rev.revisedProfitInr, 'lakhs')} profit (${formatInrDelta(rev.profitDeltaInr, 'lakhs')})`,
      ruleApplied: `Activate latest revised filing (${rev.revisedId}); retain ${rev.originalId} with supersededBy link.`,
      whyItMatters:
        'Showing superseded accounts misstates the company’s final audited position for that financial year.',
    });
  }

  // 7. Missing financial years (e.g., 2020-21)
  for (const fy of normalized.missingYears) {
    issues.push({
      id: `ISSUE-MISSING-FY-${fy}`,
      severity: 'medium',
      category: 'missing-year',
      affectedIds: [],
      rawDisplay: `No Accounts or Annual return filed for FY ${fy}`,
      resolvedDisplay: `Explicit status: "missing" gap row in FY ${fy} (not interpolated as zero)`,
      ruleApplied: 'Never interpolate or fill missing annual accounts with 0; surface an explicit gap.',
      whyItMatters:
        'A missing year could indicate non-compliance, late filing, or an incomplete data export — treating it as zero distorts trends.',
    });
  }

  // 8. Late / extended Accounts filing timing (generic relative to company's own median)
  const allAccountsNonRevised = normalized.filings
    .filter(isAccounts)
    .filter((f) => !f.isRevised)
    .map((acc) => {
      const start = parseFinancialYearStart(acc.financialYear);
      if (start === null) return null;
      const fyEndIso = `${start + 1}-03-31`;
      const daysAfter = daysBetweenIso(fyEndIso, acc.filedIso);
      if (daysAfter === null) return null;
      return { acc, daysAfter, fyEndIso };
    })
    .filter(
      (
        x,
      ): x is {
        readonly acc: NormalizedAccountsFiling;
        readonly daysAfter: number;
        readonly fyEndIso: string;
      } => x !== null,
    );

  if (allAccountsNonRevised.length >= 3) {
    const medianDays = median(allAccountsNonRevised.map((x) => x.daysAfter));
    for (const item of allAccountsNonRevised) {
      const deltaDays = Math.round(item.daysAfter - medianDays);
      if (deltaDays > 30) {
        issues.push({
          id: `ISSUE-TIMING-${item.acc.id}`,
          severity: 'low',
          category: 'filing-timing',
          affectedIds: [item.acc.id],
          rawDisplay: `FY ${item.acc.financialYear} Accounts (${item.acc.id}) filed ${item.acc.filedIso} (${item.daysAfter} days after FY end; +${deltaDays} days vs company median of ${Math.round(medianDays)} days)`,
          resolvedDisplay: 'Timing noted neutrally without asserting a statutory penalty',
          ruleApplied:
            'Flag non-revised Accounts filed >30 days after the company’s median post-FY-end cadence.',
          whyItMatters:
            'Statutory AOC-4 due dates depend on the AGM date (not present in this dataset). A late date may reflect an approved extension (such as FY 2019-20 COVID-19 relief) or a delayed AGM.',
        });
      }
    }
  }

  // 9. Sparse Annual return coverage
  const totalYears = normalized.fySpan.length;
  const filedReturnYears = normalized.fySpan.filter((r) => r.hasAnnualReturn).length;
  const missingAnnualReturnYears = normalized.fySpan
    .filter((row) => !row.hasAnnualReturn)
    .map((row) => row.financialYear);

  if (missingAnnualReturnYears.length > 0 && totalYears > 0) {
    issues.push({
      id: 'ISSUE-SPARSE-RETURNS',
      severity: 'low',
      category: 'sparse-returns',
      affectedIds: normalized.activeFilings.filter(isAnnualReturn).map((f) => f.id),
      rawDisplay: `Annual return filed for ${filedReturnYears} of ${totalYears} FYs (absent: ${missingAnnualReturnYears.join(', ')})`,
      resolvedDisplay: 'Shareholder count shown only for years with filed Annual returns',
      ruleApplied: 'Do not carry forward shareholder counts silently across years without an Annual return.',
      whyItMatters:
        'Sparse return coverage limits visibility into ownership changes between filed years.',
    });
  }

  // 10. Same-day director turnover
  const directorEvents = normalized.activeFilings.filter(isDirectorEvent);
  const eventsByDate = new Map<string, NormalizedDirectorEventFiling[]>();
  for (const ev of directorEvents) {
    const list = eventsByDate.get(ev.filedIso);
    if (list !== undefined) {
      list.push(ev);
    } else {
      eventsByDate.set(ev.filedIso, [ev]);
    }
  }
  for (const [dateIso, list] of eventsByDate.entries()) {
    const left = list.filter((e) => e.form === 'Director left');
    const joined = list.filter((e) => e.form === 'Director joined');
    if (left.length > 0 && joined.length > 0) {
      issues.push({
        id: `ISSUE-DIR-TURNOVER-${dateIso}`,
        severity: 'info',
        category: 'director-turnover',
        affectedIds: list.map((e) => e.id),
        rawDisplay: `Same-day board change on ${dateIso}: ${left.map((e) => e.name).join(', ')} left; ${joined.map((e) => e.name).join(', ')} joined`,
        resolvedDisplay: `Net board headcount change: ${joined.length - left.length > 0 ? '+' : ''}${joined.length - left.length}`,
        ruleApplied: 'Detect co-dated director exit and appointment events on the same ISO filing date.',
        whyItMatters:
          'Simultaneous exit/appointment maintains continuity of statutory minimum directors (2 for a Private Limited company), avoiding board vacancy risk.',
      });
    }
  }

  // 11. Share allotment implied issue price ambiguity (face value vs. premium unspecified)
  const allotments = normalized.activeFilings.filter(isShareAllotment);
  for (const allot of allotments) {
    if (allot.shares > 0 && allot.raisedInr > 0) {
      const pricePerShare = allot.raisedInr / allot.shares;
      issues.push({
        id: `ISSUE-CAPITAL-AMBIGUITY-${allot.id}`,
        severity: 'info',
        category: 'capital-ambiguity',
        affectedIds: [allot.id],
        rawDisplay: `${allot.id} (${allot.filedIso}): ${allot.shares.toLocaleString('en-IN')} shares for ${formatInr(allot.raisedInr, 'lakhs')}`,
        resolvedDisplay: `Implied issue price: ₹${pricePerShare.toLocaleString('en-IN', { maximumFractionDigits: 2 })}/share (face value vs. securities premium unspecified)`,
        ruleApplied:
          'Divide raised_inr by shares and keep allotment proceeds separate from incorporation paid-up capital.',
        whyItMatters:
          'Without knowing face value (e.g., ₹10) vs. securities premium (e.g., ₹290), adding raised proceeds directly to paid-up share capital would overstate nominal equity capital.',
      });
    }
  }

  // 12. Shareholder count jump without a dated matching allotment breakdown
  const returnsSorted = normalized.activeFilings
    .filter(isAnnualReturn)
    .sort((a, b) => a.financialYear.localeCompare(b.financialYear));

  for (let i = 1; i < returnsSorted.length; i += 1) {
    const prev = returnsSorted[i - 1]!;
    const curr = returnsSorted[i]!;
    if (curr.shareholders !== prev.shareholders) {
      const interveningAllotments = allotments.filter(
        (a) => a.filedIso > prev.filedIso && a.filedIso <= curr.filedIso,
      );
      const delta = curr.shareholders - prev.shareholders;
      issues.push({
        id: `ISSUE-SHAREHOLDER-JUMP-${prev.id}-${curr.id}`,
        severity: 'info',
        category: 'shareholder-jump',
        affectedIds: [prev.id, curr.id, ...interveningAllotments.map((a) => a.id)],
        rawDisplay: `Shareholders changed ${prev.shareholders} (FY ${prev.financialYear}) → ${curr.shareholders} (FY ${curr.financialYear}) [${delta > 0 ? '+' : ''}${delta}]`,
        resolvedDisplay:
          interveningAllotments.length > 0
            ? `${interveningAllotments.length} allotment filing${interveningAllotments.length === 1 ? '' : 's'} occurred in between (recipient counts not specified)`
            : 'No Share allotment filing found between these Annual returns',
        ruleApplied: 'Compare consecutive Annual return shareholder counts against intervening Share allotment records.',
        whyItMatters:
          'Ownership expansion may reflect fresh allotment, secondary share transfers, or unfiled returns in intervening years.',
      });
    }
  }

  // 13. Financial margin outliers (loss-making years)
  for (const acc of activeAccounts) {
    if (acc.revenueInr > 0 && acc.profitInr < 0) {
      const marginPct = ((acc.profitInr / acc.revenueInr) * 100).toFixed(2);
      issues.push({
        id: `ISSUE-LOSS-YEAR-${acc.id}`,
        severity: 'info',
        category: 'financial-outlier',
        affectedIds: [acc.id],
        rawDisplay: `FY ${acc.financialYear} (${acc.id}): Net loss ${formatInr(acc.profitInr, 'auto')} on ${formatInr(acc.revenueInr, 'auto')} revenue (${marginPct}% margin)`,
        resolvedDisplay: 'YoY comparisons use directional swing labels instead of misleading negative-base percentages',
        ruleApplied: 'Detect negative-profit financial years for safe YoY handling and analyst context.',
        whyItMatters:
          'Loss-to-profit and profit-to-loss transitions break naive percentage growth formulas and deserve explicit callouts in executive summaries.',
      });
    }
  }

  // 14. Unexpected / unrecognized filing forms or extra keys
  const unexpectedFilings = normalized.activeFilings.filter(isOtherFiling);
  for (const other of unexpectedFilings) {
    const extraKeys = Object.keys(other.extra);
    issues.push({
      id: `ISSUE-UNEXPECTED-${other.id}`,
      severity: 'low',
      category: 'unexpected-schema',
      affectedIds: [other.id],
      rawDisplay: `Unrecognized form "${other.form}" on ${other.id}${extraKeys.length > 0 ? ` (extra keys: ${extraKeys.join(', ')})` : ''}`,
      resolvedDisplay: 'Preserved verbatim as a generic timeline event without crashing',
      ruleApplied: 'Graceful forward-compatibility for unknown form types or extra JSON keys.',
      whyItMatters:
        'Real-world MCA exports can introduce new e-forms or columns; surfacing them transparently prevents silent data loss.',
    });
  }

  // 15. Derived Indian FY on event filings
  if (normalized.derivedFyIds.length > 0) {
    issues.push({
      id: 'ISSUE-DERIVED-FY',
      severity: 'info',
      category: 'derived-fy',
      affectedIds: normalized.derivedFyIds,
      rawDisplay: `${normalized.derivedFyIds.length} event filings had financial_year: null`,
      resolvedDisplay: 'Derived Indian FY (Apr 1 – Mar 31) from canonical ISO filed date',
      ruleApplied: 'Tag every derived FY with derivedFy: true ("Calculated").',
      whyItMatters:
        'Anchoring event filings (incorporation, allotments, loans, directors) to Indian FYs keeps the story chronologically accurate.',
    });
  }

  // 16. Invalid dates (if any from malformed / custom inputs)
  for (const inv of normalized.invalidDates) {
    issues.push({
      id: `ISSUE-INVALID-DATE-${inv.id}`,
      severity: 'high',
      category: 'date-format',
      affectedIds: [inv.id],
      rawDisplay: `Invalid date "${inv.filedRaw}" on ${inv.id} (${inv.form})`,
      resolvedDisplay: 'Preserved raw value without silent coercion',
      ruleApplied: 'Reject impossible calendar dates in strict date parser.',
      whyItMatters: inv.reason,
    });
  }

  const countsBySeverity: Record<IssueSeverity, number> = {
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const issue of issues) {
    countsBySeverity[issue.severity] += 1;
  }

  return {
    issues,
    suspectedUnitMismatches,
    chronologyWarningLoanIds: Array.from(new Set(chronologyWarningLoanIds)),
    sequenceInversions,
    countsBySeverity,
  };
}
