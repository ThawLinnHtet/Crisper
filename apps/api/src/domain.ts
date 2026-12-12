import { z } from "zod";
import type { User, Recipe, Item } from "@prisma/client";
export const day = 86400000;
export const dateAt = (timezone: string, now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
export const after = (date: string, days: number) =>
  new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
export const diff = (end: string, start: string) =>
  (Date.parse(end) - Date.parse(start)) / day;
const aliases: Record<string, string> = {
  scallion: "spring onion",
  "green onion": "spring onion",
  tomatoes: "tomato",
  potatoes: "potato",
  berries: "berry",
  leaves: "leaf",
  "bell pepper": "capsicum",
  chillies: "chili",
  chilli: "chili",
  "chicken breast": "chicken",
  "raw fish": "fish",
  "raw chicken": "chicken",
  "olive oil": "oil",
  "black pepper": "pepper",
};
export function normalize(name: string) {
  const n = name.toLowerCase().trim().replace(/\s+/g, " ");
  const singular = n.replace(/ies$/, "y").replace(/(?<![sui])s$/, "");
  return aliases[n] || aliases[singular] || singular;
}
const lives: Record<string, number> = {
  "leafy green": 5,
  spinach: 5,
  lettuce: 5,
  kale: 5,
  berry: 5,
  strawberry: 5,
  blueberry: 5,
  tomato: 7,
  carrot: 21,
  cabbage: 21,
  egg: 21,
  milk: 7,
  "hard cheese": 30,
  cheddar: 30,
  bread: 5,
  chicken: 2,
  fish: 2,
  "cooked leftover": 3,
  leftover: 3,
};
export const shelf = (name: string, category = "") =>
  lives[normalize(name)] ?? lives[normalize(category)] ?? 5;
export const label = z.string().trim().min(1).max(80);
export const id = z.string().uuid();
export const draft = z.object({
  name: label,
  category: label.optional(),
  quantity: z.number().positive().max(100000).nullable().optional(),
  unit: label.nullable().optional(),
  expiresAt: z.iso.date().optional(),
});
export const detection = draft.omit({ expiresAt: true }).extend({
  confidence: z.number().min(0).max(1),
  box: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});
export function prepare(input: z.infer<typeof draft>, today: string) {
  const category = input.category ?? "Other";
  const expiresAt =
    input.expiresAt ?? after(today, shelf(input.name, category));
  return {
    ...input,
    category,
    normalizedName: normalize(input.name),
    expiresAt,
    shelfLifeDays: Math.max(1, diff(expiresAt, today)),
  };
}
export const publicUser = ({
  id,
  email,
  name,
  timezone,
  notifyHour,
  preferences,
}: User) => ({ id, email, name, timezone, notifyHour, preferences });
export const staples = new Set(["salt", "pepper", "oil", "water"]);
export function rank(recipe: Recipe, items: Item[], today: string) {
  const required = recipe.ingredients.filter((n) => !staples.has(normalize(n)));
  const matches = required.map(
    (n) =>
      items
        .filter(
          (i) =>
            i.status === "ACTIVE" &&
            i.expiresAt >= today &&
            i.normalizedName === normalize(n),
        )
        .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0],
  );
  const have = matches.filter(Boolean);
  const need = required.filter((_, i) => !matches[i]);
  const coverage = required.length ? have.length / required.length : 1;
  const remaining = have.map((i) => diff(i.expiresAt, today));
  const urgency =
    remaining.reduce((s, d) => s + (d <= 1 ? 1 : d <= 3 ? 0.6 : 0.2), 0) /
    (have.length || 1);
  return {
    ...recipe,
    have,
    need,
    coverage,
    expiring: have.filter((_, i) => remaining[i] <= 3).map((i) => i.name),
    score:
      0.6 * coverage + 0.3 * urgency - (0.1 * Math.min(need.length, 5)) / 5,
  };
}
export const sortRanked = (
  a: ReturnType<typeof rank>,
  b: ReturnType<typeof rank>,
) =>
  b.score - a.score ||
  a.timeMinutes - b.timeMinutes ||
  a.id.localeCompare(b.id);
