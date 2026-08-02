import { ReimbursementTracker } from "@/components/ReimbursementTracker";

export default function ReimbursementsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-fraunces), serif" }}
        >
          Reimbursement Tracker
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Grouped by Payment Source Name. Toggle Paid history to see settled
          items.
        </p>
      </div>
      <ReimbursementTracker />
    </div>
  );
}
