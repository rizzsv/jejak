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

/** A project counts as left alone after this many days without a progress commit (RIZ-95). */
export const STALE_AFTER_DAYS = 14;

/** True when `iso` is more than STALE_AFTER_DAYS before `now`. */
export function isStale(iso: string, now: Date = new Date()): boolean {
  return now.getTime() - new Date(iso).getTime() > STALE_AFTER_DAYS * DAY_MS;
}

const weekdayDate = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const clock = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });

/** Local calendar day of `iso` as YYYY-MM-DD, for grouping a timeline by day. */
export function localDayKey(iso: string): string {
  const date = new Date(iso);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear())}-${month}-${day}`;
}

/** "Hari ini", "Kemarin", otherwise "Senin, 14 Desember 2026". */
export function formatDayHeading(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfDate - startOfToday) / DAY_MS);
  if (days === 0) return "Hari ini";
  if (days === -1) return "Kemarin";
  return weekdayDate.format(date);
}

/** "14.32" in id-ID. */
export function formatTime(iso: string): string {
  return clock.format(new Date(iso));
}
