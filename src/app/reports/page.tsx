import { CostReportTable } from "@/components/CostReportTable";

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-fraunces), serif" }}
        >
          Cost Report
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Live pivot: rows = colleges + Transit + General, columns = sub
          categories, cells = sum of amount.
        </p>
      </div>
      <CostReportTable />
    </div>
  );
}
