import Link from "next/link";

const CARDS = [
  {
    href: "/submit",
    title: "Submit Expense",
    body: "Log a new expense with bill upload. Approval and reimbursement fields are calculated server-side.",
  },
  {
    href: "/approvals",
    title: "Approval Queue",
    body: "Review expenses over ₹5,000. Approve or reject as a selected team member.",
  },
  {
    href: "/reimbursements",
    title: "Reimbursements",
    body: "Track amounts owed by payment source name and mark them paid when settled.",
  },
  {
    href: "/reports",
    title: "Cost Report",
    body: "Pivot of spend by college / transit / general across sub-categories.",
  },
];

export default function HomePage() {
  return (
    <div className="space-y-8">
      <div>
        <p
          className="text-sm font-medium uppercase tracking-[0.14em] text-[var(--accent)]"
          style={{ fontFamily: "var(--font-fraunces), serif" }}
        >
          OPCD
        </p>
        <h1
          className="mt-2 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl"
          style={{ fontFamily: "var(--font-fraunces), serif" }}
        >
          Expense Portal
        </h1>
        <p className="mt-3 max-w-xl text-[var(--muted)]">
          Internal tracker backed by Google Sheets and Drive. No login for v1 —
          pick your name when submitting or reviewing.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {CARDS.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-[var(--accent)]"
          >
            <h2 className="text-lg font-semibold text-[var(--ink)] group-hover:text-[var(--accent)]">
              {card.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              {card.body}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
