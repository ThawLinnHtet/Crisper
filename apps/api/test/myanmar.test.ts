import { test } from "node:test";
import assert from "node:assert/strict";
import { dishes, foods, ingredient } from "@crisper/food";
import { normalize } from "../src/domain";
import { parseDetections } from "../src/recognition";
import { receiptItems } from "../src/receipt";
import { myanmarRecipes } from "../src/seed";
import { weekNeeds } from "../src/weeklyAmounts";
test("the Myanmar collection has 20 bilingual dishes and a round-trippable pantry vocabulary", () => {
  assert.equal(dishes.length, 20);
  for (const dish of dishes) {
    assert.equal(dish.mySteps.length, dish.steps.length);
    assert.ok(dish.mySteps.every((s) => /[က-အ]/.test(s)));
    for (const en of dish.ingredients) {
      assert.ok(foods[en], en);
      assert.equal(normalize(ingredient(foods[en])), normalize(en), en);
    }
  }
  assert.notEqual(normalize("ပဲပြား"), normalize("ရှမ်းတို့ဟူး"));
  assert.equal(normalize("ကြက်သွန်ဖြူ"), "garlic");
});
test("local pack sizes and purchases exclude kyat prices, totals, dates and nonfoods", () => {
  const items = receiptItems(
    JSON.stringify({
      items: [
        { food: true, name: "ငါး", sizeLabel: "၁၀ ကျပ်သား" },
        { food: true, name: "ကြက်ဥ", quantity: "၆" },
        { food: true, name: "စုစုပေါင်း" },
        { food: true, name: "ဆပ်ပြာ" },
        { food: true, name: "ကျပ်" },
      ],
    }),
  );
  assert.deepEqual(
    items.map((i) => [normalize(i.name), i.quantity]),
    [
      ["fish", 10],
      ["egg", 6],
    ],
  );
  assert.ok(items.every((i) => i.needsReview));
  assert.equal(items[0].unit, "tical");
  const read = (sizeLabel: string) =>
    parseDetections(
      JSON.stringify([{ name: "Rice", confidence: 1, sizeLabel }]),
    )[0];
  assert.equal(read("အသားတင် ၀.၅ ပိဿာ").quantity, 0.5);
  assert.equal(read("၂၀၀၀ ကျပ်").quantity, undefined);
});
test("weight conversion and coconut milk volumes are applied only to compatible groceries", () => {
  const needs = (id: string, name: string, quantity: number, unit: string) =>
    weekNeeds(
      [{ day: "2027-01-01", recipe: myanmarRecipes.find((r) => r.id === id)! }],
      [{ normalizedName: normalize(name), quantity, unit, expiresAt: null }],
      2,
    ).rows.find((i) => i.name === name);
  assert.equal(needs("mm-nga-htamin", "fish", 10, "ကျပ်သား")?.quantity, 17);
  assert.equal(needs("mm-nga-htamin", "fish", 1, "viss"), undefined);
  assert.equal(
    needs("mm-shwe-yin-aye", "coconut milk", 0.25, "လီတာ")?.quantity,
    150,
  );
});
