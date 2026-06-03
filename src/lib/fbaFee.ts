// ---------------------------------------------------------------------------
// FBA fee estimator — estimate Amazon US FBA fulfillment fees from an item's
// package dimensions, weight, and selling price.
//
// Scope: this computes the FULFILLMENT fee only (Amazon's pick / pack / ship
// charge). It does NOT include the category referral fee. Use
// `referralFee()` separately if you want the referral fee, and
// `estimateTotalAmazonFee()` if you want fulfillment + referral combined.
//
// Rate card: official Amazon 2026 US FBA rate card, NON-PEAK (standard) rates.
// Holiday peak (roughly Oct–Jan) rates are higher and are intentionally not
// modeled here — see docs/FBA_FEE_LOGIC.md to add a peak table.
//
// All dimensions are in inches, weight in pounds, money in USD.
// ---------------------------------------------------------------------------

/** Amazon US product size tiers (the subset relevant to most toy/consumer SKUs). */
export type SizeTier =
  | "smallStandard"
  | "largeStandard"
  | "largeBulky"
  | "oversize"; // extra-large / anything past large bulky — needs manual handling here

/**
 * 2026 fulfillment fees are published in three selling-price bands. The band is
 * chosen from the item's selling price, NOT its cost.
 */
export type PriceBand = "under10" | "from10to50" | "over50";

export interface Dimensions {
  lengthIn: number;
  widthIn: number;
  heightIn: number;
}

export interface FbaFeeInput extends Dimensions {
  /** Actual unit weight of the packaged item, in pounds. */
  weightLb: number;
  /**
   * Estimated selling price (USD). Drives the price band. If omitted, the
   * estimator assumes the middle band ($10–$50) and flags it in `notes`.
   */
  sellPrice?: number | null;
}

export interface FbaFeeEstimate {
  /** The fulfillment fee in USD, or null when the item can't be auto-estimated. */
  fulfillmentFee: number | null;
  sizeTier: SizeTier;
  priceBand: PriceBand;
  /** Dimensional weight in lb = (L × W × H) / 139. */
  dimWeightLb: number;
  /** Weight the fee is actually charged on (greater of unit vs. dim, per tier rules). */
  billableWeightLb: number;
  /** Human-readable explanations / caveats for this estimate. */
  notes: string[];
}

// --- Constants -------------------------------------------------------------

/** US dimensional-weight divisor (cubic inches per pound). */
export const DIM_DIVISOR = 139;

/**
 * Size-tier limits. An item belongs to the first tier whose every limit it
 * satisfies. `longest`/`median`/`shortest` are the item's three dimensions
 * sorted descending; `lengthPlusGirth` = longest + 2 × (median + shortest).
 */
export const SIZE_TIER_LIMITS = {
  smallStandard: { longest: 15, median: 12, shortest: 0.75, weightLb: 1 },
  largeStandard: { longest: 18, median: 14, shortest: 8, weightLb: 20 },
  largeBulky: { longest: 59, median: 33, shortest: 33, lengthPlusGirth: 130, weightLb: 50 },
} as const;

const BAND_INDEX: Record<PriceBand, 0 | 1 | 2> = { under10: 0, from10to50: 1, over50: 2 };

/**
 * Small-standard fulfillment fees, measured in 2 oz weight intervals.
 * Tuple order is [under10, from10to50, over50]. `maxOz` is the inclusive upper
 * bound of the band; weight is the unit weight (small standard ignores dim weight).
 */
const SMALL_STANDARD: { maxOz: number; fees: [number, number, number] }[] = [
  { maxOz: 2, fees: [2.43, 3.32, 3.58] },
  { maxOz: 4, fees: [2.49, 3.42, 3.68] },
  { maxOz: 6, fees: [2.56, 3.45, 3.71] },
  { maxOz: 8, fees: [2.66, 3.54, 3.8] },
  { maxOz: 10, fees: [2.77, 3.68, 3.94] },
  { maxOz: 12, fees: [2.82, 3.78, 4.04] },
  { maxOz: 14, fees: [2.92, 3.91, 4.17] },
  { maxOz: 16, fees: [2.95, 3.96, 4.22] },
];

/**
 * Large-standard fulfillment fees up to 3 lb, measured in 4 oz / 0.25 lb
 * intervals. `maxLb` is the inclusive upper bound (in lb) of the band.
 */
const LARGE_STANDARD: { maxLb: number; fees: [number, number, number] }[] = [
  { maxLb: 0.25, fees: [2.91, 3.73, 3.99] },
  { maxLb: 0.5, fees: [3.13, 3.95, 4.21] },
  { maxLb: 0.75, fees: [3.38, 4.2, 4.46] },
  { maxLb: 1.0, fees: [3.78, 4.6, 4.86] },
  { maxLb: 1.25, fees: [4.22, 5.04, 5.3] },
  { maxLb: 1.5, fees: [4.6, 5.42, 5.68] },
  { maxLb: 1.75, fees: [4.75, 5.57, 5.83] },
  { maxLb: 2.0, fees: [5.0, 5.82, 6.08] },
  { maxLb: 2.25, fees: [5.1, 5.92, 6.18] },
  { maxLb: 2.5, fees: [5.28, 6.1, 6.36] },
  { maxLb: 2.75, fees: [5.44, 6.26, 6.52] },
  { maxLb: 3.0, fees: [5.85, 6.67, 6.93] },
];

/** Large standard above 3 lb: base fee at 3 lb, then a surcharge per 4 oz interval. */
const LARGE_STANDARD_3LB_BASE: [number, number, number] = [6.15, 6.97, 7.23];
const LARGE_STANDARD_OVER_3LB_PER_INTERVAL = 0.08; // per 4 oz (0.25 lb) above 3 lb

/** Large bulky (0–50 lb): base fee for the first lb, then a per-lb surcharge. No price bands. */
const LARGE_BULKY_BASE = 9.66; // covers the first 1 lb
const LARGE_BULKY_PER_LB = 0.38; // per 1 lb interval above the first lb

/** Default category referral rate (Toys & Games = 15%). Override per category as needed. */
export const DEFAULT_REFERRAL_PCT = 15;

// --- Core helpers ----------------------------------------------------------

/** Dimensional weight in pounds = (L × W × H) / 139. */
export function dimensionalWeightLb(d: Dimensions): number {
  return (d.lengthIn * d.widthIn * d.heightIn) / DIM_DIVISOR;
}

/** Selling price → price band. Boundaries: < $10, $10–$50 inclusive, > $50. */
export function priceBand(sellPrice: number | null | undefined): PriceBand {
  if (sellPrice == null) return "from10to50"; // assumed middle band
  if (sellPrice < 10) return "under10";
  if (sellPrice > 50) return "over50";
  return "from10to50";
}

/**
 * Classify the size tier from physical dimensions and ACTUAL unit weight.
 * Tier classification uses unit weight (not dimensional weight); dimensional
 * weight only affects which fee row is billed within a tier.
 */
export function classifySizeTier(d: Dimensions, weightLb: number): SizeTier {
  const [longest, median, shortest] = [d.lengthIn, d.widthIn, d.heightIn].sort((a, b) => b - a);
  const lengthPlusGirth = longest + 2 * (median + shortest);
  const t = SIZE_TIER_LIMITS;

  if (longest <= t.smallStandard.longest && median <= t.smallStandard.median &&
      shortest <= t.smallStandard.shortest && weightLb <= t.smallStandard.weightLb) {
    return "smallStandard";
  }
  if (longest <= t.largeStandard.longest && median <= t.largeStandard.median &&
      shortest <= t.largeStandard.shortest && weightLb <= t.largeStandard.weightLb) {
    return "largeStandard";
  }
  if (longest <= t.largeBulky.longest && median <= t.largeBulky.median &&
      shortest <= t.largeBulky.shortest && lengthPlusGirth <= t.largeBulky.lengthPlusGirth &&
      weightLb <= t.largeBulky.weightLb) {
    return "largeBulky";
  }
  return "oversize";
}

/**
 * Billable (shipping) weight in pounds.
 * - Small standard: unit weight only (dimensional weight never applies).
 * - Everything else: the GREATER of unit weight or dimensional weight.
 */
export function billableWeightLb(tier: SizeTier, weightLb: number, d: Dimensions): number {
  if (tier === "smallStandard") return weightLb;
  return Math.max(weightLb, dimensionalWeightLb(d));
}

// --- Fee lookups -----------------------------------------------------------

function smallStandardFee(weightLb: number, band: PriceBand): number {
  const oz = weightLb * 16;
  const i = BAND_INDEX[band];
  for (const row of SMALL_STANDARD) if (oz <= row.maxOz) return row.fees[i];
  return SMALL_STANDARD[SMALL_STANDARD.length - 1].fees[i];
}

function largeStandardFee(shipLb: number, band: PriceBand): number {
  const i = BAND_INDEX[band];
  for (const row of LARGE_STANDARD) if (shipLb <= row.maxLb) return row.fees[i];
  // Above 3 lb: base + surcharge per 4 oz (0.25 lb) interval over 3 lb.
  const over = shipLb - 3;
  const intervals = over > 0 ? Math.ceil(over / 0.25) : 0;
  return round2(LARGE_STANDARD_3LB_BASE[i] + intervals * LARGE_STANDARD_OVER_3LB_PER_INTERVAL);
}

function largeBulkyFee(shipLb: number): number {
  const over = Math.max(0, shipLb - 1);
  const intervals = over > 0 ? Math.ceil(over) : 0; // per 1 lb interval above the first lb
  return round2(LARGE_BULKY_BASE + intervals * LARGE_BULKY_PER_LB);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// --- Public API ------------------------------------------------------------

/**
 * Estimate the Amazon US FBA fulfillment fee for one item.
 * Returns `fulfillmentFee: null` for the `oversize` tier (extra-large), which
 * needs manual handling / a peak-or-XL rate table not modeled here.
 */
export function estimateFbaFulfillmentFee(input: FbaFeeInput): FbaFeeEstimate {
  const d: Dimensions = { lengthIn: input.lengthIn, widthIn: input.widthIn, heightIn: input.heightIn };
  const notes: string[] = [];

  const tier = classifySizeTier(d, input.weightLb);
  const band = priceBand(input.sellPrice);
  const dimWeightLb = round2(dimensionalWeightLb(d));
  const billable = round2(billableWeightLb(tier, input.weightLb, d));

  if (input.sellPrice == null) {
    notes.push("No selling price given — assumed $10–$50 band. Provide price for an exact fee.");
  }
  if (tier !== "smallStandard" && dimWeightLb > input.weightLb) {
    notes.push(
      `Billed on dimensional weight (${dimWeightLb} lb), not actual weight (${round2(input.weightLb)} lb).`,
    );
  }

  let fulfillmentFee: number | null;
  switch (tier) {
    case "smallStandard":
      fulfillmentFee = smallStandardFee(billable, band);
      break;
    case "largeStandard":
      fulfillmentFee = largeStandardFee(billable, band);
      break;
    case "largeBulky":
      fulfillmentFee = largeBulkyFee(billable);
      notes.push("Large bulky tier has no price bands — fee is the same at any price.");
      break;
    default:
      fulfillmentFee = null;
      notes.push("Oversize (extra-large) — not auto-estimated. Calculate manually in Seller Central.");
  }

  return { fulfillmentFee, sizeTier: tier, priceBand: band, dimWeightLb, billableWeightLb: billable, notes };
}

/** Category referral fee (USD). Defaults to 15% (Toys & Games). */
export function referralFee(sellPrice: number, referralPct: number = DEFAULT_REFERRAL_PCT): number {
  return round2((referralPct / 100) * sellPrice);
}

/**
 * Total Amazon fee = fulfillment + referral. Returns null fulfillment when the
 * item can't be auto-estimated; referral is still computed from the price.
 */
export function estimateTotalAmazonFee(
  input: FbaFeeInput,
  referralPct: number = DEFAULT_REFERRAL_PCT,
): { fulfillment: FbaFeeEstimate; referral: number | null; total: number | null } {
  const fulfillment = estimateFbaFulfillmentFee(input);
  const referral = input.sellPrice != null ? referralFee(input.sellPrice, referralPct) : null;
  const total =
    fulfillment.fulfillmentFee != null && referral != null
      ? round2(fulfillment.fulfillmentFee + referral)
      : null;
  return { fulfillment, referral, total };
}
