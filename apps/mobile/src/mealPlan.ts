import { getLanguage } from "../../../packages/ui/language";
import type { Recipe } from "./api";
import { localDay } from "./reminderPlan";

export const slots = ["Breakfast", "Lunch", "Dinner"] as const;
export type Slot = (typeof slots)[number];
export type Meals = Record<string, Pick<Recipe, "id" | "title">>;
export type CookingLog = { id: string; day: string; event?: string }[];
export const mealKey = (day: string, slot: Slot) => day + "/" + slot;
export function week(start: string, offset = 0) {
  const [y, m, d] = start.split("-").map(Number);
  return Array.from({ length: 7 }, (_, i) =>
    localDay(new Date(y, m - 1, d + offset * 7 + i, 12)),
  );
}
export function formatDay(day: string, options: Intl.DateTimeFormatOptions) {
  return new Date(day + "T12:00:00").toLocaleDateString(
    getLanguage() === "my" ? "my-MM" : "en-US",
    options,
  );
}
export function matches(r: Recipe, day: string) {
  const usable = r.have.filter((i) => !i.expiresAt || i.expiresAt >= day);
  const missing = r.need.length + r.have.length - usable.length;
  const urgent = usable.filter(
    (i) =>
      i.expiresAt && Date.parse(i.expiresAt) - Date.parse(day) <= 2 * 86400000,
  );
  return { usable, missing, urgent };
}
export function mealSummary(r: Recipe, day: string) {
  const { missing } = matches(r, day);
  return (
    r.timeMinutes +
    " min · " +
    (missing ? missing + " missing" : "All ingredients matched")
  );
}
export function rankedMeals(
  recipes: Recipe[],
  day: string,
  slot: Slot,
  history: CookingLog = [],
) {
  return recipes
    .map((r) => {
      const { usable, missing, urgent } = matches(r, day);
      const coverage = usable.length / Math.max(1, usable.length + missing);
      const breakfast = /\b(omelette|toast|oats|smoothie|pancakes?)\b/i.test(
        r.title,
      );
      const previous = history.filter((h) => h.id === r.id);
      const recent = previous.some(
        (h) => Math.abs(Date.parse(day) - Date.parse(h.day)) < 2 * 86400000,
      );
      const familiarity = Math.min(previous.length, 3) * 0.035;
      const score =
        coverage +
        (missing === 0 ? 0.25 : 0) +
        Math.min(urgent.length, 2) * 0.14 +
        (r.saved ? 0.09 : r.inspiredBy ? 0.04 : 0) +
        familiarity -
        (recent ? 0.22 : 0) +
        (breakfast === (slot === "Breakfast") ? 0.12 : 0) -
        r.timeMinutes * 0.001;
      return { r, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((e) => e.r);
}
export function fillWeek(
  days: string[],
  meals: Meals,
  recipes: Recipe[],
  history: CookingLog,
  firstSlot: Slot,
) {
  const additions: Meals = {};
  const booked = new Set(
    days.flatMap((day) => slots.map((slot) => meals[mealKey(day, slot)]?.id)),
  );
  for (const day of days)
    for (const slot of slots) {
      if (day === days[0] && slots.indexOf(slot) < slots.indexOf(firstSlot))
        continue;
      const key = mealKey(day, slot);
      if (meals[key]) continue;
      const choice = rankedMeals(recipes, day, slot, history).find(
        (r) => !booked.has(r.id) && matches(r, day).usable.length,
      );
      if (choice) {
        additions[key] = { id: choice.id, title: choice.title };
        booked.add(choice.id);
      }
    }
  return additions;
}
export function currentSlot(hour: number): Slot {
  return hour < 11 ? "Breakfast" : hour < 16 ? "Lunch" : "Dinner";
}
