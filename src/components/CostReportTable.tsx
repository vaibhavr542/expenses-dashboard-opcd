"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildCostPivot } from "@/lib/report";
import type { Expense } from "@/lib/types";
import { COST_ATTRIBUTION_TYPES } from "@/lib/types";
import { formatINR } from "@/lib/format";

type ChartPoint = { name: string; value: number };

function MoneyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs shadow-sm">
      <p className="font-medium">{label}</p>
      <p className="text-[var(--muted)]">{formatINR(payload[0].value)}</p>
    </div>
  );
}

function SimpleBarChart({
  title,
  data,
  emptyLabel,
}: {
  title: string;
  data: ChartPoint[];
  emptyLabel: string;
}) {
  return (
    <section className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h3 className="text-sm font-semibold text-[var(--ink)]">{title}</h3>
      {data.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">{emptyLabel}</p>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: 8, bottom: 48 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: "var(--muted)" }}
                interval={0}
                angle={-35}
                textAnchor="end"
                height={60}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "var(--muted)" }}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                }
              />
              <Tooltip content={<MoneyTooltip />} />
              <Bar dataKey="value" fill="var(--accent)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export function CostReportTable() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [colleges, setColleges] = useState<string[]>([]);
  const [subCategories, setSubCategories] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedColleges, setSelectedColleges] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([
    ...COST_ATTRIBUTION_TYPES,
  ]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [transitExpanded, setTransitExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/reports/cost");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load report");
        if (!cancelled) {
          setExpenses(data.expenses as Expense[]);
          setColleges(data.colleges as string[]);
          setSubCategories(data.subCategories as string[]);
          setSelectedColleges(data.colleges as string[]);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Load failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const pivot = useMemo(() => {
    if (colleges.length === 0 && expenses.length === 0) return null;
    return buildCostPivot(expenses, colleges, subCategories, {
      colleges: selectedColleges,
      attributionTypes: selectedTypes,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
  }, [
    expenses,
    colleges,
    subCategories,
    selectedColleges,
    selectedTypes,
    dateFrom,
    dateTo,
  ]);

  function toggleCollege(name: string) {
    setSelectedColleges((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]
    );
  }

  function toggleType(name: string) {
    setSelectedTypes((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  }

  function selectAllColleges() {
    setSelectedColleges([...colleges]);
  }

  function clearColleges() {
    setSelectedColleges([]);
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Building report…</p>;
  }

  if (error) {
    return (
      <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (!pivot) return null;

  const showTransit = selectedTypes.includes("Transit");
  const showGrandFinale = selectedTypes.includes("Grand Finale");

  return (
    <div className="space-y-6">
      {/* Filters */}
      <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Filters</h2>

        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">College</span>
            <button
              type="button"
              onClick={selectAllColleges}
              className="text-xs text-[var(--accent)] underline"
            >
              All
            </button>
            <button
              type="button"
              onClick={clearColleges}
              className="text-xs text-[var(--muted)] underline"
            >
              None
            </button>
            <span className="text-xs text-[var(--muted)]">
              (affects College-attributed rows only)
            </span>
          </div>
          <div className="flex max-h-28 flex-wrap gap-x-3 gap-y-1 overflow-y-auto">
            {colleges.map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={selectedColleges.includes(c)}
                  onChange={() => toggleCollege(c)}
                />
                {c}
              </label>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-medium">
            Cost Attribution Type
          </span>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {COST_ATTRIBUTION_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(t)}
                  onChange={() => toggleType(t)}
                />
                {t}
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">From</span>
            <input
              type="date"
              className="field"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">To</span>
            <input
              type="date"
              className="field"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </label>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
              }}
              className="self-end text-sm text-[var(--accent)] underline"
            >
              Clear dates
            </button>
          )}
        </div>
      </section>

      <p className="text-sm text-[var(--muted)]">
        {expenses.length} expense{expenses.length === 1 ? "" : "s"} loaded ·
        Filtered total{" "}
        <span className="font-medium text-[var(--ink)]">
          {formatINR(pivot.grandTotal)}
        </span>
      </p>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <SimpleBarChart
          title="Total spend by attribution bucket"
          data={pivot.byBucket}
          emptyLabel="No spend in the current filter."
        />
        <SimpleBarChart
          title="Total spend by sub-category"
          data={pivot.bySubCategory}
          emptyLabel="No spend in the current filter."
        />
      </div>

      {showTransit && (
        <section className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="text-sm font-semibold text-[var(--ink)]">
            Transit breakdown by route
          </h3>
          {pivot.transitRoutes.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No transit spend.</p>
          ) : (
            <div className="overflow-auto">
              <table className="min-w-[280px] text-sm">
                <thead>
                  <tr className="text-left text-[var(--muted)]">
                    <th className="py-1 pr-4 font-medium">Route</th>
                    <th className="py-1 font-medium">Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {pivot.transitRoutes.map((r) => (
                    <tr key={r.route} className="border-t border-[var(--border)]">
                      <td className="py-1.5 pr-4">{r.route}</td>
                      <td className="py-1.5 tabular-nums">{formatINR(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {showGrandFinale && (
        <SimpleBarChart
          title="Grand Finale spend by sub-category"
          data={pivot.grandFinaleBySubCategory}
          emptyLabel="No Grand Finale spend."
        />
      )}

      {/* Pivot table */}
      <div className="overflow-auto rounded-lg border border-[var(--border)]">
        <table className="min-w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-[var(--surface-2)]">
              <th className="sticky left-0 z-10 bg-[var(--surface-2)] px-2 py-2 font-semibold">
                Attribution
              </th>
              {pivot.columnLabels.map((col) => (
                <th
                  key={col}
                  className="whitespace-nowrap px-2 py-2 font-semibold"
                >
                  {col}
                </th>
              ))}
              <th className="whitespace-nowrap px-2 py-2 font-semibold">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {pivot.rowLabels.map((row) => {
              const isTransit = row === "Transit";
              return (
                <FragmentRow
                  key={row}
                  row={row}
                  isTransit={isTransit}
                  transitExpanded={transitExpanded}
                  onToggleTransit={() => setTransitExpanded((v) => !v)}
                  pivot={pivot}
                />
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-[var(--border)] bg-[var(--surface-2)]">
              <th className="sticky left-0 bg-[var(--surface-2)] px-2 py-2 text-left font-semibold">
                Total
              </th>
              {pivot.columnLabels.map((col) => (
                <td
                  key={col}
                  className="whitespace-nowrap px-2 py-2 font-medium tabular-nums"
                >
                  {pivot.columnTotals[col]
                    ? formatINR(pivot.columnTotals[col])
                    : "—"}
                </td>
              ))}
              <td className="whitespace-nowrap px-2 py-2 font-semibold tabular-nums">
                {formatINR(pivot.grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function FragmentRow({
  row,
  isTransit,
  transitExpanded,
  onToggleTransit,
  pivot,
}: {
  row: string;
  isTransit: boolean;
  transitExpanded: boolean;
  onToggleTransit: () => void;
  pivot: ReturnType<typeof buildCostPivot>;
}) {
  return (
    <>
      <tr className="border-t border-[var(--border)]">
        <th className="sticky left-0 bg-[var(--surface)] px-2 py-1.5 text-left font-medium">
          {isTransit && pivot.transitRoutes.length > 0 ? (
            <button
              type="button"
              onClick={onToggleTransit}
              className="inline-flex items-center gap-1 hover:text-[var(--accent)]"
            >
              <span aria-hidden>{transitExpanded ? "▾" : "▸"}</span>
              {row}
            </button>
          ) : (
            row
          )}
        </th>
        {pivot.columnLabels.map((col) => {
          const value = pivot.amounts[row]?.[col] ?? 0;
          return (
            <td
              key={col}
              className="whitespace-nowrap px-2 py-1.5 tabular-nums text-[var(--muted)]"
            >
              {value ? formatINR(value) : "—"}
            </td>
          );
        })}
        <td className="whitespace-nowrap px-2 py-1.5 font-medium tabular-nums">
          {pivot.rowTotals[row] ? formatINR(pivot.rowTotals[row]) : "—"}
        </td>
      </tr>
      {isTransit &&
        transitExpanded &&
        pivot.transitRoutes.map((r) => (
          <tr
            key={r.route}
            className="border-t border-[var(--border)] bg-[var(--surface-2)]/40"
          >
            <th className="sticky left-0 bg-[var(--surface-2)]/80 px-2 py-1.5 pl-6 text-left font-normal text-[var(--muted)]">
              {r.route}
            </th>
            {pivot.columnLabels.map((col) => (
              <td key={col} className="px-2 py-1.5 text-[var(--muted)]">
                —
              </td>
            ))}
            <td className="whitespace-nowrap px-2 py-1.5 tabular-nums text-[var(--muted)]">
              {formatINR(r.total)}
            </td>
          </tr>
        ))}
    </>
  );
}
