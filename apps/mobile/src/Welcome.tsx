import Animated, { FadeIn, FadeInRight } from "react-native-reanimated";
import React, { useState } from "react";
import { ScrollView, View, KeyboardAvoidingView, Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  useMotion,
  Skeleton,
  duration,
  Button,
  Card,
  Field,
  Mascot,
  T,
  useColors,
} from "@crisper/ui";
import { api, signIn } from "./api";
const pages = [
  ["Meet Crisper", "Snap a photo of your fridge and check what we found."],
  [
    "Use it in time",
    "Track expiry estimates and choose when to get a reminder.",
  ],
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
  const neon = mode.data?.mode === "neon";
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await signIn(mode.data!.mode, email, password, create);
    } catch (e) {
      pulse("error");
      setError(e instanceof Error ? e.message : "Try signing in again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 24,
          gap: 16,
          flexGrow: 1,
          justifyContent: "center",
        }}
      >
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
            {mode.isLoading ? (
              <Skeleton rows={2} />
            ) : !mode.data ? (
              <Card>
                <T>Couldn’t reach Crisper. Check your connection.</T>
                <Button onPress={() => void mode.refetch()}>Try again</Button>
              </Card>
            ) : (
              <>
                {!neon && (
                  <>
                    <Field
                      label="Email"
                      autoCapitalize="none"
                      autoComplete="email"
                      keyboardType="email-address"
                      value={email}
                      onChangeText={setEmail}
                    />
                    <Field
                      label="Password"
                      secureTextEntry
                      value={password}
                      onChangeText={setPassword}
                      placeholder="At least 8 characters"
                    />
                  </>
                )}
                {!!error && <T>{error}</T>}
                <Button onPress={submit} busy={busy}>
                  {neon
                    ? "Continue with Neon"
                    : create
                      ? "Create account"
                      : "Sign in"}
                </Button>
                {!neon && (
                  <Button
                    variant="ghost"
                    onPress={() => {
                      setCreate(!create);
                      setError("");
                    }}
                  >
                    {create ? "Sign in instead" : "Create account"}
                  </Button>
                )}
                {mode.data.demo && (
                  <T kind="caption" muted>
                    Demo mode uses sample scan results.
                  </T>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
