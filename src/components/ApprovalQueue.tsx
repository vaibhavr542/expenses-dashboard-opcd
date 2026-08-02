"use client";

import { useCallback, useEffect, useState } from "react";
import type { Config, Expense } from "@/lib/types";
import { formatINR } from "@/lib/format";

export function ApprovalQueue() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [teamMembers, setTeamMembers] = useState<string[]>([]);
  const [reviewer, setReviewer] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [expRes, cfgRes] = await Promise.all([
        fetch("/api/expenses?approvalStatus=Pending"),
        fetch("/api/config"),
      ]);
      const expData = await expRes.json();
      const cfgData = await cfgRes.json();
      if (!expRes.ok) throw new Error(expData.error || "Failed to load");
      if (!cfgRes.ok) throw new Error(cfgData.error || "Failed to load config");

      setExpenses(expData.expenses as Expense[]);
      const members = (cfgData as Config).teamMembers;
      setTeamMembers(members);
      setReviewer((prev) => prev || members[0] || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(expenseId: string, action: "approve" | "reject") {
    if (!reviewer) {
      setError("Select who you are reviewing as.");
      return;
    }
    setBusyId(expenseId);
    setError(null);
    try {
      const res = await fetch(`/api/expenses/${encodeURIComponent(expenseId)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewerName: reviewer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `${action} failed`);
      setExpenses((list) => list.filter((e) => e.expenseId !== expenseId));
    } catch (e) {
      setError(e instanceof Error ? e.message : `${action} failed`);
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Loading pending approvals…</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-[220px]">
          <span className="mb-1.5 block text-sm font-medium">Reviewing as</span>
          <select
            className="field"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
          >
            <option value="">Select reviewer</option>
            {teamMembers.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--surface-2)]"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {expenses.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No expenses pending approval.</p>
      ) : (
        <ul className="space-y-3">
          {expenses.map((expense) => (
            <li
              key={expense.expenseId}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-[var(--ink)]">
                    {expense.expenseId} · {formatINR(expense.amount)}
                  </p>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {expense.submittedBy} · {expense.subCategory} ·{" "}
                    {expense.paymentSource}
                    {expense.paymentSourceName
                      ? ` (${expense.paymentSourceName})`
                      : ""}
                  </p>
                  <p className="mt-1 text-sm">{expense.description}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {expense.costAttributionType}
                    {expense.collegeName ? ` · ${expense.collegeName}` : ""}
                    {expense.city ? ` · ${expense.city}` : ""}
                    {" · "}
                    {new Date(expense.timestamp).toLocaleString("en-IN")}
                  </p>
                  {expense.billDriveLink && (
                    <a
                      href={expense.billDriveLink}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-sm text-[var(--accent)] underline"
                    >
                      Open bill
                    </a>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === expense.expenseId || !reviewer}
                    onClick={() => void act(expense.expenseId, "approve")}
                    className="rounded-md bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === expense.expenseId || !reviewer}
                    onClick={() => void act(expense.expenseId, "reject")}
                    className="rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
