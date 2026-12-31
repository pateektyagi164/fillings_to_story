/**
 * Pure Indian en-IN formatting utilities, strict date parsing, and safe YoY deltas.
 * Zero React or DOM imports.
 */

export const INR_PER_LAKH = 100_000;
export const INR_PER_CRORE = 10_000_000;

export type DateFormatDetected = 'ISO' | 'DMY';

export interface ParsedDateResult {
  readonly ok: true;
  readonly iso: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly sourceFormat: DateFormatDetected;
}

export interface ParsedDateError {
  readonly ok: false;
  readonly raw: string;
  readonly reason: string;
}

export type DateParseOutcome = ParsedDateResult | ParsedDateError;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

const exactInrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const twoDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const oneDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Strictly parse dates in YYYY-MM-DD (ISO) or DD/MM/YYYY (Indian slash format).
 * Rejects impossible calendar dates such as 2023-02-29 or 31/04/2021.
 */
export function parseFilingDate(raw: string): DateParseOutcome {
  const trimmed = raw.trim();

  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch !== null) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return {
        ok: false,
        raw,
        reason: `Impossible calendar date "${trimmed}".`,
      };
    }
    return {
      ok: true,
      iso: `${year}-${pad2(month)}-${pad2(day)}`,
      year,
      month,
      day,
      sourceFormat: 'ISO',
    };
  }

  const dmyMatch = DMY_DATE_RE.exec(trimmed);
  if (dmyMatch !== null) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return {
        ok: false,
        raw,
        reason: `Impossible calendar date "${trimmed}".`,
      };
    }
    return {
      ok: true,
      iso: `${year}-${pad2(month)}-${pad2(day)}`,
      year,
      month,
      day,
      sourceFormat: 'DMY',
    };
  }

  return {
    ok: false,
    raw,
    reason: `Unrecognized date format "${trimmed}". Expected YYYY-MM-DD or DD/MM/YYYY.`,
  };
}

/**
 * Format exact INR value using Indian digit grouping (e.g., ₹1,20,00,000 or -₹3,10,000).
 */
export function formatInrExact(amountInr: number): string {
  if (!Number.isFinite(amountInr)) {
    return '—';
  }
  const rounded = Math.round(amountInr);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}₹${exactInrFormatter.format(abs)}`;
}

/**
 * Format INR in Lakhs (e.g., ₹214.70 L or -₹22.60 L).
 */
export function formatLakhs(amountInr: number, decimals: 1 | 2 = 2): string {
  if (!Number.isFinite(amountInr)) {
    return '—';
  }
  const lakhs = amountInr / INR_PER_LAKH;
  const abs = Math.abs(lakhs);
  const sign = lakhs < 0 ? '-' : '';
  const formatted = decimals === 1 ? oneDecimalFormatter.format(abs) : twoDecimalFormatter.format(abs);
  return `${sign}₹${formatted} L`;
}

/**
 * Format INR in Crores (e.g., ₹6.38 Cr or ₹11.25 Cr).
 */
export function formatCrores(amountInr: number, decimals: 1 | 2 = 2): string {
  if (!Number.isFinite(amountInr)) {
    return '—';
  }
  const crores = amountInr / INR_PER_CRORE;
  const abs = Math.abs(crores);
  const sign = crores < 0 ? '-' : '';
  const formatted = decimals === 1 ? oneDecimalFormatter.format(abs) : twoDecimalFormatter.format(abs);
  return `${sign}₹${formatted} Cr`;
}

export type CurrencyDisplayMode = 'auto' | 'exact' | 'lakhs' | 'crores';

/**
 * Format INR cleanly in Indian numbering. In 'auto' mode:
 * - >= 1 Cr -> Crores
 * - >= 1 L  -> Lakhs
 * - < 1 L   -> Exact INR
 */
export function formatInr(amountInr: number, mode: CurrencyDisplayMode = 'auto'): string {
  if (!Number.isFinite(amountInr)) {
    return '—';
  }
  if (mode === 'exact') {
    return formatInrExact(amountInr);
  }
  if (mode === 'lakhs') {
    return formatLakhs(amountInr);
  }
  if (mode === 'crores') {
    return formatCrores(amountInr);
  }
  const abs = Math.abs(amountInr);
  if (abs >= INR_PER_CRORE) {
    return formatCrores(amountInr);
  }
  if (abs >= INR_PER_LAKH) {
    return formatLakhs(amountInr);
  }
  return formatInrExact(amountInr);
}

/**
 * Format a signed INR delta (e.g., +₹10.0 L or -₹1.7 L).
 */
export function formatInrDelta(deltaInr: number, mode: CurrencyDisplayMode = 'auto'): string {
  if (!Number.isFinite(deltaInr)) {
    return '—';
  }
  if (deltaInr === 0) {
    return formatInr(0, mode);
  }
  const prefix = deltaInr > 0 ? '+' : '';
  return `${prefix}${formatInr(deltaInr, mode)}`;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Format canonical ISO date (YYYY-MM-DD) for tabular human reading (e.g., "29 Oct 2019").
 */
export function formatDisplayDate(isoDate: string): string {
  const parsed = parseFilingDate(isoDate);
  if (!parsed.ok) {
    return isoDate;
  }
  const monthName = MONTH_SHORT[parsed.month - 1] ?? '';
  return `${pad2(parsed.day)} ${monthName} ${parsed.year}`;
}

export type YoYDeltaKind =
  | 'percentage'
  | 'no-prior'
  | 'zero-base'
  | 'swing-to-profit'
  | 'swing-to-loss'
  | 'loss-narrowed'
  | 'loss-widened'
  | 'unchanged';

export interface YoYDelta {
  readonly kind: YoYDeltaKind;
  readonly absoluteDelta: number | null;
  readonly percentChange: number | null;
  readonly label: string;
}

/**
 * Safe YoY delta formatter that never returns NaN%, Infinity%, or misleading
 * negative-base growth percentages.
 */
export function formatYoYDelta(
  current: number | null,
  previous: number | null,
  options?: { readonly isProfitMetric?: boolean | undefined },
): YoYDelta {
  const isProfit = options?.isProfitMetric ?? false;

  if (current === null || !Number.isFinite(current)) {
    return { kind: 'no-prior', absoluteDelta: null, percentChange: null, label: 'N/A' };
  }
  if (previous === null || !Number.isFinite(previous)) {
    return { kind: 'no-prior', absoluteDelta: null, percentChange: null, label: 'No prior FY' };
  }

  const absoluteDelta = current - previous;

  if (absoluteDelta === 0) {
    return { kind: 'unchanged', absoluteDelta: 0, percentChange: 0, label: 'Flat (0.0%)' };
  }

  if (previous === 0) {
    return { kind: 'zero-base', absoluteDelta, percentChange: null, label: 'From zero base' };
  }

  if (isProfit) {
    if (previous < 0 && current > 0) {
      return { kind: 'swing-to-profit', absoluteDelta, percentChange: null, label: 'Swing to profit' };
    }
    if (previous > 0 && current < 0) {
      return { kind: 'swing-to-loss', absoluteDelta, percentChange: null, label: 'Swing to loss' };
    }
    if (previous < 0 && current < 0) {
      return {
        kind: current > previous ? 'loss-narrowed' : 'loss-widened',
        absoluteDelta,
        percentChange: null,
        label: current > previous ? 'Loss narrowed' : 'Loss widened',
      };
    }
  } else if (previous < 0) {
    return { kind: 'zero-base', absoluteDelta, percentChange: null, label: 'Negative base' };
  }

  const pct = (absoluteDelta / Math.abs(previous)) * 100;
  if (!Number.isFinite(pct)) {
    return { kind: 'zero-base', absoluteDelta, percentChange: null, label: 'N/A' };
  }
  const sign = pct > 0 ? '+' : '';
  return {
    kind: 'percentage',
    absoluteDelta,
    percentChange: pct,
    label: `${sign}${pct.toFixed(1)}%`,
  };
}

/**
 * Format net profit margin as a percentage string, handling zero/negative revenue safely.
 */
export function formatMargin(profitInr: number, revenueInr: number): string {
  if (!Number.isFinite(profitInr) || !Number.isFinite(revenueInr) || revenueInr <= 0) {
    return 'N/A';
  }
  const pct = (profitInr / revenueInr) * 100;
  return `${pct.toFixed(2)}%`;
}
