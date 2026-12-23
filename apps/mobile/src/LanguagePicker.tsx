import React from "react";
import Storage from "@react-native-async-storage/async-storage";
import {
  Row,
  T,
  Tap,
  useLanguage,
  setLanguage,
  useColors,
  type Language,
} from "@crisper/ui";
import { refreshReminders } from "./localReminders";
import { View } from "react-native";
import { report } from "./api";

export function LanguagePicker() {
  const language = useLanguage(),
    colors = useColors();
  async function choose(next: Language) {
    await Storage.setItem("crisper-language", next);
    setLanguage(next);
    await refreshReminders();
  }
  return (
    <Row
      style={{
        gap: 4,
        backgroundColor: colors.bg,
        borderRadius: 24,
        padding: 4,
      }}
    >
      {(["en", "my"] as const).map((code) => {
        const selected = code === language;
        const label = code === "my" ? "မြန်မာ" : "English";
        return (
          <View style={{ flex: 1 }} key={code}>
            <Tap
              label={label}
              selected={selected}
              onPress={() => void choose(code).catch(report)}
              style={{
                borderRadius: 24,
                backgroundColor: selected ? colors.tab.pillBg : colors.surface,
                alignItems: "center",
              }}
            >
              <T
                kind="label"
                style={{ color: selected ? colors.tab.pillFg : colors.text }}
              >
                {label}
              </T>
            </Tap>
          </View>
        );
      })}
    </Row>
  );
}
