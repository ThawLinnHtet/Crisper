import { setLanguage } from "@crisper/ui";
import React, { useState, useEffect, useRef } from "react";
import { AppState, useColorScheme, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  KeyboardAwareScrollView,
  useKeyboardState,
} from "react-native-keyboard-controller";
import { StatusBar } from "expo-status-bar";
import { useQueryClient } from "@tanstack/react-query";
import NetInfo from "@react-native-community/netinfo";
import Storage from "@react-native-async-storage/async-storage";
import type { NotificationResponse } from "expo-notifications";
import { refreshReminders } from "../src/localReminders";
import { notifications } from "../src/notifications";
import {
  MotionProvider,
  MotionPause,
  Skeleton,
  Theme,
  Navigation,
  Page,
  palette,
} from "@crisper/ui";
import { Welcome } from "../src/Welcome";
import { Pantry, EditItem } from "../src/Pantry";
import { ExpiryCalendar, ScanDate } from "../src/ExpiryCalendar";
import { Recipes } from "../src/Recipes";
import { Saved } from "../src/Saved";
import { Profile } from "../src/Profile";
import { Scan } from "../src/Scan";
import {
  account,
  profile,
  restore,
  timezone,
  Item,
  days,
  today,
} from "../src/api";
import { load, pantry, sync } from "../src/pantryStore";
import { loadMeals, syncMeals } from "../src/mealBook";
import { setCookingAlarm } from "../src/cookingAlarm";
export default function Home() {
  const { session, ready } = account(),
    user = session?.user;
  const { items, writes, owner, offline, syncing } = pantry();
  const system = useColorScheme();
  const [dark, setDark] = useState(system === "dark"),
    [haptics, setHaptics] = useState(true),
    [seen, setSeen] = useState<boolean>();
  const [scanKey, setScanKey] = useState(0);
  const [expiry, setExpiry] = useState<"calendar" | "review">();
  const [shoppingFirst, setShoppingFirst] = useState(false);
  const [newest, setNewest] = useState<string[]>([]);
  useEffect(() => {
    if (!newest.length) return;
    const timer = setTimeout(() => setNewest([]), 1800);
    return () => clearTimeout(timer);
  }, [newest]);
  const [page, change] = useState<Page>("Pantry"),
    [scan, setScan] = useState(false),
    [urgent, setUrgent] = useState(false),
    [edit, setEdit] = useState<Item | null | undefined>(),
    [busy, setBusy] = useState(false),
    [hidden, hide] = useState(false),
    [calendarDay, tick] = useState(today());
  const client = useQueryClient(),
    scroll = useRef<React.ComponentRef<typeof KeyboardAwareScrollView>>(null),
    last = useRef(0);
  const keyboardOpen = useKeyboardState((state) => state.isVisible);
  useEffect(() => {
    Storage.multiGet(["dark", "haptics", "onboarded", "crisper-language"])
      .then(
        ([[, d], [, h], [, o], [, language]]) => {
          setLanguage(language === "my" ? "my" : "en");
          if (d !== null) setDark(d === "1");
          setHaptics(h !== "0");
          setSeen(o === "1");
        },
        () => setSeen(false),
      )
      .finally(() => restore());
    const timer = setInterval(() => tick(today()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setEdit(undefined);
    setExpiry(undefined);
    setScan(false);
    change("Pantry");
    hide(false);
    setUrgent(false);
    client.clear();
    void loadMeals(user?.id);
    if (!user) return;
    void load(user.id);
    if (user.timezone !== timezone())
      profile({ timezone: timezone() }).catch(() => {});
    const network = NetInfo.addEventListener((s) => {
      if (s.isConnected) {
        void sync();
        void syncMeals();
      }
    });
    const foreground = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        tick(today());
        void refreshReminders();
        void syncMeals();
        void sync();
        void client.invalidateQueries();
      }
    });
    function tapped(r: NotificationResponse | null) {
      const data = r?.notification.request.content.data;
      if (
        user &&
        ((data?.reviewDates && data.owner === user.id) ||
          (data?.expiringOnly && (!data.owner || data.owner === user.id)))
      ) {
        setEdit(undefined);
        setScan(false);
        scroll.current?.scrollTo({ y: 0, animated: false });
        change(data.reviewDates ? "Pantry" : "Recipes");
        setExpiry(data.reviewDates ? "review" : undefined);
        setUrgent(!data.reviewDates);
        hide(false);
        notifications?.clearLastNotificationResponse();
      }
    }
    if (notifications) tapped(notifications.getLastNotificationResponse());
    const active =
      notifications?.addNotificationResponseReceivedListener(tapped);
    return () => {
      network();
      foreground.remove();
      active?.remove();
    };
  }, [user?.id]);
  useEffect(() => {
    if (ready && (!user || user.id === owner)) void refreshReminders();
  }, [ready, user?.id, owner, items, calendarDay]);
  useEffect(() => {
    if (ready && !user) void setCookingAlarm();
  }, [ready, user?.id]);
  const attempts = useRef(0);
  useEffect(() => {
    if (!offline || owner !== user?.id) {
      attempts.current = 0;
      return;
    }
    if (syncing) return;
    const delay = Math.min(120000, 5000 * 2 ** Math.min(attempts.current, 5));
    const timer = setTimeout(() => {
      if (AppState.currentState === "active") {
        attempts.current++;
        void sync();
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [offline, syncing, owner, user?.id]);
  useEffect(() => {
    if (!writes.length) {
      void client.invalidateQueries({ queryKey: ["recipes"] });
      void client.invalidateQueries({ queryKey: ["insights"] });
    }
  }, [items, writes]);
  function navigate(next: Page, shopping = false) {
    if (next === "Scan") {
      setScan(true);
      return;
    }
    if (next !== "Recipes") setUrgent(false);
    setShoppingFirst(shopping);
    change(next);
    hide(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function preference(name: string, set: (v: boolean) => void) {
    return (v: boolean) => {
      set(v);
      void Storage.setItem(name, v ? "1" : "0");
    };
  }
  const count = items.filter(
    (i) => days(i.expiresAt) >= 0 && days(i.expiresAt) <= 3,
  ).length;
  const colors = palette[dark ? "dark" : "light"];
  return (
    <Theme.Provider value={{ dark, haptics }}>
      <MotionProvider>
        <SafeAreaView
          style={{ flex: 1, backgroundColor: colors.bg }}
          edges={["top", "left", "right"]}
        >
          <StatusBar style={dark ? "light" : "dark"} />
          {!ready || seen === undefined || (user && user.id !== owner) ? (
            <View className="flex-1 justify-center">
              <Skeleton />
            </View>
          ) : !user ? (
            <Welcome
              onboarded={seen}
              finish={() => preference("onboarded", setSeen)(true)}
            />
          ) : (
            <>
              <MotionPause paused={scan || edit !== undefined}>
                <KeyboardAwareScrollView
                  ref={scroll}
                  enabled={
                    !scan &&
                    edit === undefined &&
                    (page === "Profile" || page === "Saved")
                  }
                  bottomOffset={page === "Profile" ? 96 : 24}
                  keyboardShouldPersistTaps="handled"
                  scrollEventThrottle={32}
                  onScroll={({ nativeEvent: e }) => {
                    const y = e.contentOffset.y;
                    if (keyboardOpen) {
                      last.current = y;
                      return;
                    }
                    if (
                      y < 24 ||
                      y + e.layoutMeasurement.height >=
                        e.contentSize.height - 12
                    )
                      hide(false);
                    else if (Math.abs(y - last.current) > 4)
                      hide(y > last.current);
                    last.current = y;
                  }}
                  refreshControl={
                    <RefreshControl
                      refreshing={busy}
                      onRefresh={async () => {
                        setBusy(true);
                        try {
                          await Promise.all([sync(), syncMeals()]);
                          await client.invalidateQueries();
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  }
                  contentContainerStyle={{
                    padding: 16,
                    gap: 16,
                    paddingBottom: 148,
                  }}
                >
                  {page === "Pantry" && (
                    <Pantry
                      user={user}
                      openExpiry={setExpiry}
                      shopping={() => navigate("Saved", true)}
                      newest={newest}
                      add={(i) => setEdit(i || null)}
                      scan={() => setScan(true)}
                    />
                  )}
                  {page === "Recipes" && (
                    <Recipes
                      user={user}
                      urgent={urgent}
                      setUrgent={setUrgent}
                    />
                  )}
                  {page === "Saved" && (
                    <Saved user={user} shoppingFirst={shoppingFirst} />
                  )}
                  {page === "Profile" && (
                    <Profile
                      user={user}
                      haptics={haptics}
                      dark={dark}
                      setDark={preference("dark", setDark)}
                      setHaptics={preference("haptics", setHaptics)}
                    />
                  )}
                </KeyboardAwareScrollView>
              </MotionPause>
              <Navigation
                active={page}
                count={count}
                change={navigate}
                hidden={hidden || keyboardOpen}
              />
              {expiry && (
                <ExpiryCalendar
                  key={expiry}
                  initial={expiry}
                  user={user}
                  close={() => setExpiry(undefined)}
                />
              )}
              {edit !== undefined && (
                <EditItem
                  item={edit || undefined}
                  dateScanner={
                    edit
                      ? (choose) => (
                          <ScanDate name={edit.name} choose={choose} />
                        )
                      : undefined
                  }
                  close={() => setEdit(undefined)}
                />
              )}
              {scan && (
                <Scan
                  key={scanKey}
                  close={() => setScan(false)}
                  done={(ids, destination) => {
                    setNewest(ids);
                    if (destination === "Scan") {
                      setScanKey((key) => key + 1);
                      return;
                    }
                    setScan(false);
                    navigate(destination);
                  }}
                  manual={() => {
                    setScan(false);
                    navigate("Pantry");
                    setEdit(null);
                  }}
                />
              )}
            </>
          )}
        </SafeAreaView>
      </MotionProvider>
    </Theme.Provider>
  );
}
