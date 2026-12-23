const foods = require("./foods.json");
const dishes = require("./dishes.json");
const inverse = new Map(Object.entries(foods).map(([en, my]) => [my, en]));
for (const [my, en] of Object.entries({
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
  inverse.set(my, en);
function ingredient(name) {
  return (
    inverse.get(
      name
        .trim()
        .replace(/[\u200b\u200c\u200d ]/g, "")
        .normalize("NFC"),
    ) ?? name
  );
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
  foods,
  dishes,
  ingredient,
  burmeseName,
  asciiDigits,
  measureUnit,
  grams,
};
