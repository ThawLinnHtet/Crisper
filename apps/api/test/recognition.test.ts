import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDetections, readExpiry } from "../src/recognition";
import { draft, normalize } from "../src/domain";
test("date-only scans require one explicit complete expiry line without guessing", () => {
  const read = (...lines: string[]) => readExpiry(JSON.stringify({ lines }));
  for (const bad of [
    "MFG 2027-03-30",
    "Best before 2027-03-30",
    "03/30/2027",
    "EXP 05/06/2027",
    "EXP 2027-02-29",
    "EXP 31-12-27",
    "EXP 2027-12-31 Batch 2",
  ])
    assert.deepEqual(read(bad), []);
  assert.deepEqual(read("EXP 2027-12-31", "EXP 2028-01-01"), []);
  assert.deepEqual(read(), []);
  assert.equal(read("သက်တမ်းကုန်ဆုံးရက် ၃၁/၁၂/၂၀၂၇")[0].suggestedExpiry, "2027-12-31");
  assert.equal(read("Use by 29 Feb 2028")[0].expiryText, "Use by 29 Feb 2028");
});

test("package close-ups preserve original words, Myanmar digits and explicit dates for review", () => {
  const row = {
    name: "Milk",
    labelText: "နို့",
    confidence: 0.99,
    basis: "visible",
    sizeLabel: "Net wt. ၅၀၀ မီလီလီတာ",
    expiryLabel: "သက်တမ်းကုန်ဆုံးရက် ၂၁/၁၂/၂၀၂၇",
  };
  const [item] = parseDetections(JSON.stringify([row]), true, true);
  assert.equal(item.needsReview, true);
  assert.equal(item.labelText, row.labelText);
  assert.equal(item.quantity, 500);
  assert.equal(item.unit, "ml");
  assert.equal(item.suggestedExpiry, "2027-12-21");
  assert.equal(draft.parse(item).expiresAt, undefined);
  assert.equal(normalize("ကြက်ဥ"), "egg");
  assert.equal(normalize("ခရမ်းချဉ်သီး"), "tomato");
  for (const expiryLabel of [
    "EXP December 21, 2027",
    "Use by 21 December 2027",
  ])
    assert.equal(
      scan({ ...row, expiryLabel })[0].suggestedExpiry,
      "2027-12-21",
    );
  for (const expiryLabel of [
    "EXP ၀၁/၀၂/၂၀၂၇",
    "EXP 21 Deczzz 2027",
    "MFG ၂၁/၁၂/၂၀၂၇",
  ])
    assert.equal(scan({ ...row, expiryLabel })[0].suggestedExpiry, undefined);
  const ambiguous = parseDetections(
    JSON.stringify([row, { ...row, name: "Cream" }]),
    true,
    true,
  );
  for (const result of ambiguous) {
    assert.ok(result.needsReview);
    assert.equal(result.suggestedExpiry, undefined);
    assert.equal(result.quantity, undefined);
  }
});

const product = { name: "Milk", confidence: 0.98, basis: "label" };
const scan = (...rows: object[]) =>
  parseDetections(JSON.stringify({ items: rows }), true);

test("only recognizable foods get selected automatically", () => {
  const items = scan(
    product,
    { name: "egg", basis: "visible", quantity: 3, unit: "unit", confidence: 1 },
    { name: "Bread", confidence: 1 },
    { name: "Juice", confidence: 0.99, basis: "uncertain" },
  );
  assert.deepEqual(
    items.map((i) => i.reviewReason),
    ["label", undefined, "uncertain", "uncertain"],
  );
  assert.equal(items[1].quantity, 3);
  assert.equal(items[1].unit, undefined);
});

test("uncounted foods and competing guesses stay unchecked even with high confidence", () => {
  const rows = scan(
    { name: "bread", basis: "visible", confidence: 0.99 },
    {
      name: "pear",
      basis: "visible",
      quantity: 1,
      confidence: 0.96,
      alternatives: ["Apple"],
    },
  );
  assert.ok(rows.every((row) => row.needsReview));
  assert.deepEqual(rows[1].alternatives, ["Apple"]);
});
test("printed sizes need review and cannot turn into guessed weights", () => {
  const [milk] = scan({
    ...product,
    sizeLabel: "1.5 L",
    quantity: 1,
    unit: "bottle",
  });
  assert.equal(milk.quantity, 1.5);
  assert.equal(milk.unit, "L");
  assert.equal(milk.reviewReason, "size");
  const [pair] = scan({
    ...product,
    sizeLabel: "250 ml",
    quantity: 2,
    unit: "bottles",
  });
  assert.equal(pair.quantity, 2);
  assert.equal(pair.unit, "bottles");
  for (const bad of [
    { unit: "kg", quantity: 2 },
    { quantity: 3000 },
    { unit: "jar" },
    { sizeLabel: "100 g per serving" },
  ]) {
    const [item] = scan({ ...product, ...bad });
    assert.equal(item.quantity, undefined);
    assert.equal(item.unit, undefined);
  }
});

test("overlapping alternatives are opt-in and cannot transfer amounts or dates", () => {
  const a = {
    ...product,
    quantity: 1,
    expiryLabel: "EXP 2027-04-12",
    box: [0, 0, 0.5, 0.5],
  };
  const items = scan(
    a,
    { ...a, name: "Cream", box: [0.01, 0.01, 0.51, 0.51] },
    { ...a, name: "Yogurt", box: [0.5, 0.5, 1, 1] },
  );
  for (const item of items.slice(0, 2)) {
    assert.equal(item.reviewReason, "overlap");
    assert.equal(item.quantity, undefined);
    assert.equal(item.suggestedExpiry, undefined);
  }
  assert.equal(items[2].suggestedExpiry, "2027-04-12");
  const [duplicate] = scan(a, a);
  assert.equal(duplicate.reviewReason, "duplicate");
  assert.equal(duplicate.quantity, undefined);
  assert.equal(duplicate.suggestedExpiry, undefined);
});

test("only explicit, unambiguous complete expiry dates are offered and never auto-saved", () => {
  for (const expiryLabel of [
    "USE-BY 21 Dec 2027",
    "EXP. 21/12/2027",
    "Expiry date: 12.21.2027",
    "EXP 2027-12-21",
  ]) {
    const [item] = scan({ ...product, expiryLabel });
    assert.equal(item.suggestedExpiry, "2027-12-21");
    assert.equal(item.expiryText, expiryLabel);
    assert.equal(draft.parse(item).expiresAt, undefined);
  }
  for (const expiryLabel of [
    "EXP 03/04/2027",
    "21/12/2027",
    "EXP 31/04/2027",
    "EXP 29 FEB 2027",
    "BB 2027-01-01",
    "EXP 2027-01",
    "MFG 21/12/2027",
    "EXP 21 DEC 27",
  ]) {
    const [item] = scan({ ...product, expiryLabel });
    assert.equal(item.suggestedExpiry, undefined);
    assert.equal(item.expiryText, undefined);
  }
});
