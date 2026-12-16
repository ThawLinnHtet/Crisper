import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../src/insights";
import { after } from "../src/domain";

test("insights use rolling local days with disjoint comparison windows and no guessed dates", () => {
  const now = "2026-03-01";
  const rows = [-1, 0, 6, 7, 13, 14, 29, 30, 59, 60].map((age) => ({
    normalizedName: "pear",
    status: "DISCARDED" as const,
    resolvedOn: after(now, -age),
  }));
  const week = summarize(
    [
      ...rows,
      { normalizedName: "egg", status: "USED", resolvedOn: null },
      { normalizedName: "egg", status: "ACTIVE", resolvedOn: now },
    ],
    now,
    7,
  );
  assert.equal(week.used, 0);
  assert.equal(week.discarded, 2);
  assert.equal(week.previous.discarded, 2);
  assert.equal(week.history[0].date, "2026-02-23");
  assert.equal(week.history[6].discarded, 1);
  assert.deepEqual(week.frequent, [{ name: "pear", count: 2 }]);
  const month = summarize(rows, now, 30);
  assert.equal(month.discarded, 6);
  assert.equal(month.previous.discarded, 2);
  assert.equal(month.history.length, 30);
});
