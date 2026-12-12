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
import { Detail } from "./Recipes";
export function Saved({ user }: { user: Profile }) {
  const c = useColors(),
    [selected, setSelected] = useState<Recipe>(),
    [name, setName] = useState("");
  const saved = useQuery({
    queryKey: ["recipes", "saved", user.id, today()],
    queryFn: () => api<Recipe[]>("/recipes/saved"),
  });
  const shopping = useQuery({
    queryKey: ["shopping", user.id],
    queryFn: () => api<Shopping[]>("/shopping"),
  });
  async function update(method: string, item?: Shopping) {
    if (!item && !name.trim()) return;
    await api(
      "/shopping" + (item ? "/" + item.id : ""),
      method,
      item
        ? method === "PATCH"
          ? { checked: !item.checked }
          : undefined
        : { names: [name.trim()] },
    );
    if (!item) setName("");
    await shopping.refetch();
  }
  return (
    <>
      <T kind="title">Saved recipes</T>
      {saved.isError ? (
        <Button onPress={() => void saved.refetch()}>
          Retry saved recipes
        </Button>
      ) : saved.data?.length ? (
        saved.data.map((r) => (
          <Tap key={r.id} onPress={() => setSelected(r)}>
            <Card>
              <Row>
                <Bookmark color={c.primary} />
                <View style={{ flex: 1 }}>
                  <T kind="heading">{r.title}</T>
                  <T muted>{r.timeMinutes} min</T>
                </View>
              </Row>
            </Card>
          </Tap>
        ))
      ) : (
        <T muted>
          {saved.isLoading ? "Loading…" : "Save a recipe to find it here."}
        </T>
      )}
      <T kind="title">Shopping list</T>
      <Row>
        <View style={{ flex: 1 }}>
          <Field
            label="Ingredient"
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => update("POST").catch(report)}
            placeholder="Tomatoes"
          />
        </View>
        <Button onPress={() => update("POST").catch(report)}>Add</Button>
      </Row>
      {shopping.isError && (
        <Button onPress={() => void shopping.refetch()}>Retry list</Button>
      )}
      {shopping.data?.map((i) => (
        <Card key={i.id} style={{ paddingVertical: 4 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Tap
                onPress={() => update("PATCH", i).catch(report)}
                selected={i.checked}
              >
                <Row>
                  <View
                    style={{
                      borderColor: c.primary,
                      borderWidth: 1,
                      width: 24,
                      height: 24,
                      borderRadius: 8,
                    }}
                  >
                    {i.checked && <Check size={20} color={c.primary} />}
                  </View>
                  <T
                    style={{
                      flex: 1,
                      textDecorationLine: i.checked ? "line-through" : "none",
                    }}
                  >
                    {i.name}
                  </T>
                </Row>
              </Tap>
            </View>
            <Tap
              label={"Delete " + i.name}
              onPress={() => update("DELETE", i).catch(report)}
              style={{ alignItems: "center" }}
            >
              <Trash2 size={20} color={c.textSecondary} />
            </Tap>
          </Row>
        </Card>
      ))}
      {selected && (
        <Detail recipe={selected} close={() => setSelected(undefined)} />
      )}
    </>
  );
}
