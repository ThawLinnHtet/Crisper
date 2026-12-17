// GS1 retail codes. Keep leading zeroes and reject a misread check digit locally.
export function retailCode(raw: string) {
  const code = raw.replace(/[\s-]/g, "");
  if (!/^(?:\d{8}|\d{12}|\d{13})$/.test(code)) return null;
  const sum = [...code]
    .reverse()
    .reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? code : null;
}

function text(value: unknown) {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, 80)
    : "";
}
export function readProduct(data: unknown, code: string) {
  if (
    !data ||
    typeof data !== "object" ||
    !("product" in data) ||
    !data.product ||
    typeof data.product !== "object"
  )
    return null;
  const p = data.product as Record<string, unknown>;
  if (p.code && String(p.code).padStart(13, "0") !== code.padStart(13, "0"))
    return null;
  const name = text(p.product_name_en) || text(p.product_name);
  if (!name) return null;
  const size = text(p.quantity);
  const match = size.match(
    /^(\d{1,5}(?:[.,]\d{1,3})?)\s*(kg|mg|g|ml|cl|l|oz|lb)\s*[e℮]?$/i,
  );
  const quantity = match ? Number(match[1].replace(",", ".")) : 0;
  return {
    name,
    brand: text(p.brands),
    size,
    quantity: quantity || null,
    unit:
      quantity && match
        ? match[2].toLowerCase() === "l"
          ? "L"
          : match[2].toLowerCase()
        : null,
  };
}
export type Product = NonNullable<ReturnType<typeof readProduct>>;
const recent = new Map<string, Product>();
export async function lookup(raw: string, signal: AbortSignal) {
  const code = retailCode(raw);
  if (!code) throw Error("Check the digits and try again.");
  const cached = recent.get(code);
  if (cached) return cached;
  const response = await fetch(
    "https://world.openfoodfacts.org/api/v2/product/" +
      code +
      ".json?fields=code,product_name,product_name_en,quantity,brands",
    {
      signal,
      headers: {
        "User-Agent": "Crisper/1.0.4 (https://github.com/ThawLinnHtet/Crisper)",
      },
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw Error("Product lookup unavailable.");
  const product = readProduct(await response.json(), code);
  if (product) {
    if (recent.size >= 50) recent.clear();
    recent.set(code, product);
  }
  return product;
}
