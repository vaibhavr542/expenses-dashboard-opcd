"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Expense } from "@/lib/types";
import { formatINR } from "@/lib/format";
import { groupByPayee } from "@/lib/report";

type Mode = "open" | "paid";

export function ReimbursementTracker() {
  const [mode, setMode] = useState<Mode>("open");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params =
        mode === "open"
          ? "reimbursementStatus=Owed&reimbursementStatus=Approved%20for%20Payment"
          : "reimbursementStatus=Paid";
      const res = await fetch(`/api/expenses?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setExpenses(data.expenses as Expense[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => groupByPayee(expenses), [expenses]);

  async function markPaid(expenseId: string) {
    setBusyId(expenseId);
    setError(null);
    try {
      const res = await fetch(
        `/api/expenses/${encodeURIComponent(expenseId)}/mark-paid`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Mark paid failed");
      setExpenses((list) => list.filter((e) => e.expenseId !== expenseId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mark paid failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMode("open")}
          className={`rounded-md px-3 py-1.5 text-sm ${
            mode === "open"
              ? "bg-[var(--ink)] text-white"
              : "border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface-2)]"
          }`}
        >
          Open (Owed / Approved for Payment)
        </button>
        <button
          type="button"
          onClick={() => setMode("paid")}
          className={`rounded-md px-3 py-1.5 text-sm ${
            mode === "paid"
              ? "bg-[var(--ink)] text-white"
              : "border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface-2)]"
          }`}
        >
          Paid history
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="ml-auto rounded-md border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--surface-2)]"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[var(--muted)]">Loading reimbursements…</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">
          {mode === "open"
            ? "Nothing outstanding."
            : "No paid reimbursements yet."}
        </p>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.payee}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-2">
                <h2 className="text-base font-semibold">{group.payee}</h2>
                <p className="text-sm text-[var(--muted)]">
                  {mode === "open" ? "Total owed: " : "Total paid: "}
                  <span className="font-semibold text-[var(--ink)]">
                    {formatINR(group.total)}
                  </span>
                </p>
              </div>
              <ul className="space-y-2">
                {group.expenses.map((expense) => (
                  <li
                    key={expense.expenseId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {expense.expenseId} · {formatINR(expense.amount)} ·{" "}
                        <span className="font-normal text-[var(--muted)]">
                          {expense.reimbursementStatus}
                        </span>
                      </p>
                      <p className="truncate text-xs text-[var(--muted)]">
                        {expense.subCategory} · {expense.submittedBy} ·{" "}
                        {expense.paymentSource}
                        {expense.reimbursementPaidDate
                          ? ` · paid ${expense.reimbursementPaidDate}`
                          : ""}
                      </p>
                    </div>
                    {mode === "open" && (
                      <button
                        type="button"
                        disabled={busyId === expense.expenseId}
                        onClick={() => void markPaid(expense.expenseId)}
                        className="shrink-0 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                      >
                        Mark Paid
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
