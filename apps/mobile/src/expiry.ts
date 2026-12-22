import type { Item, Recipe } from "./api";
import { week } from "./mealPlan";

export function isDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function expiryWindow(items: Item[], today: string) {
  const days = [...week(today), ...week(today, 1)];
  const groups = new Map(days.map((day) => [day, [] as Item[]]));
  const unknown: Item[] = [];
  for (const item of items) {
    if (!item.expiresAt) unknown.push(item);
    else groups.get(item.expiresAt)?.push(item);
  }
  return {
    days,
    groups,
    unknown,
    first: days.find((d) => groups.get(d)!.length) ?? today,
  };
}

// Match batches by ID so another batch of the same ingredient can't
// make a stale recipe look like it uses the selected day's groceries.
export function rescueRecipes(
  recipes: Recipe[],
  items: Item[],
  today: string,
  selected?: string,
) {
  const end = week(today)[3];
  const dates = new Map(
    items.flatMap((i) =>
      i.expiresAt && i.expiresAt >= today ? [[i.id, i.expiresAt] as const] : [],
    ),
  );
  return recipes
    .flatMap((recipe) => {
      const due = recipe.have
        .filter((i) => {
          const date = dates.get(i.id);
          return date && (selected ? date === selected : date <= end);
        })
        .sort((a, b) => dates.get(a.id)!.localeCompare(dates.get(b.id)!));
      return due.length ? [{ recipe, due, first: dates.get(due[0].id)! }] : [];
    })
    .sort(
      (a, b) =>
        a.first.localeCompare(b.first) ||
        b.due.length - a.due.length ||
        a.recipe.need.length - b.recipe.need.length ||
        a.recipe.timeMinutes - b.recipe.timeMinutes ||
        a.recipe.title.localeCompare(b.recipe.title),
    );
}
