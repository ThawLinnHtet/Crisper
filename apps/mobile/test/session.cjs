const { test } = require("node:test");
const assert = require("node:assert/strict");
test("a rejected legacy token can be signed out without deleting pantry edits", async (t) => {
  const removed = [];
  const fake = (name, exports) => {
    const id = require.resolve(name);
    require.cache[id] = { id, loaded: true, exports };
    t.after(() => delete require.cache[id]);
  };
  fake("react-native", { Platform: { OS: "android" } });
  fake("expo-secure-store", {
    deleteItemAsync: async (key) => removed.push(key),
  });
  fake("@react-native-async-storage/async-storage", {
    getItem: async () => null,
    removeItem: async (key) => removed.push(key),
  });
  const { exitAccount, account } = require("../src/api.ts");
  const response = t.mock.method(
    global,
    "fetch",
    async () => new Response("{}", { status: 400 }),
  );
  const login = (refresh) =>
    account.setState({
      session: { user: { id: "test" }, access: "test", refresh },
    });
  login("legacy");
  await exitAccount();
  assert.equal(account.getState().session, null);
  assert.deepEqual(removed, ["push", "session"]);
  login("a".repeat(64));
  await assert.rejects(exitAccount(), { status: 400 });
  assert.ok(account.getState().session);
  response.mock.mockImplementation(
    async () => new Response("{}", { status: 503 }),
  );
  login("legacy");
  await assert.rejects(exitAccount(), { status: 503 });
  assert.ok(account.getState().session);
});
