# DS Calc

A browser-based tool for figuring out **per-item profitability** on imported / Amazon FBA products, plus a **container freight estimator**. Upload a CSV of your items, see profitability instantly, export the results, then optionally estimate real freight from dimensions and quantities.

Everything runs in the browser — no server, no data leaves the machine.

## Run it

```bash
npm install
npm run dev      # local dev server (http://localhost:5180)
npm run build    # production build into dist/ (static — host anywhere)
```

`dist/` is a static site; deploy to GitHub Pages, Cloudflare Pages, Netlify, etc.

## How it works

### 1. Upload
Download the CSV template (button in the app), fill it in, and upload it back. Recognised columns (header spelling is flexible, extra columns are ignored):

| Column | Notes |
|---|---|
| item name | |
| asin/sku | |
| msrp | one of the two price columns |
| current retail | one of the two price columns |
| cost | your FOB / landed-in cost |
| referral % | optional; overrides the global referral % (default 15%) for that row |
| tariff % | optional; overrides the global tariff % for that row |
| length / width / height (in) | **needed** to estimate the FBA fulfillment fee + for freight |
| weight (lb) | **needed** to estimate the FBA fulfillment fee |
| quantity | units in the shipment; used by the freight step |
| fba fee override | optional; your **actual** FBA fulfillment fee. Blank = use the estimate; a value overrides it. Also the way to cost oversize items (which can't be auto-estimated). |

> The Amazon **FBA fee is now calculated**, not entered. Fulfillment is estimated
> from dimensions + weight + price (2026 US **non-peak** rate card; see
> [docs/FBA_FEE_LOGIC.md](docs/FBA_FEE_LOGIC.md)) and the referral is `referral % × sale price`.
> Both are shown separately and summed into the profit calc.

### 2. Per-item profitability
For each row:

```
sale price    = MSRP or current retail        (toggle in Factors)
fulfillment   = FBA estimate from dims+weight+price  (or fba fee override)
referral      = (row referral % or global %) × sale price
amazon fees   = fulfillment + referral
tariff        = (row tariff % or global %) × cost
freight       = freight % × cost               (Phase-1 estimate, editable)
landed cost   = cost + tariff + freight
profit/unit   = sale price − amazon fees − landed cost
margin %      = profit / sale price
roi %         = profit / landed cost
```

Rows missing a required field (price, cost, or dimensions/weight for the FBA fee) are flagged amber and excluded from totals. Oversize items can't be auto-estimated — fill the `fba fee override` column for those. Results export to CSV (including size tier, billable weight, and the separated fulfillment/referral fees).

**Editable cells:** Sale price, Cost, and Freight are editable directly in the results table — type to override the auto value (cost edits re-drive tariff and the %-of-cost freight), clear a cell to revert. Edits persist for the session and are captured in the export (`cost used $`, `sale price used`, `freight $`); a refresh, new upload, or the **Reset adjustments** button puts everything back to auto.

### 3. Container / freight estimate (optional)
For rows that have dimensions + quantity, allocates real freight two ways:

- **Split a container bill** — enter the total freight you paid; it's divided across items by each item's share of total volume (CBM). This is the "audit" method to calibrate the flat % above.
- **Per-CBM rate** — enter a forwarder's $/CBM rate; freight = item CBM × rate. Good for forecasting before you ship.

CBM per unit = L × W × H (inches) converted to cubic meters. Apply the result back to the profitability table to replace the %-of-cost estimate with actual freight.

## Settings (the "factors")
- **Profit driver** — MSRP vs current retail
- **Global referral %** — Amazon category referral fee (default 15%, Toys & Games); per-row overridable
- **Global tariff %** — default applied to any row without its own tariff %
- **Freight % of cost** — the Phase-1 freight estimate (default 10%)
- **Container size / capacity** — 20-ft (~28 CBM), 40-ft (~56), 40-ft HC (~58)

## Tech
Vite + React + TypeScript + Tailwind. CSV via PapaParse. No backend.

## Roadmap ideas
- Save/recall factor presets
- Bulk multi-shipment handling
- Auto small-item (5%) / big-item (10%) freight tiers once a dimension threshold is calibrated from real container audits
