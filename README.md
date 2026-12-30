# Roots & Paths — Personal Financial Planner

A local-first 5-year personal financial planning web app built with **React 19, Vite, and TypeScript**. It offers both a calm, new-grad-friendly **Simple View** and a full two-sheet **Excel Workbook** mode with hover-over calculation formulas and CSV export.

## Features

### Simple View
- **Guided First-Run Onboarding**: 4-step question cards for pay & spending, savings & debt, plain-life risk & location context (`HCOL` / `MCOL` / `LCOL`), and primary goal, with inline jargon explainers.
- **1. Your Goal & Plan**: Goal pace check, exact required monthly & annual investment, prioritized *"Where Your Next Dollar Should Go"* waterfall, top moves to grow faster, and tailored risk warnings.
- **2. Future Tree**: Interactive SVG **Roots → Trunk → 5 Strategy Branches** visualization (*Steady Foundation*, *Tax-Advantaged Growth*, *Debt-Free Velocity*, *Property & Home Path*, *Growth Accelerator*) with dynamic **sub-decision forks** (e.g., *Buy in Year 2 vs. Year 4*, *Traditional vs. Roth 401(k)*, *All loans >4% vs. >8% APR*).
- **3. 5-Yr Simulator**: 60-month compounding & debt-amortization simulation with Bear/Base/Bull sensitivity band, inflation-adjusted (*Today's Dollars*) toggle, and a **Year 1–2 Market Crash (`-20%`)** stress test.
- **Edit My Details Drawer**: Slide-over editor for cash flow, assets, liabilities, risk profile, saved profiles, starter presets, and JSON import/export.

### Excel Workbook Mode
Toggle **`Simple View` | `Excel Workbook`** in the top bar:
- **Sheet 1 · Inputs**: Grid-lined `A..E` table of all financial, asset, liability, risk/geo, goal, and simulation parameters with inline editing and derived `=SUM` / Net Worth cells.
- **Sheet 2 · Simulation**: Switch between **Summarized View (Years 0–5)** and **Working View (Months 0–60)** with sticky headers, a live variables dock with real-time `Δ` impact tracking, an Excel **`fx` formula bar**, hover-over calculation formula popovers on every calculated cell, and **Export CSV**.

## Under-the-Hood Modeling
- Automatic federal, FICA, and geo-tier state tax estimation from gross salary (with manual take-home override).
- Traditional pre-tax 401(k) shelter vs. Roth growth, IRS contribution caps, and `0.55%/yr` taxable brokerage dividend/turnover tax drag.
- Risk-adjusted emergency buffer (3–9 months) factoring in age, income stability, household earners, dependents, cash-need horizon, and cost-of-living tier.
- Dollar-exact spreadsheet reconciliation (`Total Assets - Total Debt === Net Worth`).

## Automatic Local Persistence
All edits auto-save locally to browser `localStorage` (`roots_paths_planner_v1`) and sync to `.local-data/profiles.json` (gitignored) via the Vite dev server middleware (`/api/profiles`).

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (e.g., `http://localhost:5173`).

## Scripts

```bash
npm run dev      # Start local dev server with .local-data/profiles.json persistence
npm test         # Run Vitest unit tests
npm run build    # Typecheck and build production bundle
npm run preview  # Preview production build
```

## Project Structure

```text
src/
  components/
    workbook/       # ExcelWorkbook, InputsSheet, SimulationSheet, FormulaCell
    FinancialTree.tsx
    GoalAndInvestmentCard.tsx
    NetWorthSimulator.tsx
    OnboardingSetup.tsx
    InputsWorkspace.tsx
    EditDetailsDrawer.tsx
    InfoTip.tsx
  data/             # Starter presets
  engine/           # taxEstimator, riskProfile, simulator, goalPlanner, recommendations, treeBranches, workbookFormulas
    __tests__/      # Vitest unit tests
  state/            # usePlannerState (dual-layer persistence)
  styles/           # tokens.css & global.css
  types/            # TypeScript domain models
  utils/            # Formatting helpers
```
