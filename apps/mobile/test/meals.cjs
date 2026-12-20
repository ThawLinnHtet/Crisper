const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  week,
  matches,
  rankedMeals,
  fillWeek,
  currentSlot,
} = require("../src/mealPlan.ts");
const meal = (id, expiry = null) => ({
  id,
  title: id,
  have: [{ name: "Egg", expiresAt: expiry }],
  need: [],
  timeMinutes: 10,
});
test("weekly suggestions handle calendar rollover, protect choices and skip past meals and repeated dishes", () => {
  const days = week("2028-02-28");
  assert.equal(days[1], "2028-02-29");
  assert.equal(week("2026-12-30", 1)[0], "2027-01-06");
  const booked = { "2028-02-29/Lunch": meal("soup") };
  const added = fillWeek(
    days,
    booked,
    [meal("soup"), meal("toast"), meal("omelette"), meal("salad")],
    [],
    "Dinner",
  );
  assert.equal(added["2028-02-28/Breakfast"], undefined);
  assert.equal(added["2028-02-28/Lunch"], undefined);
  assert.equal(added["2028-02-29/Lunch"], undefined);
  assert.equal(added["2028-02-28/Dinner"].id, "salad");
  assert.equal(new Set(Object.values(added).map((r) => r.id)).size, 3);
  assert.deepEqual([8, 13, 18].map(currentSlot), [
    "Breakfast",
    "Lunch",
    "Dinner",
  ]);
});
test("picks prioritize urgency, favorites, and familiar meals while giving recent dishes a break", () => {
  const date = "2026-12-20",
    a = meal("Soup"),
    b = meal("Pasta");
  const pick = (recipes, history = []) =>
    rankedMeals(recipes, date, "Dinner", history)[0].id;
  assert.equal(pick([a, meal("Pasta", date)]), "Pasta");
  assert.equal(pick([a, { ...b, saved: true }]), "Pasta");
  assert.equal(pick([a, b], [{ day: date, id: a.id }]), "Pasta");
  assert.equal(pick([a, b], [{ day: "2026-12-15", id: b.id }]), "Pasta");
  assert.equal(pick([a, { ...b, need: ["carrots"], saved: true }]), "Soup");
});
test("meal matches remove batches expiring before the meal and preserve unknown dates", () => {
  const date = "2026-12-20";
  const r = meal("soup", "2026-12-19");
  assert.equal(matches(r, date).missing, 1);
  assert.equal(matches(meal("toast"), date).urgent.length, 0);
  assert.equal(matches(meal("toast", date), date).urgent.length, 1);
  assert.deepEqual(fillWeek(week(date), {}, [r], [], "Breakfast"), {});
});
test("local plans and cooking history reload per owner and queued edits do not overwrite each other", async () => {
  const storage = new Map();
  let user = "a";
  let exchange = async () => {
    throw Error("offline");
  };
  function mock(path, exports) {
    const id = require.resolve(path);
    require.cache[id] = { id, loaded: true, exports };
  }
  mock("expo-crypto", { randomUUID: require("node:crypto").randomUUID });
  mock("@react-native-async-storage/async-storage", {
    getItem: async (k) => storage.get(k),
    setItem: async (k, v) => storage.set(k, v),
  });
  mock("../src/api.ts", {
    api: (...args) => exchange(...args),
    today: () => "2026-12-20",
    account: { getState: () => ({ session: { user: { id: user } } }) },
  });
  const {
    loadMeals,
    changeMeals,
    logMeal,
    mealBook,
    syncMeals,
    resolveMeal,
  } = require("../src/mealBook.ts");
  await loadMeals(user);
  const date = "2026-12-21/Lunch";
  await Promise.all([
    changeMeals(user, (book) => ({
      ...book,
      meals: { [date]: meal("toast") },
    })),
    logMeal(user, "soup"),
  ]);
  user = "b";
  await loadMeals(user);
  assert.deepEqual(mealBook.getState().meals, {});
  assert.deepEqual(mealBook.getState().history, []);
  await assert.rejects(logMeal("a", "salad"));
  user = "a";
  await loadMeals(user);
  assert.equal(mealBook.getState().meals[date].id, "toast");
  assert.equal(mealBook.getState().history[0].id, "soup");
  await syncMeals();
  assert.equal(mealBook.getState().status, "offline");
  const original = mealBook.getState().history[0];
  let seen;
  exchange = async (_path, _method, body) => {
    if (body.changes.length) seen = body;
    return {
      meals: { [date]: meal("pasta") },
      history: [original],
      conflicts: body.changes.length ? [date] : [],
    };
  };
  await syncMeals();
  assert.equal(seen.history[0].event, original.event);
  assert.deepEqual(mealBook.getState().conflicts, [date]);
  assert.equal(mealBook.getState().meals[date].id, "toast");
  await resolveMeal(user, date, true);
  await syncMeals();
  assert.equal(mealBook.getState().meals[date].id, "pasta");
  assert.deepEqual(mealBook.getState().pending, []);
  storage.set(
    "meals-a",
    JSON.stringify({
      meals: { [date]: meal("soup") },
      history: [{ day: "2026-12-20", id: "toast" }],
    }),
  );
  await loadMeals(user);
  await syncMeals();
  assert.equal(seen.changes[0].to, "soup");
  assert.ok(seen.history[0].event);
  const updated = meal("soup");
  exchange = async (_p, _m, body) => {
    if (body.changes.length) seen = body;
    return { meals: { [date]: updated }, history: [original], conflicts: [] };
  };
  await resolveMeal(user, date, false);
  await syncMeals();
  assert.deepEqual(seen.changes, [{ key: date, from: "pasta", to: "soup" }]);
  assert.deepEqual(mealBook.getState().conflicts, []);
});
