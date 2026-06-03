import { useMemo, useRef, useState } from "react";
import {
  computeItem,
  summarize,
  DEFAULT_SETTINGS,
  DEFAULT_CONTAINER_SETTINGS,
  hasDimensions,
  type ContainerSettings,
  type FreightResult,
  type Settings,
} from "./lib/calc";

/** Field a row can override manually. */
export type EditField = "salePrice" | "cost" | "freight";
/** Session-only per-row overrides, keyed by row index. */
export type Edits = Record<number, Partial<Record<EditField, number>>>;
import { parseCsv, downloadTemplate, exportResults, type ParseResult } from "./lib/csv";
import { money, pct } from "./lib/format";
import SettingsPanel from "./components/SettingsPanel";
import ResultsTable from "./components/ResultsTable";
import ContainerStep from "./components/ContainerStep";

export default function App() {
  const [parse, setParse] = useState<ParseResult | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [containerCfg, setContainerCfg] = useState<ContainerSettings>(DEFAULT_CONTAINER_SETTINGS);
  const [showContainer, setShowContainer] = useState(false);
  // Manual per-row overrides (sale price / cost / freight). Container freight is
  // written here too. Reset on new upload or via "Reset adjustments".
  const [edits, setEdits] = useState<Edits>({});
  const [containerApplied, setContainerApplied] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const items = parse?.items ?? [];

  const results = useMemo(
    () => items.map((item, i) => computeItem(item, settings, edits[i] ?? {})),
    [items, settings, edits],
  );
  const totals = useMemo(() => summarize(results), [results]);
  const dimRows = items.filter(hasDimensions).length;
  const hasEdits = Object.keys(edits).length > 0;

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      setParse(parseCsv(String(reader.result)));
      setEdits({});
      setContainerApplied(false);
      setShowContainer(false);
    };
    reader.readAsText(file);
  }

  /** Set or clear one override field for a row. A null value reverts to the auto value. */
  function setEdit(index: number, field: EditField, value: number | null) {
    setEdits((prev) => {
      const next = { ...prev };
      const row = { ...next[index] };
      if (value == null || Number.isNaN(value)) delete row[field];
      else row[field] = value;
      if (Object.keys(row).length === 0) delete next[index];
      else next[index] = row;
      return next;
    });
  }

  function applyFreight(result: FreightResult) {
    setEdits((prev) => {
      const next = { ...prev };
      for (const line of result.lines) {
        const i = items.indexOf(line.item);
        if (i >= 0) next[i] = { ...next[i], freight: line.freightPerUnit };
      }
      return next;
    });
    setContainerApplied(true);
  }

  function reset() {
    setParse(null);
    setEdits({});
    setContainerApplied(false);
    setShowContainer(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">DS Calc</h1>
          <p className="text-sm text-slate-500">
            Upload your items, see profitability per item, then estimate container freight.
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            FBA fulfillment is estimated from dimensions, weight &amp; price (2026 US{" "}
            <span className="font-medium">non-peak</span> rate card). Have the real number?
            Put it in the <span className="font-medium">fba fee override</span> column — blank
            uses the estimate, a value overrides it.
          </p>
        </div>
        <button
          onClick={downloadTemplate}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          ↓ Download CSV template
        </button>
      </header>

      {!parse ? (
        <UploadDropzone onFile={handleFile} fileInput={fileInput} />
      ) : (
        <div className="space-y-6">
          <SettingsPanel settings={settings} onChange={setSettings} />

          {/* Upload summary */}
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span className="font-medium">{parse.rowCount} rows loaded</span>
            <span className="text-slate-300">•</span>
            <span>{dimRows} with dimensions</span>
            {parse.unknownHeaders.length > 0 && (
              <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-700">
                Ignored columns: {parse.unknownHeaders.join(", ")}
              </span>
            )}
            <button onClick={reset} className="ml-auto text-brand hover:underline">
              Upload a different file
            </button>
          </div>

          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <SummaryCard label="Rows calculated" value={`${totals.completeRows}/${totals.rows}`} />
            <SummaryCard
              label="Avg profit / unit"
              value={money(totals.avgProfitPerUnit)}
              sub={
                totals.totalProfitAllUnits != null
                  ? `${money(totals.totalProfitAllUnits)} across ${totals.unitsCounted.toLocaleString()} units`
                  : "add quantities for a total"
              }
            />
            <SummaryCard label="Avg margin" value={pct(totals.avgMarginPct)} />
            <SummaryCard
              label="Profit driver"
              value={settings.profitDriver === "msrp" ? "MSRP" : "Current retail"}
            />
          </div>

          <ResultsTable results={results} edits={edits} onEdit={setEdit} />

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => exportResults(results)}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-900"
            >
              ↓ Export results CSV
            </button>
            {hasEdits && (
              <button
                onClick={() => {
                  setEdits({});
                  setContainerApplied(false);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50"
              >
                ↺ Reset adjustments
              </button>
            )}
            {!showContainer && (
              <button
                onClick={() => setShowContainer(true)}
                disabled={dimRows === 0}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                title={dimRows === 0 ? "No rows have dimensions" : undefined}
              >
                Continue to container / freight estimate →
              </button>
            )}
          </div>

          {showContainer && (
            <ContainerStep
              items={items}
              cfg={containerCfg}
              onChange={setContainerCfg}
              onApply={applyFreight}
              applied={containerApplied}
            />
          )}
        </div>
      )}

      <footer className="mt-10 text-center text-xs text-slate-400">
        All calculations run in your browser. Nothing is uploaded anywhere.
      </footer>
    </div>
  );
}

function UploadDropzone({
  onFile,
  fileInput,
}: {
  onFile: (f: File) => void;
  fileInput: React.RefObject<HTMLInputElement>;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white p-16 text-center transition ${
        dragging ? "border-brand bg-blue-50" : "border-slate-300"
      }`}
    >
      <p className="text-lg font-medium text-slate-700">Drop your CSV here</p>
      <p className="mt-1 text-sm text-slate-500">or</p>
      <button
        onClick={() => fileInput.current?.click()}
        className="mt-3 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
      >
        Choose file
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
        }}
      />
      <p className="mt-4 text-xs text-slate-400">
        Don't have one? Download the template above and fill it in.
      </p>
    </div>
  );
}

function SummaryCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-xl font-bold text-slate-900">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}
