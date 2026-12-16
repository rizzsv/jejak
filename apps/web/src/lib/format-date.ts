const DAY_MS = 24 * 60 * 60 * 1000;

const relative = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" });
const absolute = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const full = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short" });

/** "hari ini", "kemarin", "5 hari yang lalu", then a plain date after 30 days. */
export function formatRelativeDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfDate - startOfToday) / DAY_MS);
  if (days <= 0 && days > -30) return relative.format(days, "day");
  return absolute.format(date);
}

/** Full timestamp for `title` / `<time>` tooltips. */
export function formatFullDate(iso: string): string {
  return full.format(new Date(iso));
}
