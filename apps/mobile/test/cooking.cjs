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
test("cooking alarms replace deadlines, cancel on pause and leave expiry reminders alone", async () => {
  function mock(path, exports) {
    const id = require.resolve(path);
    require.cache[id] = { id, loaded: true, exports };
  }
  let owner = "a",
    permission = { granted: true },
    channel = 4,
    respond;
  const pending = new Map([["crisper-expiry-today", {}]]);
  mock("react-native", { Platform: { OS: "android" } });
  mock("../src/api.ts", {
    account: { getState: () => ({ session: { user: { id: owner } } }) },
  });
  mock("../src/notifications.ts", {
    notifications: {
      AndroidImportance: { HIGH: 4, NONE: 0 },
      SchedulableTriggerInputTypes: { DATE: "date" },
      cancelScheduledNotificationAsync: async (id) => pending.delete(id),
      setNotificationChannelAsync: async () => ({ importance: channel }),
      getPermissionsAsync: async () => permission,
      requestPermissionsAsync: () =>
        new Promise((resolve) => {
          respond = resolve;
        }),
      scheduleNotificationAsync: async (r) => pending.set(r.identifier, r),
    },
  });
  const { setCookingAlarm } = require("../src/cookingAlarm.ts");
  const alarm = { owner, title: "Soup", step: 2, deadline: Date.now() + 30000 };
  assert.equal(await setCookingAlarm(alarm), "scheduled");
  assert.equal(pending.get("crisper-cooking").content.body, "Soup · Step 2");
  await setCookingAlarm({ ...alarm, deadline: alarm.deadline + 30000 });
  assert.equal(pending.size, 2);
  assert.equal(
    pending.get("crisper-cooking").trigger.date.getTime(),
    alarm.deadline + 30000,
  );
  await setCookingAlarm();
  assert.deepEqual([...pending.keys()], ["crisper-expiry-today"]);
  channel = 0;
  assert.equal(await setCookingAlarm(alarm), "denied");
  channel = 4;
  permission = { granted: false, canAskAgain: false };
  assert.equal(await setCookingAlarm(alarm), "denied");
  permission.canAskAgain = true;
  const starting = setCookingAlarm(alarm);
  await new Promise((resolve) => setImmediate(resolve));
  const pause = setCookingAlarm();
  respond({ granted: true });
  await Promise.all([starting, pause]);
  permission = { granted: true };
  owner = "b";
  assert.equal(await setCookingAlarm(alarm), "unavailable");
  assert.equal(pending.size, 1);
});
