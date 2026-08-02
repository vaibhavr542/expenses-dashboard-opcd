import { ApprovalQueue } from "@/components/ApprovalQueue";

export default function ApprovalsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-fraunces), serif" }}
        >
          Approval Queue
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Expenses with Approval Status = Pending. Approving an owed
          reimbursement marks it Approved for Payment; rejecting forces
          Reimbursement Status to N/A.
        </p>
      </div>
      <ApprovalQueue />
    </div>
  );
}
