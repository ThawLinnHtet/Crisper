import { LanguagePicker } from "./LanguagePicker";
import Animated, { FadeIn, FadeInRight } from "react-native-reanimated";
import React, { useRef, useState } from "react";
import { TextInput, useWindowDimensions, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  useMotion,
  duration,
  Button,
  Field,
  Mascot,
  T,
  useColors,
} from "@crisper/ui";
import { api, signIn } from "./api";
import { PreviewVersion } from "./AppUpdates";
const pages = [
  ["Meet Crisper", "Snap a photo of your fridge and check what we found."],
  ["Use it in time", "Enter expiry dates from your labels or add them later."],
  [
    "Cook what you have",
    "Find recipes that use what’s already on your shelves.",
  ],
];
export function Welcome({
  onboarded,
  finish,
}: {
  onboarded: boolean;
  finish: () => void;
}) {
  const [index, set] = useState(0),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [create, setCreate] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const c = useColors();
  const safe = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const passwordField = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [editingPassword, setEditingPassword] = useState(false);
  // Keep room for both actions and, when editing email, the password row.
  const clearance = Math.min(height * 0.32, editingPassword ? 156 : 244);
  const mode = useQuery({
    queryKey: ["mode"],
    queryFn: () =>
      api<{ mode: string; demo: boolean }>(
        "/auth/mode",
        "GET",
        undefined,
        false,
      ),
  });
  const { reduced, pulse } = useMotion();
  async function submit() {
    if (!email.trim().includes("@")) {
      pulse("error");
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      pulse("error");
      setError("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await signIn(email, password, create);
    } catch (e) {
      pulse("error");
      setError(e instanceof Error ? e.message : "Try signing in again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAwareScrollView
      style={{ flex: 1 }}
      bottomOffset={clearance}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 24,
        paddingBottom: Math.max(24, safe.bottom),
        gap: 16,
        flexGrow: 1,
        justifyContent: "center",
      }}
    >
      <LanguagePicker />
      <Mascot
        mood={
          busy
            ? "thinking"
            : onboarded
              ? "idle"
              : (["idle", "thinking", "happy"] as const)[index]
        }
      />
      {!onboarded ? (
        <>
          <Animated.View
            key={index}
            style={{ gap: 12 }}
            entering={
              reduced
                ? FadeIn.duration(duration.fast)
                : FadeInRight.duration(duration.base)
            }
          >
            <T kind="display">{pages[index][0]}</T>
            <T muted>{pages[index][1]}</T>
          </Animated.View>
          <View className="flex-row gap-2">
            {pages.map((_, i) => (
              <View
                key={i}
                style={{
                  backgroundColor: i === index ? c.primary : c.border,
                  width: 24,
                  height: 5,
                  borderRadius: 5,
                }}
              />
            ))}
          </View>
          <Button onPress={() => (index === 2 ? finish() : set(index + 1))}>
            {index === 2 ? "Get started" : "Continue"}
          </Button>
          <Button variant="ghost" onPress={finish}>
            Skip
          </Button>
        </>
      ) : (
        <>
          <T kind="display">Crisper</T>
          <T muted>Cook what you have.</T>
          <Field
            label="Email"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onFocus={() => setEditingPassword(false)}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordField.current?.focus()}
            value={email}
            onChangeText={setEmail}
          />
          <Field
            ref={passwordField}
            label="Password"
            secureTextEntry
            onFocus={() => setEditingPassword(true)}
            autoComplete={create ? "new-password" : "current-password"}
            returnKeyType="done"
            onSubmitEditing={() => !busy && void submit()}
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
          />
          {!!error && <T>{error}</T>}
          <Button onPress={submit} busy={busy}>
            {create ? "Create account" : "Sign in"}
          </Button>
          <Button
            variant="ghost"
            onPress={() => {
              setCreate(!create);
              setError("");
            }}
          >
            {create ? "Sign in instead" : "Create account"}
          </Button>
          {mode.data?.demo && (
            <T kind="caption" muted>
              Demo mode uses sample scan results.
            </T>
          )}
          <PreviewVersion />
        </>
      )}
    </KeyboardAwareScrollView>
  );
}
