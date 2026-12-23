import { toByteArray } from "base64-js";
import { decode } from "jpeg-js";
import { ingredient } from "@crisper/food";

export type Correction = { from: string; to: string };
type Named = { name: string };

const synonyms = new Map(
  Object.entries({
    "bell pepper": "capsicum",
    "green onion": "spring onion",
    scallion: "spring onion",
    courgette: "zucchini",
    aubergine: "eggplant",
    brinjal: "eggplant",
    ကြက်ဥ: "egg",
    ခရမ်းချဉ်သီး: "tomato",
    အာလူး: "potato",
    နို့: "milk",
    သခွားသီး: "cucumber",
  }),
);
export function foodKey(name: string) {
  const key = ingredient(name)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b(tomato|potato|mango|peach|radish)es$/, "$1")
    .replace(/berries$/, "berry")
    .replace(
      /\b(egg|apple|pear|carrot|banana|avocado|onion|cucumber|mushroom|pepper|scallion|lemon|lime|orange|grape|tortilla|zucchini|eggplant|yogurt)s$/,
      "$1",
    );
  return synonyms.get(key) ?? key;
}
export function alreadySeen(name: string, pantry: Named[], earlier: Named[]) {
  const key = foodKey(name);
  if (earlier.some((i) => foodKey(i.name) === key))
    return "Also in this scan. Select only if this is another batch.";
  if (pantry.some((i) => foodKey(i.name) === key))
    return "Already in your pantry. Select to add a separate batch.";
  return "";
}
export function learn(
  history: Correction[],
  rows: { original?: string; name: string }[],
) {
  let next = history;
  for (const { original, name } of rows) {
    if (!original || foodKey(original) === foodKey(name)) continue;
    const from = foodKey(original);
    next = [{ from, to: name }, ...next.filter((i) => i.from !== from)].slice(
      0,
      60,
    );
  }
  return next;
}

const families = [
  ["Spinach", "Kale", "Lettuce", "Bok choy"],
  ["Cucumber", "Zucchini"],
  ["Capsicum", "Chili", "Tomato"],
  ["Onion", "Garlic", "Shallot"],
  ["Spring onion", "Leek", "Chives"],
  ["Lime", "Lemon", "Orange"],
  ["Cabbage", "Lettuce", "Cauliflower"],
  ["Milk", "Yogurt", "Cream"],
  ["Apple", "Pear", "Peach"],
  ["Potato", "Sweet potato", "Ginger"],
  ["Parsley", "Cilantro", "Mint"],
  ["Pork", "Chicken", "Beef"],
];
export function choices(
  name: string,
  history: Correction[],
  alternatives: string[] = [],
  uncertain = false,
) {
  const key = foodKey(name);
  const prior = history.find((h) => h.from === key)?.to;
  const family = uncertain
    ? families.find((group) => group.some((n) => foodKey(n) === key))
    : undefined;
  const seen = new Set([key]);
  const suggestions = [];
  for (const n of [prior, ...alternatives, ...(family ?? [])]) {
    if (!n || seen.has(foodKey(n))) continue;
    seen.add(foodKey(n));
    suggestions.push(n);
    if (suggestions.length === 3) break;
  }
  return { prior, suggestions };
}

// Score only a small, locally re-encoded thumbnail. Low detail can also
// mean a smooth surface, so the warning is always optional.
export function qualityWarning(jpeg: string) {
  const { data, width, height } = decode(toByteArray(jpeg), {
    useTArray: true,
    maxResolutionInMP: 0.2,
    maxMemoryUsageInMB: 12,
  });
  const gray = new Uint8Array(width * height);
  let light = 0,
    detail = 0;
  for (let i = 0; i < gray.length; i++) {
    gray[i] =
      (77 * data[i * 4] + 150 * data[i * 4 + 1] + 29 * data[i * 4 + 2]) >> 8;
    light += gray[i];
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap =
        4 * gray[i] -
        gray[i - 1] -
        gray[i + 1] -
        gray[i - width] -
        gray[i + width];
      detail += lap * lap;
    }
  }
  if (light / gray.length < 48)
    return "This photo looks dark. Turn on a light or move closer.";
  if (detail / gray.length < 42)
    return "This photo may be blurry. Hold still and wait for the camera to focus.";
  return "";
}
