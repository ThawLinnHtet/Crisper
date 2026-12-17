const { test } = require("node:test");
const assert = require("node:assert/strict");
const { retailCode, readProduct, lookup } = require("../src/products.ts");
test("retail checksums preserve leading zeroes and reject malformed codes", () => {
  for (const code of ["96385074", "036000291452", "3017620422003"])
    assert.equal(retailCode(code), code);
  for (const code of [
    "123456",
    "036000291451",
    "3017620422004",
    "https://example.com",
    "abc12345",
  ])
    assert.equal(retailCode(code), null);
});
test("product suggestions include simple package sizes but never dates or guessed multipacks", () => {
  const product = {
    product_name: "Example",
    quantity: "400 g e",
    expiration_date: "2027-01-03",
  };
  assert.deepEqual(readProduct({ product }, "96385074"), {
    name: "Example",
    brand: "",
    size: "400 g e",
    quantity: 400,
    unit: "g",
  });
  assert.equal(
    readProduct({ product: { ...product, quantity: "6 x 100 g" } }, "96385074")
      .quantity,
    null,
  );
  assert.equal(
    readProduct({ product: { ...product, code: "123" } }, "96385074"),
    null,
  );
  assert.equal(readProduct({ status: 0 }, "96385074"), null);
});
test("lookups use the public product endpoint and reuse successful matches", async (t) => {
  const mock = t.mock.method(global, "fetch", async () => ({
    ok: true,
    json: async () => ({
      product: { product_name: "Juice", quantity: "1,5 L" },
    }),
  }));
  const signal = new AbortController().signal;
  await assert.rejects(lookup("invalid", signal));
  const match = await lookup("96385074", signal);
  assert.equal(match.quantity, 1.5);
  assert.equal(await lookup("96385074", signal), match);
  assert.equal(mock.mock.calls.length, 1);
  const [url, init] = mock.mock.calls[0].arguments;
  assert.ok(
    url.startsWith(
      "https://world.openfoodfacts.org/api/v2/product/96385074.json?",
    ),
  );
  assert.deepEqual(Object.keys(init.headers), ["User-Agent"]);
});
