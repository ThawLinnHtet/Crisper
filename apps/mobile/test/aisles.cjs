const { test } = require("node:test");
const assert = require("node:assert/strict");
const { shoppingGroups } = require("../src/aisles.ts");
test("shopping separates aisles, prepared products, unknown items and the basket", () => {
  const items = [
    "milk",
    "tomato paste",
    "tomatoes",
    "bread",
    "Kiwi juice",
    "Loose item",
    "frozen peas",
    "Eggs",
    "Apples",
  ].map((name, i) => ({ name, id: String(i), checked: name === "Eggs" }));
  const groups = shoppingGroups(items);
  assert.deepEqual(
    groups.map((g) => [g.title, ...g.rows.map((i) => i.name)]),
    [
      ["Produce", "Apples", "tomatoes"],
      ["Bakery", "bread"],
      ["Dairy & eggs", "milk"],
      ["Frozen", "frozen peas"],
      ["Pantry staples", "tomato paste"],
      ["Drinks", "Kiwi juice"],
      ["Other", "Loose item"],
      ["In basket", "Eggs"],
    ],
  );
  assert.equal(shoppingGroups([]).length, 0);
});
