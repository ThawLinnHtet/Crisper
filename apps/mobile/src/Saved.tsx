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
import {
  api,
  Profile,
  Recipe,
  report,
  Shopping,
  shoppingLabel,
  today,
} from "./api";
import { shoppingGroups } from "./aisles";
import { Restock } from "./Restock";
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
            <Dish id={recipe.id} height={68} />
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
export function Saved({
  user,
  shoppingFirst = false,
}: {
  user: Profile;
  shoppingFirst?: boolean;
}) {
  const c = useColors(),
    { notify, pulse } = useMotion(),
    [listOpen, setListOpen] = useState(shoppingFirst),
    [review, setReview] = useState(false),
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
  const entries = shopping.data ?? [],
    checked = entries.filter((i) => i.checked).length;
  const groups = shoppingGroups(entries);
  async function update(method: string, item?: Shopping) {
    if (!item && !name.trim()) return;
    const result = await api<{ count?: number }>(
      "/shopping" + (item ? "/" + item.id : ""),
      method,
      item
        ? method === "PATCH"
          ? { checked: !item.checked }
          : undefined
        : { names: [name.trim()] },
    );
    if (!item) {
      setName((current) => (current === name ? "" : current));
      notify(
        result?.count === 0 ? "Already on your list" : "Added to shopping list",
      );
    }
    if (method === "DELETE") {
      pulse("medium");
      notify("Removed from shopping list", "info");
    }
    await shopping.refetch();
  }
  return (
    <>
      <T kind="title">{listOpen ? "Shopping list" : "Saved recipes"}</T>
      <Row style={{ gap: 8 }}>
        {["Recipes", "Shopping"].map((title, i) => {
          const active = listOpen === (i === 1),
            count = i === 1 ? entries.length - checked : saved.data?.length;
          return (
            <View key={title} style={{ flex: 1 }}>
              <Tap
                selected={active}
                onPress={() => setListOpen(i === 1)}
                style={{
                  alignItems: "center",
                  borderRadius: 24,
                  backgroundColor: active ? c.primary : c.surface,
                }}
              >
                <T
                  kind="label"
                  style={{ color: active ? c.onPrimary : c.text }}
                >
                  {title}
                  {typeof count === "number" ? " · " + count : ""}
                </T>
              </Tap>
            </View>
          );
        })}
      </Row>
      {!listOpen ? (
        <>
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
        </>
      ) : (
        <>
          {!!entries.length && (
            <Card style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <T kind="heading">
                  {checked === entries.length
                    ? "All picked up"
                    : entries.length - checked + " to pick up"}
                </T>
                <T muted kind="label">
                  {checked} of {entries.length}
                </T>
              </Row>
              <View
                style={{
                  height: 7,
                  backgroundColor: c.border,
                  borderRadius: 4,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    height: 7,
                    width: `${(100 * checked) / entries.length}%`,
                    backgroundColor: c.primary,
                    borderRadius: 4,
                  }}
                />
              </View>
              {checked > 0 && (
                <Button onPress={() => setReview(true)}>Add to pantry</Button>
              )}
            </Card>
          )}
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
          {groups.map(({ title, rows }) => (
            <View key={title} style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <T kind="heading">{title}</T>
                <T kind="label" muted>
                  {rows.length}
                </T>
              </Row>
              <Card style={{ paddingVertical: 4, gap: 0 }}>
                {rows.map((i, index) => (
                  <View
                    key={i.id}
                    style={{
                      borderTopWidth: index ? 1 : 0,
                      borderColor: c.border,
                      paddingVertical: 3,
                    }}
                  >
                    <Row>
                      <View style={{ flex: 1 }}>
                        <Tap
                          onPress={() => update("PATCH", i).catch(report)}
                          label={
                            (i.checked
                              ? "Return to list · "
                              : "Mark as bought · ") + shoppingLabel(i)
                          }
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
                                textDecorationLine: i.checked
                                  ? "line-through"
                                  : "none",
                              }}
                            >
                              {shoppingLabel(i)}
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
                  </View>
                ))}
              </Card>
            </View>
          ))}
        </>
      )}
      {review && <Restock entries={entries} close={() => setReview(false)} />}
      {selected && (
        <Detail {...selected} close={() => setSelected(undefined)} />
      )}
    </>
  );
}
