import React, { useEffect, useState } from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Leaf } from "lucide-react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  withSpring,
  cancelAnimation,
  FadeIn,
  FadeOut,
  Easing,
} from "react-native-reanimated";
import {
  duration,
  springs,
  Row,
  T,
  Mascot,
  Navigation,
  Page,
  useMotion,
  useColors,
  surfaces,
  tabBar,
} from "@crisper/ui";
import { pantry } from "./pantryStore";
import { days } from "./api";

export function Viewfinder({ scanning = false }: { scanning?: boolean }) {
  const [height, setHeight] = useState(0),
    t = useSharedValue(0),
    frame = useSharedValue(1);
  const { active, reduced } = useMotion();
  const c = useColors();
  useEffect(() => {
    t.value = reduced ? 0.5 : 0;
    if (!reduced && active)
      t.value = withRepeat(
        withTiming(1, { duration: duration.sweep, easing: Easing.linear }),
        -1,
        false,
      );
    frame.value = reduced
      ? 1
      : withTiming(scanning ? 0.88 : 1, { duration: duration.base });
    return () => cancelAnimation(t);
  }, [reduced, scanning, active]);
  const line = useAnimatedStyle(() => ({
    transform: [{ translateY: height * t.value }],
    opacity: Math.min(1, t.value * 5, (1 - t.value) * 5),
  }));
  const corners = useAnimatedStyle(() => ({
    transform: [{ scale: frame.value }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.duration(reduced ? duration.fast : duration.base)}
      exiting={FadeOut.duration(reduced ? duration.fast : duration.base)}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      style={[{ position: "absolute", inset: 22 }, corners]}
    >
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            width: 34,
            height: 34,
            ...(i < 2 ? { top: 0 } : { bottom: 0 }),
            ...(i % 2 ? { right: 0 } : { left: 0 }),
            borderTopLeftRadius: 16,
            borderLeftWidth: 4,
            borderTopWidth: 4,
            borderColor: surfaces.white,
            transform: [{ rotate: [0, 90, 270, 180][i] + "deg" }],
          }}
        />
      ))}
      <Animated.View
        style={[
          {
            position: "absolute",
            height: 3,
            backgroundColor: c.primary,
            left: 0,
            right: 0,
            shadowOpacity: 0.8,
            shadowColor: c.primary,
            shadowRadius: 6,
          },
          line,
        ]}
      >
        <View
          style={{
            position: "absolute",
            inset: -4,
            backgroundColor: c.primary,
            opacity: 0.18,
            borderRadius: 8,
          }}
        />
      </Animated.View>
    </Animated.View>
  );
}
export function ScanFailure({ children }: React.PropsWithChildren) {
  const { pulse, reduced } = useMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    pulse("error");
    const options = { duration: duration.shake / 12 };
    if (!reduced)
      x.value = withRepeat(
        withSequence(
          withTiming(-5, options),
          withTiming(5, { duration: options.duration * 2 }),
          withTiming(0, options),
        ),
        3,
      );
  }, [reduced]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  return (
    <Animated.View entering={FadeIn.duration(duration.fast)} style={style}>
      {children}
    </Animated.View>
  );
}
export function Detection({
  index,
  children,
}: React.PropsWithChildren<{ index: number }>) {
  const { reduced, pulse } = useMotion(),
    progress = useSharedValue(0);
  useEffect(() => {
    const delay = reduced ? 0 : Math.min(index, 11) * duration.detection;
    progress.value = withDelay(
      delay,
      reduced
        ? withTiming(1, { duration: duration.fast })
        : withSpring(1, springs.bouncy),
    );
    if (index >= 12) return;
    const timer = setTimeout(() => pulse("detect"), delay);
    return () => clearTimeout(timer);
  }, [reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.6),
    transform: [{ scale: reduced ? 1 : 0.6 + 0.4 * progress.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
export const flightTime = (count: number) =>
  duration.slow +
  duration.flight +
  Math.max(0, Math.min(count, 12) - 1) * duration.flightGap;
function Flight({
  name,
  index,
  total,
}: {
  name: string;
  index: number;
  total: number;
}) {
  const t = useSharedValue(0),
    { reduced } = useMotion(),
    { width, height } = useWindowDimensions(),
    inset = useSafeAreaInsets(),
    c = useColors();
  const startX =
    width / 2 + (index % 2 ? 1 : -1) * (total === 1 ? 0 : width * 0.2);
  const startY =
    height * 0.52 +
    (Math.floor(index / 2) - (Math.ceil(total / 2) - 1) / 2) * 42;
  const endX = tabBar.inset + 10 + 25,
    endY = height - inset.bottom - tabBar.inset - tabBar.height / 2;
  useEffect(() => {
    t.value = withDelay(
      reduced ? 0 : duration.slow + index * duration.flightGap,
      withTiming(1, {
        duration: reduced ? duration.fast : duration.flight,
        easing: Easing.inOut(Easing.quad),
      }),
    );
  }, [index, reduced]);
  const path = useAnimatedStyle(() =>
    reduced
      ? { opacity: 1 - t.value }
      : {
          opacity: 1 - t.value ** 5,
          transform: [
            { translateX: (endX - startX) * t.value },
            {
              translateY:
                (endY - startY) * t.value - 90 * Math.sin(Math.PI * t.value),
            },
            { scale: 1 - 0.7 * t.value },
          ],
        },
  );
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: startX - width * 0.18,
          top: startY - 18,
          width: width * 0.36,
          height: 36,
          borderRadius: 18,
          justifyContent: "center",
          backgroundColor: c.surface,
          overflow: "hidden",
          paddingHorizontal: 12,
        },
        path,
      ]}
    >
      <Row>
        <Leaf size={16} color={c.primary} />
        <T kind="label" style={{ flexShrink: 1 }}>
          {name}
        </T>
      </Row>
    </Animated.View>
  );
}
export function Arrival({
  names,
  finish,
}: {
  names: string[];
  finish: (destination: Page) => void;
}) {
  const { arrival, pulse, reduced } = useMotion(),
    items = pantry((s) => s.items);
  const count = items.filter(
    (i) => days(i.expiresAt) >= 0 && days(i.expiresAt) <= 3,
  ).length;
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        arrival();
        pulse("success");
        setLanded(true);
      },
      reduced ? 0 : flightTime(names.length),
    );
    return () => clearTimeout(timer);
  }, [reduced]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        style={{
          alignItems: "center",
          position: "absolute",
          left: 0,
          right: 0,
          top: "12%",
        }}
      >
        <Mascot mood="happy" size={112} />
        <T kind="heading">
          {names.length} {names.length === 1 ? "item" : "items"} added
        </T>
      </View>
      {names.slice(0, 12).map((name, index) => (
        <Flight
          key={index}
          name={name}
          index={index}
          total={Math.min(names.length, 12)}
        />
      ))}
      <Navigation active="Pantry" count={landed ? count : 0} change={finish} />
    </View>
  );
}
