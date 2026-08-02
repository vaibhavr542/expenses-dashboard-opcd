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
          Live pivot with filters and charts: colleges + Transit + Grand
          Finale + General × sub categories.
        </p>
      </div>
      <CostReportTable />
    </div>
  );
}
