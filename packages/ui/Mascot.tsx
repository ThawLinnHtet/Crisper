import React, { useEffect } from "react";
import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { duration } from "./tokens";
import { useMotion } from "./motion";
export type Mood = "idle" | "happy" | "thinking";
export function Mascot({
  mood = "idle",
  size = 154,
}: {
  mood?: Mood;
  size?: number;
}) {
  const { reduced, active } = useMotion(),
    move = useSharedValue(0),
    blink = useSharedValue(1);
  const happy = mood === "happy",
    thinking = mood === "thinking";
  useEffect(() => {
    move.value = 0;
    blink.value = 1;
    if (active && !reduced) {
      move.value = withRepeat(
        withTiming(1, {
          duration: happy ? duration.slow : duration.idle / 2,
          easing: Easing.inOut(Easing.sin),
        }),
        -1,
        true,
      );
      blink.value = withRepeat(
        withSequence(
          withDelay(
            duration.idle,
            withTiming(0.06, { duration: duration.blink }),
          ),
          withTiming(1, { duration: duration.blink }),
        ),
        -1,
        false,
      );
    }
    return () => {
      cancelAnimation(move);
      cancelAnimation(blink);
    };
  }, [active, reduced, mood]);
  const bounce = useAnimatedStyle(() => ({
    transform: [
      { translateY: move.value * (happy ? -11 : -4) },
      { rotate: (thinking ? -9 : happy ? 5 : 2) * move.value + "deg" },
    ],
  }));
  const eyes = useAnimatedStyle(() => ({
    transform: [
      { translateX: thinking ? 5 * move.value : 0 },
      { translateY: thinking ? -3 * move.value : 0 },
      { scaleY: blink.value },
    ],
  }));
  const shadow = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 - move.value * 0.18 }],
  }));
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ alignSelf: "center", width: size, height: size }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            bottom: "5%",
            alignSelf: "center",
            borderRadius: size,
            width: "55%",
            height: "6%",
            backgroundColor: "#2FA46326",
          },
          shadow,
        ]}
      />
      <Animated.View style={bounce}>
        <Svg width={size} height={size} viewBox="0 0 160 160">
          {happy && (
            <G fill="#F5A623">
              <Path d="M19 24L22 35L32 38L22 41L19 52L16 41L6 38L16 35Z" />
              <Path d="M136 13L139 22L147 25L139 28L136 37L133 28L125 25L133 22Z" />
            </G>
          )}
          <Path
            d={
              happy
                ? "M32 95Q12 92 8 66M128 95Q148 92 152 66"
                : "M34 88Q16 86 11 105M126 88Q144 86 149 105"
            }
            stroke="#D9472E"
            strokeWidth={8}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M61 123V137L52 137M99 123V137L108 137"
            stroke="#A83B2B"
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M80 44C15 18 -1 109 53 129Q80 141 107 129C161 109 145 18 80 44"
            fill="#DD472D"
          />
          <Path
            d="M80 44C16 18 3 104 54 122Q80 132 106 122C155 102 144 19 80 44"
            fill="#FF6B4A"
          />
          <Path
            d="M80 42Q102 19 121 36L94 44L112 56Q93 59 80 48Q63 63 49 56L66 43L42 37Q62 20 78 40L81 21Q90 16 93 23Z"
            fill="#227747"
          />
          <Path
            d="M41 61Q33 68 33 79"
            stroke="#FFB99C"
            strokeWidth={7}
            strokeLinecap="round"
            fill="none"
          />
          <Ellipse cx={47} cy={96} rx={9} ry={5} fill="#F54F46" />
          <Ellipse cx={113} cy={96} rx={9} ry={5} fill="#F54F46" />
          {happy ? (
            <>
              <Path d="M67 94Q79 97 93 94C91 117 69 117 67 94" fill="#312321" />
              <Path d="M72 106Q80 99 88 106Q80 115 72 106" fill="#FF9986" />
            </>
          ) : thinking ? (
            <Ellipse cx={81} cy={99} rx={5} ry={4} fill="#35231C" />
          ) : (
            <Path
              d="M71 96Q80 107 89 96"
              stroke="#35231C"
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
            />
          )}
        </Svg>
        <Animated.View
          style={[
            {
              position: "absolute",
              top: "45%",
              left: "25%",
              width: "50%",
              height: "15%",
            },
            eyes,
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 80 24">
            {happy ? (
              <Path
                d="M13 15Q19 4 25 15M55 15Q61 4 67 15"
                fill="none"
                stroke="#35231C"
                strokeWidth={4.5}
                strokeLinecap="round"
              />
            ) : (
              <G fill="#35231C">
                <Circle cx={19} cy={12} r={4.6} />
                <Circle cx={61} cy={12} r={4.6} />
                <Circle cx={20} cy={11} r={1.4} fill="#FFFFFF" />
                <Circle cx={62} cy={11} r={1.4} fill="#FFFFFF" />
              </G>
            )}
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
