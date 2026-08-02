"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { APPROVAL_THRESHOLD } from "@/lib/business-logic";
import type { Config } from "@/lib/types";
import { COST_ATTRIBUTION_TYPES } from "@/lib/types";
import { formatINR } from "@/lib/format";

const emptyForm = {
  submittedBy: "",
  subCategory: "",
  paymentSource: "",
  paymentSourceName: "",
  amount: "",
  costAttributionType: "",
  collegeName: "",
  transitFrom: "",
  transitTo: "",
  description: "",
};

export function ExpenseForm() {
  const [config, setConfig] = useState<Config | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [bill, setBill] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/config");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load config");
        if (!cancelled) setConfig(data);
      } catch (e) {
        if (!cancelled) {
          setConfigError(e instanceof Error ? e.message : "Config load failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const amountNum = Number(form.amount);
  const needsApproval =
    Number.isFinite(amountNum) && amountNum > APPROVAL_THRESHOLD;

  const showCollege = form.costAttributionType === "College";
  const showTransit = form.costAttributionType === "Transit";
  const needsPayeeName = form.paymentSource !== "Company Finance";
  const transitSame =
    showTransit &&
    form.transitFrom &&
    form.transitTo &&
    form.transitFrom === form.transitTo;

  const canSubmit = useMemo(() => {
    if (!form.submittedBy || !form.subCategory || !form.paymentSource) return false;
    if (!form.costAttributionType || !form.description) return false;
    if (!Number.isFinite(amountNum) || amountNum <= 0) return false;
    if (showCollege && !form.collegeName) return false;
    if (showTransit && (!form.transitFrom || !form.transitTo)) return false;
    if (transitSame) return false;
    if (needsPayeeName && form.paymentSource && !form.paymentSourceName.trim()) {
      return false;
    }
    return true;
  }, [
    form,
    amountNum,
    showCollege,
    showTransit,
    transitSame,
    needsPayeeName,
  ]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit || submitting) return;

    setSubmitting(true);
    setMessage(null);

    try {
      const fd = new FormData();
      fd.set("submittedBy", form.submittedBy);
      fd.set("subCategory", form.subCategory);
      fd.set("paymentSource", form.paymentSource);
      fd.set("paymentSourceName", needsPayeeName ? form.paymentSourceName : "");
      fd.set("amount", String(amountNum));
      fd.set("costAttributionType", form.costAttributionType);
      fd.set("collegeName", showCollege ? form.collegeName : "");
      fd.set("transitFrom", showTransit ? form.transitFrom : "");
      fd.set("transitTo", showTransit ? form.transitTo : "");
      fd.set("description", form.description);
      if (bill) fd.set("bill", bill);

      const res = await fetch("/api/expenses", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submit failed");

      setMessage({
        type: "ok",
        text: `Saved ${data.expense.expenseId} — ${formatINR(data.expense.amount)} (${data.expense.approvalStatus})`,
      });
      setForm(emptyForm);
      setBill(null);
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Submit failed",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (configError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Could not load Config from Google Sheets: {configError}
      </div>
    );
  }

  if (!config) {
    return (
      <p className="text-sm text-[var(--muted)]">Loading dropdowns from Config…</p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Submitted By" required>
          <select
            className="field"
            value={form.submittedBy}
            onChange={(e) =>
              setForm((f) => ({ ...f, submittedBy: e.target.value }))
            }
            required
          >
            <option value="">Select team member</option>
            {config.teamMembers.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Sub Category" required>
          <select
            className="field"
            value={form.subCategory}
            onChange={(e) =>
              setForm((f) => ({ ...f, subCategory: e.target.value }))
            }
            required
          >
            <option value="">Select category</option>
            {config.subCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Payment Source" required>
          <select
            className="field"
            value={form.paymentSource}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                paymentSource: e.target.value,
                paymentSourceName:
                  e.target.value === "Company Finance"
                    ? ""
                    : f.paymentSourceName,
              }))
            }
            required
          >
            <option value="">Select source</option>
            {config.paymentSources.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>

        {needsPayeeName && form.paymentSource ? (
          <Field
            label="Payment Source Name"
            hint="Which PM or individual paid"
            required
          >
            <input
              className="field"
              value={form.paymentSourceName}
              onChange={(e) =>
                setForm((f) => ({ ...f, paymentSourceName: e.target.value }))
              }
              placeholder="Name on the card / person owed"
              required
            />
          </Field>
        ) : (
          <div />
        )}

        <Field label="Amount (₹)" required>
          <input
            className="field"
            type="number"
            min="0.01"
            step="0.01"
            value={form.amount}
            onChange={(e) =>
              setForm((f) => ({ ...f, amount: e.target.value }))
            }
            required
          />
          {needsApproval && (
            <p className="mt-1.5 text-xs font-medium text-amber-700">
              Requires approval (amount &gt; ₹{APPROVAL_THRESHOLD.toLocaleString("en-IN")})
            </p>
          )}
        </Field>

        <Field label="Cost Attribution Type" required>
          <select
            className="field"
            value={form.costAttributionType}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                costAttributionType: e.target.value,
                collegeName:
                  e.target.value === "College" ? f.collegeName : "",
                transitFrom:
                  e.target.value === "Transit" ? f.transitFrom : "",
                transitTo: e.target.value === "Transit" ? f.transitTo : "",
              }))
            }
            required
          >
            <option value="">Select type</option>
            {COST_ATTRIBUTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>

        {showCollege && (
          <Field label="College Name" required>
            <select
              className="field"
              value={form.collegeName}
              onChange={(e) =>
                setForm((f) => ({ ...f, collegeName: e.target.value }))
              }
              required
            >
              <option value="">Select college</option>
              {config.colleges.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
        )}

        {showTransit && (
          <>
            <Field label="Transit From" required>
              <select
                className="field"
                value={form.transitFrom}
                onChange={(e) =>
                  setForm((f) => ({ ...f, transitFrom: e.target.value }))
                }
                required
              >
                <option value="">Select city</option>
                {config.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Transit To" required>
              <select
                className="field"
                value={form.transitTo}
                onChange={(e) =>
                  setForm((f) => ({ ...f, transitTo: e.target.value }))
                }
                required
              >
                <option value="">Select city</option>
                {config.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            {transitSame && (
              <p className="sm:col-span-2 text-xs font-medium text-red-700">
                Transit From and Transit To must be different cities.
              </p>
            )}
          </>
        )}
      </div>

      <Field label="Description" required>
        <textarea
          className="field min-h-[96px]"
          value={form.description}
          onChange={(e) =>
            setForm((f) => ({ ...f, description: e.target.value }))
          }
          required
        />
      </Field>

      <Field label="Bill (upload)" hint="PDF or image — stored in Google Drive">
        <input
          type="file"
          accept="image/*,.pdf,application/pdf"
          onChange={(e) => setBill(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-[var(--muted)] file:mr-3 file:rounded-md file:border-0 file:bg-[var(--surface-2)] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[var(--ink)]"
        />
      </Field>

      {message && (
        <div
          className={`rounded-md px-3 py-2 text-sm ${
            message.type === "ok"
              ? "bg-emerald-50 text-emerald-800"
              : "bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}

      <button
        type="submit"
        disabled={!canSubmit || submitting}
        className="rounded-md bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? "Submitting…" : "Submit Expense"}
      </button>
    </form>
  );
}

function Field({
  label,
  children,
  required,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-2 text-sm font-medium text-[var(--ink)]">
        {label}
        {required && <span className="text-red-600">*</span>}
        {hint && (
          <span className="font-normal text-[var(--muted)]">— {hint}</span>
        )}
      </span>
      {children}
    </label>
  );
}
