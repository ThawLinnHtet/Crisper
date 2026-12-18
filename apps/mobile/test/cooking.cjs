const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  stepMinutes,
  clockText,
  secondsLeft,
  portion,
} = require("../src/cookSession");
test("cooking timer uses explicit step durations and catches up after a suspended interval", () => {
  assert.equal(stepMinutes("Beat four eggs"), undefined);
  assert.equal(stepMinutes("Toss for two minutes."), 2);
  assert.equal(stepMinutes("Simmer about 20 minutes."), 20);
  assert.equal(clockText(secondsLeft(122000, 1500)), "02:01");
  assert.equal(clockText(secondsLeft(122000, 122005)), "00:00");
});
test("partial portions preserve original units and reject out-of-range input", () => {
  const i = {
    id: "one",
    name: "Milk",
    quantity: 1.5,
    unit: "L",
    expiresAt: null,
  };
  assert.deepEqual(portion(i, "0,5"), { ...i, used: 0.5 });
  for (const bad of ["", "0", "2", "-1", "0x1", "0..5"])
    assert.equal(portion(i, bad), undefined);
  assert.equal(portion({ ...i, quantity: null }, "").used, null);
});
