import { test } from "node:test";
import assert from "node:assert/strict";
import { receiptItems } from "../src/receipt";

test("receipt output keeps only reviewable grocery fields, never a purchase date or payment line", () => {
  const extra = {
    expiryLabel: "EXP 2029-07-21",
    expiresAt: "2029-07-21",
    labelText: "customer@example.com",
    phone: "555-0123",
    category: "Private",
  };
  const result = receiptItems(
    JSON.stringify({
      items: [
        { name: "Milk", food: true, sizeLabel: "500 ml", ...extra },
        { name: "Eggs", quantity: 6, food: true },
        { name: "Potato", quantity: 4500, unit: "mmk", food: true },
        { name: "ခရမ်းချဉ်သီး", food: true },
        ...[
          "Total",
          "VISA",
          "Card 3344",
          "Tax",
          "Cashier",
          "Email@example.com",
          "Soap",
          "Refund",
          "Plastic bag",
        ].map((name) => ({ name, food: true })),
        { name: "Cookies", food: false },
      ],
    }),
  );
  assert.deepEqual(
    result.map((r) => r.name),
    ["Milk", "Eggs", "Potato", "ခရမ်းချဉ်သီး"],
  );
  assert.equal(result[0].quantity, 500);
  assert.equal(result[1].quantity, 6);
  assert.equal(result[2].quantity, undefined);
  assert.ok(result.every((r) => r.needsReview && !r.suggestedExpiry));
  assert.doesNotMatch(JSON.stringify(result), /2029|555|example|Private/);
});
test("repeat lines require count review and never silently add quantities", () => {
  const [row] = receiptItems(
    JSON.stringify([
      { name: "Tomato", food: true, quantity: 5 },
      { name: "Tomatoes", food: true, quantity: 1 },
    ]),
  );
  assert.equal(row.reviewReason, "count");
  assert.equal(row.quantity, undefined);
  assert.throws(() =>
    receiptItems(JSON.stringify({ items: Array(41).fill({}) })),
  );
});
