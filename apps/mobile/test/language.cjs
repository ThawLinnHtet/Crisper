const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  tr,
  myText,
  getLanguage,
  setLanguage,
} = require("../../../packages/ui/language.ts");
const { recipes } = require("../../api/src/seed.ts");
const {
  planDateReviews,
  planReminders,
  parseTime,
} = require("../src/reminderPlan.ts");
test("both languages use the same recipes, quantities and dates", () => {
  assert.equal(getLanguage(), "en");
  assert.equal(tr("Recipes"), "Recipes");
  for (const recipe of recipes) {
    for (const value of [
      recipe.title,
      ...recipe.steps,
      ...recipe.ingredients,
    ]) {
      assert.match(myText(value), /[က-အ]/, value);
    }
  }
  assert.equal(myText("250 g"), "250 ဂရမ်");
  assert.equal(
    myText("spinach and tomatoes"),
    myText("spinach") + " နှင့် " + myText("tomatoes"),
  );
  assert.equal(
    myText("milk instead of yogurt"),
    myText("yogurt") + " အစား " + myText("milk"),
  );
  assert.equal(myText("  Family snack  "), "  Family snack  ");
  assert.equal(myText("constructor"), "constructor");
  assert.equal(parseTime("၁၈:၃၀"), "18:30");
});
test("switching language refreshes local notification text without moving the reminder", () => {
  const now = new Date(2026, 6, 6, 9),
    items = [
      { name: "Milk", expiresAt: "2026-07-07" },
      { name: "Eggs", expiresAt: null },
    ];
  const before = planReminders(items, "12:30", now);
  try {
    setLanguage("my");
    assert.equal(tr("Recipes"), "ဟင်းချက်နည်း");
    const after = planReminders(items, "12:30", now);
    assert.deepEqual(
      after.map((e) => e.at),
      before.map((e) => e.at),
    );
    assert.match(after[0].body, /မနက်ဖြန်/);
    assert.match(after[1].body, /ယနေ့/);
    assert.match(planDateReviews(items, now)[0].body, /[က-အ]/);
  } finally {
    setLanguage("en");
  }
  assert.equal(tr("Recipes"), "Recipes");
});
