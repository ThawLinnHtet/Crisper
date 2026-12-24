const foods = require("./foods.json");
const dishes = require("./dishes.json");
const compact = (text) =>
  text.replace(/[\u200b-\u200d\s]/g, "").normalize("NFC");
const inverse = new Map(
  Object.entries(foods).map(([en, my]) => [compact(my), en]),
);
for (const [my, en] of Object.entries({
  တို့ဟူး: "shan tofu",
  ရှမ်းတိုဟူး: "shan tofu",
  ပဲပိစပ်တိုဟူး: "tofu",
  လက်ဖက်အနှစ်: "pickled tea leaves",
  ကန်စွန်း: "water spinach",
  ငါးငံပြာရည်: "fish sauce",
  ကြက်သွန်နီဥ: "onion",
  ဆန်ဖြူ: "rice",
  နွားနို့ချို: "milk",
  နွားနို့: "milk",
  ခရမ်းချဉ်: "tomato",
  ခရမ်းချဥ်သီး: "tomato",
  ကြက်ဥများ: "egg",
  ကြက်ဉ: "egg",
  ရှမ်းတိုဖူး: "shan tofu",
  တိုဟူး: "shan tofu",
  တိုဖူး: "shan tofu",
  ထမင်းဖြူ: "cooked rice",
  ဆန်ခေါက်ဆွဲ: "rice noodles",
  နံနံ: "cilantro",
  နံနံပင်: "cilantro",
  ဂျင်း: "ginger",
  ငရုတ်: "chili",
  ငရုပ်သီး: "chili",
  ပဲမှုန့်: "chickpea flour",
  လက်ဖက်: "pickled tea leaves",
  နို့ဆီ: "condensed milk",
  ကြက်သွန်မြိတ်: "spring onion",
}))
  inverse.set(compact(my), en);
function ingredient(name) {
  return inverse.get(compact(name)) ?? name;
}
// Match ingredient identities across shelves without treating different
// products (e.g. olive oil and cooking oil) as interchangeable.
const scanAliases = new Map(
  Object.entries({
    "bell pepper": "capsicum",
    "green onion": "spring onion",
    scallion: "spring onion",
    courgette: "zucchini",
    aubergine: "eggplant",
    brinjal: "eggplant",
    "lady's finger": "okra",
    "lady finger": "okra",
    chilli: "chili",
    chillies: "chili",
    "morning glory": "water spinach",
    "water convolvulus": "water spinach",
    "kang kong": "water spinach",
    "soy tofu": "tofu",
    "bean curd": "tofu",
    "burmese tofu": "shan tofu",
    "chickpea tofu": "shan tofu",
    "fermented tea leaves": "pickled tea leaves",
    lahpet: "pickled tea leaves",
    "ngan bya yay": "fish sauce",
    ngapi: "fish paste",
    "coriander leaves": "cilantro",
    "coriander leaf": "cilantro",
    "uncooked rice": "rice",
    "raw rice": "rice",
    "raw chicken": "chicken",
    "raw fish": "fish",
  }),
);
function foodKey(name) {
  const raw = name
    .normalize("NFC")
    .replace(/[\u200b-\u200d]/g, "")
    .trim();
  const key = ingredient(raw)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
  const singular = key
    .replace(/\b(tomato|potato|mango|peach|radish)es$/, "$1")
    .replace(/berries$/, "berry")
    .replace(
      /\b(egg|apple|pear|carrot|banana|avocado|onion|cucumber|mushroom|pepper|scallion|lemon|lime|orange|grape|tortilla|zucchini|eggplant|yogurt|courgette|brinjal|aubergine|finger|chili|shallot|pumpkin|cabbage|leek|plum|melon)s$/,
      "$1",
    );
  return scanAliases.get(singular) ?? singular;
}
function burmeseName(name) {
  const key = name.trim().toLowerCase();
  for (const k of [
    key,
    key
      .replace(/(potato|tomato|mango|peach|radish)es$/, "$1")
      .replace(/berries$/, "berry")
      .replace(/s$/, ""),
  ]) {
    if (Object.hasOwn(foods, k)) return foods[k];
  }
  return name;
}
const asciiDigits = (text) =>
  text.replace(/[၀-၉]/g, (n) => String(n.charCodeAt(0) - 0x1040));
const units = new Map(
  Object.entries({
    ပိဿာ: "viss",
    ပိသာ: "viss",
    ပိဿာချိန်: "viss",
    ကျပ်သား: "tical",
    ကျပ်သါး: "tical",
    ticals: "tical",
    visses: "viss",
    ဂရမ်: "g",
    ကီလို: "kg",
    ကီလိုဂရမ်: "kg",
    မီလီလီတာ: "ml",
    လီတာ: "L",
    လုံး: "pcs",
    ခု: "pcs",
    စည်း: "bunch",
    ဘူး: "can",
    ထုပ်: "pack",
    ခွက်: "cups",
    ချပ်: "slices",
  }),
);
function measureUnit(unit) {
  return units.get(unit.trim().toLowerCase()) ?? unit.trim();
}
function grams(qty, unit) {
  const u = measureUnit(unit).toLowerCase();
  if (u === "viss") return qty * 1632.93;
  if (u === "tical") return qty * 16.3293;
  if (["kg", "kilogram", "kilograms"].includes(u)) return qty * 1000;
  if (["g", "gram", "grams"].includes(u)) return qty;
}
module.exports = {
  foodKey,
  foods,
  dishes,
  ingredient,
  burmeseName,
  asciiDigits,
  measureUnit,
  grams,
};
