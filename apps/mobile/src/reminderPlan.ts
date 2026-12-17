import type { Item } from "./api";

export function parseTime(value: string) {
  const match = value.trim().match(/^(\d{1,2}):?([0-5]\d)$/);
  if (!match || Number(match[1]) > 23) return null;
  return match[1].padStart(2, "0") + ":" + match[2];
}
const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (date: Date) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");

// Walk calendar dates, not 24-hour intervals, across daylight saving changes.
export function planReminders(
  items: Pick<Item, "name" | "expiresAt">[],
  time: string,
  now: Date,
  skipDay?: string,
) {
  const [hour, minute] = time.split(":").map(Number);
  const dates = new Map<
    string,
    { at: number; names: string[]; when: string }
  >();
  const sorted = items
    .filter((i) => i.expiresAt)
    .sort(
      (a, b) =>
        a.expiresAt!.localeCompare(b.expiresAt!) ||
        a.name.localeCompare(b.name),
    );
  for (const item of sorted) {
    const [year, month, day] = item.expiresAt!.split("-").map(Number);
    if (localDay(new Date(year, month - 1, day)) !== item.expiresAt) continue;
    for (let lead = 0; lead <= 2; lead++) {
      const trigger = new Date(year, month - 1, day - lead, hour, minute);
      const key = localDay(trigger);
      if (trigger.getTime() <= now.getTime() || key === skipDay) continue;
      const group = dates.get(key) ?? {
        at: trigger.getTime(),
        names: [] as string[],
        when: ["today", "tomorrow", "in two days"][lead],
      };
      group.names.push(item.name);
      dates.set(key, group);
    }
  }
  return [...dates]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 50)
    .map(([day, { at, names, when }]) => ({
      day,
      at,
      body:
        names.length === 1
          ? names[0] + " · expiry " + when + ". Find a recipe."
          : names[0] +
            " · expiry " +
            when +
            ". " +
            (names.length - 1) +
            (names.length === 2 ? " more item is" : " more items are") +
            " due soon. Find a recipe.",
    }));
}
