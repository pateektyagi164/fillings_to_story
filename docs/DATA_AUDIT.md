# Data Audit — `src/data/filings.json`

Dataset: **Tarangini Packaging Private Limited** (`19` raw filing rows, `17` active after deduplication of `S1081` and superseding `S1166` by `S1171`).

Verified directly against live output of `auditDataset(normalizeDataset(data))` in `src/core/auditors/index.ts`.
**Live Totals:** `17` issues — `high: 2`, `medium: 4`, `low: 5`, `info: 6`.

All detectors are **100% generic** (zero hardcoded company names or filing IDs).

| # | Issue ID | Severity | Category | Affected IDs | Raw Input | Cleaned / Handled Output |
| - | -------- | -------- | -------- | ------------ | --------- | ------------------------ |
| 1 | `ISSUE-MIXED-UNITS` | `medium` | `mixed-units` | `S1014`, `S1042`, `S1081`, `S1129`, `S1171`, `S1204`, `S1239`, `S1266` | Units mixed across Accounts: `rupees, lakhs, crores` | Normalized internally to canonical INR (`1 L = ₹1,00,000; 1 Cr = ₹1,00,00,000`) |
| 2 | `ISSUE-UNIT-MISMATCH-S1239` | `high` | `unit-mismatch` | `S1239` | `8.91 lakhs` rev / `0.77 lakhs` profit (`₹8.91 L`) | As filed kept (`₹8.91 L`); Adjusted scenario: `₹8.91 Cr` rev / `₹0.77 Cr` profit |
| 3 | `ISSUE-CHRONOLOGY-S1102-S1190` | `high` | `chronology` | `S1102`, `S1190` | `S1190` repaid `2019-06-30` before `S1102` registered `2020-01-20` (Sample Bank, `₹1,20,00,000`) | Preserved original filing dates; flagged with chronology warning badge |
| 4 | `ISSUE-SEQUENCE-S1190` | `low` | `sequence-inversion` | `S1190`, `S1081`, `S1102`, `S1130`, `S1131`, `S1129`, `S1171` | `S1190` (Loan repaid, `2019-06-30`) predates 6 active lower-ID filings: `S1081` (`2019-10-29`), `S1102` (`2020-01-20`), `S1130` (`2020-12-02`), `S1131` (`2020-12-02`) +2 more | Displayed chronologically by normalized ISO date; filing ID order retained as provenance |
| 5 | `ISSUE-SEQUENCE-S1130` | `low` | `sequence-inversion` | `S1130`, `S1129` | `S1130` (Director left, `2020-12-02`) predates 1 lower-ID filing: `S1129` (`2021-01-12`) | Displayed chronologically by normalized ISO date; filing ID order retained as provenance |
| 6 | `ISSUE-SEQUENCE-S1131` | `low` | `sequence-inversion` | `S1131`, `S1129` | `S1131` (Director joined, `2020-12-02`) predates 1 lower-ID filing: `S1129` (`2021-01-12`) | Displayed chronologically by normalized ISO date; filing ID order retained as provenance |
| 7 | `ISSUE-DUPLICATE-S1081` | `medium` | `duplicate` | `S1081` | ID `S1081` appeared 2 times (dates: `2019-10-29` vs. `29/10/2019`) | Deduplicated to 1 active filing dated `2019-10-29` |
| 8 | `ISSUE-REVISION-S1166-S1171` | `medium` | `revision` | `S1166`, `S1171` | `S1166` (`2022-10-27`): `₹402.90 L` rev / `₹31.50 L` profit | `S1171` active (`2022-12-15`): `₹412.90 L` rev (`+₹10.00 L`) / `₹29.80 L` profit (`-₹1.70 L`) |
| 9 | `ISSUE-MISSING-FY-2020-21` | `medium` | `missing-year` | — | No Accounts or Annual return filed for FY `2020-21` | Explicit `status: "missing"` gap row in FY `2020-21` (not interpolated as zero) |
| 10 | `ISSUE-TIMING-S1129` | `low` | `filing-timing` | `S1129` | FY `2019-20` Accounts (`S1129`) filed `2021-01-12` (`287` days after FY end; `+75` days vs company median of `213` days) | Timing noted neutrally without asserting a statutory penalty |
| 11 | `ISSUE-SPARSE-RETURNS` | `low` | `sparse-returns` | `S1015`, `S1043`, `S1205` | Annual return filed for `3 of 9 FYs` (absent: `2018-19, 2019-20, 2020-21, 2021-22, 2023-24, 2024-25`) | Shareholder count shown only for years with filed Annual returns |
| 12 | `ISSUE-DIR-TURNOVER-2020-12-02` | `info` | `director-turnover` | `S1130`, `S1131` | Same-day board change on `2020-12-02`: Arvind Rao left; Farah Khan joined | Net board headcount change: `0` |
| 13 | `ISSUE-CAPITAL-AMBIGUITY-S1077` | `info` | `capital-ambiguity` | `S1077` | `S1077` (`2019-02-15`): `15,000` shares for `₹45.00 L` | Implied issue price: `₹300/share` (face value vs. securities premium unspecified) |
| 14 | `ISSUE-SHAREHOLDER-JUMP-S1043-S1205` | `info` | `shareholder-jump` | `S1043`, `S1205`, `S1077` | Shareholders changed `2` (FY `2017-18`) → `5` (FY `2022-23`) [`+3`] | 1 allotment filing occurred in between (recipient counts not specified) |
| 15 | `ISSUE-LOSS-YEAR-S1014` | `info` | `financial-outlier` | `S1014` | FY `2016-17` (`S1014`): Net loss `-₹3.10 L` on `₹18.40 L` revenue (`-16.85%` margin) | YoY comparisons use directional swing labels instead of misleading negative-base percentages |
| 16 | `ISSUE-LOSS-YEAR-S1129` | `info` | `financial-outlier` | `S1129` | FY `2019-20` (`S1129`): Net loss `-₹22.60 L` on `₹1.98 Cr` revenue (`-11.40%` margin) | YoY comparisons use directional swing labels instead of misleading negative-base percentages |
| 17 | `ISSUE-DERIVED-FY` | `info` | `derived-fy` | `S1001`, `S1077`, `S1190`, `S1102`, `S1130`, `S1131` | `6` event filings had `financial_year: null` | Derived Indian FY (`Apr 1 – Mar 31`) from canonical ISO filed date |

## Verified Clean Pattern
- All 3 filed `Annual return` records (`S1015`, `S1043`, `S1205`) were filed exactly **29–30 days** after their corresponding `Accounts`, matching typical statutory spacing.
- `src/core/auditors/` also includes an `unexpected-schema` detector for unrecognized forms or extra keys (`0` triggered on `src/data/filings.json`).
