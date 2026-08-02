"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import type { Expense } from "@/lib/types";
import { formatINR } from "@/lib/format";
import { formatTransitRoute } from "@/lib/types";

const SESSION_KEY = "opcd_reviewer_session";

function readSession(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSession(name: string) {
  sessionStorage.setItem(SESSION_KEY, name);
}

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function ApprovalQueue() {
  const [reviewer, setReviewer] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setReviewer(readSession());
    setSessionReady(true);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const expRes = await fetch("/api/expenses?approvalStatus=Pending");
      const expData = await expRes.json();
      if (!expRes.ok) throw new Error(expData.error || "Failed to load");
      setExpenses(expData.expenses as Expense[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (reviewer) void load();
  }, [reviewer, load]);

  async function onVerifyPin(e: FormEvent) {
    e.preventDefault();
    if (!pin.trim() || verifying) return;

    setVerifying(true);
    setPinError(null);
    try {
      const res = await fetch("/api/reviewer/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error || "Incorrect PIN");
        setPin("");
        return;
      }
      writeSession(data.reviewerName);
      setReviewer(data.reviewerName);
      setPin("");
    } catch {
      setPinError("Incorrect PIN");
      setPin("");
    } finally {
      setVerifying(false);
    }
  }

  function switchReviewer() {
    clearSession();
    setReviewer(null);
    setExpenses([]);
    setError(null);
    setPin("");
    setPinError(null);
  }

  async function act(expenseId: string, action: "approve" | "reject") {
    if (!reviewer) return;
    setBusyId(expenseId);
    setError(null);
    try {
      const res = await fetch(
        `/api/expenses/${encodeURIComponent(expenseId)}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reviewerName: reviewer }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `${action} failed`);
      setExpenses((list) => list.filter((e) => e.expenseId !== expenseId));
    } catch (e) {
      setError(e instanceof Error ? e.message : `${action} failed`);
    } finally {
      setBusyId(null);
    }
  }

  if (!sessionReady) {
    return <p className="text-sm text-[var(--muted)]">Loading…</p>;
  }

  if (!reviewer) {
    return (
      <div className="mx-auto max-w-sm space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink)]">
            Reviewer access
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Enter your PIN to view and act on pending expenses.
          </p>
        </div>
        <form onSubmit={onVerifyPin} className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">PIN</span>
            <input
              className="field"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) =>
                setPin(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="4–6 digit PIN"
              required
              autoFocus
            />
          </label>
          {pinError && (
            <p className="text-sm text-red-700">{pinError}</p>
          )}
          <button
            type="submit"
            disabled={verifying || pin.length < 4}
            className="w-full rounded-md bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {verifying ? "Checking…" : "Continue"}
          </button>
        </form>
      </div>
    );
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Loading pending approvals…</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--ink)]">
          Reviewing as{" "}
          <span className="font-semibold">{reviewer}</span>
          {" · "}
          <button
            type="button"
            onClick={switchReviewer}
            className="text-[var(--accent)] underline"
          >
            Not you? Switch
          </button>
        </p>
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
                    {expense.costAttributionType === "Transit" &&
                    (expense.transitFrom || expense.transitTo)
                      ? ` · ${formatTransitRoute(expense.transitFrom, expense.transitTo)}`
                      : ""}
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
                    disabled={busyId === expense.expenseId}
                    onClick={() => void act(expense.expenseId, "approve")}
                    className="rounded-md bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === expense.expenseId}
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
