import React, { useState } from "react";
import { View } from "react-native";
import {
  CalendarDays,
  ChevronRight,
  ShoppingBasket,
} from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Row, Dish, Tap, T, useColors } from "@crisper/ui";
import {
  currentSlot,
  week,
  slots,
  formatDay,
  mealKey,
  mealSummary,
  rankedMeals,
  matches,
} from "./mealPlan";
import { pantry } from "./pantryStore";
import { api, Profile, Recipe, today } from "./api";
import { loadMeals, mealBook } from "./mealBook";
import { Detail } from "./Recipes";
import { Planner } from "./Planner";

export function MealCard({
  user,
  shopping,
}: {
  user: Profile;
  shopping: () => void;
}) {
  const book = mealBook();
  const c = useColors(),
    pending = pantry((s) => s.writes.length);
  const [guide, setGuide] = useState(false);
  const [startDay, setStartDay] = useState(0);
  function plan(index = 0) {
    setStartDay(index);
    setPlanning(true);
  }
  const [planning, setPlanning] = useState(false),
    [selected, setSelected] = useState<Recipe>();
  const query = useQuery({
    queryKey: ["recipes", user.id, user.preferences, today()],
    queryFn: () => api<Recipe[]>("/recipes/suggestions?showAll=true&limit=100"),
  });
  if (book.failed)
    return (
      <Button onPress={() => void loadMeals(user.id)}>Retry meal plan</Button>
    );
  if (book.owner !== user.id) return null;
  const recipes = query.data ?? [];
  const day = today(),
    slot = currentSlot(new Date().getHours());
  const planned = book.meals[mealKey(day, slot)];
  const meal = planned
    ? recipes.find((r) => r.id === planned.id)
    : rankedMeals(recipes, day, slot, book.history).find(
        (r) => matches(r, day).usable.length > 0,
      );
  const urgent = meal ? matches(meal, day).urgent : [];
  const reason = urgent.length
    ? "Use soon · " + urgent.map((i) => i.name).join(", ")
    : meal?.saved
      ? "From your saved recipes"
      : meal?.inspiredBy
        ? "Similar to " + meal.inspiredBy
        : meal && book.history.some((h) => h.id === meal.id)
          ? "A dish you’ve cooked before"
          : "";
  const days = week(day);
  const upcoming = days.flatMap((date, index) =>
    slots.flatMap((s) => {
      if (index === 0 && slots.indexOf(s) <= slots.indexOf(slot)) return [];
      const r = book.meals[mealKey(date, s)];
      return r ? [{ date, index, slot: s, title: r.title }] : [];
    }),
  );
  const count = days.reduce(
    (n, date) => n + slots.filter((s) => book.meals[mealKey(date, s)]).length,
    0,
  );
  const planButton = (
    <Button
      variant="secondary"
      icon={<CalendarDays color={c.primary} size={18} />}
      onPress={() => plan()}
    >
      Plan this week
    </Button>
  );
  return (
    <>
      {meal ? (
        <Card style={{ gap: 10 }}>
          <Tap label={"Open " + meal.title} onPress={() => setSelected(meal)}>
            <Row style={{ gap: 12 }}>
              <View style={{ width: 92, overflow: "hidden", borderRadius: 18 }}>
                <Dish id={meal.id} height={96} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <T kind="label" style={{ color: c.primary }}>
                  {slot}
                  {planned ? " · Planned" : " · For you"}
                </T>
                <T kind="heading">{meal.title}</T>
                <T kind="caption" muted>
                  {mealSummary(meal, day)}
                </T>
                {!!reason && <T kind="caption">{reason}</T>}
              </View>
              <ChevronRight size={17} color={c.textSecondary} />
            </Row>
          </Tap>
          {!!pending && (
            <T muted kind="caption">
              Based on your last synced pantry.
            </T>
          )}
          <Row>
            <View style={{ flex: 1 }}>
              <Button
                onPress={() => {
                  setGuide(!meal.need.length);
                  setSelected(meal);
                }}
              >
                {meal.need.length ? "View recipe" : "Start cooking"}
              </Button>
            </View>
            <View style={{ flex: 1 }}>
              <Button variant="secondary" onPress={() => plan()}>
                Plan this week
              </Button>
            </View>
          </Row>
        </Card>
      ) : (
        <>
          {!!planned && (
            <T muted>
              {slot} · {planned.title} ·{" "}
              {query.isLoading
                ? "Loading…"
                : "Check your connection or dietary filters"}
            </T>
          )}
          {planButton}
        </>
      )}
      <Card style={{ gap: 4, paddingVertical: 8 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Tap label="Weekly overview" onPress={() => plan()}>
              <T kind="label">This week · {count}/21 planned</T>
              <T muted kind="caption">
                {book.conflicts.length
                  ? "Resolve meal changes"
                  : book.status === "offline"
                    ? "Saved locally · Sync pending"
                    : book.status === "syncing"
                      ? "Syncing…"
                      : "Meals synced"}
              </T>
            </Tap>
          </View>
          <Tap label="Open shopping list" onPress={shopping}>
            <Row style={{ gap: 5 }}>
              <ShoppingBasket color={c.primary} size={18} />
              <T kind="label" style={{ color: c.primary }}>
                Shopping
              </T>
            </Row>
          </Tap>
        </Row>
        {upcoming.slice(0, 2).map((m) => (
          <Tap key={m.date + m.slot} onPress={() => plan(m.index)}>
            <Row>
              <View style={{ flex: 1 }}>
                <T muted kind="caption">
                  {m.index === 0
                    ? "Today"
                    : formatDay(m.date, {
                        weekday: "short",
                        day: "numeric",
                      })}{" "}
                  · {m.slot}
                </T>
                <T kind="label">{m.title}</T>
              </View>
              <ChevronRight color={c.textSecondary} size={16} />
            </Row>
          </Tap>
        ))}
      </Card>
      {selected ? (
        <Detail
          recipe={selected}
          startCooking={guide}
          close={() => {
            setGuide(false);
            setSelected(undefined);
          }}
        />
      ) : (
        planning && (
          <Planner
            initialDay={startDay}
            shopping={shopping}
            recipes={recipes}
            open={setSelected}
            close={() => setPlanning(false)}
          />
        )
      )}
    </>
  );
}
