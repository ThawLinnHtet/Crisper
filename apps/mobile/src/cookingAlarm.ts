import { tr } from "../../../packages/ui/language";
import { Platform } from "react-native";
import { notifications } from "./notifications";
import { account } from "./api";

const alarmId = "crisper-cooking";
const channelId = "cooking-timers";
export type AlarmStatus = "scheduled" | "unavailable" | "denied" | "pending";
type Alarm = { deadline: number; title: string; step: number; owner: string };
let queue = Promise.resolve();
let generation = 0;

// Only one cooking step is open at a time. Serialize changes so a delayed
// permission response can't restore a paused, replaced or unmounted timer.
export function setCookingAlarm(alarm?: Alarm): Promise<AlarmStatus> {
  const version = ++generation;
  const run = async (): Promise<AlarmStatus> => {
    const n = notifications;
    if (!n || version !== generation) return "unavailable";
    await n.cancelScheduledNotificationAsync(alarmId);
    if (!alarm) return "unavailable";
    const valid = () =>
      version === generation &&
      account.getState().session?.user.id === alarm.owner &&
      alarm.deadline > Date.now();
    if (!valid()) return "unavailable";
    if (Platform.OS === "android") {
      const channel = await n.setNotificationChannelAsync(channelId, {
        name: "Cooking timers",
        importance: n.AndroidImportance.HIGH,
        sound: "default",
        vibrationPattern: [0, 300, 150, 300],
      });
      if (channel?.importance === n.AndroidImportance.NONE) return "denied";
    }
    let permission = await n.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain && valid())
      permission = await n.requestPermissionsAsync();
    if (!permission.granted) return "denied";
    if (!valid()) return "unavailable";
    await n.scheduleNotificationAsync({
      identifier: alarmId,
      content: {
        title: tr("Timer finished"),
        body: tr(alarm.title) + " · " + tr("Step") + " " + alarm.step,
        sound: "default",
        data: { owner: alarm.owner, cooking: true },
      },
      trigger: {
        type: n.SchedulableTriggerInputTypes.DATE,
        date: new Date(alarm.deadline),
        channelId,
      },
    });
    if (!valid()) {
      await n.cancelScheduledNotificationAsync(alarmId);
      return "unavailable";
    }
    return "scheduled";
  };
  const task = queue.then(run).catch(() => "unavailable" as const);
  queue = task.then(() => {});
  return task;
}
