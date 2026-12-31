/**
 * Runtime parser, validator, and raw-vs-typed filing contracts.
 * Pure TypeScript only — zero React or DOM imports.
 */

export type FilingUnit = 'rupees' | 'lakhs' | 'crores';

export type FilingFormType =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director joined'
  | 'Director left';

export interface RawFilingBase {
  readonly id: string;
  readonly form: string;
  readonly filed: string;
  readonly financial_year: string | null;
  readonly note?: string | undefined;
}

export interface RawIncorporationFiling extends RawFilingBase {
  readonly form: 'Incorporation';
  readonly directors: readonly string[];
  readonly capital_inr: number;
}

export interface RawAccountsFiling extends RawFilingBase {
  readonly form: 'Accounts';
  readonly unit: FilingUnit;
  readonly revenue: number;
  readonly profit: number;
}

export interface RawAnnualReturnFiling extends RawFilingBase {
  readonly form: 'Annual return';
  readonly shareholders: number;
}

export interface RawShareAllotmentFiling extends RawFilingBase {
  readonly form: 'Share allotment';
  readonly shares: number;
  readonly raised_inr: number;
}

export interface RawLoanFiling extends RawFilingBase {
  readonly form: 'Loan registered' | 'Loan repaid';
  readonly lender: string;
  readonly amount_inr: number;
}

export interface RawDirectorEventFiling extends RawFilingBase {
  readonly form: 'Director joined' | 'Director left';
  readonly name: string;
}

export interface RawOtherFiling extends RawFilingBase {
  readonly form: string;
  readonly extra: Readonly<Record<string, unknown>>;
}

export type RawFiling =
  | RawIncorporationFiling
  | RawAccountsFiling
  | RawAnnualReturnFiling
  | RawShareAllotmentFiling
  | RawLoanFiling
  | RawDirectorEventFiling
  | RawOtherFiling;

export interface RawDataset {
  readonly note?: string | undefined;
  readonly company: string;
  readonly filings: readonly RawFiling[];
}

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

export type ParseResult =
  | {
      readonly status: 'ok';
      readonly data: RawDataset;
      readonly warnings: readonly ValidationIssue[];
    }
  | {
      readonly status: 'empty';
      readonly message: string;
    }
  | {
      readonly status: 'invalid';
      readonly message: string;
      readonly errors: readonly ValidationIssue[];
    };

const VALID_UNITS = new Set<FilingUnit>(['rupees', 'lakhs', 'crores']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFilingUnit(value: unknown): value is FilingUnit {
  return typeof value === 'string' && VALID_UNITS.has(value as FilingUnit);
}

function parseSingleFiling(
  raw: unknown,
  index: number,
  errors: ValidationIssue[],
  warnings: ValidationIssue[],
): RawFiling | null {
  const prefix = `filings[${index}]`;
  if (!isPlainObject(raw)) {
    errors.push({ path: prefix, message: 'Each filing entry must be a JSON object.' });
    return null;
  }

  const id = raw['id'];
  const form = raw['form'];
  const filed = raw['filed'];
  const fyRaw = raw['financial_year'];
  const noteRaw = raw['note'];

  if (!isNonEmptyString(id)) {
    errors.push({ path: `${prefix}.id`, message: 'Filing "id" must be a non-empty string.' });
    return null;
  }
  if (!isNonEmptyString(form)) {
    errors.push({ path: `${prefix}.form`, message: `Filing "${id}" is missing a valid "form" string.` });
    return null;
  }
  if (!isNonEmptyString(filed)) {
    errors.push({ path: `${prefix}.filed`, message: `Filing "${id}" is missing a valid "filed" date string.` });
    return null;
  }

  let financialYear: string | null = null;
  if (fyRaw === null || fyRaw === undefined) {
    financialYear = null;
  } else if (typeof fyRaw === 'string') {
    const trimmedFy = fyRaw.trim();
    financialYear = trimmedFy.length > 0 ? trimmedFy : null;
  } else {
    errors.push({
      path: `${prefix}.financial_year`,
      message: `Filing "${id}" has an invalid "financial_year"; expected string or null.`,
    });
    return null;
  }

  const note = typeof noteRaw === 'string' ? noteRaw : undefined;
  const base: RawFilingBase =
    note !== undefined
      ? { id: id.trim(), form: form.trim(), filed: filed.trim(), financial_year: financialYear, note }
      : { id: id.trim(), form: form.trim(), filed: filed.trim(), financial_year: financialYear };

  switch (base.form) {
    case 'Incorporation': {
      const directorsRaw = raw['directors'];
      const capitalRaw = raw['capital_inr'];
      if (!Array.isArray(directorsRaw) || !directorsRaw.every((d) => isNonEmptyString(d))) {
        errors.push({
          path: `${prefix}.directors`,
          message: `Incorporation filing "${base.id}" must include a "directors" array of non-empty strings.`,
        });
        return null;
      }
      if (!isFiniteNumber(capitalRaw)) {
        errors.push({
          path: `${prefix}.capital_inr`,
          message: `Incorporation filing "${base.id}" must include a finite numeric "capital_inr".`,
        });
        return null;
      }
      return {
        ...base,
        form: 'Incorporation',
        directors: directorsRaw.map((d) => d.trim()),
        capital_inr: capitalRaw,
      };
    }

    case 'Accounts': {
      const unitRaw = raw['unit'];
      const revenueRaw = raw['revenue'];
      const profitRaw = raw['profit'];
      if (!isFilingUnit(unitRaw)) {
        errors.push({
          path: `${prefix}.unit`,
          message: `Accounts filing "${base.id}" must have unit "rupees", "lakhs", or "crores".`,
        });
        return null;
      }
      if (!isFiniteNumber(revenueRaw)) {
        errors.push({
          path: `${prefix}.revenue`,
          message: `Accounts filing "${base.id}" must include a finite numeric "revenue".`,
        });
        return null;
      }
      if (!isFiniteNumber(profitRaw)) {
        errors.push({
          path: `${prefix}.profit`,
          message: `Accounts filing "${base.id}" must include a finite numeric "profit".`,
        });
        return null;
      }
      return {
        ...base,
        form: 'Accounts',
        unit: unitRaw,
        revenue: revenueRaw,
        profit: profitRaw,
      };
    }

    case 'Annual return': {
      const shareholdersRaw = raw['shareholders'];
      if (!isFiniteNumber(shareholdersRaw)) {
        errors.push({
          path: `${prefix}.shareholders`,
          message: `Annual return filing "${base.id}" must include a finite numeric "shareholders".`,
        });
        return null;
      }
      return {
        ...base,
        form: 'Annual return',
        shareholders: shareholdersRaw,
      };
    }

    case 'Share allotment': {
      const sharesRaw = raw['shares'];
      const raisedRaw = raw['raised_inr'];
      if (!isFiniteNumber(sharesRaw)) {
        errors.push({
          path: `${prefix}.shares`,
          message: `Share allotment filing "${base.id}" must include a finite numeric "shares".`,
        });
        return null;
      }
      if (!isFiniteNumber(raisedRaw)) {
        errors.push({
          path: `${prefix}.raised_inr`,
          message: `Share allotment filing "${base.id}" must include a finite numeric "raised_inr".`,
        });
        return null;
      }
      return {
        ...base,
        form: 'Share allotment',
        shares: sharesRaw,
        raised_inr: raisedRaw,
      };
    }

    case 'Loan registered':
    case 'Loan repaid': {
      const lenderRaw = raw['lender'];
      const amountRaw = raw['amount_inr'];
      if (!isNonEmptyString(lenderRaw)) {
        errors.push({
          path: `${prefix}.lender`,
          message: `${base.form} filing "${base.id}" must include a non-empty "lender" string.`,
        });
        return null;
      }
      if (!isFiniteNumber(amountRaw)) {
        errors.push({
          path: `${prefix}.amount_inr`,
          message: `${base.form} filing "${base.id}" must include a finite numeric "amount_inr".`,
        });
        return null;
      }
      return {
        ...base,
        form: base.form,
        lender: lenderRaw.trim(),
        amount_inr: amountRaw,
      };
    }

    case 'Director joined':
    case 'Director left': {
      const nameRaw = raw['name'];
      if (!isNonEmptyString(nameRaw)) {
        errors.push({
          path: `${prefix}.name`,
          message: `${base.form} filing "${base.id}" must include a non-empty "name" string.`,
        });
        return null;
      }
      return {
        ...base,
        form: base.form,
        name: nameRaw.trim(),
      };
    }

    default: {
      warnings.push({
        path: `${prefix}.form`,
        message: `Unrecognized filing form "${base.form}" on "${base.id}"; preserved as generic event.`,
      });
      const known = new Set(['id', 'form', 'filed', 'financial_year', 'note']);
      const extra: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (!known.has(key)) {
          extra[key] = value;
        }
      }
      return {
        ...base,
        extra,
      };
    }
  }
}

/**
 * Safely parse and validate a raw JSON string or already-parsed unknown value.
 * Never throws on malformed JSON, null/undefined, wrong root types, or missing fields.
 */
export function parseFilingsInput(input: unknown): ParseResult {
  if (input === null || input === undefined) {
    return {
      status: 'empty',
      message: 'No filings dataset provided.',
    };
  }

  let parsed: unknown = input;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.length === 0) {
      return {
        status: 'empty',
        message: 'Input JSON is empty. Paste or upload a company filings JSON document.',
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Syntax error while parsing JSON.';
      return {
        status: 'invalid',
        message: 'Invalid JSON syntax.',
        errors: [{ path: '$', message: detail }],
      };
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      status: 'invalid',
      message: 'Root JSON value must be an object containing "company" and "filings".',
      errors: [
        {
          path: '$',
          message: `Expected an object at root, received ${Array.isArray(parsed) ? 'array' : typeof parsed}.`,
        },
      ],
    };
  }

  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const companyRaw = parsed['company'];
  const filingsRaw = parsed['filings'];
  const noteRaw = parsed['note'];

  if (!isNonEmptyString(companyRaw)) {
    errors.push({
      path: 'company',
      message: 'Root field "company" must be a non-empty string.',
    });
  }

  if (!Array.isArray(filingsRaw)) {
    errors.push({
      path: 'filings',
      message: 'Root field "filings" must be an array of filing objects.',
    });
  }

  if (errors.length > 0 || !isNonEmptyString(companyRaw) || !Array.isArray(filingsRaw)) {
    return {
      status: 'invalid',
      message: 'Dataset does not match the expected filings schema.',
      errors,
    };
  }

  if (filingsRaw.length === 0) {
    return {
      status: 'empty',
      message: `Dataset for "${companyRaw.trim()}" contains zero filing records.`,
    };
  }

  const validFilings: RawFiling[] = [];
  for (let i = 0; i < filingsRaw.length; i += 1) {
    const filing = parseSingleFiling(filingsRaw[i], i, errors, warnings);
    if (filing !== null) {
      validFilings.push(filing);
    }
  }

  if (errors.length > 0) {
    return {
      status: 'invalid',
      message: `Found ${errors.length} schema validation error${errors.length === 1 ? '' : 's'} in filings array.`,
      errors,
    };
  }

  const data: RawDataset =
    typeof noteRaw === 'string'
      ? { note: noteRaw, company: companyRaw.trim(), filings: validFilings }
      : { company: companyRaw.trim(), filings: validFilings };

  return {
    status: 'ok',
    data,
    warnings,
  };
}
