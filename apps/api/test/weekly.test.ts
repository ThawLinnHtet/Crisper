import { test } from "node:test";
import assert from "node:assert/strict";
import { measured, weekNeeds } from "../src/weeklyAmounts";
import { recipes } from "../src/seed";

const plan = (id: string, day = "2027-01-01") => ({
  day,
  recipe: recipes.find((r) => r.id === id)!,
});
const egg = (
  quantity: number | null,
  expiresAt: string | null = null,
  unit: string | null = null,
) => ({ normalizedName: "egg", quantity, unit, expiresAt });
test("all 80 seeded recipes specify one measured base, never invent portions for fillings", () => {
  assert.equal(recipes.length, 80);
  for (const r of recipes) {
    const amounts = r.ingredients.map((n) => measured(r, n, 2)).filter(Boolean);
    assert.equal(amounts.length, 1, r.id);
  }
});
test("weekly quantities allocate expiring batches once, in order, without changing the pantry", () => {
  const plans = [
    plan("spinach-omelette", "2027-01-03"),
    plan("tomato-omelette"),
  ];
  const stock = [egg(3), egg(5, "2027-01-01"), egg(8, "2026-12-31")];
  const { rows, check } = weekNeeds(plans, stock, 2);
  assert.deepEqual(
    rows.find((i) => i.name === "egg"),
    { name: "egg", quantity: 1, unit: "pcs", uses: 2 },
  );
  assert.equal(stock[0].quantity, 3);
  assert.ok(check.includes("spinach"));
  assert.ok(!weekNeeds(plans, stock, 1).rows.some((i) => i.name === "egg"));
});
test("kilograms cover part of several pasta recipes and servings scale before subtracting stock", () => {
  const plans = [plan("tomato-pasta"), plan("mushroom-pasta")];
  const stock = [
    { normalizedName: "pasta", quantity: 0.25, unit: "kg", expiresAt: null },
  ];
  const row = (servings: number) =>
    weekNeeds(plans, stock, servings).rows.find((r) => r.name === "pasta");
  assert.equal(row(1), undefined);
  assert.deepEqual(row(2), {
    name: "pasta",
    quantity: 110,
    unit: "g",
    uses: 2,
  });
  assert.equal(row(4)?.quantity, 470);
});
test("unspecified amounts and incompatible units are flagged instead of being treated as pieces", () => {
  for (const batch of [egg(null), egg(1, null, "carton")]) {
    const result = weekNeeds([plan("spinach-omelette")], [batch], 2);
    assert.ok(result.check.includes("egg"));
    assert.ok(!result.rows.some((i) => i.name === "egg"));
  }
});
