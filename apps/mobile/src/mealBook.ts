import Storage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { account, today } from "./api";
import type { Meals, CookingLog } from "./mealPlan";

type Book = { meals: Meals; history: CookingLog };
const empty: Book = { meals: {}, history: [] };
export const mealBook = create<Book & { owner: string; failed: boolean }>(
  () => ({ ...empty, owner: "", failed: false }),
);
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
  mealBook.setState({ ...empty, owner: "", failed: false });
  if (!owner) return;
  return serialized(async () => {
    try {
      const stored = await Storage.getItem("meals-" + owner);
      const data: Book = stored ? JSON.parse(stored) : empty;
      if (!data.meals || !Array.isArray(data.history)) throw Error();
      if (current(owner)) mealBook.setState({ ...data, owner, failed: false });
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
    const data = {
      meals: Object.fromEntries(
        Object.entries(next.meals).filter(([key]) => key.slice(0, 10) >= now),
      ),
      history: next.history.slice(0, 60),
    };
    await Storage.setItem("meals-" + owner, JSON.stringify(data));
    if (current(owner) && mealBook.getState().owner === owner)
      mealBook.setState(data);
  });
}
export function logMeal(owner: string, id: string) {
  const day = today();
  return changeMeals(owner, (book) => ({
    ...book,
    history: [{ id, day }, ...book.history],
  }));
}
