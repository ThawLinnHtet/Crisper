import { useLanguage } from "@crisper/ui";
import { Insights } from "./Insights";
import { asciiDigits, measureUnit } from "@crisper/food";
import React, { useState } from "react";
import { Alert, View } from "react-native";
import {
  Camera,
  Plus,
  ChevronRight,
  CalendarDays,
  CalendarClock,
} from "lucide-react-native";
import { randomUUID } from "expo-crypto";
import Animated, { FadeInDown, FadeOut, FadeIn } from "react-native-reanimated";
import {
  Button,
  Card,
  Chip,
  Field,
  Mascot,
  Row,
  Ring,
  Sheet,
  T,
  Tap,
  useColors,
  expiryState,
  duration,
  useMotion,
  Skeleton,
  surfaces,
} from "@crisper/ui";
import { days, Item, report, Profile } from "./api";
import { MealCard } from "./MealCard";
import { isDate } from "./expiry";
import { QuickDates } from "./QuickDates";
import {
  changeItem,
  changeExpiry,
  pantry,
  sync,
  itemKey,
  resolveChange,
} from "./pantryStore";
export function estimate(daysLeft: number) {
  if (!Number.isFinite(daysLeft)) return "Date unknown";
  if (daysLeft < 0) return "Expired " + Math.abs(daysLeft) + "d ago";
  return daysLeft === 0
    ? "Use it today"
    : daysLeft === 1
      ? "Use it tomorrow"
      : "Use within " + daysLeft + " days";
}
export function EditItem({
  item,
  initial,
  added,
  close,
  review,
  suggestedExpiry,
  dateScanner,
}: {
  item?: Item;
  initial?: Pick<Item, "name" | "quantity" | "unit">;
  added?: () => void;
  close: () => void;
  review?: (i: Item) => void;
  suggestedExpiry?: string;
  dateScanner?: (choose: (value: string) => void) => React.ReactNode;
}) {
  const { notify, pulse } = useMotion();
  const colors = useColors();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(item?.name || initial?.name || ""),
    [qty, setQty] = useState(
      (item?.quantity ?? initial?.quantity)?.toString() || "",
    ),
    [unit, setUnit] = useState(item?.unit || initial?.unit || ""),
    [category, setCategory] = useState(item?.category || ""),
    [date, setDate] = useState(item?.expiresAt || ""),
    [error, setError] = useState("");
  async function save() {
    if (
      !name.trim() ||
      name.trim().length > 80 ||
      unit.length > 80 ||
      category.length > 80
    )
      return setError("Use a name and keep each field under 81 characters.");
    if (qty && !(Number(qty) > 0 && Number(qty) <= 100000))
      return setError("Enter a positive quantity.");
    if (date && !isDate(date))
      return setError("Enter a valid date in YYYY-MM-DD format.");
    const next = {
      id: item?.id || randomUUID(),
      name: name.trim(),
      quantity: qty ? Number(qty) : null,
      unit: measureUnit(unit) || null,
      category: category.trim() || "Other",
      expiresAt: date || null,
      shelfLifeDays:
        date && date === item?.expiresAt ? item.shelfLifeDays : null,
    };
    if (saving) return;
    if (review) {
      review(next);
      close();
      return;
    }
    setSaving(true);
    try {
      if (
        item &&
        next.name === item.name &&
        next.category === item.category &&
        next.quantity === (item.quantity ?? null) &&
        next.unit === (item.unit ?? null)
      )
        await changeExpiry(item, next.expiresAt);
      else await changeItem(next, item ? "edit" : "add");
      close();
      if (!item) added?.();
      notify(item ? "Changes saved" : next.name + " added to pantry");
    } finally {
      setSaving(false);
    }
  }
  function mark(action: "USED" | "DISCARDED" | "delete") {
    if (!item) return;
    const run = () =>
      changeItem(item, action)
        .then(() => {
          close();
          pulse("medium");
          notify(
            item.name +
              {
                USED: " marked as used",
                DISCARDED: " marked as discarded",
                delete: " deleted",
              }[action],
            "info",
          );
        })
        .catch(report);
    if (action === "delete")
      Alert.alert(
        "Delete " + item.name + "?",
        "This removes it from your pantry.",
        [
          { text: "Cancel" },
          { text: "Delete", style: "destructive", onPress: run },
        ],
      );
    else void run();
  }
  return (
    <Sheet title={item ? "Edit item" : "Add item"} close={close}>
      <Field
        label="Ingredient"
        value={name}
        onChangeText={setName}
        placeholder="Spinach"
      />
      <Row>
        <View style={{ flex: 1 }}>
          <Field
            label="Quantity"
            value={qty}
            keyboardType="decimal-pad"
            onChangeText={(v) => setQty(asciiDigits(v))}
            placeholder="1"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Unit"
            value={unit}
            onChangeText={setUnit}
            placeholder="bunch"
          />
        </View>
      </Row>
      <Row style={{ flexWrap: "wrap", gap: 8 }}>
        {["g", "kg", "viss", "tical"].map((u) => (
          <Tap
            key={u}
            label={u}
            selected={measureUnit(unit) === u}
            onPress={() => setUnit(u)}
            style={{
              alignItems: "center",
              paddingHorizontal: 10,
              borderRadius: 16,
              backgroundColor:
                measureUnit(unit) === u ? colors.tab.pillBg : colors.surface,
            }}
          >
            <T
              kind="label"
              style={{
                color:
                  measureUnit(unit) === u ? colors.tab.pillFg : colors.text,
              }}
            >
              {u}
            </T>
          </Tap>
        ))}
      </Row>
      <Field
        label="Category"
        value={category}
        onChangeText={setCategory}
        placeholder="Leafy greens"
      />
      <QuickDates
        value={date}
        choose={(v) => {
          setDate(v);
          setError("");
        }}
      />
      {dateScanner?.((v) => {
        setDate(v);
        setError("");
      })}
      {suggestedExpiry && !date && name === item?.name && (
        <Button variant="secondary" onPress={() => setDate(suggestedExpiry)}>
          {"Use date from label · " + suggestedExpiry}
        </Button>
      )}
      <T muted kind="caption">
        Check the label. Leave blank if the date is unknown.
      </T>
      {!!error && <T>{error}</T>}
      <Button busy={saving} onPress={() => save().catch(report)}>
        {review ? "Keep item" : item ? "Save changes" : "Add to pantry"}
      </Button>
      {item && !review && (
        <>
          <Button variant="secondary" onPress={() => mark("USED")}>
            Mark as used
          </Button>
          <Button variant="ghost" onPress={() => mark("DISCARDED")}>
            Mark as discarded
          </Button>
          <Button variant="ghost" onPress={() => mark("delete")}>
            Delete item
          </Button>
        </>
      )}
    </Sheet>
  );
}
export function Pantry({
  user,
  shopping,
  add,
  scan,
  openExpiry,
  newest = [],
}: {
  newest?: string[];
  user: Profile;
  shopping: () => void;
  add: (item?: Item) => void;
  scan: () => void;
  openExpiry: (section: "calendar" | "review") => void;
}) {
  const { items, offline, writes, ready, syncedAt, syncing } = pantry();
  const locale = useLanguage() === "my" ? "my-MM" : undefined;
  const last = syncedAt
    ? new Date(syncedAt).toLocaleString(locale, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
  const issues = writes.filter((w) => w.problem);
  const missing = items.filter((i) => !i.expiresAt).length;
  const c = useColors(),
    { reduced } = useMotion();
  const ordered = [...items].sort((a, b) =>
    a.expiresAt && b.expiresAt
      ? a.expiresAt.localeCompare(b.expiresAt)
      : Number(!!b.expiresAt) - Number(!!a.expiresAt),
  );
  const count = items.filter(
    (i) => days(i.expiresAt) >= 0 && days(i.expiresAt) <= 3,
  ).length;
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <View style={{ flex: 1 }}>
          <T kind="title">
            {new Date().getHours() < 12
              ? "Good morning"
              : new Date().getHours() < 17
                ? "Good afternoon"
                : "Good evening"}
            {user.name?.trim() ? ", " + user.name.trim().split(/\s+/)[0] : ""}
          </T>
          <T muted>
            {items.length} {items.length === 1 ? "item" : "items"}, {count}{" "}
            expiring soon
          </T>
        </View>
        <Tap
          label="Add item"
          style={{
            backgroundColor: c.surface,
            borderRadius: 24,
            alignItems: "center",
          }}
          onPress={() => add()}
        >
          <Plus color={c.text} />
        </Tap>
      </Row>
      {ready && (
        <Row style={{ justifyContent: "space-between", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Tap label="Refresh pantry" onPress={() => void sync()}>
              <T kind="caption" muted>
                {syncing
                  ? "Syncing…"
                  : offline
                    ? "Offline · Retrying automatically"
                    : issues.length
                      ? "Check pending changes"
                      : last
                        ? "Synced " + last
                        : "Tap to sync"}
                {writes.length ? " · " + writes.length + " pending" : ""}
              </T>
              {offline && last && (
                <T muted kind="caption">
                  Last synced {last}
                </T>
              )}
            </Tap>
          </View>
          <Insights />
        </Row>
      )}
      {ready && items.length > 0 && (
        <Row style={{ gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Tap
              label="Expiry calendar"
              onPress={() => openExpiry("calendar")}
              style={{
                backgroundColor: c.tab.pillBg,
                borderRadius: 18,
                paddingHorizontal: 12,
              }}
            >
              <Row style={{ justifyContent: "center", gap: 7 }}>
                <CalendarDays color={c.tab.pillFg} size={19} />
                <T kind="label" style={{ color: c.tab.pillFg, flexShrink: 1 }}>
                  Expiry calendar
                </T>
              </Row>
            </Tap>
          </View>
          {!!missing && (
            <View style={{ flex: 1 }}>
              <Tap
                label={"Review missing dates, " + missing}
                onPress={() => openExpiry("review")}
                style={{
                  backgroundColor: c.surface,
                  borderRadius: 18,
                  paddingHorizontal: 10,
                }}
              >
                <Row style={{ justifyContent: "center", gap: 6 }}>
                  <CalendarClock size={19} color={c.text} />
                  <T kind="label" style={{ flexShrink: 1 }}>
                    Review dates · {missing}
                  </T>
                </Row>
              </Tap>
            </View>
          )}
        </Row>
      )}
      {ready && <MealCard user={user} shopping={shopping} />}
      {issues.map((w) => {
        const key = itemKey(w);
        const name =
          w.name ||
          w.body?.name ||
          items.find((i) => i.id === key)?.name ||
          "Pantry item";
        return (
          <Card key={key}>
            <T kind="label">{name} · Saved on this device</T>
            <T muted>{w.problem}</T>
            <Row style={{ flexWrap: "wrap" }}>
              <Button
                variant="secondary"
                onPress={() => resolveChange(key, false).catch(report)}
              >
                Retry
              </Button>
              <Button
                variant="ghost"
                onPress={() =>
                  Alert.alert(
                    "Use server version?",
                    "This discards pending changes for " +
                      name +
                      ". If it no longer exists on the server, it will disappear here too.",
                    [
                      { text: "Cancel" },
                      {
                        text: "Use server version",
                        style: "destructive",
                        onPress: () => resolveChange(key, true).catch(report),
                      },
                    ],
                  )
                }
              >
                Use server version
              </Button>
            </Row>
          </Card>
        );
      })}
      {!ready ? (
        <Skeleton />
      ) : !items.length ? (
        <Card style={{ paddingVertical: 32, alignItems: "center" }}>
          <Mascot />
          <T kind="heading">Your pantry is empty</T>
          <T muted>Scan to see what you can cook.</T>
          <Button
            icon={<Camera size={20} color={c.onPrimary} />}
            onPress={scan}
          >
            Scan my fridge
          </Button>
          <Button variant="ghost" onPress={() => add()}>
            Add manually
          </Button>
        </Card>
      ) : (
        <>
          <Row style={{ flexWrap: "wrap", rowGap: 0 }}>
            {ordered
              .filter((i) => days(i.expiresAt) >= 0)
              .slice(0, 3)
              .map((i) => (
                <Chip key={i.id} name={i.name} onPress={() => add(i)} />
              ))}
          </Row>
          {(["urgent", "soon", "fresh", "expired", "unknown"] as const).map(
            (state) => {
              const group = ordered.filter(
                (i) => expiryState(days(i.expiresAt)) === state,
              );
              if (!group.length) return null;
              return (
                <View key={state} style={{ gap: 10 }}>
                  <T kind="heading">
                    {
                      {
                        urgent: "Use first",
                        soon: "Expiring soon",
                        fresh: "Fresh",
                        expired: "Expired",
                        unknown: "Date unknown",
                      }[state]
                    }
                  </T>
                  {group.map((i) => {
                    const left = days(i.expiresAt);
                    return (
                      <Animated.View
                        key={i.id}
                        entering={
                          reduced
                            ? FadeIn.duration(duration.fast)
                            : FadeInDown.duration(duration.base).delay(
                                Math.min(ordered.indexOf(i), 7) *
                                  duration.stagger,
                              )
                        }
                      >
                        <Tap
                          onPress={() => add(i)}
                          label={i.name + ", " + estimate(left)}
                        >
                          <Card>
                            <Row style={{ gap: 14 }}>
                              {Number.isFinite(left) &&
                                i.shelfLifeDays !== null && (
                                  <Ring days={left} life={i.shelfLifeDays} />
                                )}
                              <View style={{ flex: 1 }}>
                                <T
                                  kind="label"
                                  style={{ fontSize: 17, lineHeight: 24 }}
                                >
                                  {i.name}
                                </T>
                                <T muted kind="label">
                                  {estimate(left)}
                                  {i.quantity
                                    ? " · " +
                                      i.quantity +
                                      (i.unit ? " " + i.unit : " left")
                                    : ""}
                                </T>
                              </View>
                              <ChevronRight color={c.textSecondary} size={18} />
                            </Row>
                            {newest.includes(i.id) && <Highlight />}
                          </Card>
                        </Tap>
                      </Animated.View>
                    );
                  })}
                </View>
              );
            },
          )}
          <T muted kind="caption">
            Tap an item to add or change its date. Older dates may be estimates.
          </T>
          <Button
            icon={<Camera size={20} color={c.onPrimary} />}
            onPress={scan}
          >
            Scan my fridge
          </Button>
        </>
      )}
    </>
  );
}
function Highlight() {
  const { reduced } = useMotion();
  const [show, set] = useState(true);
  React.useEffect(() => {
    const timer = setTimeout(
      () => set(false),
      reduced ? duration.fast : duration.base,
    );
    return () => clearTimeout(timer);
  }, [reduced]);
  return show ? (
    <Animated.View
      pointerEvents="none"
      exiting={FadeOut.duration(reduced ? duration.fast : duration.highlight)}
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: 20,
        backgroundColor: surfaces.highlight,
      }}
    />
  ) : null;
}
