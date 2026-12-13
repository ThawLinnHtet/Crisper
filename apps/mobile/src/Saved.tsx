import React, { useRef, useState } from "react";
import { View } from "react-native";
import { Bookmark, Check, Trash2 } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Card,
  Field,
  Row,
  T,
  Tap,
  useColors,
  Dish,
  Frame,
  measureCard,
  Skeleton,
  Mascot,
  Pop,
  useMotion,
} from "@crisper/ui";
import { api, Profile, Recipe, report, Shopping, today } from "./api";
import { Detail } from "./Recipes";
function SavedRecipe({
  recipe,
  open,
}: {
  recipe: Recipe;
  open: (origin?: Frame) => void;
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null),
    c = useColors();
  return (
    <Tap label={"Open " + recipe.title} onPress={() => measureCard(ref, open)}>
      <Card style={{ padding: 10 }}>
        <Row style={{ gap: 12 }}>
          <View
            ref={ref}
            collapsable={false}
            style={{ width: 68, borderRadius: 14, overflow: "hidden" }}
          >
            <Dish title={recipe.title} height={68} compact />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T kind="heading">{recipe.title}</T>
            <T muted kind="label">
              {recipe.timeMinutes} min · {Math.round(recipe.coverage * 100)}%
              match
            </T>
          </View>
          <Bookmark color={c.primary} fill={c.primary} size={20} />
        </Row>
      </Card>
    </Tap>
  );
}
export function Saved({ user }: { user: Profile }) {
  const c = useColors(),
    { notify, pulse } = useMotion(),
    [selected, setSelected] = useState<{ recipe: Recipe; origin?: Frame }>(),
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
    if (!item) {
      setName("");
      notify("Added to shopping list");
    }
    if (method === "DELETE") {
      pulse("medium");
      notify("Removed from shopping list", "info");
    }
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
          <SavedRecipe
            key={r.id}
            recipe={r}
            open={(origin) => setSelected({ recipe: r, origin })}
          />
        ))
      ) : saved.isLoading ? (
        <Skeleton rows={2} />
      ) : (
        <Row>
          <Mascot size={82} />
          <View style={{ flex: 1 }}>
            <T kind="heading">Keep a favorite</T>
            <T muted>Save a recipe to find it here.</T>
          </View>
        </Row>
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
      {shopping.isLoading && <Skeleton rows={2} />}
      {shopping.data?.length === 0 && (
        <T muted>Add groceries here or from a recipe.</T>
      )}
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
                    {i.checked && (
                      <Pop trigger>
                        <Check size={20} color={c.primary} />
                      </Pop>
                    )}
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
        <Detail {...selected} close={() => setSelected(undefined)} />
      )}
    </>
  );
}
