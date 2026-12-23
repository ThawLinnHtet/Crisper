import { LanguagePicker } from "./LanguagePicker";
import { tr } from "@crisper/ui";
import React, { useState } from "react";
import { Alert, Platform, Switch, View } from "react-native";
import { ReminderCard } from "./ReminderCard";
import { localOnly, notifications } from "./notifications";
import * as Updates from "expo-updates";
import { AppUpdates } from "./AppUpdates";
import Constants from "expo-constants";
import * as Device from "expo-device";
import Storage from "@react-native-async-storage/async-storage";
import {
  Card,
  Button,
  Row,
  Field,
  Sheet,
  T,
  useMotion,
  Skeleton,
  useColors,
  Chip,
  Ring,
  Dish,
  Mascot,
} from "@crisper/ui";
import {
  Profile as User,
  profile,
  api,
  exitAccount,
  report,
  timezone,
} from "./api";
import { Filters } from "./Recipes";
import { pantry } from "./pantryStore";
async function reminder(hour: number | null) {
  if (hour !== null) {
    if (!notifications)
      throw Error("Open a Crisper build to enable reminders.");
    if (!Device.isDevice) throw Error("Enable reminders on a physical device.");
    const projectId =
      Constants.easConfig?.projectId ||
      Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId)
      throw Error(
        "This build needs an EAS project ID to enable push reminders.",
      );
    if (Platform.OS === "android")
      await notifications.setNotificationChannelAsync("default", {
        name: "Expiry reminders",
        importance: notifications.AndroidImportance.DEFAULT,
      });
    const permission = await notifications.requestPermissionsAsync();
    if (!permission.granted)
      throw Error("Allow notifications in Settings to receive reminders.");
    const token = (await notifications.getExpoPushTokenAsync({ projectId }))
      .data;
    await api("/devices", "POST", { token });
    await Storage.setItem("push", token);
  }
  await profile({ notifyHour: hour, timezone: timezone() });
}
export function Profile({
  user,
  dark,
  haptics,
  setDark,
  setHaptics,
}: {
  user: User;
  dark: boolean;
  haptics: boolean;
  setDark: (b: boolean) => void;
  setHaptics: (b: boolean) => void;
}) {
  const { notify, pulse } = useMotion();
  const c = useColors(),
    [name, setName] = useState(user.name || ""),
    [hour, setHour] = useState(String(user.notifyHour ?? 18)),
    [gallery, setGallery] = useState(false);
  const pending = pantry((s) => s.writes.length);
  function logout(remove: boolean) {
    Alert.alert(
      tr(remove ? "Delete account?" : "Sign out?"),
      tr(
        remove
          ? "Your account, pantry, saved recipes and scans will be permanently deleted."
          : pending
            ? "Pending changes will sync when you sign in again."
            : "Your pantry will be here when you return.",
      ),
      [
        { text: tr("Cancel") },
        {
          text: tr(remove ? "Delete" : "Sign out"),
          style: "destructive",
          onPress: () => exitAccount(remove).catch(report),
        },
      ],
    );
  }
  return (
    <>
      <T kind="title">Profile</T>
      <T muted>{user.email}</T>
      <Card>
        <T kind="heading">Language</T>
        <LanguagePicker />
      </Card>
      <Card>
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="Your name"
        />
        <Button
          variant="secondary"
          onPress={() =>
            profile({ name: name.trim() || null } as Partial<User>)
              .then(() => notify("Name saved"))
              .catch(report)
          }
        >
          Save name
        </Button>
      </Card>
      {localOnly && notifications ? (
        <ReminderCard owner={user.id} />
      ) : (
        <Card>
          <T kind="heading">Daily reminder</T>
          <T muted>
            {!notifications || user.notifyHour === null
              ? "Off"
              : "At " +
                String(user.notifyHour).padStart(2, "0") +
                ":00 · " +
                timezone()}
          </T>
          {notifications ? (
            <>
              <Field
                label="Local hour (0–23)"
                value={hour}
                keyboardType="number-pad"
                onChangeText={setHour}
                maxLength={2}
              />
              <Button
                onPress={() =>
                  /^([01]?\d|2[0-3])$/.test(hour)
                    ? reminder(Number(hour))
                        .then(() => notify("Reminders enabled"))
                        .catch(report)
                    : Alert.alert("Enter an hour from 0 to 23")
                }
              >
                Enable reminders
              </Button>
            </>
          ) : (
            <T muted>Push reminders are unavailable in this build.</T>
          )}
          {notifications && user.notifyHour !== null && (
            <Button
              variant="ghost"
              onPress={() =>
                reminder(null)
                  .then(() => notify("Reminders off", "info"))
                  .catch(report)
              }
            >
              Turn off reminders
            </Button>
          )}
        </Card>
      )}
      <Card>
        <T kind="heading">Preferences</T>
        <Row style={{ justifyContent: "space-between" }}>
          <T>Dark mode</T>
          <Switch
            accessibilityLabel="Dark mode"
            value={dark}
            onValueChange={(v) => {
              pulse();
              setDark(v);
            }}
            trackColor={{ true: c.primary }}
          />
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <T>Haptics</T>
          <Switch
            accessibilityLabel="Haptics"
            value={haptics}
            onValueChange={setHaptics}
            trackColor={{ true: c.primary }}
          />
        </Row>
      </Card>
      <T kind="heading">Dietary preferences</T>
      <T kind="caption" muted>
        Recipe tags don’t guarantee allergy safety.
      </T>
      <Filters user={user} />
      {Updates.isEnabled && <AppUpdates />}
      {__DEV__ && (
        <Button variant="secondary" onPress={() => setGallery(true)}>
          Component gallery
        </Button>
      )}
      <Button variant="secondary" onPress={() => logout(false)}>
        Sign out
      </Button>
      <Button variant="ghost" onPress={() => logout(true)}>
        Delete account
      </Button>
      {gallery && (
        <Sheet title="Component gallery" close={() => setGallery(false)}>
          <Row>
            {(["idle", "thinking", "happy"] as const).map((mood) => (
              <Mascot key={mood} mood={mood} size={84} />
            ))}
          </Row>
          <Skeleton rows={1} />
          <Row>
            <Chip name="Eggs" onPress={() => {}} />
            <Chip name="Spinach" active onPress={() => {}} />
          </Row>
          <Row>
            {[7, 3, 1, -1].map((n) => (
              <Ring key={n} life={7} days={n} />
            ))}
          </Row>
          <Dish id="spinach-omelette" />
          <Dish id="mango-smoothie" />
          <Dish id="carrot-fried-rice" />
          {(["primary", "accent", "secondary", "ghost"] as const).map((v) => (
            <Button key={v} variant={v} onPress={() => {}}>
              {v}
            </Button>
          ))}
        </Sheet>
      )}
    </>
  );
}
