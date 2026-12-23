import { myText } from "@crisper/ui";
import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  RefreshCw,
  CalendarDays,
} from "lucide-react-native";
import {
  Button,
  Card,
  Dish,
  Field,
  Row,
  Sheet,
  T,
  Tap,
  useColors,
  useMotion,
} from "@crisper/ui";
import { Recipe, report, today } from "./api";
import { WeekShopping } from "./WeekShopping";
import { changeMeals, mealBook, syncMeals, resolveMeal } from "./mealBook";
import {
  Slot,
  slots,
  week,
  formatDay,
  mealKey,
  rankedMeals,
  mealSummary,
  fillWeek,
  currentSlot,
} from "./mealPlan";

export function Planner({
  shopping,
  initialDay = 0,
  recipes,
  open,
  close,
}: {
  recipes: Recipe[];
  initialDay?: number;
  shopping: () => void;
  open: (recipe: Recipe) => void;
  close: () => void;
}) {
  const { owner, meals, history, conflicts, base, status } = mealBook();
  const c = useColors(),
    { notify } = useMotion();
  const [offset, setOffset] = useState(0),
    [index, setIndex] = useState(initialDay);
  const [shop, setShop] = useState(false);
  const [picking, setPicking] = useState<Slot>(),
    [search, setSearch] = useState("");
  const [preview, setPreview] = useState(false),
    [busy, setBusy] = useState(false);
  const days = week(today(), offset),
    day = days[index];
  const dayLabel = (date: string) =>
    formatDay(date, { month: "short", day: "numeric" });
  const onDate = (date: string) =>
    slots.filter((s) => meals[mealKey(date, s)]).length;
  const count = days.reduce((n, d) => n + onDate(d), 0);
  const candidates = picking
    ? rankedMeals(recipes, day, picking, history).filter((r) =>
        [r.title, myText(r.title)].some((t) =>
          t.toLowerCase().includes(search.trim().toLowerCase()),
        ),
      )
    : [];
  const additions = preview
    ? fillWeek(
        days,
        meals,
        recipes,
        history,
        offset ? "Breakfast" : currentSlot(new Date().getHours()),
      )
    : {};
  async function apply(
    changes: Record<string, Pick<Recipe, "id" | "title"> | null>,
  ) {
    if (busy) return;
    setBusy(true);
    try {
      await changeMeals(owner, (book) => {
        const next = { ...book.meals };
        for (const [key, r] of Object.entries(changes)) {
          if (next[key]?.id !== meals[key]?.id)
            throw Error("Your plan changed. Check the day again.");
          if (r) next[key] = { id: r.id, title: r.title };
          else delete next[key];
        }
        return { ...book, meals: next };
      });
      setPicking(undefined);
      setPreview(false);
      setSearch("");
      notify("Meal plan updated");
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const art = (r: Recipe) => (
    <View style={{ width: 64, overflow: "hidden", borderRadius: 14 }}>
      <Dish id={r.id} height={64} />
    </View>
  );
  if (shop)
    return (
      <WeekShopping
        days={days}
        shopping={shopping}
        close={() => setShop(false)}
      />
    );
  if (picking)
    return (
      <Sheet
        title={picking + " · " + dayLabel(day)}
        close={() => {
          setPicking(undefined);
          setSearch("");
        }}
      >
        <Field
          label="Find a recipe"
          value={search}
          onChangeText={setSearch}
          placeholder="Try spinach or soup"
        />
        <T muted kind="caption">
          Best matches first. Choosing a recipe sets this meal.
        </T>
        {!candidates.length && (
          <T>No matching recipes. Check your search and dietary filters.</T>
        )}
        {candidates.map((r) => (
          <Tap
            key={r.id}
            label={"Plan " + r.title}
            disabled={busy}
            onPress={() => void apply({ [mealKey(day, picking)]: r })}
          >
            <Row>
              {art(r)}
              <View style={{ flex: 1, gap: 4 }}>
                <T kind="heading">{r.title}</T>
                <T muted kind="caption">
                  {mealSummary(r, day)}
                  {r.saved ? " · Saved" : ""}
                </T>
              </View>
              <Plus color={c.primary} size={20} />
            </Row>
          </Tap>
        ))}
      </Sheet>
    );
  if (preview)
    return (
      <Sheet title="Suggested meals" close={() => setPreview(false)}>
        <T muted>
          New meals only. Picks use at least one pantry ingredient and avoid
          repeats. Check quantities before shopping.
        </T>
        {days.map((date) => {
          const added = slots.filter((s) => additions[mealKey(date, s)]);
          return added.length ? (
            <Card key={date}>
              <T kind="heading">
                {formatDay(date, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })}
              </T>
              {added.map((slot) => {
                const item = additions[mealKey(date, slot)];
                const r = recipes.find((r) => r.id === item.id)!;
                return (
                  <View key={slot}>
                    <T kind="label">
                      {slot} · {item.title}
                    </T>
                    <T kind="caption" muted>
                      {mealSummary(r, date)}
                    </T>
                  </View>
                );
              })}
            </Card>
          ) : null;
        })}
        {Object.keys(additions).length ? (
          <Button busy={busy} onPress={() => void apply(additions)}>
            {"Add " + Object.keys(additions).length + " to plan"}
          </Button>
        ) : (
          <T>
            No more unique matches. Choose a recipe manually or add groceries.
          </T>
        )}
        <Button variant="secondary" onPress={() => setPreview(false)}>
          Back to plan
        </Button>
      </Sheet>
    );
  return (
    <Sheet title="Weekly plan" close={close}>
      {conflicts.map((key) => (
        <Card key={key}>
          <T kind="heading">{key.replace("/", " · ")}</T>
          <T muted>
            Two devices changed this meal. Choose which version to keep.
          </T>
          <Button
            onPress={() => void resolveMeal(owner, key, false).catch(report)}
          >
            {"This phone · " + (meals[key]?.title ?? "Empty")}
          </Button>
          <Button
            variant="secondary"
            onPress={() => void resolveMeal(owner, key, true).catch(report)}
          >
            {"Cloud · " + (base[key]?.title ?? "Empty")}
          </Button>
        </Card>
      ))}
      <Row style={{ justifyContent: "space-between" }}>
        <Tap
          label="Previous week"
          disabled={!offset}
          onPress={() => {
            setIndex(0);
            setOffset(offset - 1);
          }}
          style={{ alignItems: "center" }}
        >
          <ChevronLeft color={offset ? c.text : c.border} />
        </Tap>
        <View style={{ alignItems: "center" }}>
          <T kind="heading">
            {dayLabel(days[0])} – {dayLabel(days[6])}
          </T>
          <T kind="caption" muted>
            {count} of 21 meals planned
          </T>
        </View>
        <Tap
          label="Next week"
          onPress={() => {
            setIndex(0);
            setOffset(offset + 1);
          }}
          style={{ alignItems: "center" }}
        >
          <ChevronRight color={c.text} />
        </Tap>
      </Row>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 5 }}
      >
        {days.map((date, i) => (
          <Tap
            key={date}
            label={formatDay(date, {
              weekday: "long",
              month: "short",
              day: "numeric",
            })}
            selected={i === index}
            onPress={() => setIndex(i)}
            style={{
              alignItems: "center",
              borderRadius: 18,
              paddingVertical: 9,
              gap: 3,
              backgroundColor: i === index ? c.primary : c.surface,
            }}
          >
            <T
              kind="caption"
              style={{ color: i === index ? c.onPrimary : c.textSecondary }}
            >
              {formatDay(date, { weekday: "short" })}
            </T>
            <T
              kind="heading"
              style={{ color: i === index ? c.onPrimary : c.text }}
            >
              {Number(date.slice(-2))}
            </T>
            <Row style={{ gap: 3 }}>
              {slots.map((s) => (
                <View
                  key={s}
                  style={{
                    height: 5,
                    width: 5,
                    borderRadius: 3,
                    backgroundColor: i === index ? c.onPrimary : c.primary,
                    opacity: meals[mealKey(date, s)] ? 1 : 0.18,
                  }}
                />
              ))}
            </Row>
          </Tap>
        ))}
      </ScrollView>
      <T kind="heading">
        {day === today() ? "Today" : formatDay(day, { weekday: "long" })} ·{" "}
        {dayLabel(day)}
      </T>
      {slots.map((slot) => {
        const key = mealKey(day, slot),
          entry = meals[key],
          r = recipes.find((i) => i.id === entry?.id);
        return (
          <Card key={slot} style={{ gap: 4, paddingVertical: 8 }}>
            <Row>
              <View style={{ flex: 1 }}>
                {entry ? (
                  <Tap
                    label={"Open " + entry.title}
                    disabled={!r}
                    onPress={() => r && open(r)}
                  >
                    <Row>
                      {r && art(r)}
                      <View style={{ flex: 1 }}>
                        <T kind="caption" muted>
                          {slot}
                        </T>
                        <T kind="label">{entry.title}</T>
                        <T muted kind="caption">
                          {r
                            ? mealSummary(r, day)
                            : "Unavailable with current filters"}
                        </T>
                      </View>
                    </Row>
                  </Tap>
                ) : (
                  <Tap
                    disabled={!recipes.length}
                    label={"Add " + slot}
                    onPress={() => setPicking(slot)}
                  >
                    <Row style={{ justifyContent: "space-between" }}>
                      <T kind="label">{slot}</T>
                      <Plus color={c.primary} />
                    </Row>
                  </Tap>
                )}
              </View>
              {!!entry && (
                <>
                  <Tap
                    label={"Change " + slot}
                    disabled={!recipes.length}
                    style={{ alignItems: "center" }}
                    onPress={() => setPicking(slot)}
                  >
                    <RefreshCw color={c.primary} size={18} />
                  </Tap>
                  <Tap
                    label={"Remove " + slot}
                    disabled={busy}
                    style={{ alignItems: "center" }}
                    onPress={() => void apply({ [key]: null })}
                  >
                    <Trash2 color={c.textSecondary} size={18} />
                  </Tap>
                </>
              )}
            </Row>
          </Card>
        );
      })}
      {!!count && (
        <Button variant="secondary" onPress={() => setShop(true)}>
          Shop this week
        </Button>
      )}
      {!!recipes.length && count < 21 && (
        <Button
          icon={<CalendarDays size={18} color={c.onPrimary} />}
          onPress={() => setPreview(true)}
        >
          Suggest open meals
        </Button>
      )}
      {!recipes.length && (
        <T muted>Connect to load recipes or check your dietary filters.</T>
      )}
      <Tap label="Sync meal plan" onPress={() => void syncMeals()}>
        <T kind="label">
          {conflicts.length
            ? "Resolve meal conflicts"
            : status === "offline"
              ? "Saved locally · Tap to retry sync"
              : status === "syncing"
                ? "Syncing meals…"
                : "Meals synced · Refresh"}
        </T>
      </Tap>
      <T muted kind="caption">
        Matches use the last synced pantry and exclude items dated before the
        meal. Ingredients aren’t reserved.
      </T>
    </Sheet>
  );
}
