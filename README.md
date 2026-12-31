# `fillings_to_story` — FileSure-Style Company Filings Story

**Live Demo:** https://fillings-to-story.vercel.app/  
**Video Demo:** https://drive.google.com/file/d/1YTV-vNsBu7VQFhBkDsY9HF5YijpXl8C-/view?usp=drive_link

Turns a raw corporate filings JSON file into a calm, audit-ready, plain-English company story built for Indian Chartered Accountants, corporate lawyers, and business owners.

In 60 seconds, a reader can see what the company did, how revenue and profit moved across Indian financial years (`Apr 1 – Mar 31`), which years or records have anomalies, and click any figure to trace it straight back to its exact source filing ID, original unit, date, and calculation rule.

## What Anomalies It Catches Automatically
Every detector in `src/core/auditors/` is **100% generic** (zero hardcoded sample IDs or company names):
- **Mixed currency units** (`rupees`, `lakhs`, `crores`) converted to canonical integer INR with raw values preserved.
- **Suspected 100× unit mislabels** (`S1239`, FY `2023-24`) kept `As filed` by default with a one-tap `If unit corrected` scenario toggle.
- **Impossible loan chronology** (`S1190` repaid `2019-06-30` before `S1102` registered `2020-01-20`) flagged without inventing dates.
- **Duplicate filing IDs & mixed date formats** (`S1081`: `29/10/2019` vs. `2019-10-29`) normalized to ISO and deduplicated with dropped history logged.
- **Revised accounts** (`S1166` → `S1171` for FY `2021-22`) activating the latest filing while retaining superseded history and revision deltas.
- **Missing financial years** (FY `2020-21`) preserved explicitly as gap rows — never `0`, never interpolated, chart line broken cleanly.
- **Late/extended Accounts filing timing** (`S1129`, `+75 days` vs. company median cadence) noted neutrally without asserting a penalty (AGM date is absent).
- **Sparse Annual return coverage** (`3 of 9 FYs`), **same-day director turnover** (`S1130`/`S1131`), **ID-vs-date sequence inversions** (`S1190`, `S1130`, `S1131`), **implied share issue price ambiguity** (`S1077`: `₹300/share`), **shareholder jump** (`2 → 5`), **loss-year outliers**, and **derived Indian FYs** (`Calculated`).

## Documentation
- [Data Audit](docs/DATA_AUDIT.md) — Exact verified table of all **17** live findings from `src/core/auditors/` on `src/data/filings.json`.
- [Architecture](docs/ARCHITECTURE.md) — Pure-core pipeline diagram, strict module boundary rules, and edge-case design.
- [Decisions](docs/DECISIONS.md) — Key engineering, financial, and UX trade-offs.
- [Walkthrough](docs/WALKTHROUGH.md) — Plain-English 5-minute interview demo script.
- [Prompts](docs/PROMPTS.md) — Chronological prompt log of the build.

## Local Setup & Commands

```bash
npm install
npm run dev
```

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Start Vite development server |
| `npm run typecheck` | Run strict `tsc --noEmit` check |
| `npm test` | Run Vitest unit test suite |
| `npm run build` | Build static bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |

## Zero-Config Static Deployment
`vite.config.ts` sets `base: './'`, so the compiled `dist/` directory uses relative asset paths and deploys cleanly to any root domain or subpath:

- **Vercel:** Import repo → Framework **Vite**, Build command `npm run build`, Output directory `dist`.
- **Netlify:** Connect repo → Build command `npm run build`, Publish directory `dist`.
- **GitHub Pages:** Run `npm run build` and deploy `dist/` using `actions/upload-pages-artifact` + `actions/deploy-pages` (works identically at `https://<user>.github.io/<repo>/`).
