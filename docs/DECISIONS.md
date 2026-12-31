# Engineering & Product Decisions

## 1. Pure Core vs. UI Separation
Everything under `src/core/` is pure TypeScript with zero React or DOM imports. This makes every normalizer, auditor, and formatter deterministic, reusable on a server/CLI, and directly testable in Vitest.

## 2. Canonical Integer INR Storage
All monetary values across `rupees`, `lakhs`, and `crores` normalize internally to canonical integer INR (`Math.round`), eliminating IEEE-754 floating-point drift (e.g., `4.1 × 100000 = 409999.99999999994` → `410000`). Original `rawUnit`, `rawRevenue`, and `rawProfit` stay preserved for provenance.

## 3. Never Silently Overwrite Reported Numbers (`S1239`)
When a filing looks mislabeled (`S1239`: `8.91 lakhs` revenue between `₹6.38 Cr` and `₹11.25 Cr`), we **never** mutate the reported figure silently. The app defaults to **As filed** (`₹8.91 L`) and provides a synced one-tap **If unit corrected** toggle (`₹8.91 Cr`, `100×` candidate, `8.64%` net margin matching adjacent years) across Overview, Financials, and Data Quality.

## 4. Break the Chart Line Across Missing FY `2020-21`
Missing annual accounts are never filled with `0` or linearly interpolated. In `FinancialsSection`, SVG line path segments break cleanly across `status: "missing"` years, with an explicit dashed gap band and `"No accounts"` / `"Missing"` marker.

## 5. Flag Impossible Chronology (`S1190`/`S1102`) Without Inventing Dates
When a loan repayment (`S1190`, `2019-06-30`) precedes its registration (`S1102`, `2020-01-20`), both dates are preserved verbatim and the charge is marked `chronology-conflict` with a warning banner directing legal/audit reviewers to verify charge satisfaction certificates.

## 6. Safe YoY Deltas (No `NaN%` / `Infinity%`)
`formatYoYDelta` handles zero and negative prior bases explicitly with plain-English directional labels (`"Swing to profit"`, `"Swing to loss"`, `"Loss narrowed"`, `"Loss widened"`, `"From zero base"`, `"No prior FY"`).

## 7. Zero Hardcoded Sample IDs & Neutral Compliance Phrasing
Every detector operates purely on structural signals (numeric ID prefixes, ISO date math, neighbor revenue ratios, lender/amount keys). Late/extended accounts filing dates (`S1129`, `+75 days` vs. median cadence) are noted neutrally because AGM dates are absent from the JSON.

## 8. Separate Incorporation Capital from Allotment Proceeds
Because share allotment filings (`S1077`: `₹45,00,000 / 15,000 shares = ₹300/share`) do not specify face value vs. securities premium, we display the implied issue price tagged `Calculated` and keep proceeds separate from `₹1,00,000` incorporation capital.

## 9. Responsive Accessibility & Print First
All interactive controls use `>=44px` minimum touch targets, keyboard-accessible popovers/drawers (`Escape` to close, focus restored), `tabular-nums` alignment, `safe-wrap` overflow protection for `2,500+` char strings at `375px`, and clean A4 `@media print` stylesheets.
