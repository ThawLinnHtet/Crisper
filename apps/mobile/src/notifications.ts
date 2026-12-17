import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

// Preview builds use local alarms without registering for remote push.
export const localOnly = process.env.EXPO_PUBLIC_DISABLE_PUSH === "1";
export const notifications: typeof import("expo-notifications") | null =
  Platform.OS === "web" || isRunningInExpoGo()
    ? null
    : require("expo-notifications");

notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
