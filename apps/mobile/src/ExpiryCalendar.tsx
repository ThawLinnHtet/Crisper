import React, { useState } from "react";
import { Keyboard, View } from "react-native";
import {
  Camera,
  ChevronRight,
  CalendarCheck,
  Pencil,
} from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Card,
  Dish,
  Row,
  Sheet,
  Skeleton,
  T,
  Tap,
  useColors,
  useMotion,
} from "@crisper/ui";
import { api, Item, Profile, Recipe, report, today } from "./api";
import { expiryWindow, isDate, rescueRecipes } from "./expiry";
import { formatDay, mealSummary } from "./mealPlan";
import { changeExpiry, pantry } from "./pantryStore";
import { Detail } from "./Recipes";
import { Scan } from "./Scan";
import { QuickDates } from "./QuickDates";

export function ScanDate({
  name,
  choose,
}: {
  name: string;
  choose: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const c = useColors();
  return (
    <>
      <Button
        variant="secondary"
        icon={<Camera size={19} color={c.text} />}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
      >
        Scan expiry date
      </Button>
      {open && (
        <Scan
          dateTarget={name}
          close={() => setOpen(false)}
          useDate={(value) => {
            choose(value);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
function amount(item: Item) {
  return [item.quantity, item.unit].filter(Boolean).join(" ") || item.category;
}
function EditDate({ item, close }: { item: Item; close: () => void }) {
  const [value, setValue] = useState(item.expiresAt ?? "");
  const [busy, setBusy] = useState(false);
  const { notify } = useMotion();
  const current = today();
  async function save() {
    if (busy || (value && !isDate(value))) return;
    setBusy(true);
    try {
      await changeExpiry(item, value || null);
      close();
      notify(value ? "Date saved for " + item.name : "Date left unknown");
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Review date" close={close}>
      <Card>
        <T kind="heading">{item.name}</T>
        <T muted>
          {amount(item)} · {item.expiresAt || "Date unknown"}
        </T>
      </Card>
      <QuickDates value={value} choose={setValue} />
      <T muted kind="caption">
        {value && !isDate(value)
          ? "Enter a valid date in YYYY-MM-DD format."
          : value && value < current
            ? "This date has passed. Saving will move the item to Expired."
            : "Check the printed date. Leave it unknown if you’re unsure."}
      </T>
      <ScanDate name={item.name} choose={setValue} />
      {(!value || isDate(value)) && (value || null) !== item.expiresAt && (
        <Button busy={busy} onPress={() => void save()}>
          {value ? "Save date" : "Clear date"}
        </Button>
      )}
      <Button variant="ghost" onPress={close}>
        {item.expiresAt ? "Cancel" : "Leave unknown"}
      </Button>
    </Sheet>
  );
}
type Tab = "calendar" | "review";
export function ExpiryCalendar({
  user,
  initial,
  close,
}: {
  user: Profile;
  initial: Tab;
  close: () => void;
}) {
  const c = useColors();
  const [tab, setTab] = useState<Tab>(initial);
  const { items, writes } = pantry();
  const current = today();
  const { days, groups, unknown, first } = expiryWindow(items, current);
  const [focus, setFocus] = useState<string>();
  const day = focus && groups.has(focus) ? focus : first;
  const [edit, setEdit] = useState<Item>();
  const [detail, setDetail] = useState<Recipe>();
  const selected = groups.get(day)!;
  const query = useQuery({
    queryKey: ["recipes", user.id, user.preferences, current],
    queryFn: () => api<Recipe[]>("/recipes/suggestions?showAll=true&limit=100"),
    enabled: tab === "calendar" && !!selected.length,
  });
  const rescues = rescueRecipes(query.data ?? [], items, current, day).slice(
    0,
    3,
  );
  const rows = tab === "review" ? unknown : selected;
  if (edit) return <EditDate item={edit} close={() => setEdit(undefined)} />;
  if (detail)
    return <Detail recipe={detail} close={() => setDetail(undefined)} />;
  const longDay = (d: string) =>
    formatDay(d, { weekday: "short", month: "short", day: "numeric" });
  return (
    <Sheet
      close={close}
      title={tab === "calendar" ? "Expiry calendar" : "Review dates"}
    >
      <Row style={{ gap: 6 }}>
        {(["calendar", "review"] as const).map((t) => (
          <View key={t} style={{ flex: 1 }}>
            <Tap
              label={t === "calendar" ? "Calendar" : "Missing dates"}
              selected={tab === t}
              onPress={() => setTab(t)}
              style={{
                alignItems: "center",
                borderRadius: 24,
                backgroundColor: t === tab ? c.tab.pillBg : c.surface,
              }}
            >
              <T
                kind="label"
                style={{ color: t === tab ? c.tab.pillFg : c.text }}
              >
                {t === "calendar"
                  ? "Next 14 days"
                  : "Missing dates · " + unknown.length}
              </T>
            </Tap>
          </View>
        ))}
      </Row>
      {tab === "calendar" ? (
        <>
          <Card style={{ gap: 6, paddingHorizontal: 10 }}>
            {[0, 7].map((offset) => (
              <View key={offset} style={{ gap: 5 }}>
                <T kind="caption" muted>
                  {offset === 0 ? "Starting today" : "Next 7 days"} ·{" "}
                  {longDay(days[offset])} –{" "}
                  {formatDay(days[offset + 6], {
                    month: "short",
                    day: "numeric",
                  })}
                </T>
                <Row style={{ gap: 2 }}>
                  {days.slice(offset, offset + 7).map((d) => {
                    const active = d === day,
                      count = groups.get(d)!.length;
                    return (
                      <View key={d} style={{ flex: 1 }}>
                        <Tap
                          label={longDay(d) + ", " + count + " expiring"}
                          selected={active}
                          onPress={() => setFocus(d)}
                          style={{
                            minWidth: 0,
                            alignItems: "center",
                            borderRadius: 14,
                            minHeight: 74,
                            gap: 1,
                            backgroundColor: active ? c.tab.pillBg : c.surface,
                            borderColor: active ? c.primary : c.surface,
                            borderWidth: 1,
                          }}
                        >
                          <T
                            kind="caption"
                            style={{
                              color: active ? c.tab.pillFg : c.textSecondary,
                            }}
                          >
                            {formatDay(d, { weekday: "short" }).slice(0, 2)}
                          </T>
                          <T
                            kind="label"
                            style={{
                              color: active ? c.tab.pillFg : c.text,
                              fontSize: 16,
                            }}
                          >
                            {Number(d.slice(-2))}
                          </T>
                          <View
                            style={{
                              borderRadius: 10,
                              minWidth: 20,
                              minHeight: 18,
                              alignItems: "center",
                              backgroundColor: count
                                ? c.primary
                                : "transparent",
                            }}
                          >
                            <T kind="caption" style={{ color: c.onPrimary }}>
                              {count || ""}
                            </T>
                          </View>
                        </Tap>
                      </View>
                    );
                  })}
                </Row>
              </View>
            ))}
          </Card>
          <T kind="heading">
            {day === current ? "Today" : longDay(day)} · {selected.length}{" "}
            expiring
          </T>
          {!rows.length && <T muted>No recorded expiry dates on this day.</T>}
        </>
      ) : unknown.length ? (
        <T muted>
          Choose a batch to scan its label or enter a date. Items stay undated
          until you save.
        </T>
      ) : (
        <Card>
          <Row>
            <CalendarCheck size={22} color={c.primary} />
            <T kind="label">No missing dates</T>
          </Row>
        </Card>
      )}
      {rows.map((item) => (
        <Tap
          key={item.id}
          label={"Review " + item.name + ", " + amount(item)}
          onPress={() => setEdit(item)}
        >
          <Card style={{ paddingVertical: 12 }}>
            <Row>
              <View style={{ flex: 1, gap: 3 }}>
                <T kind="label">{item.name}</T>
                <T kind="caption" muted>
                  {amount(item)}
                  {!item.expiresAt ? " · Date unknown" : ""}
                </T>
              </View>
              <Pencil color={c.textSecondary} size={17} />
            </Row>
          </Card>
        </Tap>
      ))}
      {tab === "calendar" && !!selected.length && (
        <>
          <T kind="heading">Rescue recipes</T>
          {writes.length ? (
            <T muted>Sync pantry edits to refresh recipe matches.</T>
          ) : query.isError ? (
            <Button variant="secondary" onPress={() => void query.refetch()}>
              Retry recipes
            </Button>
          ) : query.isFetching ? (
            <Skeleton rows={1} />
          ) : rescues.length ? (
            rescues.map(({ recipe, due }) => (
              <Tap
                key={recipe.id}
                label={"Open " + recipe.title}
                onPress={() => setDetail(recipe)}
              >
                <Card style={{ padding: 10 }}>
                  <Row>
                    <View
                      style={{
                        width: 72,
                        overflow: "hidden",
                        borderRadius: 14,
                      }}
                    >
                      <Dish id={recipe.id} height={76} />
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <T kind="label">{recipe.title}</T>
                      <T kind="caption">
                        Uses {due.map((i) => i.name).join(", ")}
                      </T>
                      <T muted kind="caption">
                        {mealSummary(recipe, current)}
                      </T>
                    </View>
                    <ChevronRight size={18} color={c.textSecondary} />
                  </Row>
                </Card>
              </Tap>
            ))
          ) : (
            <T muted>
              No matching dishes for these batches. Recipes use the earliest
              available batch first.
            </T>
          )}
        </>
      )}
    </Sheet>
  );
}
