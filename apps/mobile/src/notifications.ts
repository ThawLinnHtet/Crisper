import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

// Crisper uses remote push. Only load its native listeners in a Crisper build.
export const notifications: typeof import("expo-notifications") | null =
  Platform.OS === "web" || isRunningInExpoGo()
    ? null
    : require("expo-notifications");
