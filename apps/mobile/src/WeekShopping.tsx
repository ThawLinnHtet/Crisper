import React, { useState } from "react";
import { View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Chip, Sheet, T, useMotion, Skeleton } from "@crisper/ui";
import { api, report } from "./api";
import { mealBook } from "./mealBook";
import { slots, mealKey } from "./mealPlan";
import { pantry } from "./pantryStore";

type Result = {
  rows: { name: string; uses: number }[];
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
  const query = useQuery({
    queryKey: ["shopping", "week", owner, plans],
    queryFn: () => api<Result>("/shopping/week", "POST", { plans }),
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
            Checked {plans.length - result.skipped} meals against pantry dates.{" "}
            {result.listed} already on the list or in the basket. Check
            quantities before shopping.
          </T>
          {!!result.skipped && (
            <T muted>
              {result.skipped} skipped due to dates, preferences or unavailable
              recipes.
            </T>
          )}
          {!!result.rows.length && (
            <Card style={{ gap: 4 }}>
              {result.rows.map(({ name, uses }) => (
                <View key={name}>
                  <Chip
                    name={name + (uses > 1 ? " · " + uses + " meals" : "")}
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
