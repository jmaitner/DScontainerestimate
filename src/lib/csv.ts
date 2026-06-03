import Papa from "papaparse";
import type { Item, ItemResult } from "./calc";

// Canonical column headers used in the template and matched on upload.
// Note: dimensions + weight are needed to estimate the FBA fulfillment fee.
// "referral %" and "fba fee override" are optional (blank for most rows).
export const TEMPLATE_HEADERS = [
  "item name",
  "asin/sku",
  "msrp",
  "current retail",
  "cost",
  "referral %",
  "tariff %",
  "length (in)",
  "width (in)",
  "height (in)",
  "weight (lb)",
  "quantity",
  "fba fee override",
] as const;

// Aliases let us accept slightly different header spellings on upload.
const HEADER_ALIASES: Record<string, string[]> = {
  itemName: ["item name", "item", "name", "product", "title"],
  asinSku: ["asin/sku", "asin", "sku", "asin sku"],
  msrp: ["msrp"],
  currentRetail: ["current retail", "retail", "current price", "sale price", "price"],
  cost: ["cost", "fob", "fob cost", "our cost", "unit cost"],
  referralPct: ["referral %", "referral", "referral pct", "referral fee %"],
  tariffPct: ["tariff %", "tariff", "tariff pct", "duty", "duty %"],
  lengthIn: ["length (in)", "length", "length in", "l"],
  widthIn: ["width (in)", "width", "width in", "w"],
  heightIn: ["height (in)", "height", "height in", "h"],
  weightLb: ["weight (lb)", "weight", "weight lb", "lbs"],
  quantity: ["quantity", "qty", "units", "count"],
  fbaFeeOverride: [
    "fba fee override",
    "fba override",
    "fulfillment fee override",
    "manual fba fee",
  ],
};

function normalize(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Parse a number from a CSV cell; returns null for blank/non-numeric. */
function num(value: unknown): number | null {
  if (value == null) return null;
  const s = String(value).trim().replace(/[$,%\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface ParseResult {
  items: Item[];
  /** Headers in the file that we did not recognise (informational). */
  unknownHeaders: string[];
  rowCount: number;
}

export function parseCsv(text: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
  });

  const rows = parsed.data ?? [];
  const fileHeaders = (parsed.meta.fields ?? []).map((f) => f);

  // Build a map from our field name -> the actual header present in the file.
  const fieldToHeader: Partial<Record<keyof Item, string>> = {};
  const matchedHeaders = new Set<string>();
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [keyof Item, string[]][]) {
    const found = fileHeaders.find((h) => aliases.includes(normalize(h)));
    if (found) {
      fieldToHeader[field] = found;
      matchedHeaders.add(found);
    }
  }

  const get = (row: Record<string, string>, field: keyof Item): string | undefined => {
    const header = fieldToHeader[field];
    return header == null ? undefined : row[header];
  };

  const items: Item[] = rows.map((row) => ({
    itemName: (get(row, "itemName") ?? "").trim(),
    asinSku: (get(row, "asinSku") ?? "").trim(),
    msrp: num(get(row, "msrp")),
    currentRetail: num(get(row, "currentRetail")),
    cost: num(get(row, "cost")),
    referralPct: num(get(row, "referralPct")),
    fbaFeeOverride: num(get(row, "fbaFeeOverride")),
    tariffPct: num(get(row, "tariffPct")),
    lengthIn: num(get(row, "lengthIn")),
    widthIn: num(get(row, "widthIn")),
    heightIn: num(get(row, "heightIn")),
    weightLb: num(get(row, "weightLb")),
    quantity: num(get(row, "quantity")),
  }));

  const unknownHeaders = fileHeaders.filter((h) => !matchedHeaders.has(h) && h.trim() !== "");

  return { items, unknownHeaders, rowCount: items.length };
}

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Download a blank template (headers + one example row) to fill and re-upload. */
export function downloadTemplate() {
  const example = [
    "Example Widget",
    "B0EXAMPLE1",
    "29.99",
    "24.99",
    "8.50",
    "", // referral % (blank = use global, default 15%)
    "", // tariff % (blank = use global)
    "10",
    "6",
    "4",
    "1.2",
    "500",
    "", // fba fee override — leave blank to use the estimate; enter your ACTUAL FBA fee to override
  ];
  const csv = Papa.unparse({ fields: [...TEMPLATE_HEADERS], data: [example] });
  triggerDownload("ds-calc-template.csv", csv);
}

const r2 = (n: number | null) => (n == null ? "" : Math.round(n * 100) / 100);

/** Export the computed results (inputs + calculated columns) as CSV. */
export function exportResults(results: ItemResult[]) {
  const fields = [
    ...TEMPLATE_HEADERS,
    "sale price used",
    "cost used $",
    "size tier",
    "billable wt (lb)",
    "fulfillment fee $",
    "referral fee $",
    "total amazon fee $",
    "tariff $",
    "freight $",
    "landed cost $",
    "profit/unit $",
    "margin %",
    "roi %",
    "status",
  ];
  const data = results.map((res) => {
    const it = res.item;
    return [
      it.itemName,
      it.asinSku,
      r2(it.msrp),
      r2(it.currentRetail),
      r2(it.cost),
      it.referralPct == null ? "" : it.referralPct,
      it.tariffPct == null ? "" : it.tariffPct,
      r2(it.lengthIn),
      r2(it.widthIn),
      r2(it.heightIn),
      r2(it.weightLb),
      it.quantity == null ? "" : it.quantity,
      it.fbaFeeOverride == null ? "" : r2(it.fbaFeeOverride),
      r2(res.salePrice),
      r2(res.costUsed),
      res.sizeTier ?? "",
      r2(res.billableWeightLb),
      r2(res.fulfillmentFee),
      r2(res.referral),
      r2(res.totalAmazonFee),
      r2(res.tariff),
      r2(res.freight),
      r2(res.landedCost),
      r2(res.profit),
      r2(res.marginPct),
      r2(res.roiPct),
      res.complete ? "OK" : `Incomplete: ${res.issues.join("; ")}`,
    ];
  });
  triggerDownload("ds-calc-results.csv", Papa.unparse({ fields, data }));
}
