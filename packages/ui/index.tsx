import React, { createContext, useContext, useEffect, useState } from "react";
import {
  Text,
  TextInput,
  TextInputProps,
  View,
  Pressable,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from "react-native";
import Svg, {
  Circle,
  Path,
  Ellipse,
  Defs,
  LinearGradient,
  Stop,
  Rect,
} from "react-native-svg";
import Animated, {
  useAnimatedProps,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withRepeat,
  withSequence,
  cancelAnimation,
  useReducedMotion,
  FadeIn,
  SlideInDown,
} from "react-native-reanimated";
import {
  Camera,
  Refrigerator,
  ChefHat,
  Bookmark,
  UserRound,
  X,
  Leaf,
  Carrot,
  Wheat,
  Apple,
  Egg,
  Soup,
  Plus,
} from "lucide-react-native";
import { Theme, useColors, useMotion, Pop } from "./motion";
export * from "./motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  surfaces,
  typography,
  duration,
  expiryState,
  expiry,
  springs,
  tabBar,
} from "./tokens";
export * from "./tokens";
type Children = { children?: React.ReactNode };
export function T({
  children,
  kind = "body",
  muted = false,
  style,
}: Children & {
  kind?: keyof typeof typography;
  muted?: boolean;
  style?: TextStyle;
}) {
  const c = useColors();
  return (
    <Text
      accessibilityRole={
        kind === "display" || kind === "title" || kind === "heading"
          ? "header"
          : undefined
      }
      style={[
        typography[kind],
        { color: muted ? c.textSecondary : c.text },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Row({ children, style }: Children & { style?: ViewStyle }) {
  return <View style={[s.row, style]}>{children}</View>;
}
export function Card({ children, style }: Children & { style?: ViewStyle }) {
  const c = useColors();
  return (
    <View style={[s.card, { backgroundColor: c.surface }, style]}>
      {children}
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 4, minWidth: 0 }}>
      <T kind="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.textSecondary}
        {...props}
        style={[
          s.input,
          typography.body,
          { backgroundColor: c.surface, color: c.text, borderColor: c.border },
          props.style,
        ]}
      />
    </View>
  );
}
export function Tap({
  children,
  onPress,
  style,
  label,
  selected,
  tab = false,
  scan = false,
  disabled = false,
}: Children & {
  onPress: () => void;
  style?: ViewStyle;
  label?: string;
  selected?: boolean;
  tab?: boolean;
  scan?: boolean;
  disabled?: boolean;
}) {
  const scale = useSharedValue(1),
    { reduced, pulse } = useMotion();
  const animation = useAnimatedStyle(() =>
    reduced
      ? { opacity: scale.value === 1 ? 1 : 0.85 }
      : { transform: [{ scale: scale.value }] },
  );
  return (
    <Pressable
      style={{ maxWidth: "100%" }}
      accessibilityRole={tab ? "tab" : "button"}
      accessibilityState={{ selected, disabled, busy: disabled }}
      disabled={disabled}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={3}
      onPressIn={() => {
        scale.value = scan ? 0.94 : 0.97;
        pulse(scan ? "medium" : "light");
      }}
      onPressOut={() =>
        (scale.value = reduced ? 1 : withSpring(1, springs.snappy))
      }
    >
      <Animated.View
        style={[
          { minHeight: 48, minWidth: 48, justifyContent: "center" },
          style,
          animation,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
export function Button({
  children,
  onPress,
  variant = "primary",
  icon,
  busy = false,
}: Children & {
  onPress: () => void;
  variant?: "primary" | "accent" | "secondary" | "ghost";
  icon?: React.ReactNode;
  busy?: boolean;
}) {
  const c = useColors(),
    color =
      variant === "primary"
        ? c.onPrimary
        : variant === "accent"
          ? c.onAccent
          : variant === "ghost"
            ? c.textSecondary
            : c.text;
  return (
    <Tap
      onPress={onPress}
      disabled={busy}
      style={{
        borderRadius: 28,
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor:
          variant === "primary" || variant === "accent"
            ? c[variant]
            : "transparent",
        borderWidth: variant === "secondary" ? 1 : 0,
        borderColor: c.primary,
      }}
    >
      <Row style={{ justifyContent: "center" }}>
        {busy ? (
          <ActivityIndicator color={color} />
        ) : (
          <>
            {icon}
            <T kind="label" style={{ color, textAlign: "center" }}>
              {children}
            </T>
          </>
        )}
      </Row>
    </Tap>
  );
}
export function Chip({
  name,
  onPress,
  active = false,
}: {
  name: string;
  onPress: () => void;
  active?: boolean;
}) {
  const c = useColors(),
    Icon = /egg/i.test(name)
      ? Egg
      : /carrot/i.test(name)
        ? Carrot
        : /bread/i.test(name)
          ? Wheat
          : /tomato|apple/i.test(name)
            ? Apple
            : /^add/i.test(name)
              ? Plus
              : Leaf;
  return (
    <Tap onPress={onPress} selected={active}>
      <Row
        style={{
          backgroundColor: active ? c.tab.pillBg : c.surface,
          borderRadius: 20,
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderWidth: 1,
          borderColor: active ? c.primary : c.border,
          gap: 6,
        }}
      >
        <Icon size={16} color={active ? c.tab.pillFg : c.primary} />
        <T
          kind="label"
          style={{ flexShrink: 1, color: active ? c.tab.pillFg : c.text }}
        >
          {name}
        </T>
      </Row>
    </Tap>
  );
}
const Arc = Animated.createAnimatedComponent(Circle);
export function Ring({ days, life }: { days: number; life: number }) {
  const c = useColors(),
    { reduced: motion, active } = useMotion(),
    value = useSharedValue(0),
    scale = useSharedValue(1);
  const radius = 22,
    len = 2 * Math.PI * radius;
  const state = expiryState(days);
  const stroke = useSharedValue<string>(expiry[state]);
  useEffect(() => {
    value.value = withTiming(
      days < 0 ? 0 : Math.max(0.09, Math.min(1, days / Math.max(life, 1))),
      { duration: motion ? duration.fast : duration.slow },
    );
    stroke.value = motion
      ? expiry[state]
      : withTiming(expiry[state], { duration: duration.base });
    scale.value =
      active && !motion && state === "urgent"
        ? withRepeat(
            withTiming(1.04, { duration: duration.sweep / 2 }),
            -1,
            true,
          )
        : 1;
    return () => cancelAnimation(scale);
  }, [days, life, motion, state, active]);
  const props = useAnimatedProps(() => ({
    stroke: stroke.value,
    strokeDashoffset: len * (1 - value.value),
  }));
  const pulse = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return (
    <Animated.View style={[s.ring, pulse]}>
      <Svg width={52} height={52} style={StyleSheet.absoluteFill}>
        <Circle
          cx={26}
          cy={26}
          r={radius}
          fill="none"
          strokeWidth={7}
          stroke={c.border}
        />
        <Arc
          cx={26}
          cy={26}
          r={radius}
          fill="none"
          strokeWidth={7}

          strokeLinecap="round"
          strokeDasharray={[len, len]}
          rotation="-90"
          origin="26,26"
          animatedProps={props}
        />
      </Svg>
      <T kind="caption">
        {days < 0 ? "–" : days === 0 ? "0d" : days > 99 ? "99+" : days + "d"}
      </T>
    </Animated.View>
  );
}
export function Sheet({
  title,
  children,
  close,
}: Children & { title: string; close: () => void }) {
  const c = useColors(),
    inset = useSafeAreaInsets(),
    reduce = useReducedMotion();
  return (
    <Modal visible transparent onRequestClose={close} animationType="fade">
      <KeyboardAvoidingView
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#08150c70",
          paddingTop: inset.top + 16,
        }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Close"
          onPress={close}
        />
        <Animated.View
          entering={
            reduce
              ? FadeIn.duration(duration.fast)
              : SlideInDown.springify().damping(20)
          }
          style={{
            backgroundColor: c.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            maxHeight: "94%",
            paddingBottom: inset.bottom + 12,
          }}
        >
          <View
            style={{
              backgroundColor: c.border,
              width: 36,
              height: 4,
              borderRadius: 4,
              marginTop: 12,
              alignSelf: "center",
            }}
          />
          <Row style={{ paddingLeft: 20, paddingRight: 8 }}>
            <View style={{ flex: 1 }}>
              <T kind="title">{title}</T>
            </View>
            <Tap onPress={close} label="Close" style={{ alignItems: "center" }}>
              <X color={c.text} />
            </Tap>
          </Row>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, padding: 16 }}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Mascot() {
  const reduced = useReducedMotion(),
    y = useSharedValue(0);
  useEffect(() => {
    y.value = reduced
      ? 0
      : withRepeat(withTiming(-5, { duration: 1200 }), -1, true);
    return () => cancelAnimation(y);
  }, [reduced]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  return (
    <Animated.View style={[{ alignSelf: "center" }, style]}>
      <Svg width={148} height={136} viewBox="0 0 148 136">
        <Ellipse
          cx={74}
          cy={125}
          rx={40}
          ry={5}
          fill="#2FA463"
          opacity={0.14}
        />
        <Path
          d="M73 30C18 10 2 89 48 111Q74 124 100 111C146 90 132 11 73 30"
          fill="#FF6B4A"
        />
        <Path
          d="M74 29Q49 10 37 30L62 31L47 46Q70 44 74 34Q96 44 105 39L88 29L109 23Q87 15 76 25L83 9L76 7Z"
          fill="#1E7A47"
        />
        <Path
          d="M36 52Q30 60 31 70"
          stroke="#FFB99C"
          strokeLinecap="round"
          strokeWidth={7}
        />
        <Circle cx={57} cy={67} r={4} fill="#1E2A22" />
        <Circle cx={91} cy={67} r={4} fill="#1E2A22" />
        <Path
          d="M65 79Q74 89 83 79"
          stroke="#1E2A22"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}
export function Dish({ title }: { title: string }) {
  const [bg, ink] = [
    ["#F7C4B0", "#983D1D"],
    ["#D6EACB", "#276747"],
    ["#FAE1AA", "#88581A"],
  ][title.includes("omelette") ? 0 : title.length % 3];
  return (
    <View
      style={{
        height: 164,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: bg,
      }}
    >
      <Soup size={68} strokeWidth={1.6} color={ink} />
    </View>
  );
}
export const pages = ["Pantry", "Recipes", "Scan", "Saved", "Profile"] as const;
export type Page = (typeof pages)[number];
export function Navigation({
  active,
  change,
  count,
  hidden = false,
}: {
  active: Page;
  change: (v: Page) => void;
  count: number;
  hidden?: boolean;
}) {
  const c = useColors(),
    inset = useSafeAreaInsets(),
    { reduced: reduce, saved, arrived } = useMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0),
    y = useSharedValue(0);
  const w = Math.min(108, Math.max(48, width - 20 - 58 - 3 * 48)),
    slot = (width - 20 - 58 - w) / 3;
  const index = pages.indexOf(active);
  useEffect(() => {
    const target = index * slot + (index > 2 ? 58 - slot : 0);
    x.value = reduce ? target : withSpring(target, springs.gentle);
  }, [index, slot, reduce]);
  useEffect(() => {
    y.value = reduce
      ? withTiming(hidden ? 1 : 0, { duration: duration.fast })
      : withSpring(hidden ? 1 : 0, springs.gentle);
  }, [hidden, reduce]);
  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  const bar = useAnimatedStyle(() =>
    reduce
      ? { opacity: 1 - y.value }
      : { transform: [{ translateY: y.value * (120 + inset.bottom) }] },
  );
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[{ position: "absolute", bottom: 0, left: 0, right: 0 }, bar]}
      >
        <Svg width="100%" height={112 + inset.bottom}>
          <Defs>
            <LinearGradient id="navShade" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={c.bg} stopOpacity={0} />
              <Stop offset="40%" stopColor={c.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#navShade)" />
        </Svg>
      </Animated.View>
      <Animated.View
        pointerEvents={hidden ? "none" : "auto"}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[
          s.tabs,
          {
            bottom: inset.bottom + 12,
            backgroundColor: c.surfaceRaised,
            borderColor: c.border,
          },
          bar,
        ]}
      >
        <Animated.View
          style={[s.pill, { width: w, backgroundColor: c.tab.pillBg }, pill]}
        />
        {pages.map((name, i) => {
          const Icon = [Refrigerator, ChefHat, Camera, Bookmark, UserRound][i],
            selected = name === active,
            color = selected ? c.tab.pillFg : c.tab.inactive;
          if (i === 2)
            return (
              <Tap
                key={name}
                scan
                label="Scan your fridge"
                onPress={() => change(name)}
                style={{
                  ...s.scan,
                  backgroundColor: c.primary,
                  borderColor: c.bg,
                }}
              >
                <Camera size={24} color={c.onPrimary} strokeWidth={2.5} />
              </Tap>
            );
          return (
            <Tap
              key={name}
              tab
              label={
                name +
                (i === 0 && count ? ", " + count + " items expiring soon" : "")
              }
              selected={selected}
              onPress={() => change(name)}
              style={{
                width: selected ? w : Math.max(0, slot),
                alignItems: "center",
              }}
            >
              <Row style={{ gap: 5 }}>
                <Pop
                  small
                  trigger={
                    i === 0
                      ? "pantry" + selected + arrived
                      : i === 3
                        ? "saved" + selected + saved
                        : selected
                  }
                >
                  <Icon size={22} strokeWidth={2.1} color={color} />
                </Pop>
                {selected && w >= 80 && (
                  <Animated.View
                    entering={FadeIn.duration(
                      reduce ? duration.fast : duration.base,
                    )}
                  >
                    <T kind="label" style={{ fontSize: 13, color }}>
                      {name}
                    </T>
                  </Animated.View>
                )}
              </Row>
              {i === 0 && count > 0 && (
                <View style={{ position: "absolute", right: 0, top: -2 }}>
                  <Pop trigger={count}>
                    <View style={s.badge}>
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {count > 9 ? "9+" : count}
                      </Text>
                    </View>
                  </Pop>
                </View>
              )}
            </Tap>
          );
        })}
      </Animated.View>
    </>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  card: { padding: 16, gap: 8, borderRadius: 20 },
  input: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 48,
  },
  ring: {
    width: 52,
    height: 52,
    justifyContent: "center",
    alignItems: "center",
  },
  tabs: {
    position: "absolute",
    height: tabBar.height,
    left: 12,
    right: 12,
    borderRadius: 32,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 0.5,
    shadowColor: "#00170b",
    shadowOpacity: 0.09,
    shadowRadius: 10,
    elevation: 4,
  },
  pill: { position: "absolute", height: 42, borderRadius: 32, left: 10 },
  scan: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 5,
    alignItems: "center",
    marginTop: -30,
  },
  badge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: surfaces.badge,
    alignItems: "center",
    justifyContent: "center",
  },
});
