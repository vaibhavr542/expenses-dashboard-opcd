"use client";

import { useEffect, useState } from "react";
import type { PivotReport } from "@/lib/report";
import { formatINR } from "@/lib/format";

export function CostReportTable() {
  const [pivot, setPivot] = useState<PivotReport | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/reports/cost");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load report");
        if (!cancelled) {
          setPivot(data.pivot);
          setCount(data.expenseCount);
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

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Building pivot…</p>;
  }

  if (error) {
    return (
      <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (!pivot) return null;

  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--muted)]">
        {count} expense{count === 1 ? "" : "s"} · Grand total{" "}
        <span className="font-medium text-[var(--ink)]">
          {formatINR(pivot.grandTotal)}
        </span>
      </p>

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
            {pivot.rowLabels.map((row) => (
              <tr key={row} className="border-t border-[var(--border)]">
                <th className="sticky left-0 bg-[var(--surface)] px-2 py-1.5 text-left font-medium">
                  {row}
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
                  {pivot.rowTotals[row]
                    ? formatINR(pivot.rowTotals[row])
                    : "—"}
                </td>
              </tr>
            ))}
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
