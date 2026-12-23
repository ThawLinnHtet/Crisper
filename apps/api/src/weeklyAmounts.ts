import { normalize, staples } from "./domain";
import { dishes, grams, measureUnit } from "@crisper/food";

type Recipe = { id: string; ingredients: string[]; servings: number };
type Stock = {
  normalizedName: string;
  expiresAt: string | null;
  quantity: number | null;
  unit: string | null;
};
type Amount = { quantity: number; unit: string };
type Need = { name: string; uses: number; quantity?: number; unit?: string };

// Match the measured ingredient in each seeded recipe's instructions.
// A shared cup of mixed vegetables cannot be split accurately by ingredient.
const bases: [string, string, number, string][] = [
  ["omelette", "egg", 4, "pcs"],
  ["fried-rice", "cooked rice", 2, "cups"],
  ["toast", "bread", 4, "slices"],
  ["soup", "potato", 2, "pcs"],
  ["chopped-salad", "cucumber", 1, "pcs"],
  ["pasta", "pasta", 180, "g"],
  ["smoothie", "banana", 2, "pcs"],
  ["chickpea-skillet", "canned chickpeas", 1, "can"],
  ["tofu-stir-fry", "tofu", 250, "g"],
  ["wraps", "tortilla", 4, "pcs"],
];
export function measured(
  recipe: Recipe,
  name: string,
  servings: number,
): Amount | undefined {
  const dish = dishes.find((d) => d.id === recipe.id);
  if (dish && dish.ingredients[0] === name)
    return { quantity: (dish.quantity * servings) / 2, unit: dish.unit };
  const base = bases.find(
    ([kind, food]) => recipe.id.endsWith("-" + kind) && food === name,
  );
  if (!base || !Number.isFinite(recipe.servings) || recipe.servings <= 0)
    return;
  return { quantity: (base[2] * servings) / recipe.servings, unit: base[3] };
}
function convert(stock: Stock, unit: string) {
  if (stock.quantity === null) return;
  const u = measureUnit(stock.unit ?? "").toLowerCase();
  if (unit === "g") return grams(stock.quantity, u);
  if (unit === "ml") {
    if (["l", "liter", "litre", "liters", "litres"].includes(u))
      return stock.quantity * 1000;
    return u === "ml" ? stock.quantity : undefined;
  }
  const aliases: Record<string, string[]> = {
    pcs: ["", "pc", "pcs", "piece", "pieces", "item", "items", "unit", "units"],
    cups: ["cup", "cups"],
    slices: ["slice", "slices"],
    can: ["can", "cans"],
  };
  if (aliases[unit].includes(u)) return stock.quantity;
  if (unit === "pcs" && normalize(u) === stock.normalizedName)
    return stock.quantity;
  return;
}

export function weekNeeds(
  plans: { day: string; recipe: Recipe }[],
  stock: Stock[],
  servings: number,
) {
  const batches = stock
    .map((i) => ({ ...i }))
    .sort((a, b) =>
      (a.expiresAt ?? "9999-12-31").localeCompare(b.expiresAt ?? "9999-12-31"),
    );
  const rows = new Map<string, Need>();
  const check = new Set<string>();
  const uses = new Map<string, number>();
  for (const { day, recipe } of [...plans].sort((a, b) =>
    a.day.localeCompare(b.day),
  )) {
    for (const name of recipe.ingredients) {
      const key = normalize(name);
      if (staples.has(key)) continue;
      uses.set(key, (uses.get(key) ?? 0) + 1);
      const usable = batches.filter(
        (i) =>
          i.normalizedName === key &&
          (!i.expiresAt || i.expiresAt >= day) &&
          i.quantity !== 0,
      );
      const target = measured(recipe, name, servings);
      if (!target) {
        check.add(name);
        if (!usable.length) rows.set(key, { name, uses: 0 });
        continue;
      }
      let needed = target.quantity,
        unknown = false;
      for (const batch of usable) {
        const available = convert(batch, target.unit);
        if (available === undefined) {
          unknown = true;
          continue;
        }
        const used = Math.min(needed, available);
        needed -= used;
        batch.quantity = available - used;
        batch.unit = target.unit;
        if (needed < 1e-7) break;
      }
      if (needed < 1e-7) continue;
      if (unknown) {
        check.add(name);
        continue;
      }
      const row = rows.get(key) ?? {
        name,
        uses: 0,
        quantity: 0,
        unit: target.unit,
      };
      if (row.quantity !== undefined) row.quantity += needed;
      rows.set(key, row);
    }
  }
  for (const [key, row] of rows) {
    row.uses = uses.get(key)!;
    if (check.has(row.name)) {
      delete row.quantity;
      delete row.unit;
    } else if (row.quantity !== undefined) {
      row.quantity =
        Math.ceil(row.quantity * (row.unit === "cups" ? 100 : 1) - 1e-7) /
        (row.unit === "cups" ? 100 : 1);
      if (row.quantity > 1 && row.unit === "can") row.unit = "cans";
      if (row.quantity === 1 && (row.unit === "slices" || row.unit === "cups"))
        row.unit = row.unit.slice(0, -1);
    }
  }
  return { rows: [...rows.values()], check: [...check] };
}
