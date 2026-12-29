/** How long a gift's Pro lasts, in days from the claim. null = lifetime. */
export const PRO_LENGTHS: { days: number | null; name: string }[] = [
  { days: 7, name: "1 week" },
  { days: 30, name: "1 month" },
  { days: 90, name: "3 months" },
  { days: 365, name: "1 year" },
  { days: null, name: "Lifetime" },
];

export const proLengthName = (days: number | null) =>
  PRO_LENGTHS.find((l) => l.days === days)?.name ?? `${days} day${days === 1 ? "" : "s"}`;

/** "1 month of Pro", "lifetime Pro" */
export const proGiftName = (days: number | null) => (days === null ? "lifetime Pro" : `${proLengthName(days)} of Pro`);
