import { useMemo } from "react";
import {
  CONTAINER_CAPACITY_CBM,
  computeFreight,
  type ContainerSettings,
  type FreightResult,
  type Item,
} from "../lib/calc";
import { money, num } from "../lib/format";

interface Props {
  items: Item[];
  cfg: ContainerSettings;
  onChange: (c: ContainerSettings) => void;
  onApply: (result: FreightResult) => void;
  applied: boolean;
}

export default function ContainerStep({ items, cfg, onChange, onApply, applied }: Props) {
  const result = useMemo(() => computeFreight(items, cfg), [items, cfg]);
  const set = <K extends keyof ContainerSettings>(key: K, value: ContainerSettings[K]) =>
    onChange({ ...cfg, [key]: value });

  const eligibleCount = result.lines.length;

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-slate-800">Container / freight estimate</h2>
        <p className="text-sm text-slate-500">
          Allocates real freight across the {eligibleCount} row
          {eligibleCount === 1 ? "" : "s"} that have dimensions + quantity.
          {result.skipped.length > 0 && (
            <> {result.skipped.length} row(s) skipped (missing dimensions or quantity).</>
          )}
        </p>
      </div>

      {/* Mode toggle */}
      <div className="flex flex-wrap items-end gap-6">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Method</label>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
            <button
              onClick={() => set("mode", "splitContainer")}
              className={`px-3 py-1.5 text-sm font-medium ${
                cfg.mode === "splitContainer"
                  ? "bg-brand text-white"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              Split a container bill
            </button>
            <button
              onClick={() => set("mode", "perCbmRate")}
              className={`px-3 py-1.5 text-sm font-medium ${
                cfg.mode === "perCbmRate"
                  ? "bg-brand text-white"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              Per-CBM rate
            </button>
          </div>
        </div>

        {cfg.mode === "splitContainer" ? (
          <>
            <Field label="Total container cost" prefix="$">
              <input
                type="number"
                value={cfg.containerCost || ""}
                onChange={(e) => set("containerCost", Number(e.target.value) || 0)}
                className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </Field>
            <Field label="Container size">
              <select
                value={cfg.containerSize}
                onChange={(e) =>
                  onChange({
                    ...cfg,
                    containerSize: e.target.value,
                    capacityCbm: CONTAINER_CAPACITY_CBM[e.target.value] ?? cfg.capacityCbm,
                  })
                }
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
              >
                <option value="20ft">20-ft (~28 CBM)</option>
                <option value="40ft">40-ft (~56 CBM)</option>
                <option value="40hc">40-ft HC (~58 CBM)</option>
              </select>
            </Field>
            <Field label="Usable capacity" suffix="CBM">
              <input
                type="number"
                value={cfg.capacityCbm || ""}
                onChange={(e) => set("capacityCbm", Number(e.target.value) || 0)}
                className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </Field>
          </>
        ) : (
          <Field label="Rate per CBM" prefix="$">
            <input
              type="number"
              value={cfg.ratePerCbm || ""}
              onChange={(e) => set("ratePerCbm", Number(e.target.value) || 0)}
              className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </Field>
        )}
      </div>

      {/* Volume summary */}
      <div className="flex flex-wrap gap-4 text-sm">
        <Stat label="Total volume" value={`${num(result.totalCbm, 3)} CBM`} />
        {cfg.mode === "splitContainer" && (
          <Stat
            label="Container fill"
            value={result.utilizationPct == null ? "—" : `${result.utilizationPct.toFixed(0)}%`}
          />
        )}
        <Stat label="Total freight" value={money(result.totalFreight)} />
      </div>

      {/* Per-line freight table */}
      {eligibleCount > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2 font-semibold">Item</th>
                <th className="px-3 py-2 text-right font-semibold">CBM/unit</th>
                <th className="px-3 py-2 text-right font-semibold">Qty</th>
                <th className="px-3 py-2 text-right font-semibold">Total CBM</th>
                <th className="px-3 py-2 text-right font-semibold">Freight total</th>
                <th className="px-3 py-2 text-right font-semibold">Freight/unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.lines.map((l, i) => (
                <tr key={i}>
                  <td className="px-3 py-2 font-medium text-slate-800">
                    {l.item.itemName || "—"}
                  </td>
                  <td className="px-3 py-2 text-right">{num(l.cbmEach, 4)}</td>
                  <td className="px-3 py-2 text-right">{l.item.quantity}</td>
                  <td className="px-3 py-2 text-right">{num(l.totalCbm, 3)}</td>
                  <td className="px-3 py-2 text-right">{money(l.freightTotal)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{money(l.freightPerUnit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={() => onApply(result)}
          disabled={eligibleCount === 0}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {applied ? "Re-apply freight to profitability" : "Apply this freight to profitability"}
        </button>
        {applied && (
          <span className="text-sm text-emerald-600">
            Profitability above now uses the actual freight for eligible rows.
          </span>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  prefix,
  suffix,
  children,
}: {
  label: string;
  prefix?: string;
  suffix?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <div className="flex items-center gap-1">
        {prefix && <span className="text-sm text-slate-400">{prefix}</span>}
        {children}
        {suffix && <span className="text-sm text-slate-400">{suffix}</span>}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className="font-semibold text-slate-800">{value}</div>
    </div>
  );
}
