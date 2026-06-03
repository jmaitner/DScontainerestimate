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
| fba cost | **manual** — already includes the 15% referral fee + fulfillment |
| tariff % | optional; overrides the global tariff % for that row |
| length / width / height (in) | optional; enables the freight step |
| weight (lb) | optional |
| quantity | units in the shipment; used by the freight step |

### 2. Per-item profitability
For each row:

```
sale price   = MSRP or current retail   (toggle in Factors)
tariff        = (row tariff % or global %) × cost
freight       = freight % × cost          (Phase-1 estimate, editable)
landed cost   = cost + tariff + freight
profit/unit   = sale price − fba cost − landed cost
margin %      = profit / sale price
roi %         = profit / landed cost
```

Rows missing a required field (price, cost, or FBA cost) are flagged amber and excluded from totals. Results export to CSV.

### 3. Container / freight estimate (optional)
For rows that have dimensions + quantity, allocates real freight two ways:

- **Split a container bill** — enter the total freight you paid; it's divided across items by each item's share of total volume (CBM). This is the "audit" method to calibrate the flat % above.
- **Per-CBM rate** — enter a forwarder's $/CBM rate; freight = item CBM × rate. Good for forecasting before you ship.

CBM per unit = L × W × H (inches) converted to cubic meters. Apply the result back to the profitability table to replace the %-of-cost estimate with actual freight.

## Settings (the "factors")
- **Profit driver** — MSRP vs current retail
- **Global tariff %** — default applied to any row without its own tariff %
- **Freight % of cost** — the Phase-1 freight estimate (default 10%)
- **Container size / capacity** — 20-ft (~28 CBM), 40-ft (~56), 40-ft HC (~58)

## Tech
Vite + React + TypeScript + Tailwind. CSV via PapaParse. No backend.

## Roadmap ideas
- Save/recall factor presets
- Bulk multi-shipment handling
- Auto small-item (5%) / big-item (10%) freight tiers once a dimension threshold is calibrated from real container audits
