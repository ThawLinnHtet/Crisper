import type { Shopping } from "./api";
import { ingredient } from "@crisper/food";

// Specific prepared foods take priority over individual ingredient words.
const rules: [string, RegExp][] = [
  ["Frozen", /\b(frozen|ice cream|sorbet|popsicles?)\b/],
  [
    "Drinks",
    /\b(juices?|sodas?|tea|coffee|water|lemonade|cola|kombucha|smoothies?)\b/,
  ],
  [
    "Bakery",
    /\b(bread|loaf|bagels?|tortillas?|buns?|pita|croissants?|wraps?)\b/,
  ],
  [
    "Pantry staples",
    /\b(canned|tinned|dried|sauces?|paste|puree|purée|powder|oil|vinegar|peanut butter|coconut milk|black pepper|salt|pasta|noodles?|rice|oats|cereal|lentils?|chickpeas?|flour|sugar|spices?|cumin|honey|nuts?|jam|beans?|stock|soup|chocolate|crackers?|chips)\b/,
  ],
  [
    "Dairy & eggs",
    /\b(milk|eggs?|butter|yogurt|yoghurt|cheese|cheddar|cream|ricotta|feta|mozzarella|parmesan)\b/,
  ],
  [
    "Meat & seafood",
    /\b(beef|steak|pork|chicken|turkey|fish|salmon|tuna|shrimp|prawns?|bacon|ham|sausages?|lamb|seafood)\b/,
  ],
  ["Chilled", /\b(tofu|tempeh|hummus)\b/],
  [
    "Produce",
    /\b(tomato(es)?|potato(es)?|carrots?|eggplants?|zucchini|courgettes?|onions?|leeks?|ginger|garlic|spinach|lettuce|broccoli|cauliflower|cabbage|corn|kale|celery|peppers?|capsicums?|chill?i(es)?|radish(es)?|peas|cucumbers?|mushrooms?|pumpkins?|avocados?|bananas?|apples?|pears?|peach(es)?|mango(es)?|pineapples?|oranges?|grapes?|lemons?|limes?|[a-z]*berr(y|ies)|mint|basil|cilantro|scallions?|parsley|coriander)\b/,
  ],
];
const order = [
  "Produce",
  "Bakery",
  "Dairy & eggs",
  "Meat & seafood",
  "Chilled",
  "Frozen",
  "Pantry staples",
  "Drinks",
  "Other",
  "In basket",
];
export function aisle(name: string) {
  name = ingredient(name);
  return (
    rules.find(([, pattern]) => pattern.test(name.toLowerCase()))?.[0] ??
    "Other"
  );
}
export function shoppingGroups(items: Shopping[]) {
  const groups = new Map<string, Shopping[]>();
  for (const item of items) {
    const key = item.checked ? "In basket" : aisle(item.name);
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return order.flatMap((title) => {
    const rows = groups.get(title);
    return rows
      ? [{ title, rows: rows.sort((a, b) => a.name.localeCompare(b.name)) }]
      : [];
  });
}
