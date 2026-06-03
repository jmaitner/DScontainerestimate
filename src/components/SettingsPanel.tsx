import type { Settings } from "../lib/calc";

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
}

/** Top settings bar: profit driver toggle + editable global factors. */
export default function SettingsPanel({ settings, onChange }: Props) {
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        Factors
      </h2>
      <div className="flex flex-wrap items-end gap-6">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Profit driver
          </label>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
            {(["currentRetail", "msrp"] as const).map((opt) => (
              <button
                key={opt}
                onClick={() => set("profitDriver", opt)}
                className={`px-3 py-1.5 text-sm font-medium transition ${
                  settings.profitDriver === opt
                    ? "bg-brand text-white"
                    : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {opt === "currentRetail" ? "Current retail" : "MSRP"}
              </button>
            ))}
          </div>
        </div>

        <NumberField
          label="Global referral %"
          value={settings.globalReferralPct}
          onChange={(v) => set("globalReferralPct", v)}
          suffix="%"
          hint="Amazon category fee (Toys = 15%)"
        />
        <NumberField
          label="Global tariff %"
          value={settings.globalTariffPct}
          onChange={(v) => set("globalTariffPct", v)}
          suffix="%"
          hint="Used when a row has no tariff %"
        />
        <NumberField
          label="Freight (% of cost)"
          value={settings.freightPctOfCost}
          onChange={(v) => set("freightPctOfCost", v)}
          suffix="%"
          hint="Phase-1 estimate"
        />
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  suffix,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
  hint?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <div className="flex items-center gap-1">
        <input
          type="number"
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
          className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
          step="0.1"
        />
        {suffix && <span className="text-sm text-slate-400">{suffix}</span>}
      </div>
      {hint && <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}
