import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { recipes } from "../src/seed";
import { recipePhotos } from "../../../packages/ui/recipePhotos";

test("every seeded recipe has its own bundled photo and credit", () => {
  const seen = new Set<string>();
  for (const { id } of recipes) {
    const photo = recipePhotos[id];
    assert.ok(photo, id);
    assert.ok(photo.author.trim(), id);
    assert.match(photo.page, /^https:\/\/commons\.wikimedia\.org\//);
    assert.match(photo.licenseUrl, /^https:\/\/creativecommons\.org\//);
    const bytes = readFileSync(
      resolve(__dirname, "../../../packages/ui/recipe-photos", id + ".jpg"),
    );
    assert.equal(bytes.readUInt16BE(0), 0xffd8, id);
    const digest = createHash("sha256").update(bytes).digest("hex");
    assert.ok(!seen.has(digest), id);
    seen.add(digest);
  }
});
