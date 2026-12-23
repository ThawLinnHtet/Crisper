import React, { useRef, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { Bookmark, Clock, Trash2, SkipForward } from "lucide-react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  FadeIn,
  withSpring,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import {
  Button,
  Card,
  Chip,
  Frame,
  measureCard,
  Skeleton,
  Pop,
  useMotion,
  Mascot,
  Row,
  Sheet,
  T,
  Tap,
  useColors,
  Dish,
  DishCredit,
  duration,
  springs,
} from "@crisper/ui";
import { api, profile, Profile, Recipe, report, today } from "./api";
import { pantry, itemKey, syncAfterMutation } from "./pantryStore";
import { Guide, Usage } from "./Cooking";
import { mealBook, logMeal } from "./mealBook";
import { currentSlot, rankedMeals } from "./mealPlan";
import { rescueRecipes } from "./expiry";
export const toggle = (values: string[], item: string) =>
  values.includes(item) ? values.filter((v) => v !== item) : [...values, item];
export function Filters({ user }: { user: Profile }) {
  const client = useQueryClient();
  return (
    <Row style={{ flexWrap: "wrap", rowGap: 0 }}>
      {["Vegetarian", "Vegan", "Dairy-free", "Gluten-free"].map((name) => (
        <Chip
          key={name}
          active={user.preferences.includes(name)}
          name={name}
          onPress={() =>
            profile({ preferences: toggle(user.preferences, name) })
              .then(() => client.invalidateQueries({ queryKey: ["recipes"] }))
              .catch(report)
          }
        />
      ))}
    </Row>
  );
}
function useRecipeActions() {
  const { notify } = useMotion();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ["recipes"] });
  return {
    refresh,
    save: async (r: Recipe) => {
      await api("/recipes/" + r.id + "/save", r.saved ? "DELETE" : "POST");
      notify(
        r.saved ? "Removed from saved" : "Recipe saved",
        r.saved ? "info" : "saved",
      );
      await refresh();
    },
  };
}
export function Detail({
  recipe: r,
  startCooking = false,
  origin,
  close,
}: {
  recipe: Recipe;
  startCooking?: boolean;
  origin?: Frame;
  close: () => void;
}) {
  const { notify, pulse } = useMotion();
  const { refresh, save } = useRecipeActions();
  const [stage, setStage] = useState<"detail" | "guide" | "usage">(
      startCooking && r.steps.length ? "guide" : "detail",
    ),
    [choices, setChoices] = useState<string[]>([]),
    [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const chosen = (r.swaps ?? []).filter((s) => choices.includes(s.item.id));
  const have = [...r.have, ...chosen.map((s) => s.item)];
  const need = r.need.filter((n) => !chosen.some((s) => s.missing === n));
  const owner = mealBook((s) => s.owner);
  function rememberCooking() {
    void logMeal(owner, r.id).catch(() =>
      notify("Couldn’t save cooking history", "info"),
    );
  }
  function finishWithoutEdits() {
    rememberCooking();
    notify("Enjoy your meal");
    close();
  }
  function finish() {
    if (have.length) setStage("usage");
    else finishWithoutEdits();
  }
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      close();
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      key={stage}
      title={stage === "usage" ? "What did you use?" : r.title}
      close={close}
      origin={origin}
      hero={stage !== "detail" ? undefined : <Dish id={r.id} height={214} />}
    >
      {stage === "guide" ? (
        <Guide
          recipe={r}
          have={have}
          need={need}
          finish={finish}
          back={() => setStage("detail")}
        />
      ) : stage === "usage" ? (
        <Usage
          have={have}
          busy={busy}
          close={finishWithoutEdits}
          save={(items) =>
            void act(async () => {
              if (
                pantry
                  .getState()
                  .writes.some((w) => items.some((i) => itemKey(w) === i.id))
              )
                throw Error(
                  "Sync pending edits to these ingredients before updating.",
                );
              try {
                await api("/recipes/" + r.id + "/consume", "POST", { items });
                rememberCooking();
                pulse("medium");
                notify("Pantry updated");
              } finally {
                await syncAfterMutation();
                void refresh();
                void client.invalidateQueries({ queryKey: ["insights"] });
              }
            })
          }
        />
      ) : (
        <>
          <T muted>
            {r.timeMinutes} min · Serves {r.servings} ·{" "}
            {Math.round(r.coverage * 100)}% match
            {chosen.length ? " before swaps" : ""}
          </T>
          {!!r.steps.length && (
            <Button variant="accent" onPress={() => setStage("guide")}>
              Start cooking
            </Button>
          )}
          <T kind="heading">You have</T>
          <T>{have.map((i) => i.name).join(", ") || "No matches yet"}</T>
          {!!r.swaps?.length && (
            <Card style={{ gap: 4 }}>
              <T kind="heading">Try a pantry swap</T>
              <T muted kind="caption">
                Choose a replacement to use in the recipe and leave the original
                off your shopping list.
              </T>
              {r.swaps.map(({ missing, item }) => (
                <Chip
                  key={missing}
                  name={item.name + " instead of " + missing}
                  active={choices.includes(item.id)}
                  onPress={() => setChoices(toggle(choices, item.id))}
                />
              ))}
            </Card>
          )}
          <T kind="heading">You need</T>
          <T>{need.join(", ") || "You have everything"}</T>
          {!!need.length && (
            <Button
              variant="secondary"
              busy={busy}
              onPress={() =>
                act(async () => {
                  const added = await api<{ count: number }>(
                    "/shopping",
                    "POST",
                    {
                      names: need,
                      recipeId: r.id,
                    },
                  );
                  await client.invalidateQueries({ queryKey: ["shopping"] });
                  notify(
                    added?.count === 0
                      ? "Already on your list"
                      : "Added to shopping list",
                  );
                })
              }
            >
              Add missing ingredients
            </Button>
          )}
          <T muted kind="caption">
            We assume you have water, salt, pepper and oil.
          </T>
          <T kind="heading">Method</T>
          {r.steps.map((step, i) => (
            <T key={step}>
              {i + 1}. {step}
            </T>
          ))}
          <Button variant="secondary" onPress={finish}>
            I cooked this
          </Button>
          <Button
            variant="ghost"
            busy={busy}
            onPress={() => act(() => save(r))}
          >
            {r.saved ? "Remove from saved" : "Save recipe"}
          </Button>
          <DishCredit id={r.id} />
        </>
      )}
    </Sheet>
  );
}
function Swipe({
  r,
  open,
  next,
  upcoming,
}: {
  r: Recipe;
  open: (origin?: Frame) => void;
  upcoming?: Recipe;
  next: () => void;
}) {
  const c = useColors(),
    { width } = useWindowDimensions(),
    { reduced: reduce, pulse } = useMotion(),
    image = useRef<React.ComponentRef<typeof View>>(null),
    [busy, setBusy] = useState(false),
    x = useSharedValue(0);
  const { save } = useRecipeActions();
  const reveal = () => {
    if (!busy) measureCard(image, open);
  };
  const deck = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.abs(x.value) / (width * 0.25)),
    transform: [
      { scale: 0.95 + 0.05 * Math.min(1, Math.abs(x.value) / width) },
    ],
  }));
  const fade = useSharedValue(1);
  const opacity = useAnimatedStyle(() => ({ opacity: fade.value }));
  async function toggleSave() {
    if (busy) return;
    setBusy(true);
    try {
      await save(r);
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { rotate: Math.max(-12, Math.min(12, (x.value / width) * 12)) + "deg" },
    ],
  }));
  const yes = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, x.value / 80)),
  }));
  const no = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, -x.value / 80)),
  }));
  async function finish(right: boolean) {
    setBusy(true);
    try {
      if (!right) pulse("light");
      if (right && !r.saved) await save(r);
      next();
    } catch (e) {
      setBusy(false);
      fade.value = 1;
      x.value = withSpring(0, springs.snappy);
      report(e);
    }
  }
  const pan = Gesture.Pan()
    .enabled(!reduce && !busy)
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onUpdate((e) => (x.value = e.translationX))
    .onFinalize((_, completed) => {
      if (!completed) x.value = withSpring(0, springs.snappy);
    })
    .onEnd((e) => {
      if (
        Math.abs(e.translationX) > width * 0.35 ||
        Math.abs(e.velocityX) > 800
      ) {
        const right =
          (Math.abs(e.translationX) > width * 0.35
            ? e.translationX
            : e.velocityX) > 0;
        x.value = withTiming(
          right ? width : -width,
          { duration: duration.base },
          (done) => {
            if (done) runOnJS(finish)(right);
          },
        );
      } else x.value = withSpring(0, springs.snappy);
    });
  return (
    <>
      <View>
        {upcoming && !reduce && (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              {
                position: "absolute",
                inset: 0,
                borderRadius: 20,
                overflow: "hidden",
                backgroundColor: c.surface,
              },
              deck,
            ]}
          >
            <Dish id={upcoming.id} />
            <View style={{ padding: 16, gap: 8 }}>
              <T kind="heading">{upcoming.title}</T>
              <T muted>{upcoming.timeMinutes} min</T>
            </View>
          </Animated.View>
        )}
        <GestureDetector gesture={pan}>
          <Animated.View
            entering={FadeIn.duration(duration.fast)}
            style={[style, opacity]}
          >
            <Tap
              disabled={busy}
              label={
                "Open " +
                r.title +
                ", " +
                Math.round(r.coverage * 100) +
                " percent match, " +
                r.timeMinutes +
                " minutes"
              }
              onPress={reveal}
            >
              <Card style={{ padding: 0, overflow: "hidden", gap: 0 }}>
                <View ref={image} collapsable={false}>
                  <Dish id={r.id} />
                </View>
                <Animated.View
                  style={[
                    {
                      position: "absolute",
                      right: 16,
                      top: 16,
                      padding: 12,
                      borderRadius: 16,
                      backgroundColor: c.primary,
                    },
                    yes,
                  ]}
                >
                  <T style={{ color: c.onPrimary }}>Save</T>
                </Animated.View>
                <Animated.View
                  style={[
                    {
                      position: "absolute",
                      left: 16,
                      top: 16,
                      padding: 12,
                      borderRadius: 16,
                      backgroundColor: c.surface,
                    },
                    no,
                  ]}
                >
                  <T>Skip</T>
                </Animated.View>
                <View style={{ padding: 16, gap: 8 }}>
                  <Row>
                    <View style={{ flex: 1 }}>
                      <T kind="heading">{r.title}</T>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 24,
                        backgroundColor: c.accent,
                      }}
                    >
                      <T kind="label" style={{ color: c.onAccent }}>
                        {Math.round(r.coverage * 100)}%
                      </T>
                    </View>
                  </Row>
                  <Row>
                    <Clock size={16} color={c.textSecondary} />
                    <T muted kind="label" style={{ flexShrink: 1 }}>
                      {r.timeMinutes} min ·{" "}
                      {r.need.length
                        ? r.need.length + " missing"
                        : "All ingredients on hand"}
                    </T>
                  </Row>
                  {!!r.swaps?.length && (
                    <T kind="label">
                      Swap {r.swaps[0].missing} for {r.swaps[0].item.name}
                    </T>
                  )}
                  {!!r.inspiredBy && !r.saved && (
                    <T muted kind="caption">
                      Similar to your saved {r.inspiredBy}
                    </T>
                  )}
                  {!!r.expiring.length && (
                    <T>
                      Use up{" "}
                      {r.expiring.map((n) => n.toLowerCase()).join(" and ")}
                    </T>
                  )}
                </View>
              </Card>
            </Tap>
          </Animated.View>
        </GestureDetector>
      </View>
      <Row style={{ justifyContent: "space-between" }}>
        <Button
          variant="ghost"
          icon={<SkipForward color={c.textSecondary} size={18} />}
          onPress={() => {
            if (busy) return;
            setBusy(true);
            if (reduce)
              fade.value = withTiming(
                0,
                { duration: duration.fast },
                (done) => {
                  if (done) runOnJS(next)();
                },
              );
            else
              x.value = withTiming(
                -width,
                { duration: duration.base },
                (done) => {
                  if (done) runOnJS(next)();
                },
              );
          }}
        >
          Skip
        </Button>
        <Button
          variant="secondary"
          onPress={toggleSave}
          busy={busy}
          icon={
            <Pop trigger={r.saved}>
              <Bookmark
                color={c.text}
                size={18}
                fill={r.saved ? c.text : "none"}
              />
            </Pop>
          }
        >
          {r.saved ? "Unsave" : "Save"}
        </Button>
      </Row>
      <Button onPress={reveal}>View recipe</Button>
    </>
  );
}
export function Recipes({
  user,
  urgent,
  setUrgent,
}: {
  user: Profile;
  urgent: boolean;
  setUrgent: (v: boolean) => void;
}) {
  const [mode, setMode] = useState("For you"),
    pending = pantry((s) => s.writes.length),
    [index, setIndex] = useState(0),
    [detail, setDetail] = useState<{ recipe: Recipe; origin?: Frame }>();
  const query = useQuery({
    queryKey: ["recipes", user.id, user.preferences, today()],
    queryFn: () => api<Recipe[]>("/recipes/suggestions?showAll=true&limit=100"),
  });
  const recipes = query.data ?? [];
  const stock = pantry((s) => s.items);
  const history = mealBook((s) => s.history);
  const modes: Record<string, Recipe[]> = {
    "For you": rankedMeals(
      recipes,
      today(),
      currentSlot(new Date().getHours()),
      history,
    ).filter((r) => r.coverage >= 0.4 || (r.have.length && r.swaps?.length)),
    Myanmar: recipes.filter((r) => r.id.startsWith("mm-")),
    "Cook now": recipes.filter((r) => !r.need.length),
    "Almost ready": recipes.filter(
      (r) => r.need.length > 0 && r.need.length <= 2 && r.have.length,
    ),
    "Use first": rescueRecipes(recipes, stock, today()).map(
      ({ recipe }) => recipe,
    ),
    All: recipes,
  };
  const active = urgent ? "Use first" : mode;
  const list = modes[active],
    r = list[index % list.length];
  const c = useColors();
  function choose(name: string) {
    setUrgent(name === "Use first");
    setMode(name === "Use first" ? "For you" : name);
    setIndex(0);
  }
  return (
    <>
      <T kind="title">Cook what you have</T>
      <Row style={{ flexWrap: "wrap", gap: 6, rowGap: 0 }}>
        {Object.entries(modes).map(([name, rows]) => {
          const selected = name === active;
          return (
            <Tap
              key={name}
              label={name + ", " + rows.length + " recipes"}
              selected={selected}
              onPress={() => choose(name)}
            >
              <View
                style={{
                  borderRadius: 20,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderWidth: 1,
                  borderColor: selected ? c.primary : c.border,
                  backgroundColor: selected ? c.tab.pillBg : c.surface,
                }}
              >
                <T
                  kind="label"
                  style={{ color: selected ? c.tab.pillFg : c.text }}
                >
                  {name}
                  {query.data ? " · " + rows.length : ""}
                </T>
              </View>
            </Tap>
          );
        })}
      </Row>
      {!!pending && (
        <T muted kind="caption">
          Matches reflect your last synced pantry.
        </T>
      )}
      {active === "Cook now" && (
        <T muted kind="caption">
          All ingredients matched by name. Check quantities and any unknown
          dates.
        </T>
      )}
      {query.isLoading ? (
        <Skeleton hero rows={2} />
      ) : query.isError ? (
        <Button onPress={() => void query.refetch()}>Retry recipes</Button>
      ) : !r ? (
        <Card>
          <Mascot mood="thinking" />
          <T kind="heading">No matching recipes</T>
          <T muted>
            Try another collection or adjust your dietary preferences below.
          </T>
          <Button
            onPress={() => {
              choose("All");
            }}
          >
            Show all recipes
          </Button>
        </Card>
      ) : (
        <>
          <Swipe
            key={r.id + index}
            r={r}
            upcoming={
              list.length > 1 ? list[(index + 1) % list.length] : undefined
            }
            open={(origin) => setDetail({ recipe: r, origin })}
            next={() => setIndex((i) => i + 1)}
          />
        </>
      )}
      {detail && <Detail {...detail} close={() => setDetail(undefined)} />}
      <T kind="heading">Dietary preferences</T>
      <Filters user={user} />
    </>
  );
}
