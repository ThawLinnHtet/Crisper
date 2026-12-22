import { create } from "zustand";
import Storage from "@react-native-async-storage/async-storage";
import { account, api, Failure, Item, report, today } from "./api";
type Write = {
  path: string;
  method: string;
  body?: { id?: string; name?: string; [key: string]: unknown };
  name?: string;
  problem?: string;
};
type Cache = { items: Item[]; writes: Write[]; syncedAt?: number };
type State = Cache & {
  owner: string;
  offline: boolean;
  syncing: boolean;
  ready: boolean;
};
const blank = {
  items: [],
  writes: [],
  offline: false,
  syncing: false,
  syncedAt: undefined,
  ready: false,
  owner: "",
};
export const pantry = create<State>(() => blank);
let chain = Promise.resolve();
function serialize(fn: () => Promise<void>) {
  const action = chain.then(fn);
  chain = action.catch(report);
  return action;
}
async function save(owner: string, cache: Cache) {
  if (!current(owner)) return;
  cache.syncedAt ??= pantry.getState().syncedAt;
  await Storage.setItem("pantry-" + owner, JSON.stringify(cache));
  if (current(owner)) pantry.setState({ ...cache, owner, ready: true });
}
export async function load(owner: string) {
  await serialize(async () => {
    if (account.getState().session?.user.id !== owner) return;
    pantry.setState(blank);
    const cached = await Storage.getItem("pantry-" + owner);
    if (account.getState().session?.user.id === owner)
      pantry.setState({
        ...(cached ? JSON.parse(cached) : {}),
        ready: true,
        owner,
      });
  });
  await sync();
}
function current(owner: string) {
  return (
    !!owner &&
    owner === account.getState().session?.user.id &&
    owner === pantry.getState().owner
  );
}
export function itemKey(write: Write) {
  return write.body?.id ?? write.path.split("/")[2];
}
function nextWrite(writes: Write[]) {
  const blocked = new Set(writes.filter((w) => w.problem).map(itemKey));
  return writes.find((w) => !blocked.has(itemKey(w)));
}

// Leave all edits to a conflicted entry in order while the rest of the pantry syncs.
export async function resolveChange(key: string, restore: boolean) {
  const { owner, writes } = pantry.getState();
  const problem = writes.find((w) => itemKey(w) === key && w.problem);
  if (!problem || !current(owner)) return;
  const server = restore
    ? await api<Item[]>("/pantry?nullableDates=true")
    : undefined;
  await serialize(async () => {
    const state = pantry.getState();
    if (!current(owner) || !state.writes.includes(problem)) return;
    if (server) {
      if (state.writes.some((w) => itemKey(w) === key && !writes.includes(w)))
        throw Error("This item changed. Review it again.");
      await save(owner, {
        items: [
          ...state.items.filter((i) => i.id !== key),
          ...server.filter((i) => i.id === key),
        ],
        writes: state.writes.filter((w) => itemKey(w) !== key),
      });
    } else
      await save(owner, {
        items: state.items,
        writes: state.writes.map((w) =>
          w === problem ? { ...w, problem: undefined } : w,
        ),
      });
  });
  void sync();
}

let running: Promise<void> | undefined;
// A read that began before a server mutation can return the old pantry.
export async function syncAfterMutation() {
  if (running) await running;
  await sync();
}
export function sync(): Promise<void> {
  if (running) return running;
  const { owner } = pantry.getState();
  if (!current(owner)) return Promise.resolve();
  pantry.setState({ syncing: true });
  running = (async () => {
    try {
      while (current(owner)) {
        const write = nextWrite(pantry.getState().writes);
        if (!write) break;
        let problem: string | undefined;
        try {
          await api(write.path, write.method, write.body);
        } catch (error) {
          if (
            !(error instanceof Failure) ||
            ![400, 404, 409].includes(error.status)
          )
            throw error;
          problem =
            error.status === 404
              ? "This entry is no longer available."
              : error.status === 409
                ? "The server has a different version."
                : "The server couldn’t accept this change.";
        }
        await serialize(async () => {
          const { items, writes } = pantry.getState();
          if (!current(owner) || !writes.includes(write)) return;
          await save(owner, {
            items,
            writes: problem
              ? writes.map((w) => (w === write ? { ...w, problem } : w))
              : writes.filter((w) => w !== write),
          });
        });
      }
      if (!current(owner)) return;
      const items = await api<Item[]>("/pantry?nullableDates=true");
      if (!Array.isArray(items)) throw Error("Pantry unavailable");
      await serialize(async () => {
        if (!current(owner)) return;
        const { writes, items: local } = pantry.getState();
        const pending = new Set(writes.map(itemKey));
        await save(owner, {
          items: [
            ...items.filter((i) => !pending.has(i.id)),
            ...local.filter((i) => pending.has(i.id)),
          ],
          writes,
          syncedAt: writes.length ? undefined : Date.now(),
        });
        if (current(owner)) pantry.setState({ offline: false });
      });
    } catch {
      if (current(owner)) pantry.setState({ offline: true });
    }
  })().finally(() => {
    running = undefined;
    if (current(owner)) pantry.setState({ syncing: false });
    const state = pantry.getState();
    if (state.owner !== owner || (!state.offline && nextWrite(state.writes)))
      void sync();
  });
  return running;
}

export async function changeItem(
  item: Item,
  action: "add" | "edit" | "delete" | "USED" | "DISCARDED",
) {
  const owner = account.getState().session?.user.id;
  if (!owner || !current(owner)) throw Error("Sign in again.");
  const { id, name, category, unit, quantity, expiresAt } = item;
  const path = "/pantry/" + id;
  const body = {
    name,
    category,
    unit,
    quantity,
    expiresAt: expiresAt || null,
  };
  const write =
    action === "add"
      ? { path: "/pantry", method: "POST", body: { id, ...body } }
      : action === "edit"
        ? { path, method: "PATCH", body }
        : action === "delete"
          ? { path, method: "DELETE" }
          : {
              path: path + "/use",
              method: "POST",
              body: { status: action, resolvedOn: today() },
            };
  await serialize(async () => {
    if (!current(owner)) throw Error("Account changed. Reopen the pantry.");
    const { items, writes } = pantry.getState();
    const next = items.filter((i) => i.id !== id);
    if (action === "add" || action === "edit") next.push(item);
    await save(owner, { items: next, writes: [...writes, { ...write, name }] });
  });
  void sync();
}

export async function changeExpiry(item: Item, expiresAt: string | null) {
  const owner = account.getState().session?.user.id;
  if (!owner || !current(owner)) throw Error("Sign in again.");
  await serialize(async () => {
    if (!current(owner)) throw Error("Account changed. Reopen the pantry.");
    const { items, writes } = pantry.getState();
    const currentItem = items.find((i) => i.id === item.id);
    if (!currentItem || currentItem.expiresAt !== item.expiresAt)
      throw Error("This item changed. Open it again to check its date.");
    if (expiresAt === item.expiresAt) return;
    const write = {
      name: currentItem.name,
      path: "/pantry/" + item.id,
      method: "PATCH",
      body: { expiresAt, previousExpiry: item.expiresAt },
    };
    await save(owner, {
      items: items.map((i) =>
        i.id === item.id ? { ...i, expiresAt, shelfLifeDays: null } : i,
      ),
      writes: [...writes, write],
    });
  });
  void sync();
}
