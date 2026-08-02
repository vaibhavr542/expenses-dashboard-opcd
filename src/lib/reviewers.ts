export interface Reviewer {
  name: string;
  pin: string;
}

/** Load designated reviewers from env (PINs never stored in the Sheet). */
export function getReviewers(): Reviewer[] {
  const reviewers: Reviewer[] = [];

  for (let i = 1; i <= 3; i++) {
    const name = process.env[`REVIEWER_${i}_NAME`]?.trim() ?? "";
    const pin = process.env[`REVIEWER_${i}_PIN`]?.trim() ?? "";
    if (name && pin) {
      reviewers.push({ name, pin });
    }
  }

  return reviewers;
}

/** Match a PIN to a reviewer. Returns null on no match (no hints). */
export function matchReviewerByPin(pin: string): Reviewer | null {
  const normalized = pin.trim();
  if (!normalized) return null;
  return getReviewers().find((r) => r.pin === normalized) ?? null;
}

/** True if the name is one of the three designated reviewers. */
export function isDesignatedReviewer(name: string): boolean {
  const normalized = name.trim();
  if (!normalized) return false;
  return getReviewers().some((r) => r.name === normalized);
}
