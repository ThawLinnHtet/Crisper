import { tr, scriptStyle, useLanguage } from "./language";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  KeyboardAwareScrollView,
  KeyboardEvents,
} from "react-native-keyboard-controller";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { ChevronDown, ChevronUp, X } from "lucide-react-native";
import { useColors, useMotion } from "./motion";
import { duration, radius, springs, surfaces, typography } from "./tokens";
export type Frame = { x: number; y: number; width: number; height: number };
export function measureCard(
  ref: React.RefObject<React.ComponentRef<typeof View> | null>,
  open: (origin?: Frame) => void,
) {
  if (!ref.current) return open();
  ref.current.measureInWindow((x, y, width, height) =>
    open(width && height ? { x, y, width, height } : undefined),
  );
}
type Props = React.PropsWithChildren<{
  title: string;
  close: () => void;
  hero?: React.ReactNode;
  origin?: Frame;
  compact?: boolean;
}>;
export function Sheet({
  title,
  close,
  children,
  hero,
  origin,
  compact = false,
}: Props) {
  useLanguage();
  const c = useColors(),
    { reduced, pulse } = useMotion(),
    safe = useSafeAreaInsets(),
    { height } = useWindowDimensions();
  const full = Math.min(height * 0.9, height - safe.top - 12),
    half = height * 0.4;
  const [small, setSmall] = useState(compact);
  const travel = useSharedValue(compact ? full - half : 0),
    start = useSharedValue(0),
    visible = useSharedValue(0);
  const closing = useRef(false);
  const shared = !!(origin && hero && !reduced);
  const header = useRef<React.ComponentRef<typeof View>>(null);
  const [target, setTarget] = useState<Frame>();
  const [moving, setMoving] = useState(shared);
  const progress = useSharedValue(0);
  const finish = useCallback(() => setMoving(false), []);
  const measure = useCallback(() => {
    if (!moving || !shared || target) return;
    header.current?.measureInWindow((x, y, width, height) => {
      if (!width || !height) return;
      setTarget({ x, y, width, height });
    });
  }, [target, moving, shared]);
  useEffect(() => {
    if (!shared) {
      finish();
      return;
    }
    if (!target) {
      const timer = setTimeout(finish, duration.base);
      return () => clearTimeout(timer);
    }
    progress.value = withTiming(
      1,
      { duration: duration.slow, easing: Easing.out(Easing.cubic) },
      (done) => {
        if (done) runOnJS(finish)();
      },
    );
  }, [shared, target]);
  const transition = useAnimatedStyle(() => {
    if (!origin || !target) return { opacity: 0 };
    const f = 1 - progress.value;
    return {
      opacity: 1,
      transform: [
        {
          translateX:
            (origin.x + origin.width / 2 - target.x - target.width / 2) * f,
        },
        {
          translateY:
            (origin.y + origin.height / 2 - target.y - target.height / 2) * f,
        },
        { scaleX: 1 + (origin.width / target.width - 1) * f },
        { scaleY: 1 + (origin.height / target.height - 1) * f },
      ],
    };
  });
  useEffect(() => {
    if (closing.current) return;
    visible.value = withTiming(1, {
      duration: reduced ? duration.fast : duration.base,
      easing: Easing.out(Easing.cubic),
    });
  }, [reduced]);
  useEffect(() => {
    travel.value = small ? full - half : 0;
  }, [full, half]);
  // A collapsed sheet can be shorter than the keyboard itself.
  useEffect(() => {
    if (!small) return;
    // Let the sheet expand before scrolling against the new field positions.
    const expand = KeyboardEvents.addListener("keyboardWillShow", () => {
      if (!closing.current) travel.value = 0;
    });
    const finishExpand = KeyboardEvents.addListener("keyboardDidShow", () => {
      if (!closing.current) setSmall(false);
    });
    return () => {
      expand.remove();
      finishExpand.remove();
    };
  }, [small, travel]);
  const dismiss = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    visible.value = withTiming(
      0,
      { duration: reduced ? duration.fast : duration.base },
      (done) => {
        if (done) runOnJS(close)();
      },
    );
  }, [reduced, close]);
  const snap = useCallback(
    (collapse: boolean) => {
      setSmall(collapse);
      pulse();
      if (collapse) Keyboard.dismiss();
      travel.value = reduced
        ? collapse
          ? full - half
          : 0
        : withSpring(collapse ? full - half : 0, {
            ...springs.gentle,
            overshootClamping: true,
          });
    },
    [reduced, full, half, pulse],
  );
  const drag = Gesture.Pan()
    .enabled(!reduced)
    .activeOffsetY([-6, 6])
    .onStart(() => {
      start.value = travel.value;
      runOnJS(finish)();
    })
    .onUpdate((e) => {
      travel.value = Math.max(0, Math.min(full, start.value + e.translationY));
    })
    .onEnd((e) => {
      const end = travel.value + e.velocityY * 0.13;
      if (end > full - half * 0.48) runOnJS(dismiss)();
      else runOnJS(snap)(end > (full - half) * 0.5);
    })
    .onFinalize((_, done) => {
      if (!done)
        travel.value = withSpring(small ? full - half : 0, springs.snappy);
    });
  const dim = useAnimatedStyle(() => ({
    opacity: visible.value * (1 - (0.5 * travel.value) / full),
  }));
  // Only change the viewport height during a drag. The scrollable body always fits the chosen stop.
  const panel = useAnimatedStyle(() => ({
    height: Math.max(0, full - travel.value),
    opacity: visible.value,
    transform: [
      { translateY: reduced || shared ? 0 : (1 - visible.value) * full },
    ],
  }));
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      onRequestClose={dismiss}
      onShow={measure}
      animationType="none"
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          style={{ flex: 1, justifyContent: "flex-end", paddingTop: safe.top }}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: surfaces.scrim },
              dim,
            ]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Dismiss sheet"
              onPress={dismiss}
            />
          </Animated.View>
          <Animated.View
            accessibilityViewIsModal
            style={[
              {
                backgroundColor: c.bg,
                borderTopLeftRadius: radius.lg,
                borderTopRightRadius: radius.lg,
                overflow: "hidden",
                maxHeight: "100%",
              },
              panel,
            ]}
          >
            <GestureDetector gesture={drag}>
              <View
                collapsable={false}
                style={{ paddingHorizontal: 8, paddingTop: 10 }}
              >
                <View
                  style={{
                    alignSelf: "center",
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: c.border,
                  }}
                />
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      small ? "Expand sheet" : "Collapse sheet"
                    }
                    onPress={() => snap(!small)}
                    style={button}
                  >
                    {small ? (
                      <ChevronUp color={c.text} />
                    ) : (
                      <ChevronDown color={c.text} />
                    )}
                  </Pressable>
                  <Text
                    accessibilityRole="header"
                    style={[
                      typography.heading,
                      scriptStyle(tr(title), typography.heading.fontSize),
                      { color: c.text, flex: 1, textAlign: "center" },
                    ]}
                  >
                    {tr(title)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    onPress={() => {
                      pulse();
                      dismiss();
                    }}
                    style={button}
                  >
                    <X size={22} color={c.text} />
                  </Pressable>
                </View>
              </View>
            </GestureDetector>
            <KeyboardAwareScrollView
              key={title}
              enabled={!small}
              bottomOffset={156}
              keyboardShouldPersistTaps="handled"
              onScrollBeginDrag={finish}
              contentContainerStyle={{
                gap: 14,
                padding: 16,
                paddingBottom: safe.bottom + 24,
              }}
            >
              {hero && (
                <View
                  ref={header}
                  collapsable={false}
                  onLayout={measure}
                  style={{
                    opacity: moving ? 0 : 1,
                    borderRadius: radius.md,
                    overflow: "hidden",
                  }}
                >
                  {hero}
                </View>
              )}
              {children}
            </KeyboardAwareScrollView>
          </Animated.View>
        </View>
        {moving && target && shared && (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                top: target.y,
                left: target.x,
                width: target.width,
                height: target.height,
                overflow: "hidden",
                borderRadius: radius.md,
              },
              transition,
            ]}
          >
            {hero}
          </Animated.View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}
const button = ({ pressed }: { pressed: boolean }) => ({
  height: 48,
  width: 48,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  opacity: pressed ? 0.55 : 1,
});
