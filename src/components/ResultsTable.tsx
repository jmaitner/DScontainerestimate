import type { ItemResult } from "../lib/calc";
import { money, pct } from "../lib/format";

interface Props {
  results: ItemResult[];
  /** When true, a freight column header notes that real (CBM) freight is in use. */
  freightIsActual?: boolean;
}

export default function ResultsTable({ results, freightIsActual }: Props) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Item</th>
            <th className="px-3 py-2 font-semibold">ASIN/SKU</th>
            <th className="px-3 py-2 text-right font-semibold">Sale price</th>
            <th className="px-3 py-2 text-right font-semibold">FBA cost</th>
            <th className="px-3 py-2 text-right font-semibold">Cost</th>
            <th className="px-3 py-2 text-right font-semibold">Tariff</th>
            <th className="px-3 py-2 text-right font-semibold">
              Freight{freightIsActual ? " *" : ""}
            </th>
            <th className="px-3 py-2 text-right font-semibold">Landed</th>
            <th className="px-3 py-2 text-right font-semibold">Profit/unit</th>
            <th className="px-3 py-2 text-right font-semibold">Margin</th>
            <th className="px-3 py-2 text-right font-semibold">ROI</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {results.map((r, i) => (
            <tr key={i} className={r.complete ? "" : "bg-amber-50"}>
              <td className="px-3 py-2">
                <div className="font-medium text-slate-800">{r.item.itemName || "—"}</div>
                {!r.complete && (
                  <div className="text-[11px] text-amber-600" title={r.issues.join("; ")}>
                    {r.issues.join("; ")}
                  </div>
                )}
              </td>
              <td className="px-3 py-2 text-slate-500">{r.item.asinSku || "—"}</td>
              <td className="px-3 py-2 text-right">{money(r.salePrice)}</td>
              <td className="px-3 py-2 text-right">{money(r.item.fbaCost)}</td>
              <td className="px-3 py-2 text-right">{money(r.item.cost)}</td>
              <td className="px-3 py-2 text-right text-slate-500">{money(r.tariff)}</td>
              <td className="px-3 py-2 text-right text-slate-500">{money(r.freight)}</td>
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
          ))}
        </tbody>
      </table>
      {freightIsActual && (
        <p className="px-3 py-2 text-[11px] text-slate-400">
          * Freight is the actual per-unit amount from the container/CBM estimate, not the
          %-of-cost default.
        </p>
      )}
    </div>
  );
}
