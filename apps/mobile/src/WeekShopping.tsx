import React, { useState } from "react";
import { View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Chip,
  Sheet,
  T,
  useMotion,
  Skeleton,
  Row,
  Tap,
} from "@crisper/ui";
import { api, report, shoppingLabel } from "./api";
import { mealBook } from "./mealBook";
import { slots, mealKey } from "./mealPlan";
import { pantry } from "./pantryStore";

type Result = {
  rows: { name: string; uses: number; quantity?: number; unit?: string }[];
  check?: string[];
  listed: number;
  skipped: number;
  count: number;
};
export function WeekShopping({
  days,
  close,
  shopping,
}: {
  days: string[];
  close: () => void;
  shopping: () => void;
}) {
  const client = useQueryClient(),
    { notify } = useMotion();
  const { meals, owner, conflicts } = mealBook();
  const plans = days.flatMap((day) =>
    slots.flatMap((slot) => {
      const r = meals[mealKey(day, slot)];
      return r ? [{ day, id: r.id }] : [];
    }),
  );
  const blocked =
    pantry((s) => !!s.writes.length) ||
    conflicts.some((k) => days.includes(k.slice(0, 10)));
  const [excluded, setExcluded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [servings, setServings] = useState(2);
  const query = useQuery({
    queryKey: ["shopping", "week", owner, plans, servings],
    queryFn: () => api<Result>("/shopping/week", "POST", { plans, servings }),
    enabled: !blocked && plans.length > 0,
    staleTime: 0,
  });
  const result = query.data;
  const selected =
    result?.rows.map((r) => r.name).filter((n) => !excluded.includes(n)) ?? [];
  async function add() {
    if (!selected.length || busy) return;
    setBusy(true);
    try {
      const { count } = await api<Result>("/shopping/week", "POST", {
        plans,
        servings,
        add: selected,
      });
      notify(
        count
          ? count + (count === 1 ? " grocery added" : " groceries added")
          : "List already up to date",
      );
      shopping();
      void client.invalidateQueries({ queryKey: ["shopping"] });
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Shop this week" close={close}>
      {!blocked && plans.length > 0 && (
        <Row style={{ justifyContent: "space-between", gap: 4 }}>
          <T kind="label" style={{ flex: 1 }}>
            Servings per meal
          </T>
          <Tap
            label="Fewer servings"
            disabled={busy || servings === 1}
            onPress={() => setServings(servings - 1)}
            style={{ alignItems: "center" }}
          >
            <T muted={servings === 1} kind="heading">
              −
            </T>
          </Tap>
          <T kind="heading">{servings}</T>
          <Tap
            label="More servings"
            disabled={busy || servings === 8}
            onPress={() => setServings(servings + 1)}
            style={{ alignItems: "center" }}
          >
            <T muted={servings === 8} kind="heading">
              +
            </T>
          </Tap>
        </Row>
      )}
      {blocked ? (
        <T>Sync pantry edits and resolve meal conflicts first.</T>
      ) : !plans.length ? (
        <T>Plan a meal to build a list.</T>
      ) : query.isError ? (
        <Button onPress={() => void query.refetch()}>
          Retry shopping list
        </Button>
      ) : !result || query.isFetching ? (
        <Skeleton rows={2} />
      ) : (
        <>
          <T kind="heading">
            {result.rows.length
              ? result.rows.length + " to review"
              : "Nothing new to add"}
          </T>
          <T muted>
            {plans.length - result.skipped} planned · {result.listed} already
            listed or in the basket. Amounts shown are what you still need after
            using pantry stock.
          </T>
          {!!result.skipped && (
            <T muted>
              {result.skipped} skipped due to dates, preferences or unavailable
              recipes.
            </T>
          )}
          {!!result.rows.length && (
            <Card style={{ gap: 4 }}>
              {result.rows.map(({ name, uses, quantity, unit }) => (
                <View key={name}>
                  <Chip
                    name={
                      shoppingLabel({ name, quantity, unit }) +
                      (uses > 1 ? " · " + uses + " meals" : "")
                    }
                    active={!excluded.includes(name)}
                    onPress={() =>
                      !busy &&
                      setExcluded(
                        excluded.includes(name)
                          ? excluded.filter((n) => n !== name)
                          : [...excluded, name],
                      )
                    }
                  />
                </View>
              ))}
            </Card>
          )}
          {!!result.check?.length && (
            <View style={{ gap: 4 }}>
              <T kind="label">Check amounts</T>
              <T muted kind="caption">
                {result.check.join(", ")}. Some recipes use flexible portions,
                or the pantry amount can’t be matched. Check these before
                shopping.
              </T>
            </View>
          )}
          {!!selected.length && (
            <Button busy={busy} onPress={() => void add()}>
              {"Add to shopping list · " + selected.length}
            </Button>
          )}
          <Button variant="secondary" onPress={shopping}>
            Open shopping list
          </Button>
        </>
      )}
      <Button variant="ghost" onPress={close}>
        Back to plan
      </Button>
    </Sheet>
  );
}
