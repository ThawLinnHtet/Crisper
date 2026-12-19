import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@crisper/ui";
import { api, Profile, Recipe, today } from "./api";
import { loadMeals, mealBook } from "./mealBook";
import { Detail } from "./Recipes";
import { Planner } from "./Planner";

export function MealCard({ user }: { user: Profile }) {
  const book = mealBook();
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
  return (
    <>
      <Button variant="secondary" onPress={() => setPlanning(true)}>
        Plan this week
      </Button>
      {selected ? (
        <Detail recipe={selected} close={() => setSelected(undefined)} />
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
