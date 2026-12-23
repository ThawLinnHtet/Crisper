import { z } from "zod";
import { ingredient } from "@crisper/food";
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
  ကြက်ဥ: "egg",
  ခရမ်းချဉ်သီး: "tomato",
  အာလူး: "potato",
  ကြက်သွန်နီ: "onion",
  ကြက်သွန်ဖြူ: "garlic",
  နို့: "milk",
  ငါး: "fish",
  ချင်း: "ginger",
  ငရုတ်သီး: "chili",
  သခွားသီး: "cucumber",
  ထမင်း: "cooked rice",
  brinjal: "eggplant",
  aubergine: "eggplant",
  "lady's finger": "okra",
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
  const n = ingredient(name).toLowerCase().trim().replace(/\s+/g, " ");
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
  labelText: label.optional().catch(undefined),
  alternatives: z.array(label).max(2).optional().catch(undefined),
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
// Give direct matches priority. Optional alternatives never increase coverage.
const alternatives = new Map<string, string[]>();
for (const group of [
  ["kale", "spinach"],
  ["leek", "spring onion", "onion"],
  ["apple", "pear"],
  ["strawberry", "blueberry", "raspberry"],
  ["lemon", "lime"],
  ["zucchini", "courgette"],
  ["broccoli", "cauliflower"],
  ["pumpkin", "butternut squash"],
]) {
  for (const name of group)
    alternatives.set(
      name,
      group.filter((other) => other !== name),
    );
}
export function rank(
  recipe: Recipe,
  items: Item[],
  today: string,
  favorites: Recipe[] = [],
) {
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
  const taken = new Set(have.map((i) => i.normalizedName));
  const swaps = need.flatMap((missing) => {
    const choices = alternatives.get(normalize(missing));
    if (!choices) return [];
    const item = items
      .filter(
        (i) =>
          i.status === "ACTIVE" &&
          (!i.expiresAt || i.expiresAt >= today) &&
          !taken.has(i.normalizedName) &&
          choices.includes(i.normalizedName),
      )
      .sort(
        (a, b) =>
          (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999") ||
          a.id.localeCompare(b.id),
      )[0];
    if (!item) return [];
    taken.add(item.normalizedName);
    return [{ missing, item }];
  });
  const related = favorites
    .filter((saved) => saved.id !== recipe.id)
    .map((saved) => ({
      title: saved.title,
      shared: required.filter((i) => saved.ingredients.includes(i)).length,
    }))
    .filter((s) => s.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.title.localeCompare(b.title))[0];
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
    swaps,
    inspiredBy: related?.title,
    coverage,
    expiring: have.filter((_, i) => remaining[i] <= 3).map((i) => i.name),
    score:
      0.6 * coverage +
      0.3 * urgency +
      Math.min(related?.shared ?? 0, 2) * 0.035 +
      (0.04 * swaps.length) / (required.length || 1) -
      (0.1 * Math.min(need.length, 5)) / 5,
  };
}
export const sortRanked = (
  a: ReturnType<typeof rank>,
  b: ReturnType<typeof rank>,
) =>
  b.score - a.score ||
  a.timeMinutes - b.timeMinutes ||
  a.id.localeCompare(b.id);
