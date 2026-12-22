const { test } = require("node:test");
const assert = require("node:assert/strict");
const { planReminders, parseTime } = require("../src/reminderPlan.ts");
const item = (name, expiresAt) => ({ name, expiresAt });
const now = new Date(2026, 11, 31, 17, 55);
test("local reminders group by calendar day, skip unknown and past dates and never catch up after the hour", () => {
  assert.equal(parseTime("630"), "06:30");
  for (const bad of ["18:60", "2460", "9:3", "9"])
    assert.equal(parseTime(bad), null);
  const items = [
    item("Cheese", null),
    item("Old", "2026-12-30"),
    item("Milk", "2027-01-02"),
    item("Eggs", "2026-12-31"),
  ];
  const plan = planReminders(items, "18:00", now);
  assert.deepEqual(
    plan.map((p) => p.day),
    ["2026-12-31", "2027-01-01", "2027-01-02"],
  );
  assert.match(plan[0].body, /Eggs · expiry today.*1 more/);
  assert.match(plan[1].body, /Milk · expiry tomorrow/);
  assert.equal(planReminders(items, "17:55", now).length, 2);
  assert.equal(planReminders(items, "19:00", now, "2026-12-31").length, 2);
  assert.deepEqual(planReminders(items.slice(0, 2), "18:00", now), []);
});
test("local reminders survive refresh without duplication and cancel after pantry edits, permission changes and logout", async () => {
  const pending = new Map(),
    storage = new Map();
  const session = { user: { id: "a" } };
  const auth = { session };
  const state = {
    ready: true,
    owner: "a",
    items: [item("Juice", "2099-12-12")],
  };
  let granted = false,
    scheduled = 0;
  function mock(path, exports) {
    const id = require.resolve(path);
    require.cache[id] = { id, loaded: true, exports };
  }
  mock("react-native", { Platform: { OS: "android" } });
  mock("@react-native-async-storage/async-storage", {
    getItem: async (k) => storage.get(k),
    setItem: async (k, v) => storage.set(k, v),
  });
  mock("../src/api.ts", { account: { getState: () => auth } });
  mock("../src/pantryStore.ts", { pantry: { getState: () => state } });
  mock("../src/notifications.ts", {
    localOnly: true,
    notifications: {
      getAllScheduledNotificationsAsync: async () =>
        Array.from(pending.values()),
      scheduleNotificationAsync: async (r) => {
        scheduled++;
        pending.set(r.identifier, r);
      },
      cancelScheduledNotificationAsync: async (id) => pending.delete(id),
      AndroidImportance: { DEFAULT: 3, NONE: 0 },
      SchedulableTriggerInputTypes: { DATE: "date" },
      setNotificationChannelAsync: async () => ({ importance: 3 }),
      requestPermissionsAsync: async () => ({ granted }),
      getPermissionsAsync: async () => ({ granted }),
    },
  });
  const { refreshReminders } = require("../src/localReminders.ts");
  const enable = { owner: "a", time: "14:00" };
  await assert.rejects(refreshReminders(enable));
  assert.equal(pending.size, 0);
  granted = true;
  await Promise.all([refreshReminders(enable), refreshReminders()]);
  assert.equal(scheduled, 3);
  assert.equal(pending.size, 3);
  const first = [...pending.values()][0];
  assert.equal(first.content.data.expiringOnly, true);
  assert.equal(first.trigger.date.getHours(), 14);
  await refreshReminders({ ...enable, time: "18:30" });
  assert.equal([...pending.values()][0].trigger.date.getMinutes(), 30);
  state.items = [];
  await refreshReminders();
  assert.equal(pending.size, 0);
  state.items = [item("Pear", "2099-12-12")];
  await refreshReminders();
  assert.equal(pending.size, 3);
  granted = false;
  await refreshReminders();
  assert.equal(pending.size, 0);
  granted = true;
  await refreshReminders();
  assert.equal(pending.size, 3);
  auth.session = null;
  await refreshReminders();
  assert.equal(pending.size, 0);
  auth.session = session;
  await refreshReminders();
  assert.equal(pending.size, 3);
  await refreshReminders({ ...enable, time: null });
  assert.equal(pending.size, 0);
  state.items = [item("Milk", null), item("Eggs", "2099-12-12")];
  await refreshReminders(enable);
  assert.equal(pending.size, 3);
  await refreshReminders({ owner: "a", review: true });
  await refreshReminders();
  assert.equal(pending.size, 7);
  const reviews = [...pending.values()].filter(
    (r) => r.content.data.reviewDates,
  );
  assert.equal(reviews.length, 4);
  assert.ok(
    reviews.every(
      (r) =>
        r.content.data.owner === "a" &&
        !r.content.data.expiringOnly &&
        !r.content.body.includes("Milk"),
    ),
  );
  await refreshReminders({ ...enable, time: null });
  assert.equal(pending.size, 4);
  state.items = [];
  await refreshReminders();
  assert.equal(pending.size, 0);
  state.items = [item("Pear", null)];
  await refreshReminders();
  assert.equal(pending.size, 4);
  auth.session = null;
  await refreshReminders();
  assert.equal(pending.size, 0);
  auth.session = session;
  await refreshReminders({ owner: "a", review: false });
  assert.equal(pending.size, 0);
});
