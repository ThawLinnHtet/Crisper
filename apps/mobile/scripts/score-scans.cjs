// Run offline against saved /scans/:id results. No images, keys or network calls.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { foodKey, choices } = require("../src/scanReview.ts");
const labels = {
  "bench-1": ["apple", "orange", "banana", "mango"],
  "bench-2": ["cucumber", "tomato"],
  "bench-3": ["garlic", "onion"],
  "fridge-cc0": [
    "egg",
    "cheese",
    "yogurt",
    "juice",
    "orange drink",
    "flavored water",
  ],
};
const [, , directory, prefix] = process.argv;
if (!directory || !prefix) throw Error("Provide a directory and run prefix");
const elapsed = [];
let exact = 0,
  fixed = 0,
  total = 0,
  extra = 0;
for (const [photo, targets] of Object.entries(labels)) {
  let data;
  try {
    data = JSON.parse(
      readFileSync(join(directory, prefix + "-" + photo + ".json"), "utf8"),
    );
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    console.log(photo, "no completed scan");
    continue;
  }
  const { ms, rows } = data;
  if (!Number.isFinite(ms) || ms < 0 || !Array.isArray(rows))
    throw Error("Invalid scan log");
  elapsed.push(ms);
  const missing = new Set(targets.map(foodKey));
  const other = rows.filter((row) => !missing.delete(foodKey(row.name)));
  const correct = targets.length - missing.size;
  // One suggestion per unmatched row, only when visible on a fresh install.
  const matches = new Map();
  function assign(index, seen) {
    const r = other[index];
    const uncertain =
      r.needsReview || r.confidence < 0.8 || r.alternatives?.length;
    if (!uncertain) return false;
    for (const choice of choices(r.name, [], r.alternatives, !!r.needsReview)
      .suggestions) {
      const key = foodKey(choice);
      if (!missing.has(key) || seen.has(key)) continue;
      seen.add(key);
      if (!matches.has(key) || assign(matches.get(key), seen)) {
        matches.set(key, index);
        return true;
      }
    }
    return false;
  }
  other.forEach((_, i) => assign(i, new Set()));
  const unmatched = other.length - matches.size;
  console.log({
    photo,
    ms,
    correct,
    oneTap: matches.size,
    unmatched,
    missed: [...missing].filter((k) => !matches.has(k)),
  });
  total += targets.length;
  exact += correct;
  fixed += matches.size;
  extra += unmatched;
}
elapsed.sort((a, b) => a - b);
if (!total) throw Error("No completed scans");
console.log({
  completed: elapsed.length,
  total,
  exact,
  fixed,
  extra,
  percent: Math.round((1000 * (exact + fixed)) / total) / 10,
  medianMs:
    (elapsed[Math.floor(elapsed.length / 2)] +
      elapsed[Math.floor((elapsed.length - 1) / 2)]) /
    2,
});
