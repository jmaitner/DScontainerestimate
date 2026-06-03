// ---------------------------------------------------------------------------
// DS Calc — core types and profitability math.
// All money is USD. Dimensions are entered in inches, weight in pounds.
// Amazon FBA fees (fulfillment + referral) are estimated from dimensions,
// weight, and sale price via ./fbaFee (2026 US non-peak rate card).
// ---------------------------------------------------------------------------

import { estimateFbaFulfillmentFee, referralFee, type SizeTier } from "./fbaFee";

/** One row as parsed from the uploaded CSV. Numeric fields are null when blank. */
export interface Item {
  itemName: string;
  asinSku: string;
  msrp: number | null;
  currentRetail: number | null;
  cost: number | null;
  /** Optional per-item referral %. When null, the global referral % is used. */
  referralPct: number | null;
  /**
   * Optional ACTUAL FBA fulfillment fee (USD). The estimator is only a backup:
   * when this is provided it is used as-is (override); when blank, the
   * fulfillment fee is estimated from dimensions/weight/price. Also the way to
   * cost oversize items, which the estimator can't auto-classify.
   */
  fbaFeeOverride: number | null;
  /** Optional per-item tariff %. When null, the global tariff % is used. */
  tariffPct: number | null;
  lengthIn: number | null;
  widthIn: number | null;
  heightIn: number | null;
  weightLb: number | null;
  /** Units in this shipment — used by the container/freight step. */
  quantity: number | null;
}

export type ProfitDriver = "msrp" | "currentRetail";

export interface Settings {
  /** Which price column drives the profit calc. */
  profitDriver: ProfitDriver;
  /** Global tariff %, applied to cost unless a row overrides it. */
  globalTariffPct: number;
  /** Freight estimate as a % of cost (the simple Phase-1 default). */
  freightPctOfCost: number;
  /** Global Amazon referral %, applied to sale price unless a row overrides it. */
  globalReferralPct: number;
}

export const DEFAULT_SETTINGS: Settings = {
  profitDriver: "currentRetail",
  globalTariffPct: 0,
  freightPctOfCost: 10,
  globalReferralPct: 15, // Toys & Games default; override per row/category as needed
};

/** A computed profitability result for one item. */
export interface ItemResult {
  item: Item;
  /** Sale price actually used (override if set, else per the profitDriver setting). */
  salePrice: number | null;
  /** Cost actually used (override if set, else the uploaded cost). */
  costUsed: number | null;
  /** Estimated (or overridden) FBA fulfillment fee. */
  fulfillmentFee: number | null;
  /** Whether the fulfillment fee came from a manual override rather than the estimator. */
  fulfillmentOverridden: boolean;
  /** Amazon category referral fee = referral % × sale price. */
  referral: number | null;
  /** Total Amazon take = fulfillment + referral. */
  totalAmazonFee: number | null;
  /** Estimated FBA size tier (null when an override is used without dims). */
  sizeTier: SizeTier | null;
  /** Weight the fulfillment fee is billed on (greater of actual vs. dimensional). */
  billableWeightLb: number | null;
  /** Notes/caveats from the FBA estimate (e.g. billed on dim weight, oversize). */
  fbaNotes: string[];
  tariff: number | null;
  freight: number | null;
  landedCost: number | null;
  profit: number | null;
  marginPct: number | null;
  roiPct: number | null;
  /** True when every input needed for a full calc is present. */
  complete: boolean;
  /** Human-readable reasons a row could not be fully calculated. */
  issues: string[];
}

/** Cubic meters for a single unit, from inch dimensions. 1 in = 0.0254 m. */
export function cbmPerUnit(item: Pick<Item, "lengthIn" | "widthIn" | "heightIn">): number | null {
  const { lengthIn, widthIn, heightIn } = item;
  if (lengthIn == null || widthIn == null || heightIn == null) return null;
  const IN3_TO_M3 = 0.0254 ** 3; // 0.000016387064
  return lengthIn * widthIn * heightIn * IN3_TO_M3;
}

/** Whether a row has the dimensions needed for the container/freight step. */
export function hasDimensions(item: Item): boolean {
  return cbmPerUnit(item) != null;
}

/**
 * Manual, session-only overrides for a single row. Any field left undefined
 * falls back to the uploaded / auto-calculated value. These do not mutate the
 * uploaded item — they're applied at calc time and reset on reload/new upload.
 */
export interface ComputeOverrides {
  /** Override the sale price driving profit (and the FBA price band / referral). */
  salePrice?: number | null;
  /** Override the item cost (also re-drives tariff and the %-of-cost freight). */
  cost?: number | null;
  /** Override freight per unit (USD) — from the container step or a manual edit. */
  freight?: number | null;
}

/**
 * Compute profitability for one item. `overrides` lets the UI replace sale
 * price, cost, and/or freight per row without changing the uploaded data.
 */
export function computeItem(
  item: Item,
  settings: Settings,
  overrides: ComputeOverrides = {},
): ItemResult {
  const issues: string[] = [];

  const salePrice =
    overrides.salePrice != null
      ? overrides.salePrice
      : settings.profitDriver === "msrp"
        ? item.msrp
        : item.currentRetail;
  if (salePrice == null) {
    issues.push(
      `Missing ${settings.profitDriver === "msrp" ? "MSRP" : "current retail"} (the price driving profit)`,
    );
  }

  const cost = overrides.cost != null ? overrides.cost : item.cost;
  if (cost == null) issues.push("Missing cost");

  // --- Amazon fees: fulfillment (estimated or overridden) + referral --------
  const hasDims = item.lengthIn != null && item.widthIn != null && item.heightIn != null;
  const fbaNotes: string[] = [];
  let fulfillmentFee: number | null = null;
  let fulfillmentOverridden = false;
  let sizeTier: SizeTier | null = null;
  let billableWeightLb: number | null = null;

  if (item.fbaFeeOverride != null) {
    fulfillmentFee = item.fbaFeeOverride;
    fulfillmentOverridden = true;
  } else if (hasDims && item.weightLb != null) {
    const est = estimateFbaFulfillmentFee({
      lengthIn: item.lengthIn!,
      widthIn: item.widthIn!,
      heightIn: item.heightIn!,
      weightLb: item.weightLb,
      sellPrice: salePrice,
    });
    fulfillmentFee = est.fulfillmentFee;
    sizeTier = est.sizeTier;
    billableWeightLb = est.billableWeightLb;
    fbaNotes.push(...est.notes);
    if (fulfillmentFee == null) {
      issues.push("Oversize — enter a fulfillment fee in the 'fba fee override' column");
    }
  } else {
    issues.push(
      "Add dimensions + weight to estimate the FBA fee, or enter the actual fee in 'fba fee override'",
    );
  }

  const effectiveReferralPct = item.referralPct ?? settings.globalReferralPct;
  const referral = salePrice == null ? null : referralFee(salePrice, effectiveReferralPct);

  const totalAmazonFee =
    fulfillmentFee == null || referral == null ? null : fulfillmentFee + referral;

  const effectiveTariffPct = item.tariffPct ?? settings.globalTariffPct;
  const tariff = cost == null ? null : (effectiveTariffPct / 100) * cost;

  let freight: number | null;
  if (overrides.freight != null) {
    freight = overrides.freight;
  } else if (cost == null) {
    freight = null;
  } else {
    freight = (settings.freightPctOfCost / 100) * cost;
  }

  const landedCost =
    cost == null || tariff == null || freight == null ? null : cost + tariff + freight;

  const profit =
    salePrice == null || totalAmazonFee == null || landedCost == null
      ? null
      : salePrice - totalAmazonFee - landedCost;

  const marginPct =
    profit == null || salePrice == null || salePrice === 0 ? null : (profit / salePrice) * 100;

  // ROI is measured against landed cost — the capital you put in to land the unit.
  const roiPct =
    profit == null || landedCost == null || landedCost === 0 ? null : (profit / landedCost) * 100;

  return {
    item,
    salePrice,
    costUsed: cost,
    fulfillmentFee,
    fulfillmentOverridden,
    referral,
    totalAmazonFee,
    sizeTier,
    billableWeightLb,
    fbaNotes,
    tariff,
    freight,
    landedCost,
    profit,
    marginPct,
    roiPct,
    complete: issues.length === 0,
    issues,
  };
}

export interface Totals {
  rows: number;
  completeRows: number;
  /** Mean profit per single unit across complete rows. */
  avgProfitPerUnit: number | null;
  /**
   * True total profit = Σ (profit/unit × quantity) over complete rows that have
   * a quantity. Null when no complete row has a quantity (so we don't pretend).
   */
  totalProfitAllUnits: number | null;
  /** Total units summed into totalProfitAllUnits. */
  unitsCounted: number;
  /** How many complete rows had a quantity (vs. completeRows total). */
  rowsWithQty: number;
  avgMarginPct: number | null;
}

export function summarize(results: ItemResult[]): Totals {
  const complete = results.filter((r) => r.complete && r.profit != null);

  const avgProfitPerUnit =
    complete.length === 0
      ? null
      : complete.reduce((s, r) => s + (r.profit ?? 0), 0) / complete.length;

  const withQty = complete.filter((r) => r.item.quantity != null && r.item.quantity > 0);
  const unitsCounted = withQty.reduce((s, r) => s + (r.item.quantity as number), 0);
  const totalProfitAllUnits =
    withQty.length === 0
      ? null
      : withQty.reduce((s, r) => s + (r.profit ?? 0) * (r.item.quantity as number), 0);

  const margins = complete.map((r) => r.marginPct).filter((m): m is number => m != null);
  const avgMarginPct =
    margins.length === 0 ? null : margins.reduce((s, m) => s + m, 0) / margins.length;

  return {
    rows: results.length,
    completeRows: complete.length,
    avgProfitPerUnit,
    totalProfitAllUnits,
    unitsCounted,
    rowsWithQty: withQty.length,
    avgMarginPct,
  };
}

// --- Container / freight estimate -----------------------------------------

export type FreightMode = "perCbmRate" | "splitContainer";

/** Usable CBM defaults per container type (practical loaded volume, editable in UI). */
export const CONTAINER_CAPACITY_CBM: Record<string, number> = {
  "20ft": 28,
  "40ft": 56,
  "40hc": 58,
};

export interface ContainerSettings {
  mode: FreightMode;
  /** perCbmRate mode: USD charged per CBM by the forwarder. */
  ratePerCbm: number;
  /** splitContainer mode: total freight invoice for the whole container. */
  containerCost: number;
  /** Selected container size key (for capacity / utilization display). */
  containerSize: string;
  /** Usable capacity in CBM (defaults from the size, editable). */
  capacityCbm: number;
}

export const DEFAULT_CONTAINER_SETTINGS: ContainerSettings = {
  mode: "splitContainer",
  ratePerCbm: 0,
  containerCost: 0,
  containerSize: "40hc",
  capacityCbm: CONTAINER_CAPACITY_CBM["40hc"],
};

export interface FreightLine {
  item: Item;
  cbmEach: number;
  totalCbm: number;
  /** Freight allocated to this line's units, total. */
  freightTotal: number;
  /** Freight per single unit — feeds back into the profitability recalc. */
  freightPerUnit: number;
}

export interface FreightResult {
  lines: FreightLine[];
  /** Rows skipped because they lacked dimensions or quantity. */
  skipped: Item[];
  totalCbm: number;
  utilizationPct: number | null;
  totalFreight: number;
}

/**
 * Allocate freight across items that have dimensions + quantity.
 * - perCbmRate: freight = item CBM × rate.
 * - splitContainer: the full container cost is shared by each line's volume share
 *   of everything loaded (the "audit" approach — splits the real invoice you paid).
 */
export function computeFreight(items: Item[], cfg: ContainerSettings): FreightResult {
  const eligible: { item: Item; cbmEach: number; qty: number; totalCbm: number }[] = [];
  const skipped: Item[] = [];

  for (const item of items) {
    const cbmEach = cbmPerUnit(item);
    const qty = item.quantity;
    if (cbmEach == null || qty == null || qty <= 0) {
      skipped.push(item);
      continue;
    }
    eligible.push({ item, cbmEach, qty, totalCbm: cbmEach * qty });
  }

  const totalCbm = eligible.reduce((s, e) => s + e.totalCbm, 0);

  const lines: FreightLine[] = eligible.map((e) => {
    let freightTotal: number;
    if (cfg.mode === "perCbmRate") {
      freightTotal = e.totalCbm * cfg.ratePerCbm;
    } else {
      const share = totalCbm === 0 ? 0 : e.totalCbm / totalCbm;
      freightTotal = cfg.containerCost * share;
    }
    return {
      item: e.item,
      cbmEach: e.cbmEach,
      totalCbm: e.totalCbm,
      freightTotal,
      freightPerUnit: e.qty === 0 ? 0 : freightTotal / e.qty,
    };
  });

  const totalFreight = lines.reduce((s, l) => s + l.freightTotal, 0);
  const utilizationPct =
    cfg.capacityCbm > 0 ? (totalCbm / cfg.capacityCbm) * 100 : null;

  return { lines, skipped, totalCbm, utilizationPct, totalFreight };
}
