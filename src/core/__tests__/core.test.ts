import { describe, expect, it } from 'vitest';
import bundledFilings from '../../data/filings.json';
import {
  MALFORMED_JSON_SAMPLE,
  VERY_LONG_PAYLOAD,
  WRONG_SCHEMA_SAMPLE,
} from '../../data/fixtures.ts';
import { auditDataset } from '../auditors/index.ts';
import { buildCompanyStory } from '../domain/index.ts';
import {
  formatCrores,
  formatInrExact,
  formatLakhs,
  formatYoYDelta,
  parseFilingDate,
} from '../format/index.ts';
import {
  convertToInr,
  deriveIndianFinancialYear,
  normalizeDataset,
} from '../normalizers/index.ts';
import { parseFilingsInput } from '../schema/index.ts';

describe('schema parser', () => {
  it('returns empty status for empty string, null, undefined, and empty filings array', () => {
    expect(parseFilingsInput('').status).toBe('empty');
    expect(parseFilingsInput('   ').status).toBe('empty');
    expect(parseFilingsInput(null).status).toBe('empty');
    expect(parseFilingsInput(undefined).status).toBe('empty');
    expect(parseFilingsInput({ company: 'Zero Co', filings: [] }).status).toBe('empty');
  });

  it('returns invalid status without throwing for malformed JSON and wrong schema', () => {
    const broken = parseFilingsInput(MALFORMED_JSON_SAMPLE);
    expect(broken.status).toBe('invalid');
    if (broken.status === 'invalid') {
      expect(broken.errors.length).toBeGreaterThan(0);
    }

    const wrong = parseFilingsInput(WRONG_SCHEMA_SAMPLE);
    expect(wrong.status).toBe('invalid');
    if (wrong.status === 'invalid') {
      expect(wrong.errors.some((e) => e.path === 'company')).toBe(true);
      expect(wrong.errors.some((e) => e.path === 'filings')).toBe(true);
    }

    expect(parseFilingsInput(42).status).toBe('invalid');
    expect(parseFilingsInput(['not', 'an', 'object']).status).toBe('invalid');
  });

  it('accepts bundled filings.json cleanly', () => {
    const res = parseFilingsInput(bundledFilings);
    expect(res.status).toBe('ok');
    if (res.status === 'ok') {
      expect(res.data.company).toBe('Tarangini Packaging Private Limited');
      expect(res.data.filings).toHaveLength(19);
    }
  });
});

describe('formatters and strict date parser', () => {
  it('parses ISO and DD/MM/YYYY dates and rejects impossible calendar dates', () => {
    const iso = parseFilingDate('2019-10-29');
    expect(iso.ok).toBe(true);
    if (iso.ok) {
      expect(iso.iso).toBe('2019-10-29');
      expect(iso.sourceFormat).toBe('ISO');
    }

    const dmy = parseFilingDate('29/10/2019');
    expect(dmy.ok).toBe(true);
    if (dmy.ok) {
      expect(dmy.iso).toBe('2019-10-29');
      expect(dmy.sourceFormat).toBe('DMY');
    }

    expect(parseFilingDate('2023-02-29').ok).toBe(false);
    expect(parseFilingDate('31/04/2021').ok).toBe(false);
    expect(parseFilingDate('not-a-date').ok).toBe(false);
  });

  it('formats INR using en-IN grouping for exact, lakhs, and crores', () => {
    expect(formatInrExact(12000000)).toBe('₹1,20,00,000');
    expect(formatInrExact(-310000)).toBe('-₹3,10,000');
    expect(formatLakhs(21470000)).toBe('₹214.70 L');
    expect(formatCrores(63800000)).toBe('₹6.38 Cr');
  });

  it('handles zero and negative YoY bases without NaN or Infinity', () => {
    expect(formatYoYDelta(410000, -310000, { isProfitMetric: true }).label).toBe('Swing to profit');
    expect(formatYoYDelta(-2260000, 1820000, { isProfitMetric: true }).label).toBe('Swing to loss');
    expect(formatYoYDelta(100, 0, { isProfitMetric: true }).label).toBe('From zero base');
    expect(formatYoYDelta(-100, -200, { isProfitMetric: true }).label).toBe('Loss narrowed');
    expect(formatYoYDelta(-300, -200, { isProfitMetric: true }).label).toBe('Loss widened');
    expect(formatYoYDelta(100, null).label).toBe('No prior FY');

    const pos = formatYoYDelta(150, 100);
    expect(pos.label).toBe('+50.0%');
    expect(pos.label).not.toContain('NaN');
    expect(pos.label).not.toContain('Infinity');
  });
});

describe('unit conversions & Indian FY derivation', () => {
  it('converts rupees, lakhs, and crores to canonical INR', () => {
    expect(convertToInr(1840000, 'rupees')).toBe(1840000);
    expect(convertToInr(214.7, 'lakhs')).toBe(21470000);
    expect(convertToInr(6.38, 'crores')).toBe(63800000);
  });

  it('derives Indian FY (Apr 1 – Mar 31) accurately across boundary dates', () => {
    expect(deriveIndianFinancialYear('2016-07-11')).toBe('2016-17');
    expect(deriveIndianFinancialYear('2019-02-15')).toBe('2018-19');
    expect(deriveIndianFinancialYear('2019-03-31')).toBe('2018-19');
    expect(deriveIndianFinancialYear('2019-04-01')).toBe('2019-20');
    expect(deriveIndianFinancialYear('2020-01-20')).toBe('2019-20');
  });
});

describe('bundled Tarangini Packaging dataset pipeline', () => {
  const parsed = parseFilingsInput(bundledFilings);
  if (parsed.status !== 'ok') {
    throw new Error('Bundled filings.json failed schema validation');
  }
  const normalized = normalizeDataset(parsed.data);
  const audit = auditDataset(normalized);
  const story = buildCompanyStory(parsed.data);

  it('deduplicates S1081 across mixed date formats', () => {
    const s1081Rows = normalized.filings.filter((f) => f.id === 'S1081');
    expect(s1081Rows).toHaveLength(1);
    expect(s1081Rows[0]?.filedIso).toBe('2019-10-29');
    expect(normalized.duplicates).toHaveLength(1);
    expect(normalized.duplicates[0]?.id).toBe('S1081');
  });

  it('resolves S1166 -> S1171 revision chain with exact deltas', () => {
    const s1166 = normalized.filings.find((f) => f.id === 'S1166');
    const s1171 = normalized.filings.find((f) => f.id === 'S1171');
    expect(s1166?.isActive).toBe(false);
    expect(s1166?.supersededBy).toBe('S1171');
    expect(s1171?.isActive).toBe(true);
    expect(s1171?.revisionOf).toBe('S1166');

    expect(normalized.revisions).toHaveLength(1);
    expect(normalized.revisions[0]?.revenueDeltaInr).toBe(1000000); // +₹10.0 L
    expect(normalized.revisions[0]?.profitDeltaInr).toBe(-170000); // -₹1.7 L
  });

  it('preserves FY 2020-21 as an explicit missing gap', () => {
    expect(normalized.missingYears).toContain('2020-21');
    const gap = story.financials.asFiled.find((r) => r.financialYear === '2020-21');
    expect(gap).toBeDefined();
    expect(gap?.status).toBe('missing');
    expect(gap?.revenueInr).toBeNull();
    expect(gap?.profitInr).toBeNull();
  });

  it('detects S1239 unit mismatch and keeps asFiled untouched', () => {
    expect(audit.suspectedUnitMismatches).toHaveLength(1);
    const mismatch = audit.suspectedUnitMismatches[0]!;
    expect(mismatch.filingId).toBe('S1239');
    expect(mismatch.asFiledRevenueInr).toBe(891000); // ₹8.91 L
    expect(mismatch.adjustedRevenueInr).toBe(89100000); // ₹8.91 Cr
    expect(mismatch.adjustedProfitInr).toBe(7700000); // ₹0.77 Cr

    const asFiledRow = story.financials.asFiled.find((r) => r.financialYear === '2023-24');
    const adjustedRow = story.financials.unitAdjusted.find((r) => r.financialYear === '2023-24');
    expect(asFiledRow?.revenueInr).toBe(891000);
    expect(asFiledRow?.isUnitAdjusted).toBe(false);
    expect(adjustedRow?.revenueInr).toBe(89100000);
    expect(adjustedRow?.isUnitAdjusted).toBe(true);
    expect(adjustedRow?.netMarginPct).toBe('8.64%');
  });

  it('flags S1102 / S1190 impossible loan chronology', () => {
    expect(audit.chronologyWarningLoanIds).toContain('S1102');
    expect(audit.chronologyWarningLoanIds).toContain('S1190');
    const charge = story.charges.find((c) => c.lender === 'Sample Bank');
    expect(charge?.status).toBe('chronology-conflict');
  });

  it('tracks directors timeline and derived FYs accurately', () => {
    expect(normalized.derivedFyIds).toEqual(
      expect.arrayContaining(['S1001', 'S1077', 'S1102', 'S1130', 'S1131', 'S1190']),
    );
    const meera = story.directors.find((d) => d.name === 'Meera Joshi');
    const arvind = story.directors.find((d) => d.name === 'Arvind Rao');
    const farah = story.directors.find((d) => d.name === 'Farah Khan');
    expect(meera?.status).toBe('active');
    expect(arvind?.status).toBe('resigned');
    expect(arvind?.leftDate).toBe('2020-12-02');
    expect(farah?.status).toBe('active');
    expect(farah?.joinedDate).toBe('2020-12-02');
  });

  it('catches late FY 2019-20 accounts filing timing without asserting a penalty', () => {
    const timing = audit.issues.find((i) => i.category === 'filing-timing');
    expect(timing).toBeDefined();
    expect(timing?.affectedIds).toContain('S1129');
    expect(timing?.resolvedDisplay.toLowerCase()).toContain('without asserting');

    const fy1920 = story.financials.asFiled.find((r) => r.financialYear === '2019-20');
    expect(fy1920?.daysAfterFyEnd).toBe(287); // 2020-03-31 -> 2021-01-12
  });

  it('reports 3 of 9 Annual return coverage accurately', () => {
    expect(story.snapshot.annualReturnCoverage).toEqual({ filedYears: 3, totalYears: 9 });
    const sparse = audit.issues.find((i) => i.category === 'sparse-returns');
    expect(sparse?.rawDisplay).toContain('3 of 9 FYs');
  });

  it('detects sequence inversions, same-day director turnover, capital ambiguity, and shareholder jump', () => {
    // Sequence inversions include S1129 > S1130/S1131 and multiple > S1190
    expect(audit.sequenceInversions.some((inv) => inv.earlierId === 'S1129' && inv.laterId === 'S1130')).toBe(true);
    expect(audit.sequenceInversions.some((inv) => inv.earlierId === 'S1129' && inv.laterId === 'S1131')).toBe(true);
    expect(audit.sequenceInversions.some((inv) => inv.earlierId === 'S1102' && inv.laterId === 'S1190')).toBe(true);

    // Same-day director turnover
    const turnover = audit.issues.find((i) => i.category === 'director-turnover');
    expect(turnover?.affectedIds).toEqual(expect.arrayContaining(['S1130', 'S1131']));
    expect(turnover?.resolvedDisplay).toContain('0');

    // Capital issue price ambiguity (₹45,00,000 / 15,000 = ₹300/share)
    const allot = story.capital.allotments.find((a) => a.id === 'S1077');
    expect(allot?.impliedIssuePricePerShare).toBe(300);
    const capIssue = audit.issues.find((i) => i.category === 'capital-ambiguity');
    expect(capIssue?.resolvedDisplay).toContain('₹300/share');

    // Shareholder jump 2 -> 5
    const jump = audit.issues.find((i) => i.category === 'shareholder-jump');
    expect(jump?.rawDisplay).toContain('2 (FY 2017-18) → 5 (FY 2022-23)');
  });

  it('handles unexpected filing forms and extra keys gracefully', () => {
    const custom = parseFilingsInput({
      company: 'Custom Edge Co',
      filings: [
        {
          id: 'C100',
          form: 'Charge modification',
          filed: '2024-05-01',
          financial_year: '2024-25',
          custom_flag: true,
        },
      ],
    });
    expect(custom.status).toBe('ok');
    if (custom.status !== 'ok') return;
    const customModel = buildCompanyStory(custom.data);
    const unexpected = customModel.audit.issues.find((i) => i.category === 'unexpected-schema');
    expect(unexpected).toBeDefined();
    expect(unexpected?.rawDisplay).toContain('custom_flag');
  });
});

describe('veryLong fixture resilience', () => {
  it('parses, normalizes, audits, and builds story for 150 filings and 2,500+ char strings', () => {
    const parsed = parseFilingsInput(VERY_LONG_PAYLOAD);
    expect(parsed.status).toBe('ok');
    if (parsed.status !== 'ok') return;

    expect(parsed.data.company.length).toBeGreaterThan(2500);
    expect(parsed.data.note?.length ?? 0).toBeGreaterThan(2500);
    expect(parsed.data.filings).toHaveLength(150);

    const model = buildCompanyStory(parsed.data);
    expect(model.normalized.rawCount).toBe(150);
    expect(model.storyChapters.length).toBeGreaterThan(0);
    expect(model.snapshot.company.length).toBeGreaterThan(2500);
  });
});
