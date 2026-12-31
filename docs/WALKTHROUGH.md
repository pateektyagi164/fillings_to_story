# 5-Minute Interview Walkthrough (`fillings_to_story`)

Use this plain-English demo script when walking an evaluator through the app.

## 1. The 60-Second Opening (Overview Tab)
- Open the app on `Overview`. Point out the dynamic one-sentence executive headline, FY span (`2016-17 – 2024-25`), filing count (`17 active / 19 raw`), Annual return coverage (`3 of 9 FYs`), and KPI strip.
- Click any KPI card (e.g., **Latest Net Margin** or **Latest Revenue**) to open `ProvenancePopover` — show the exact filing ID, raw unit, canonical INR value, and `"Calculated"` formula, then press `Escape` to close (focus returns cleanly).

## 2. Four Standout Data Anomalies
1. **Suspected unit mislabel (`S1239`, FY `2023-24`)**: Show the amber banner right on Overview and the diamond marker on the Financials chart. Toggle **As filed** (`₹8.91 L`) ↔ **If unit corrected** (`₹8.91 Cr`, `8.64%` margin matching adjacent years). Emphasize: *we never silently overwrite reported figures.*
2. **Missing financial year (FY `2020-21`)**: Open `Financials` (`Chart` view) and point out how the line **breaks cleanly** across FY `2020-21` with an explicit `"No accounts"` / `"Missing"` marker. Open `Story & Filings` to show the calm gap card noting the date-derived director filings (`Calculated FY`).
3. **Revised accounts & duplicate ID (`S1166`→`S1171`, `S1081`)**: Expand FY `2021-22` in `Story & Filings` to show `S1171` active and `S1166` retained as superseded. Open `Data Quality` to show `S1081` deduplicated across `29/10/2019` and `2019-10-29`.
4. **Impossible loan chronology (`S1190` vs. `S1102`)**: Open `Capital & Loans` to show the chronology conflict banner — repaid `2019-06-30` before registered `2020-01-20` — preserved verbatim without fabricating a date.

## 3. Why the Architecture Is Trustworthy (`src/core/`)
- Explain that `src/core/` has **zero React imports, zero DOM APIs, and zero hardcoded sample IDs**.
- Walk through the pipeline: `schema` (non-throwing validator) → `normalizers` (integer INR, ISO dates, Indian FYs) → `auditors` (17 live findings on the bundled file) → `domain` → `format` (`en-IN`, safe YoY swings like `"Swing to profit"` instead of `NaN%`/`Infinity%`).
- Note that all `19` Vitest unit tests run in ~0.5 seconds.

## 4. Resilience Demo (Input Lab)
- Click **Test JSON** in the header and switch through presets live:
  - **Empty** / **Wrong / malformed** / **Wrong schema** → calm `EdgeStatePanel` with field-path error details and one-click reset (zero blank screens or crashes).
  - **Very long** → `2,500+` character company name/notes and `150` filings clamp cleanly with `"Show full text"`, paginate at `20` rows/page, and show zero horizontal overflow even on a `375px` mobile screen.
- Finish by clicking **Print report** to show the clean A4 print layout.
