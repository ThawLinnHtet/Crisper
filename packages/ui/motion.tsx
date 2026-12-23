import { tr, scriptStyle } from "./language";
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
} from "react";
import {
  AccessibilityInfo,
  AppState,
  Platform,
  StyleSheet,
  View,
  Text,
  Pressable,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleCheck, Bookmark, Info, X } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { duration, palette, springs, typography } from "./tokens";
export const Theme = createContext({ dark: false, haptics: true });
export function useColors() {
  return palette[useContext(Theme).dark ? "dark" : "light"];
}
type Vibration = "light" | "medium" | "success" | "error" | "detect";
type Notice = { message: string; kind: "saved" | "done" | "info"; id: number };
type Feedback = {
  reduced: boolean;
  active: boolean;
  notify: (message: string, kind?: Notice["kind"]) => void;
  pulse: (kind?: Vibration) => void;
  saved: number;
  arrived: number;
  arrival: () => void;
};
const Motion = createContext<Feedback>({
  reduced: false,
  active: true,
  notify: () => {},
  pulse: () => {},
  saved: 0,
  arrived: 0,
  arrival: () => {},
});
export const useMotion = () => useContext(Motion);
export function MotionPause({
  paused,
  children,
}: React.PropsWithChildren<{ paused: boolean }>) {
  const motion = useMotion();
  return (
    <Motion.Provider value={{ ...motion, active: motion.active && !paused }}>
      {children}
    </Motion.Provider>
  );
}
export function MotionProvider({ children }: React.PropsWithChildren) {
  const { haptics } = useContext(Theme);
  const initial = useReducedMotion();
  const [reduced, setReduced] = useState(initial),
    [active, setActive] = useState(AppState.currentState !== "background");
  const [notice, setNotice] = useState<Notice>(),
    [saved, setSaved] = useState(0),
    [arrived, setArrived] = useState(0);
  const last = useRef(0),
    sequence = useRef(0);
  useEffect(() => {
    const state = AppState.addEventListener("change", (s) =>
      setActive(s === "active"),
    );
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    const media =
      typeof window !== "undefined"
        ? window.matchMedia?.("(prefers-reduced-motion: reduce)")
        : undefined;
    const update = () => setReduced(!!media?.matches);
    media?.addEventListener?.("change", update);
    return () => {
      state.remove();
      listener.remove();
      media?.removeEventListener?.("change", update);
    };
  }, []);
  const pulse = useCallback(
    (kind: Vibration = "light") => {
      if (!haptics || !active || Platform.OS === "web") return;
      if (kind === "detect") {
        if (Date.now() - last.current < duration.fast) return;
        last.current = Date.now();
      }
      const task =
        kind === "success" || kind === "error"
          ? Haptics.notificationAsync(
              kind === "success"
                ? Haptics.NotificationFeedbackType.Success
                : Haptics.NotificationFeedbackType.Error,
            )
          : Haptics.impactAsync(
              kind === "medium"
                ? Haptics.ImpactFeedbackStyle.Medium
                : Haptics.ImpactFeedbackStyle.Light,
            );
      void task.catch(() => {});
    },
    [haptics, active],
  );
  const notify = useCallback(
    (message: string, kind: Notice["kind"] = "done") => {
      message = tr(message);
      setNotice({ id: ++sequence.current, message, kind });
      if (kind === "saved") {
        setSaved((s) => s + 1);
        pulse("success");
      }
      if (Platform.OS === "ios")
        AccessibilityInfo.announceForAccessibility(message);
    },
    [pulse],
  );
  const arrival = useCallback(() => setArrived((a) => a + 1), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), duration.toast);
    return () => clearTimeout(timer);
  }, [notice]);
  const value = useMemo(
    () => ({ pulse, notify, reduced, active, saved, arrived, arrival }),
    [pulse, notify, reduced, active, saved, arrived, arrival],
  );
  return (
    <Motion.Provider value={value}>
      {children}
      {notice && (
        <Toast
          key={notice.id}
          notice={notice}
          dismiss={() => setNotice(undefined)}
        />
      )}
    </Motion.Provider>
  );
}
function Toast({ notice, dismiss }: { notice: Notice; dismiss: () => void }) {
  const c = useColors(),
    { reduced } = useMotion(),
    inset = useSafeAreaInsets();
  const enter = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    enter.value = reduced ? 1 : withSpring(1, springs.snappy);
  }, [reduced]);
  const animation = useAnimatedStyle(() => ({
    transform: [{ translateY: 24 * (1 - enter.value) }],
  }));
  const Icon =
    notice.kind === "saved"
      ? Bookmark
      : notice.kind === "info"
        ? Info
        : CircleCheck;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      entering={FadeIn.duration(duration.fast)}
      exiting={FadeOut.duration(reduced ? duration.fast : duration.base)}
      style={[
        {
          position: "absolute",
          left: 20,
          right: 20,
          bottom: inset.bottom + 105,
          borderRadius: 20,
          backgroundColor: c.text,
          paddingLeft: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          elevation: 8,
          zIndex: 50,
        },
        animation,
      ]}
    >
      <Icon color={c.bg} size={20} />
      <Text
        style={[
          typography.label,
          { color: c.bg, flex: 1, paddingVertical: 10 },
          scriptStyle(notice.message, typography.label.fontSize),
        ]}
      >
        {notice.message}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr("Dismiss message")}
        onPress={dismiss}
        style={{
          width: 48,
          height: 48,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <X color={c.bg} size={18} />
      </Pressable>
    </Animated.View>
  );
}
export function Pop({
  children,
  trigger,
  small = false,
}: React.PropsWithChildren<{
  trigger: number | string | boolean;
  small?: boolean;
}>) {
  const { reduced } = useMotion(),
    scale = useSharedValue(1),
    opacity = useSharedValue(1);
  useEffect(() => {
    if (!trigger) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    if (reduced) {
      scale.value = 1;
      opacity.value = 0.65;
      opacity.value = withTiming(1, { duration: duration.fast });
      return;
    }
    scale.value = small ? 0.9 : 0.6;
    scale.value = withSequence(
      withTiming(small ? 1.06 : 1.15, { duration: duration.fast }),
      withSpring(1, springs.bouncy),
    );
  }, [trigger, reduced, small]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
export function Skeleton({
  rows = 3,
  hero = false,
}: {
  rows?: number;
  hero?: boolean;
}) {
  const [show, setShow] = useState(false),
    [width, measure] = useState(0);
  const c = useColors(),
    { active, reduced } = useMotion(),
    progress = useSharedValue(0);
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), duration.loading);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (show && active && !reduced)
      progress.value = withRepeat(
        withTiming(1, { duration: duration.shimmer, easing: Easing.linear }),
        -1,
        false,
      );
    return () => cancelAnimation(progress);
  }, [active, reduced, show]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: width * (progress.value * 1.5 - 0.35) },
      { skewX: "-14deg" },
    ],
  }));
  if (!show) return null;
  return (
    <Animated.View
      accessible
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
      entering={FadeIn.duration(duration.fast)}
      style={{ gap: 12, overflow: "hidden" }}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
    >
      {hero && (
        <View
          style={{ backgroundColor: c.surface, height: 182, borderRadius: 20 }}
        />
      )}
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          style={{
            backgroundColor: c.surface,
            borderRadius: 20,
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 16,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: c.border,
              opacity: 0.55,
            }}
          />
          <View style={{ gap: 10, flex: 1 }}>
            <View
              style={{
                height: 14,
                width: i % 2 ? "42%" : "60%",
                borderRadius: 7,
                backgroundColor: c.border,
                opacity: 0.7,
              }}
            />
            <View
              style={{
                height: 10,
                width: "78%",
                borderRadius: 6,
                backgroundColor: c.border,
                opacity: 0.4,
              }}
            />
          </View>
        </View>
      ))}
      {!reduced && active && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { width: "26%", backgroundColor: c.text, opacity: 0.045 },
            style,
          ]}
        />
      )}
    </Animated.View>
  );
}
