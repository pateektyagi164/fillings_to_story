/**
 * Edge-case dataset presets for the Input Lab and stress testing.
 * - empty: empty string ""
 * - malformed: broken JSON + wrong schema example
 * - veryLong: valid company JSON with 2,500+ char company/note strings and 150 filings
 */

export interface FixturePreset {
  readonly id: 'empty' | 'malformed' | 'wrongSchema' | 'veryLong';
  readonly label: string;
  readonly description: string;
  readonly payload: string;
}

export const MALFORMED_JSON_SAMPLE = `{ "company": "Broken JSON Co", "filings": [ { "id": "E1", "form": "Accounts" `;

export const WRONG_SCHEMA_SAMPLE = JSON.stringify(
  {
    name: 'Wrong Schema Pvt Ltd',
    records: [{ id: 'W1', type: 'BalanceSheet', amount: 'not-a-number' }],
  },
  null,
  2,
);

function buildVeryLongPayload(): string {
  const longCompany =
    'Sri Venkateshwara Precision Industrial Packaging & Corrugated Logistics Solutions Private Limited — ' +
    'Long-Name Stress Test Entity '.repeat(85) +
    'End';

  const longNote =
    'Synthetic stress-test dataset with 150 filings across multiple Indian financial years. '.repeat(35);

  const filings: Array<Record<string, unknown>> = [
    {
      id: 'VL-0001',
      form: 'Incorporation',
      filed: '2014-05-12',
      financial_year: null,
      directors: ['Ananya Deshmukh', 'Rohan Kulkarni'],
      capital_inr: 500000,
      note: longNote,
    },
  ];

  // Generate 149 additional filings across 2014-15 to 2024-25 (total = 150)
  let seq = 2;
  for (let i = 0; i < 149; i += 1) {
    const startYear = 2014 + (i % 11);
    const fy = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const id = `VL-${String(seq).padStart(4, '0')}`;
    seq += 1;

    if (i % 11 === 0) {
      filings.push({
        id,
        form: 'Accounts',
        filed: `${startYear + 1}-10-25`,
        financial_year: fy,
        unit: i % 22 === 0 ? 'crores' : 'lakhs',
        revenue: i % 22 === 0 ? Number((2.5 + i * 0.05).toFixed(2)) : Number((250 + i * 5).toFixed(1)),
        profit: i % 22 === 0 ? Number((0.2 + i * 0.004).toFixed(2)) : Number((20 + i * 0.4).toFixed(1)),
      });
    } else if (i % 5 === 0) {
      filings.push({
        id,
        form: 'Annual return',
        filed: `${startYear + 1}-11-20`,
        financial_year: fy,
        shareholders: 2 + (i % 7),
      });
    } else if (i % 7 === 0) {
      filings.push({
        id,
        form: 'Share allotment',
        filed: `${startYear}-${month}-${day}`,
        financial_year: null,
        shares: 1000 + i * 10,
        raised_inr: 100000 + i * 5000,
      });
    } else if (i % 3 === 0) {
      filings.push({
        id,
        form: i % 6 === 0 ? 'Loan registered' : 'Loan repaid',
        filed: `${startYear}-${month}-${day}`,
        financial_year: null,
        lender: `Stress Test Bank ${i % 4}`,
        amount_inr: 5000000 + (i % 4) * 1000000,
      });
    } else {
      filings.push({
        id,
        form: i % 2 === 0 ? 'Director joined' : 'Director left',
        filed: `${startYear}-${month}-${day}`,
        financial_year: null,
        name: `Director Sample ${i}`,
      });
    }
  }

  return JSON.stringify(
    {
      note: longNote,
      company: longCompany,
      filings,
    },
    null,
    2,
  );
}

export const VERY_LONG_PAYLOAD = buildVeryLongPayload();

export const FIXTURE_PRESETS: readonly FixturePreset[] = [
  {
    id: 'empty',
    label: 'Empty',
    description: 'Empty string input verifying graceful empty state without throwing.',
    payload: '',
  },
  {
    id: 'malformed',
    label: 'Malformed JSON',
    description: 'Truncated/invalid JSON syntax verifying safe parser error reporting.',
    payload: MALFORMED_JSON_SAMPLE,
  },
  {
    id: 'wrongSchema',
    label: 'Wrong schema',
    description: 'Valid JSON with unexpected root and row keys.',
    payload: WRONG_SCHEMA_SAMPLE,
  },
  {
    id: 'veryLong',
    label: 'Very long (150 rows)',
    description: '2,500+ character company/note strings and 150 filings across multiple FYs.',
    payload: VERY_LONG_PAYLOAD,
  },
];
