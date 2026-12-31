# Architecture

`fillings_to_story` strictly separates pure, deterministic financial/audit logic (`src/core/`) from React presentation (`src/components/`).

## Data Pipeline

```text
raw JSON (src/data/filings.json | .json upload | paste | fixture preset)
        │
        ▼
src/core/schema/       ── parseFilingsInput(): non-throwing runtime validator
        │                 returns { status: 'ok' | 'empty' | 'invalid' }
        ▼
src/core/normalizers/  ── normalizeDataset(): ISO dates, integer INR units,
        │                 duplicate collapse, revision chains, Indian FYs,
        │                 continuous FY span (preserving missing years)
        ▼
src/core/auditors/     ── auditDataset(): 100% generic anomaly detectors
        │                 emitting typed DataIssue[] (0 hardcoded IDs)
        ▼
src/core/domain/       ── buildCompanyStory(): executive snapshot, dual-mode
        │                 financials (asFiled & unitAdjusted), story chapters,
        │                 charges/loans, capital/shareholding, directors timeline
        ▼
src/core/format/       ── en-IN currency (₹ / L / Cr), tabular dates,
        │                 safe YoY deltas (never NaN% or Infinity%)
        ▼
src/hooks/useCompanyStory.ts
        │
        ▼
src/components/*       ── Overview, Story & Filings, Financials, Capital & Loans,
                          Data Quality, ProvenancePopover, InputLabDrawer, EdgeStatePanel
```

## Module Boundary Rules
- **Pure core (`src/core/`)**: Zero React, JSX, `window`, `document`, or DOM API imports. Zero hardcoded company names or filing IDs.
- **Generic UI (`src/components/`)**: Zero hardcoded sample IDs; all labels, charts, cards, and diffs flow strictly from the computed `CompanyStoryModel`.
- **Single source of truth for styling (`src/styles/`)**: FileSure editorial palette in `tokens.css` (WCAG AA contrast, `tabular-nums`, `safe-wrap`), A4 print layout in `print.css`.

## Edge-Case Design
- **Empty / malformed / wrong schema**: `parseFilingsInput` never throws. `EdgeStatePanel` displays a calm diagnostic message with exact JSON path errors and a one-click reset.
- **Very long strings (`2,500+` chars)**: `safe-wrap` (`min-w-0` + `overflow-wrap: anywhere`) prevents horizontal page overflow at `375px`; `ExpandableText` clamps strings `>240` chars with an accessible `"Show full text"` toggle.
- **High row counts (`150+` filings)**: Expanded source rows in `StorySection`, chapter lists, `DataQualitySection` cards, and `RegistrySection` director lists paginate at `20` items per page.
- **Zero-config static deploy**: `vite.config.ts` uses `base: './'` so all assets load cleanly from any domain or subpath.
