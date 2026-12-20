import Storage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { account, api, today } from "./api";
import { randomUUID } from "expo-crypto";
import type { Meals, CookingLog } from "./mealPlan";

type Book = { meals: Meals; history: CookingLog };
type Cache = Book & {
  base: Meals;
  pending: string[];
  unsent: CookingLog;
  conflicts: string[];
};
const empty: Cache = {
  meals: {},
  history: [],
  base: {},
  pending: [],
  unsent: [],
  conflicts: [],
};
export const mealBook = create<
  Cache & {
    owner: string;
    failed: boolean;
    status: "offline" | "syncing" | "synced";
  }
>(() => ({ ...empty, owner: "", failed: false, status: "syncing" }));
let queue = Promise.resolve();
function serialized(action: () => Promise<void>) {
  const task = queue.then(action);
  queue = task.catch(() => {});
  return task;
}
function current(owner: string) {
  return account.getState().session?.user.id === owner;
}
export function loadMeals(owner?: string) {
  mealBook.setState({ ...empty, owner: "", failed: false, status: "syncing" });
  if (!owner) return;
  return serialized(async () => {
    try {
      const stored = await Storage.getItem("meals-" + owner);
      const data: Cache = stored ? JSON.parse(stored) : empty;
      if (!data.meals || !Array.isArray(data.history)) throw Error();
      if (!data.base) {
        // Give old records stable identities before making the first request.
        data.history = data.history.map((h) => ({ ...h, event: randomUUID() }));
        data.base = {};
        data.pending = Object.keys(data.meals);
        data.conflicts = [];
        data.unsent = data.history;
        if (current(owner))
          await Storage.setItem("meals-" + owner, JSON.stringify(data));
      }
      if (current(owner)) {
        mealBook.setState({ ...data, owner, failed: false });
        void syncMeals();
      }
    } catch {
      if (current(owner)) mealBook.setState({ failed: true });
    }
  });
}
export function changeMeals(owner: string, change: (current: Book) => Book) {
  return serialized(async () => {
    const state = mealBook.getState();
    if (!owner || !current(owner) || owner !== state.owner)
      throw Error("Meal plan unavailable. Reopen the planner.");
    const next = change({ meals: state.meals, history: state.history });
    const now = today();
    const pending = new Set(state.pending);
    for (const key of new Set([
      ...Object.keys(state.meals),
      ...Object.keys(next.meals),
    ])) {
      if (state.meals[key]?.id !== next.meals[key]?.id) pending.add(key);
    }
    const added = next.history.filter(
      (e) => !state.history.some((h) => h.event === e.event),
    );
    const data: Cache = {
      base: state.base,
      conflicts: state.conflicts,
      pending: [...pending].filter((k) => k.slice(0, 10) >= now),
      unsent: [...added, ...state.unsent].slice(0, 60),
      meals: Object.fromEntries(
        Object.entries(next.meals).filter(([key]) => key.slice(0, 10) >= now),
      ),
      history: next.history.slice(0, 60),
    };
    await Storage.setItem("meals-" + owner, JSON.stringify(data));
    if (current(owner) && mealBook.getState().owner === owner) {
      mealBook.setState(data);
      void syncMeals();
    }
  });
}
export function logMeal(owner: string, id: string) {
  const day = today();
  return changeMeals(owner, (book) => ({
    ...book,
    history: [{ id, day, event: randomUUID() }, ...book.history],
  }));
}

let running: Promise<void> | undefined;
let again = false;
async function exchange() {
  const snapshot = mealBook.getState(),
    { owner } = snapshot;
  if (!owner || !current(owner)) return;
  mealBook.setState({ status: "syncing" });
  const changes = snapshot.pending
    .filter((k) => !snapshot.conflicts.includes(k))
    .slice(0, 180)
    .map((key) => ({
      key,
      from: snapshot.base[key]?.id ?? null,
      to: snapshot.meals[key]?.id ?? null,
    }));
  try {
    const remote = await api<Book & { conflicts: string[] }>(
      "/meals/sync",
      "POST",
      { changes, history: snapshot.unsent },
    );
    await serialized(async () => {
      const state = mealBook.getState();
      if (!current(owner) || state.owner !== owner) return;
      const meals = { ...remote.meals },
        pending: string[] = [],
        conflicts: string[] = [];
      for (const key of state.pending) {
        const local = state.meals[key],
          server = remote.meals[key];
        if (key.slice(0, 10) < today() || local?.id === server?.id) continue;
        const sent = changes.find((c) => c.key === key);
        // Preserve edits made while the request was in flight, including removals.
        if (local) meals[key] = local;
        else delete meals[key];
        pending.push(key);
        if (
          remote.conflicts.includes(key) ||
          state.conflicts.includes(key) ||
          sent?.to === (local?.id ?? null) ||
          (!sent && server?.id !== state.base[key]?.id)
        )
          conflicts.push(key);
        else again = true;
      }
      const unsent = state.unsent.filter(
        (h) => !snapshot.unsent.some((s) => s.event === h.event),
      );
      const data: Cache = {
        base: remote.meals,
        meals,
        pending,
        conflicts,
        unsent,
        history: [...unsent, ...remote.history].slice(0, 60),
      };
      await Storage.setItem("meals-" + owner, JSON.stringify(data));
      if (current(owner) && mealBook.getState().owner === owner)
        mealBook.setState({ ...data, status: "synced" });
    });
  } catch {
    if (current(owner) && mealBook.getState().owner === owner)
      mealBook.setState({ status: "offline" });
  }
}
export function syncMeals(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await exchange();
    } while (again);
  })().finally(() => {
    running = undefined;
  });
  return running;
}
export function resolveMeal(owner: string, key: string, useCloud: boolean) {
  return serialized(async () => {
    const state = mealBook.getState();
    if (
      !current(owner) ||
      owner !== state.owner ||
      !state.conflicts.includes(key)
    )
      return;
    const meals = { ...state.meals };
    if (useCloud) {
      if (state.base[key]) meals[key] = state.base[key];
      else delete meals[key];
    }
    const data: Cache = {
      meals,
      base: state.base,
      history: state.history,
      unsent: state.unsent,
      pending: useCloud
        ? state.pending.filter((k) => k !== key)
        : state.pending,
      conflicts: state.conflicts.filter((k) => k !== key),
    };
    await Storage.setItem("meals-" + owner, JSON.stringify(data));
    if (current(owner) && mealBook.getState().owner === owner) {
      mealBook.setState(data);
      void syncMeals();
    }
  });
}
