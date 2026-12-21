const { test } = require("node:test");
const assert = require("node:assert/strict");
const { encode } = require("jpeg-js");
const {
  choices,
  learn,
  alreadySeen,
  qualityWarning,
} = require("../src/scanReview");
test("repeat ingredients are flagged across shelves and pantry, including aliases", () => {
  assert.match(alreadySeen("Eggs", [{ name: "ကြက်ဥ" }], []), /pantry/);
  assert.match(alreadySeen("Bell peppers", [], [{ name: "Capsicum" }]), /scan/);
  assert.equal(alreadySeen("Rice", [{ name: "Cooked rice" }], []), "");
  assert.equal(alreadySeen("Milk", [{ name: "Coconut milk" }], []), "");
});
test("confirmed corrections rank ahead of alternatives without duplicates or date memory", () => {
  const history = learn(
    [],
    [
      { original: "Lettuce", name: "Kale", expiresAt: "2026-01-02" },
      { name: "Apple" },
    ],
  );
  assert.deepEqual(history, [{ from: "lettuce", to: "Kale" }]);
  assert.deepEqual(
    choices("Lettuce", history, ["kale", "Lettuce"], true).suggestions,
    ["Kale", "Spinach", "Bok choy"],
  );
  assert.deepEqual(choices("Lettuce", []).suggestions, []);
  assert.equal(
    learn(history, [{ original: "Lettuce", name: "Mint" }]).length,
    1,
  );
  assert.equal(
    learn(
      [],
      Array.from({ length: 70 }, (_, i) => ({
        original: "Reading " + i,
        name: "Orange",
      })),
    ).length,
    60,
  );
});
test("small thumbnails warn for underexposure and weak edges but accept sharp detail", () => {
  function warning(color) {
    const data = Buffer.alloc(64 * 64 * 4);
    for (let i = 0; i < 4096; i++) data.fill(color(i % 64), i * 4, i * 4 + 4);
    return qualityWarning(
      encode({ width: 64, height: 64, data }, 95).data.toString("base64"),
    );
  }
  assert.match(
    warning(() => 18),
    /dark/,
  );
  assert.match(
    warning((x) => 80 + x),
    /blurry/,
  );
  assert.equal(
    warning((x) => (x % 8 < 4 ? 200 : 60)),
    "",
  );
});
