// Exercise the real store with deterministic network and device storage.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { create } = require("zustand");
const account = create(() => ({ session: { user: { id: "one" } } }));
const disk = new Map(),
  remote = new Map();
class Failure extends Error {
  constructor(status) {
    super();
    this.status = status;
  }
}
let online = false,
  reject,
  hold;
const api = async (path, method, data) => {
  if (!online) throw new Failure(0);
  if (hold) await hold;
  if (path === "/pantry?nullableDates=true") return [...remote.values()];
  const id = data?.id || path.split("/")[2];
  if (id === reject) throw new Failure(409);
  if (method === "PATCH") remote.set(id, { ...remote.get(id), ...data });
  else if (path === "/pantry") remote.set(id, data);
  else remote.delete(id);
};
function mock(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, exports, loaded: true };
}
mock("../src/api.ts", {
  api,
  account,
  Failure,
  today: () => "2026-12-16",
  report: () => {},
});
mock("@react-native-async-storage/async-storage", {
  getItem: async (k) => disk.get(k),
  setItem: async (k, v) => disk.set(k, v),
});
const {
  load,
  sync,
  pantry,
  changeItem,
  resolveChange,
} = require("../src/pantryStore.ts");
const item = (id) => ({ id, name: id, expiresAt: null, category: "Produce" });
const state = pantry.getState;
test("offline edits survive reload, resolve independently and stay with their owner", async () => {
  await load("one");
  await changeItem(item("pear"), "add");
  await changeItem(item("lime"), "add");
  await changeItem({ ...item("pear"), quantity: 2 }, "edit");
  await load("one");
  assert.equal(state().writes.length, 3);
  assert.equal(state().offline, true);
  online = true;
  reject = "pear";
  await sync();
  assert.ok(remote.has("lime"));
  assert.equal(state().writes.length, 2);
  assert.ok(state().writes[0].problem);
  await load("one");
  assert.equal(state().items.find((i) => i.id === "pear").quantity, 2);
  reject = null;
  await resolveChange("pear", false);
  await sync();
  assert.equal(state().writes.length, 0);
  assert.equal(remote.size, 2);
  assert.equal(remote.get("pear").quantity, 2);
  assert.ok(state().syncedAt);
  reject = "lime";
  await changeItem(item("lime"), "DISCARDED");
  await sync();
  assert.equal(state().writes[0].body.resolvedOn, "2026-12-16");
  await resolveChange("lime", true);
  await sync();
  assert.equal(state().items.length, 2);
  let release;
  hold = new Promise((resolve) => (release = resolve));
  const pending = sync();
  account.setState({ session: { user: { id: "two" } } });
  online = false;
  release();
  await pending;
  await load("two");
  assert.deepEqual(state().items, []);
  await changeItem(item("kiwi"), "add");
  await sync();
  account.setState({ session: { user: { id: "one" } } });
  await load("one");
  assert.equal(state().items.length, 2);
  assert.equal(state().writes.length, 0);
  assert.equal(JSON.parse(disk.get("pantry-two")).writes.length, 1);
});
