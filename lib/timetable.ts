export type Event = { id: number; title: string; day: string; note: string; is_poll: boolean };

/** Today's date in Lagos, as YYYY-MM-DD. */
export const lagosToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "Held" once the day has passed in Lagos, "Today" on the day, otherwise how far off it is. */
export function status(day: string, today = lagosToday()): { label: string; kind: "held" | "today" | "soon" | "later" } {
  const d = days(today, day);
  if (d < 0) return { label: "Held", kind: "held" };
  if (d === 0) return { label: "Today", kind: "today" };
  if (d === 1) return { label: "Tomorrow", kind: "soon" };
  return { label: `In ${d} days`, kind: d <= 30 ? "soon" : "later" };
}

export const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
