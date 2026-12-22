const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isDate, expiryWindow, rescueRecipes } = require("../src/expiry.ts");
const { planDateReviews, localDay } = require("../src/reminderPlan.ts");
const item = (id, expiresAt) => ({ id, expiresAt, name: "Milk" });
test("the 14-day calendar separates undated and expired items across year boundaries", () => {
  const items = [
    item("a", null),
    item("b", "2026-12-30"),
    item("c", "2027-01-01"),
    item("d", "2027-01-01"),
    item("e", "2027-01-13"),
    item("f", "2027-01-14"),
  ];
  const { days, groups, first, unknown } = expiryWindow(items, "2026-12-31");
  assert.equal(days.length, 14);
  assert.equal(first, "2027-01-01");
  assert.equal(days[13], "2027-01-13");
  assert.equal(groups.get(first).length, 2);
  assert.equal([...groups.values()].flat().length, 3);
  assert.deepEqual(unknown, [items[0]]);
  assert.equal(isDate("2028-02-29"), true);
  for (const date of [
    "2027-02-29",
    "2027-13-01",
    "2027-04-31",
    "22-02-2027",
    "",
  ])
    assert.equal(isDate(date), false);
});
test("rescue matches actual batches with earliest dates first and skips expired or unknown food", () => {
  const today = "2027-01-01",
    stock = [
      item("u", null),
      item("old", "2026-12-31"),
      item("a", today),
      item("b", "2027-01-03"),
      item("c", "2027-01-11"),
    ];
  const recipes = stock
    .map((i) => ({ title: i.id, have: [i], need: [], timeMinutes: 10 }))
    .reverse();
  recipes.push({
    title: "both",
    have: [stock[2], stock[3]],
    need: [],
    timeMinutes: 25,
  });
  assert.deepEqual(
    rescueRecipes(recipes, stock, today).map((r) => r.recipe.title),
    ["both", "a", "b"],
  );
  assert.deepEqual(
    rescueRecipes(recipes, stock, today, "2027-01-11").map(
      (r) => r.recipe.title,
    ),
    ["c"],
  );
  assert.equal(
    rescueRecipes(recipes, stock.slice(0, 4), today, "2027-01-11").length,
    0,
  );
});
test("review reminders use the next Sunday at 10 local time and never catch up", () => {
  const milk = [item("a", null)];
  assert.equal(planDateReviews([], new Date()).length, 0);
  const events = planDateReviews(milk, new Date(2026, 11, 27, 10, 0));
  assert.deepEqual(
    events.map((r) => r.day),
    ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24"],
  );
  assert.ok(
    events.every(
      (e) =>
        new Date(e.at).getHours() === 10 && localDay(new Date(e.at)) === e.day,
    ),
  );
  assert.equal(
    planDateReviews(milk, new Date(2026, 11, 27, 9, 59))[0].day,
    "2026-12-27",
  );
});
