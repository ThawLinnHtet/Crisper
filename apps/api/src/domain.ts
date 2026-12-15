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
  if (Object.hasOwn(aliases, n)) return aliases[n];
  return Object.hasOwn(aliases, singular) ? aliases[singular] : singular;
}
export const label = z.string().trim().min(1).max(80);
export const id = z.string().uuid();
export const draft = z.object({
  name: label,
  category: label.optional(),
  quantity: z.number().positive().max(100000).nullable().optional(),
  unit: label.nullable().optional(),
  expiresAt: z.iso.date().nullish(),
});
export const detection = draft.omit({ expiresAt: true }).extend({
  category: label.optional().catch(undefined),
  basis: z
    .enum(["visible", "label", "uncertain"])
    .optional()
    .catch("uncertain"),
  sizeLabel: label.optional().catch(undefined),
  unit: label.optional().catch(undefined),
  confidence: z.number().min(0).max(1),
  quantity: z.number().int().positive().max(100000).optional().catch(undefined),
  expiryLabel: label.optional().catch(undefined),
  box: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .refine(
      ([x, y, r, b]) => x >= 0 && y >= 0 && r <= 1 && b <= 1 && x < r && y < b,
    )
    .optional()
    .catch(undefined),
});
export function prepare(input: z.infer<typeof draft>, today: string) {
  const category = input.category ?? "Other";
  const expiresAt = input.expiresAt ?? null;
  return {
    ...input,
    category,
    normalizedName: normalize(input.name),
    expiresAt,
    shelfLifeDays: expiresAt ? Math.max(1, diff(expiresAt, today)) : null,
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
            (i.expiresAt === null || i.expiresAt >= today) &&
            i.normalizedName === normalize(n),
        )
        .sort((a, b) =>
          a.expiresAt === null
            ? Number(b.expiresAt !== null)
            : b.expiresAt === null
              ? -1
              : a.expiresAt.localeCompare(b.expiresAt),
        )[0],
  );
  const have = matches.filter(Boolean);
  const need = required.filter((_, i) => !matches[i]);
  const coverage = required.length ? have.length / required.length : 1;
  const remaining = have.map((i) =>
    i.expiresAt ? diff(i.expiresAt, today) : Infinity,
  );
  const urgency =
    remaining.reduce(
      (s, d) => s + (!Number.isFinite(d) ? 0 : d <= 1 ? 1 : d <= 3 ? 0.6 : 0.2),
      0,
    ) / (have.length || 1);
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
