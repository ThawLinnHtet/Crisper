import type { Item } from "@prisma/client";
import { after, diff } from "./domain";
type Outcome = Pick<Item, "normalizedName" | "status" | "resolvedOn">;

export function summarize(rows: Outcome[], today: string, days: 7 | 30) {
  const history = Array.from({ length: days }, (_, i) => ({
    date: after(today, i - days + 1),
    used: 0,
    discarded: 0,
  }));
  const previous = { used: 0, discarded: 0 };
  const current = { used: 0, discarded: 0 };
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.resolvedOn || row.status === "ACTIVE") continue;
    const age = diff(today, row.resolvedOn);
    if (!Number.isInteger(age) || age < 0 || age >= days * 2) continue;
    const key = row.status === "USED" ? "used" : "discarded";
    if (age >= days) {
      previous[key]++;
      continue;
    }
    current[key]++;
    history[days - 1 - age][key]++;
    if (key === "discarded")
      counts.set(row.normalizedName, (counts.get(row.normalizedName) ?? 0) + 1);
  }
  const frequent = [...counts]
    .filter(([, n]) => n > 1)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));
  return { ...current, previous, history, frequent };
}
