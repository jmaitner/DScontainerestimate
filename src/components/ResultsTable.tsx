import type { ItemResult } from "../lib/calc";
import type { EditField, Edits } from "../App";
import { money, pct } from "../lib/format";

const TIER_LABEL: Record<string, string> = {
  smallStandard: "Sm. standard",
  largeStandard: "Lg. standard",
  largeBulky: "Lg. bulky",
  oversize: "Oversize",
};

interface Props {
  results: ItemResult[];
  edits: Edits;
  onEdit: (index: number, field: EditField, value: number | null) => void;
}

export default function ResultsTable({ results, edits, onEdit }: Props) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Item</th>
            <th className="px-3 py-2 font-semibold">ASIN/SKU</th>
            <th className="px-3 py-2 text-right font-semibold">Sale price</th>
            <th className="px-3 py-2 text-right font-semibold">Fulfillment</th>
            <th className="px-3 py-2 text-right font-semibold">Referral</th>
            <th className="px-3 py-2 text-right font-semibold">Cost</th>
            <th className="px-3 py-2 text-right font-semibold">Tariff</th>
            <th className="px-3 py-2 text-right font-semibold">Freight</th>
            <th className="px-3 py-2 text-right font-semibold">Landed</th>
            <th className="px-3 py-2 text-right font-semibold">Profit/unit</th>
            <th className="px-3 py-2 text-right font-semibold">Margin</th>
            <th className="px-3 py-2 text-right font-semibold">ROI</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {results.map((r, i) => {
            const rowEdits = edits[i] ?? {};
            return (
              <tr key={i} className={r.complete ? "" : "bg-amber-50"}>
                <td className="px-3 py-2">
                  <div className="font-medium text-slate-800">{r.item.itemName || "—"}</div>
                  <div className="flex flex-wrap gap-x-2 text-[11px] text-slate-400">
                    {r.sizeTier && <span>{TIER_LABEL[r.sizeTier]}</span>}
                    {r.fulfillmentFee != null &&
                      r.fbaNotes.some((n) => n.startsWith("Billed on dimensional")) && (
                        <span title={r.fbaNotes.find((n) => n.startsWith("Billed on dimensional"))}>
                          · dim-weight billed
                        </span>
                      )}
                  </div>
                  {!r.complete && (
                    <div className="text-[11px] text-amber-600" title={r.issues.join("; ")}>
                      {r.issues.join("; ")}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-slate-500">{r.item.asinSku || "—"}</td>
                <EditableCell
                  value={r.salePrice}
                  edited={rowEdits.salePrice != null}
                  onChange={(v) => onEdit(i, "salePrice", v)}
                />
                <td className="px-3 py-2 text-right">
                  {money(r.fulfillmentFee)}
                  {r.fulfillmentFee != null &&
                    (r.fulfillmentOverridden ? (
                      <span
                        className="ml-1 rounded bg-emerald-100 px-1 text-[10px] font-medium text-emerald-700"
                        title="Your actual FBA fee from the override column"
                      >
                        actual
                      </span>
                    ) : (
                      <span
                        className="ml-1 text-[10px] text-slate-400"
                        title="Estimated from dimensions, weight & price"
                      >
                        est
                      </span>
                    ))}
                </td>
                <td className="px-3 py-2 text-right text-slate-500">{money(r.referral)}</td>
                <EditableCell
                  value={r.costUsed}
                  edited={rowEdits.cost != null}
                  onChange={(v) => onEdit(i, "cost", v)}
                />
                <td className="px-3 py-2 text-right text-slate-500">{money(r.tariff)}</td>
                <EditableCell
                  value={r.freight}
                  edited={rowEdits.freight != null}
                  onChange={(v) => onEdit(i, "freight", v)}
                />
                <td className="px-3 py-2 text-right text-slate-500">{money(r.landedCost)}</td>
                <td
                  className={`px-3 py-2 text-right font-semibold ${
                    r.profit == null
                      ? "text-slate-400"
                      : r.profit >= 0
                        ? "text-emerald-600"
                        : "text-rose-600"
                  }`}
                >
                  {money(r.profit)}
                </td>
                <td className="px-3 py-2 text-right">{pct(r.marginPct)}</td>
                <td className="px-3 py-2 text-right">{pct(r.roiPct)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-3 py-2 text-[11px] text-slate-400">
        Sale price, Cost &amp; Freight are editable — type to override, clear a cell to revert to
        the auto value. Edits stay for this session and are included in the export; a refresh or new
        upload resets them.
      </p>
    </div>
  );
}

/** A right-aligned, inline-editable money cell. Shows the effective value; blank reverts. */
function EditableCell({
  value,
  edited,
  onChange,
}: {
  value: number | null;
  edited: boolean;
  onChange: (v: number | null) => void;
}) {
  return (
    <td className="px-3 py-2 text-right">
      <div className="flex items-center justify-end gap-0.5">
        <span className={`text-xs ${edited ? "text-brand" : "text-slate-300"}`}>$</span>
        <input
          type="number"
          step="0.01"
          value={value == null ? "" : Math.round(value * 100) / 100}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className={`w-20 rounded border bg-transparent px-1 py-0.5 text-right text-sm focus:border-brand focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand ${
            edited
              ? "border-brand/40 font-semibold text-brand"
              : "border-transparent text-slate-700 hover:border-slate-300"
          }`}
          title={edited ? "Manually adjusted — clear to revert" : "Click to override"}
        />
      </div>
    </td>
  );
}
