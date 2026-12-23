import React from "react";
import { asciiDigits } from "@crisper/food";
import { View } from "react-native";
import { Row, Field, Tap, T, useColors } from "@crisper/ui";
import { today } from "./api";
import { week } from "./mealPlan";

export function QuickDates({
  value,
  choose,
}: {
  value: string;
  choose: (day: string) => void;
}) {
  const c = useColors(),
    days = week(today());
  return (
    <View style={{ gap: 6 }}>
      <Field
        label="Expiry date (optional)"
        value={value}
        onChangeText={(value) => choose(asciiDigits(value))}
        placeholder="YYYY-MM-DD"
        maxLength={10}
      />
      <Row style={{ gap: 6 }}>
        {["Today", "Tomorrow", "Unknown"].map((label, index) => {
          const date = index === 2 ? "" : days[index],
            active = date === value;
          return (
            <View key={label} style={{ flex: 1 }}>
              <Tap
                selected={active}
                label={label}
                onPress={() => choose(date)}
                style={{
                  borderWidth: 1,
                  borderRadius: 16,
                  borderColor: active ? c.primary : c.border,
                  backgroundColor: active ? c.tab.pillBg : c.surface,
                  alignItems: "center",
                }}
              >
                <T
                  kind="label"
                  style={{ color: active ? c.tab.pillFg : c.text }}
                >
                  {label}
                </T>
              </Tap>
            </View>
          );
        })}
      </Row>
    </View>
  );
}
