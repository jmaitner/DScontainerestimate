# FBA Fulfillment Fee Estimator — Logic & Rate Card

Reusable logic for estimating Amazon **US** FBA **fulfillment** fees from an
item's package dimensions, weight, and selling price.

Implementation: [`src/lib/fbaFee.ts`](../src/lib/fbaFee.ts).

> **Referral fee:** the fulfillment fee is the pick/pack/ship charge **only**.
> It does **not** include the category referral fee (Toys & Games = 15%).
> `referralFee()` and `estimateTotalAmazonFee()` handle the referral separately
> so the two are never silently mixed.

---

## The calculation, step by step

### 1. Size tier (from physical dimensions + actual unit weight)

Sort the three dimensions descending → `longest ≥ median ≥ shortest`.
`lengthPlusGirth = longest + 2 × (median + shortest)`.
The item is the **first** tier whose every limit it satisfies:

| Tier | Longest | Median | Shortest | Unit weight | Extra |
|---|---|---|---|---|---|
| Small standard | ≤ 15 in | ≤ 12 in | ≤ 0.75 in | ≤ 1 lb | — |
| Large standard | ≤ 18 in | ≤ 14 in | ≤ 8 in | ≤ 20 lb | — |
| Large bulky | ≤ 59 in | ≤ 33 in | ≤ 33 in | ≤ 50 lb | length+girth ≤ 130 in |
| Oversize (XL+) | anything larger | | | | not auto-estimated |

Tier classification uses **actual** unit weight, not dimensional weight.

### 2. Dimensional weight

```
dimWeightLb = (L × W × H) / 139      // 139 = US divisor
```

### 3. Billable (shipping) weight

- **Small standard:** unit weight only — dimensional weight never applies.
- **All other tiers:** `max(unitWeight, dimWeight)`.

This is the single most important driver here: a **light but bulky box bills on
dimensional weight**. (Real example: a ~1 lb activity-set box measuring
4.7 × 12.6 × 9.4 in → dim weight ≈ 4.04 lb, so it is billed as a 4 lb item.)

### 4. Price band (2026 change)

2026 fulfillment fees are published in three **selling-price** bands (this is the
sale price, not your cost):

| Band | Selling price |
|---|---|
| `under10` | < $10 |
| `from10to50` | $10 – $50 (inclusive) |
| `over50` | > $50 |

If no price is supplied the estimator assumes `from10to50` and flags it.

### 5. Fee lookup (2026 US, NON-PEAK)

Pick the row by **billable weight**, the column by **price band**.
Peak (≈ Oct–Jan) rates are higher and are **not** modeled — add a parallel table
to `fbaFee.ts` if you need them.

**Small standard** (by unit weight, 2 oz intervals):

| Shipping weight | <$10 | $10–$50 | >$50 |
|---|---|---|---|
| ≤ 2 oz | 2.43 | 3.32 | 3.58 |
| ≤ 4 oz | 2.49 | 3.42 | 3.68 |
| ≤ 6 oz | 2.56 | 3.45 | 3.71 |
| ≤ 8 oz | 2.66 | 3.54 | 3.80 |
| ≤ 10 oz | 2.77 | 3.68 | 3.94 |
| ≤ 12 oz | 2.82 | 3.78 | 4.04 |
| ≤ 14 oz | 2.92 | 3.91 | 4.17 |
| ≤ 16 oz | 2.95 | 3.96 | 4.22 |

**Large standard** (by billable weight, 4 oz intervals):

| Shipping weight | <$10 | $10–$50 | >$50 |
|---|---|---|---|
| ≤ 4 oz | 2.91 | 3.73 | 3.99 |
| ≤ 8 oz | 3.13 | 3.95 | 4.21 |
| ≤ 12 oz | 3.38 | 4.20 | 4.46 |
| ≤ 16 oz | 3.78 | 4.60 | 4.86 |
| ≤ 1.25 lb | 4.22 | 5.04 | 5.30 |
| ≤ 1.5 lb | 4.60 | 5.42 | 5.68 |
| ≤ 1.75 lb | 4.75 | 5.57 | 5.83 |
| ≤ 2 lb | 5.00 | 5.82 | 6.08 |
| ≤ 2.25 lb | 5.10 | 5.92 | 6.18 |
| ≤ 2.5 lb | 5.28 | 6.10 | 6.36 |
| ≤ 2.75 lb | 5.44 | 6.26 | 6.52 |
| ≤ 3 lb | 5.85 | 6.67 | 6.93 |
| 3+ lb to 20 lb | 6.15 | 6.97 | 7.23 | **+ $0.08 per 4 oz above 3 lb** |

**Large bulky** (0–50 lb, no price bands):

```
fee = 9.66 + 0.38 × ceil(billableLb - 1)     // first lb included, then per-lb
```

**Oversize (XL+):** returns `null` — calculate manually in Seller Central.

---

## Usage

```ts
import { estimateFbaFulfillmentFee, estimateTotalAmazonFee } from "./lib/fbaFee";

// Fulfillment fee only (what you typically want for a clean FBA-cost input):
const est = estimateFbaFulfillmentFee({
  lengthIn: 4.72, widthIn: 12.6, heightIn: 9.45,
  weightLb: 0.98, sellPrice: 19.99,
});
// est.fulfillmentFee → 7.37
// est.sizeTier → "largeStandard"
// est.billableWeightLb → 4.05   (billed on dim weight, not 0.98 lb actual)
// est.notes → ["Billed on dimensional weight (4.05 lb), not actual weight (0.98 lb)."]

// Fulfillment + 15% referral, if you want the all-in Amazon take:
const all = estimateTotalAmazonFee({ /* …same input… */ }, 15);
// all.fulfillment.fulfillmentFee, all.referral, all.total
```

### Wiring into the profitability calc

`Item.fbaCost` in [`src/lib/calc.ts`](../src/lib/calc.ts) is currently a manual
input documented as "already includes the 15% referral fee + fulfillment." Two
ways to use this estimator:

- **Fulfillment-only model (recommended):** feed `estimateFbaFulfillmentFee(...)`
  as the FBA cost and account for the 15% referral as its own line, OR
- **All-in model:** feed `estimateTotalAmazonFee(...).total` to keep `fbaCost`'s
  current "fulfillment + referral" meaning.

Pick one and keep it consistent so referral is never double-counted.

---

## Caveats

- **Estimates, not invoices.** Amazon re-measures every unit in the fulfillment
  center and bills on **its** measured dimensions/weight, which differ if real
  packaging differs from the dimensions you fed in.
- **Non-peak only.** Peak-season rates (≈ Oct–Jan) are higher.
- **US only.** Other marketplaces use different divisors, tiers, and rate cards.
- **Rates change.** This is the 2026 card; revisit `fbaFee.ts` when Amazon
  publishes a new one. All numbers live in that one file for easy updating.

### Sources

- Goat Consulting — 2026 US FBA fee rate card
- AMZ Prep — 2026 FBA fees breakdown (size tiers, dimensional weight, bulky/XL)
- Toucan Advisors — standard size-tier dimensions
- Amazon Seller Central — FBA fulfillment fee & product size tier help pages
