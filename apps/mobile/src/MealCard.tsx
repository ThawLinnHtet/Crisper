import React, { useState } from "react";
import { View } from "react-native";
import { CalendarDays, ChevronRight } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Row, Dish, Tap, T, useColors } from "@crisper/ui";
import {
  currentSlot,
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

export function MealCard({ user }: { user: Profile }) {
  const book = mealBook();
  const c = useColors(),
    pending = pantry((s) => s.writes.length);
  const [guide, setGuide] = useState(false);
  const [planning, setPlanning] = useState(false),
    [selected, setSelected] = useState<Recipe>();
  const query = useQuery({
    queryKey: ["recipes", user.id, user.preferences, today()],
    queryFn: () => api<Recipe[]>("/recipes/suggestions?showAll=true"),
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
  const planButton = (
    <Button
      variant="secondary"
      icon={<CalendarDays color={c.primary} size={18} />}
      onPress={() => setPlanning(true)}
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
              <Button variant="secondary" onPress={() => setPlanning(true)}>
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
            recipes={recipes}
            open={setSelected}
            close={() => setPlanning(false)}
          />
        )
      )}
    </>
  );
}
