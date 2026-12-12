import React, { useState } from "react";
import { View, Alert, useWindowDimensions } from "react-native";
import {
  Bookmark,
  Check,
  Clock,
  Trash2,
  SkipForward,
} from "lucide-react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import {
  Button,
  Card,
  Chip,
  Field,
  Mascot,
  Row,
  Sheet,
  T,
  Tap,
  useColors,
  Dish,
  duration,
  springs,
} from "@crisper/ui";
import { api, profile, Profile, Recipe, report, Shopping, today } from "./api";
import { sync } from "./pantryStore";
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
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ["recipes"] });
  return {
    refresh,
    save: async (r: Recipe) => {
      await api("/recipes/" + r.id + "/save", r.saved ? "DELETE" : "POST");
      await refresh();
    },
  };
}
export function Detail({
  recipe: r,
  close,
}: {
  recipe: Recipe;
  close: () => void;
}) {
  const { refresh, save } = useRecipeActions();
  const [cooking, setCooking] = useState(false),
    [used, setUsed] = useState(r.have.map((i) => i.id)),
    [busy, setBusy] = useState(false);
  const client = useQueryClient();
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
    <Sheet title={cooking ? "What did you use?" : r.title} close={close}>
      {cooking ? (
        <>
          <T muted>Choose the pantry entries to mark as used.</T>
          {r.have.map((i) => (
            <Chip
              key={i.id}
              name={i.name}
              active={used.includes(i.id)}
              onPress={() => setUsed(toggle(used, i.id))}
            />
          ))}
          <Button
            busy={busy}
            onPress={() =>
              act(async () => {
                await api("/recipes/" + r.id + "/cooked", "POST", {
                  ids: used,
                });
                await sync();
                await refresh();
              })
            }
          >
            Mark as used
          </Button>
        </>
      ) : (
        <>
          <View style={{ overflow: "hidden", borderRadius: 20 }}>
            <Dish title={r.title} />
          </View>
          <T muted>
            {r.timeMinutes} min · Serves {r.servings} ·{" "}
            {Math.round(r.coverage * 100)}% match
          </T>
          <T kind="heading">You have</T>
          <T>{r.have.map((i) => i.name).join(", ") || "No matches yet"}</T>
          <T kind="heading">You need</T>
          <T>{r.need.join(", ") || "You have everything"}</T>
          {!!r.need.length && (
            <Button
              variant="secondary"
              busy={busy}
              onPress={() =>
                act(async () => {
                  await api("/shopping", "POST", {
                    names: r.need,
                    recipeId: r.id,
                  });
                  await client.invalidateQueries({ queryKey: ["shopping"] });
                  Alert.alert("Added to shopping list");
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
          <Button variant="accent" onPress={() => setCooking(true)}>
            I cooked this
          </Button>
          <Button
            variant="ghost"
            busy={busy}
            onPress={() => act(() => save(r))}
          >
            {r.saved ? "Remove from saved" : "Save recipe"}
          </Button>
        </>
      )}
    </Sheet>
  );
}
function Swipe({
  r,
  open,
  next,
}: {
  r: Recipe;
  open: () => void;
  next: () => void;
}) {
  const c = useColors(),
    { width } = useWindowDimensions(),
    reduce = useReducedMotion(),
    x = useSharedValue(0);
  const { save } = useRecipeActions();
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
    try {
      if (right && !r.saved) await save(r);
      next();
    } catch (e) {
      x.value = withSpring(0, springs.snappy);
      report(e);
    }
  }
  const pan = Gesture.Pan()
    .enabled(!reduce)
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onUpdate((e) => (x.value = e.translationX))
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
      <GestureDetector gesture={pan}>
        <Animated.View style={style}>
          <Tap onPress={open}>
            <Card style={{ padding: 0, overflow: "hidden", gap: 0 }}>
              <Dish title={r.title} />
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
                  <T muted kind="label">
                    {r.timeMinutes} min · {r.need.length} missing
                  </T>
                </Row>
                {!!r.expiring.length && <T>Use up {r.expiring.join(", ")}</T>}
              </View>
            </Card>
          </Tap>
        </Animated.View>
      </GestureDetector>
      <Row style={{ justifyContent: "space-between" }}>
        <Button
          variant="ghost"
          icon={<SkipForward color={c.textSecondary} size={18} />}
          onPress={next}
        >
          Skip
        </Button>
        <Button
          variant="secondary"
          onPress={() => save(r).catch(report)}
          icon={
            <Bookmark
              color={c.text}
              size={18}
              fill={r.saved ? c.text : "none"}
            />
          }
        >
          {r.saved ? "Unsave" : "Save"}
        </Button>
      </Row>
      <Button onPress={open}>View recipe</Button>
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
  const [all, setAll] = useState(false),
    [index, setIndex] = useState(0),
    [detail, setDetail] = useState(false);
  const query = useQuery({
    queryKey: ["recipes", user.id, user.preferences, all, urgent, today()],
    queryFn: () =>
      api<Recipe[]>(
        "/recipes/suggestions?showAll=" + all + "&expiringOnly=" + urgent,
      ),
  });
  const list = query.data || [],
    r = list[index % list.length];
  return (
    <>
      <T kind="title">Cook what you have</T>
      <Row style={{ flexWrap: "wrap" }}>
        <Chip
          name="Use first"
          active={urgent}
          onPress={() => {
            setUrgent(!urgent);
            setIndex(0);
          }}
        />
        <Chip
          name="Show all"
          active={all}
          onPress={() => {
            setAll(!all);
            setIndex(0);
          }}
        />
      </Row>
      {query.isLoading ? (
        <T>Finding recipes…</T>
      ) : query.isError ? (
        <Button onPress={() => void query.refetch()}>Retry recipes</Button>
      ) : !r ? (
        <Card>
          <Mascot />
          <T kind="heading">No matching recipes</T>
          <T muted>Try more recipes or adjust the filters below.</T>
          <Button
            onPress={() => {
              setAll(true);
              setUrgent(false);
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
            open={() => setDetail(true)}
            next={() => setIndex((i) => i + 1)}
          />
          {detail && <Detail recipe={r} close={() => setDetail(false)} />}
        </>
      )}
      <T kind="heading">Dietary preferences</T>
      <Filters user={user} />
    </>
  );
}
