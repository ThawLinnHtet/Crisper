import "dotenv/config";

import { dishes } from "@crisper/food";
// Each technique serves two. The first ingredient names the dish.
const methods = [
  [
    "omelette",
    "egg",
    12,
    "Beat four eggs with a pinch of salt.",
    "Chop a cup of the filling and soften it in a little oil in a small pan.",
    "Pour in the eggs. Lift the edges as they set, then fold once cooked through.",
    "Spinach,tomato|Mushroom,spring onion|Tomato,basil|Potato,onion|Capsicum,cheddar|Kale,garlic",
  ],
  [
    "fried rice",
    "cooked rice",
    15,
    "Break up two cups of cooked rice.",
    "Finely dice a cup of the vegetables. Stir-fry them in a spoonful of oil until tender.",
    "Add the rice and salt. Toss over high heat until steaming throughout.",
    "Carrot,peas|Cabbage,garlic|Mushroom,spinach|Corn,spring onion|Broccoli,tofu|Capsicum,onion",
  ],
  [
    "toast",
    "bread",
    10,
    "Toast four slices of bread until the edges are crisp.",
    "Chop the toppings and season with salt and pepper.",
    "Pile half a cup of topping onto each slice and finish with a drizzle of oil.",
    "Avocado,tomato|Cucumber,cream cheese|Tomato,basil|Apple,peanut butter|Radish,avocado|Pear,ricotta",
  ],
  [
    "soup",
    "potato",
    30,
    "Dice two potatoes and two cups of vegetables.",
    "Sweat the vegetables in a spoonful of oil. Add potatoes, three cups of water and salt.",
    "Simmer until tender, about 20 minutes. Mash lightly and season with pepper.",
    "Leek,onion|Carrot,ginger|Broccoli,garlic|Cauliflower,cumin|Pumpkin,celery|Cabbage,tomato",
  ],
  [
    "chopped salad",
    "cucumber",
    10,
    "Dice one cucumber and slice a handful of each topping.",
    "Whisk a spoonful of oil with salt and cracked pepper.",
    "Toss together and let the flavors settle for five minutes.",
    "Tomato,feta|Avocado,corn|Cabbage,carrot|Radish,mint|Mango,onion|Apple,celery",
  ],
  [
    "pasta",
    "pasta",
    20,
    "Boil 180 g pasta in salted water until tender. Save half a cup of cooking water.",
    "Slice and sauté a cup of the other ingredients in oil until soft.",
    "Toss with drained pasta and enough cooking water to coat the strands.",
    "Tomato,garlic|Mushroom,kale|Zucchini,basil|Spinach,ricotta|Peas,mint|Broccoli,lemon",
  ],
  [
    "smoothie",
    "banana",
    5,
    "Peel two ripe bananas and cut into chunks.",
    "Add a handful of each remaining ingredient and half a cup of cold water.",
    "Blend until smooth. Divide between two glasses.",
    "Mango,yogurt|Blueberry,oats|Strawberry,milk|Apple,spinach|Peach,raspberry|Pineapple,mint",
  ],
  [
    "chickpea skillet",
    "canned chickpeas",
    18,
    "Drain a can of chickpeas. Chop a cup of vegetables.",
    "Sauté the vegetables with salt and oil until tender.",
    "Stir in chickpeas and a splash of water. Cover and simmer five minutes.",
    "Spinach,garlic|Carrot,cumin|Tomato,onion|Kale,lemon|Zucchini,capsicum|Eggplant,tomato",
  ],
  [
    "tofu stir-fry",
    "tofu",
    20,
    "Pat 250 g firm tofu dry, cube it and brown it in oil. Set aside.",
    "Slice two cups of vegetables and stir-fry until crisp and tender.",
    "Return tofu to the pan. Season with salt and toss together for two minutes.",
    "Broccoli,ginger|Cabbage,spring onion|Mushroom,garlic|Carrot,peas|Cauliflower,chili|Corn,capsicum",
  ],
  [
    "wraps",
    "tortilla",
    15,
    "Warm four small tortillas in a dry pan.",
    "Finely slice two cups of the fillings and toss with a little oil and salt.",
    "Divide between tortillas, tuck in the sides and roll tightly.",
    "Avocado,lettuce,tomato|Cabbage,carrot,hummus|Cucumber,feta,mint|Spinach,cheddar,apple|Tomato,canned beans,corn|Lettuce,canned tuna,cucumber",
  ],
] as const;
const originals = methods.flatMap(
  ([kind, base, timeMinutes, a, b, c, variants]) =>
    variants.split("|").map((v) => {
      const [first, ...others] = v.split(",");
      const ingredients = [first.toLowerCase(), ...others, base],
        joined = ingredients.join(",");
      const tags = [];
      if (!/tuna/.test(joined)) tags.push("Vegetarian");
      if (!/cheese|cheddar|milk|yogurt|ricotta|feta/.test(joined)) {
        tags.push("Dairy-free");
        if (tags.includes("Vegetarian") && !ingredients.includes("egg"))
          tags.push("Vegan");
      }
      if (!/bread|pasta|tortilla|oats/.test(joined)) tags.push("Gluten-free");
      return {
        id: (first + "-" + kind).toLowerCase().replaceAll(" ", "-"),
        title: first + " " + kind,
        servings: 2,
        timeMinutes,
        ingredients,
        tags,
        steps: [a, b, c],
      };
    }),
);
export const myanmarRecipes = dishes.map(
  ({ id, title, timeMinutes, ingredients, tags, steps }) => ({
    id,
    title,
    timeMinutes,
    ingredients,
    tags,
    steps,
    servings: 2,
  }),
);
export const recipes = [...originals, ...myanmarRecipes];
async function seed() {
  const { db } = await import("./auth.js");
  try {
    await db.$transaction(
      recipes.map((recipe) =>
        db.recipe.upsert({
          where: { id: recipe.id },
          create: recipe,
          update: recipe,
        }),
      ),
    );
    console.log("Seeded " + recipes.length + " recipes");
  } finally {
    await db.$disconnect();
  }
}
if (require.main === module) void seed();
