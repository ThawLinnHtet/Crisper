import Storage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { create } from "zustand";
import { notifications, localOnly } from "./notifications";
import { localDay, planReminders } from "./reminderPlan";
import { account } from "./api";
import { pantry } from "./pantryStore";

const channel = "pantry-expiry";
const prefix = "crisper-expiry-";
export const preferenceKey = (owner: string) => "local-reminder-" + owner;
type Preference = { time: string | null; planned: number[]; lastDay?: string };
type Status = {
  owner: string;
  time: string | null;
  next?: number;
  error?: string;
};
export const reminderStatus = create<Status>(() => ({ owner: "", time: null }));
let serial = Promise.resolve();

async function reconcile(change?: { owner: string; time: string | null }) {
  const n = notifications;
  if (!n || !localOnly) return;
  const owner = account.getState().session?.user.id;
  if (change && change.owner !== owner) return;
  const pending = (await n.getAllScheduledNotificationsAsync()).filter((r) =>
    r.identifier.startsWith(prefix),
  );
  if (!owner) {
    for (const request of pending)
      await n.cancelScheduledNotificationAsync(request.identifier);
    reminderStatus.setState({
      owner: "",
      time: null,
      next: undefined,
      error: undefined,
    });
    return;
  }
  const key = preferenceKey(owner);
  const saved: Preference = JSON.parse(
    (await Storage.getItem(key)) ?? "null",
  ) ?? { time: null, planned: [] };
  const time = change ? change.time : saved.time;
  const state = pantry.getState();
  const now = new Date(),
    today = localDay(now);
  // A reminder whose scheduled time passed must not repeat if the hour changes.
  const lastDay = saved.planned.some(
    (at) => at <= now.getTime() && localDay(new Date(at)) === today,
  )
    ? today
    : saved.lastDay;
  let error: string | undefined;
  if (time) {
    if (Platform.OS === "android") {
      const settings = await n.setNotificationChannelAsync(channel, {
        name: "Expiry reminders",
        importance: n.AndroidImportance.DEFAULT,
      });
      if (settings?.importance === n.AndroidImportance.NONE)
        error = "Allow expiry reminders in Android settings.";
    }
    const permission = change
      ? await n.requestPermissionsAsync()
      : await n.getPermissionsAsync();
    if (!permission.granted)
      error = "Allow notifications in Settings to receive reminders.";
    if (error && change) throw Error(error);
  }
  if (owner !== account.getState().session?.user.id) return;
  const plan =
    time && !error && state.owner === owner && state.ready
      ? planReminders(state.items, time, now, lastDay)
      : [];
  const wanted = new Map(plan.map((p) => [prefix + p.day, p]));
  const retained = new Set<string>();
  for (const request of pending) {
    const event = wanted.get(request.identifier),
      data = request.content.data;
    if (
      event &&
      data?.owner === owner &&
      data.at === event.at &&
      request.content.body === event.body
    ) {
      retained.add(request.identifier);
      continue;
    }
    await n.cancelScheduledNotificationAsync(request.identifier);
  }
  for (const [identifier, event] of wanted) {
    if (retained.has(identifier) || event.at <= Date.now()) continue;
    if (owner !== account.getState().session?.user.id) return;
    await n.scheduleNotificationAsync({
      identifier,
      content: {
        title: "Use what you have",
        body: event.body,
        data: { owner, at: event.at, expiringOnly: true },
      },
      trigger: {
        type: n.SchedulableTriggerInputTypes.DATE,
        date: new Date(event.at),
        channelId: channel,
      },
    });
  }
  const next = { time, planned: plan.map((p) => p.at), lastDay };
  if (change || JSON.stringify(next) !== JSON.stringify(saved))
    await Storage.setItem(key, JSON.stringify(next));
  reminderStatus.setState({ owner, time, next: plan[0]?.at, error });
}
export function refreshReminders(change?: {
  owner: string;
  time: string | null;
}) {
  const action = serial.then(() => reconcile(change));
  serial = action.catch(() => {
    reminderStatus.setState({
      owner: account.getState().session?.user.id ?? "",
      error:
        "Couldn’t update reminders. Check notification permissions and try again.",
    });
  });
  return action;
}
