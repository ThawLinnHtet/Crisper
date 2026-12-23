import { getLanguage, tr } from "../../../packages/ui/language";
import { burmeseName } from "@crisper/food";
import type { Item } from "./api";
import { asciiDigits } from "@crisper/food";

export function parseTime(value: string) {
  const match = asciiDigits(value.trim()).match(/^(\d{1,2}):?([0-5]\d)$/);
  if (!match || Number(match[1]) > 23) return null;
  return match[1].padStart(2, "0") + ":" + match[2];
}
const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (date: Date) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");

// Keep a short rolling schedule so an abandoned pantry can't notify forever.
export function planDateReviews(items: Pick<Item, "expiresAt">[], now: Date) {
  if (!items.some((i) => !i.expiresAt)) return [];
  const next = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + ((7 - now.getDay()) % 7),
    10,
  );
  if (next <= now) next.setDate(next.getDate() + 7);
  return Array.from({ length: 4 }, (_, i) => {
    const date = new Date(
      next.getFullYear(),
      next.getMonth(),
      next.getDate() + 7 * i,
      10,
    );
    return {
      day: localDay(date),
      at: date.getTime(),
      body: tr(
        "Some groceries have no expiry date. Check their labels when you have a moment.",
      ),
    };
  });
}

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
        getLanguage() === "my"
          ? burmeseName(names[0]) +
            " · " +
            (when === "today"
              ? "ယနေ့"
              : when === "tomorrow"
                ? "မနက်ဖြန်"
                : "သန်ဘက်ခါ") +
            " သက်တမ်းကုန်မည်။ " +
            (names.length > 1
              ? "နောက်ထပ် " + (names.length - 1) + " မျိုးလည်း သက်တမ်းကုန်တော့မည်။ "
              : "") +
            tr("Find a recipe")
          : names.length === 1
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
