import { ExpenseForm } from "@/components/ExpenseForm";

export default function SubmitPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-fraunces), serif" }}
        >
          Submit Expense
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Dropdowns load live from the Config tab. Amounts over ₹5,000 need
          approval (server is the source of truth).
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <ExpenseForm />
      </div>
    </div>
  );
}
