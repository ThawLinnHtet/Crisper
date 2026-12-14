import { create } from "zustand";
import Storage from "@react-native-async-storage/async-storage";
import { account, api, Failure, Item, report } from "./api";
type Write = { path: string; method: string; body?: unknown };
type Cache = { items: Item[]; writes: Write[] };
type State = Cache & { owner: string; offline: boolean; ready: boolean };
const blank = {
  items: [],
  writes: [],
  offline: false,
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
  if (owner !== account.getState().session?.user.id) return;
  await Storage.setItem("pantry-" + owner, JSON.stringify(cache));
  pantry.setState({ ...cache, owner, ready: true });
}
export async function load(owner: string) {
  await serialize(async () => {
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
let running: Promise<void> | undefined;
export function sync(): Promise<void> {
  if (running) return running;
  const { owner } = pantry.getState();
  if (!owner || owner !== account.getState().session?.user.id)
    return Promise.resolve();
  running = (async () => {
    try {
      for (;;) {
        const write = pantry.getState().writes[0];
        if (
          account.getState().session?.user.id !== owner ||
          pantry.getState().owner !== owner
        )
          return;
        if (!write) break;
        try {
          await api(write.path, write.method, write.body);
        } catch (error) {
          if (
            !(error instanceof Failure) ||
            ![400, 404, 409].includes(error.status)
          )
            throw error;
          report(error);
        }
        await serialize(async () => {
          const { items, writes } = pantry.getState();
          if (writes[0] === write)
            await save(owner, { items, writes: writes.slice(1) });
        });
      }
      const items = await api<Item[]>("/pantry?nullableDates=true");
      await serialize(async () => {
        if (!pantry.getState().writes.length)
          await save(owner, { items, writes: [] });
        if (pantry.getState().owner === owner)
          pantry.setState({ offline: false });
      });
    } catch {
      if (pantry.getState().owner === owner) pantry.setState({ offline: true });
    }
  })().finally(() => {
    running = undefined;
    const state = pantry.getState();
    if (state.owner !== owner || (!state.offline && state.writes.length))
      void sync();
  });
  return running;
}
export async function changeItem(
  item: Item,
  action: "add" | "edit" | "delete" | "USED" | "DISCARDED",
) {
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
          : { path: path + "/use", method: "POST", body: { status: action } };
  await serialize(async () => {
    const { owner, items, writes } = pantry.getState();
    const next = items.filter((i) => i.id !== id);
    if (action === "add" || action === "edit") next.push(item);
    await save(owner, { items: next, writes: [...writes, write] });
  });
  void sync();
}
