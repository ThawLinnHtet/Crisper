import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { ingredient } from "@crisper/food";
import { db, Signed } from "./auth";
import { weekNeeds } from "./weeklyAmounts";

import { dateAt, draft, id, label, prepare } from "./domain";
// Limit merging to spelling variants. Recipe aliases such as "oil" and
// "olive oil" are too broad for a shopping list.
export function shoppingKey(value: string) {
  return ingredient(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\b(tomato|potato)es$/, "$1")
    .replace(/\b(strawberr|blueberr|raspberr)ies$/, "$1y")
    .replace(
      /\b(egg|onion|carrot|apple|banana|pear|cucumber|avocado|mushroom|pepper|lemon|lime|tortilla|orange)s$/,
      "$1",
    );
}
@Controller("shopping")
export class Shopping {
  @Get() list(@Req() { user }: Signed) {
    return db.shopping.findMany({
      where: { userId: user.id },
      orderBy: [{ checked: "asc" }, { name: "asc" }],
    });
  }
  @Post() add(@Req() { user }: Signed, @Body() data: unknown) {
    const { names, recipeId } = z
      .object({
        names: z.array(label).min(1).max(50),
        recipeId: label.optional(),
      })
      .parse(data);
    const userId = user.id;
    return db.$transaction(async (tx) => {
      // Serialize additions per owner, including simultaneous recipe requests.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      const existing = await tx.shopping.findMany({
        where: { userId },
        orderBy: { checked: "asc" },
      });
      const unique = new Map(names.map((name) => [shoppingKey(name), name]));
      const add: string[] = [],
        reopen: string[] = [];
      for (const [key, name] of unique) {
        const found = existing.find((row) => shoppingKey(row.name) === key);
        if (!found) add.push(name);
        else if (found.checked) reopen.push(found.id);
      }
      if (add.length)
        await tx.shopping.createMany({
          data: add.map((name) => ({ name, recipeId, userId })),
        });
      if (reopen.length)
        await tx.shopping.updateMany({
          where: { userId, id: { in: reopen } },
          data: {
            checked: false,
            recipeId: recipeId ?? null,
            quantity: null,
            unit: null,
          },
        });
      return { count: add.length + reopen.length };
    });
  }
  @Post("week") week(@Req() { user }: Signed, @Body() data: unknown) {
    const { plans, add, servings } = z
      .object({
        servings: z.number().int().min(1).max(8).default(2),
        plans: z
          .array(z.object({ day: z.iso.date(), id: label }))
          .min(1)
          .max(21),
        add: z.array(label).min(1).max(100).optional(),
      })
      .parse(data);
    const userId = user.id,
      today = dateAt(user.timezone);
    return db.$transaction(async (tx) => {
      if (add)
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      const recipes = await tx.recipe.findMany({
        where: { id: { in: plans.map((p) => p.id) } },
        select: { id: true, tags: true, ingredients: true, servings: true },
      });
      const stock = await tx.item.findMany({
        where: { userId, status: "ACTIVE" },
        select: {
          normalizedName: true,
          expiresAt: true,
          quantity: true,
          unit: true,
        },
      });
      const listed = await tx.shopping.findMany({
        where: { userId },
        select: { name: true },
      });
      const onList = new Set(listed.map((i) => shoppingKey(i.name)));
      const eligible = [];
      let skipped = 0;
      for (const plan of plans) {
        const recipe = recipes.find((r) => r.id === plan.id);
        if (
          plan.day < today ||
          !recipe ||
          !user.preferences.every((t) => recipe.tags.includes(t))
        ) {
          skipped++;
          continue;
        }
        eligible.push({ day: plan.day, recipe });
      }
      const { rows: missing, check } = weekNeeds(eligible, stock, servings);
      const rows = missing.filter((row) => !onList.has(shoppingKey(row.name)));
      // Recheck the pantry and basket when confirming. Only insert names the
      // shopper actually reviewed, even if more ingredients are now missing.
      const selected = rows.filter((r) => add?.includes(r.name));
      if (selected.length)
        await tx.shopping.createMany({
          data: selected.map(({ name, quantity, unit }) => ({
            userId,
            name,
            quantity,
            unit,
          })),
        });
      return {
        rows,
        skipped,
        check,
        listed: missing.length - rows.length,
        count: selected.length,
      };
    });
  }
  @Post("restock") restock(
    @Req() { user }: Signed,
    @Body("items") raw: unknown,
  ) {
    const items = z
      .array(draft.extend({ id, originalName: label }))
      .min(1)
      .max(50)
      .parse(raw);
    const today = dateAt(user.timezone);
    return db.$transaction(async (tx) => {
      // Claim the exact checked rows before creating any batches. A stale or
      // repeated request rolls the whole operation back.
      const removed = await tx.shopping.deleteMany({
        where: {
          userId: user.id,
          checked: true,
          OR: items.map(({ id, originalName }) => ({ id, name: originalName })),
        },
      });
      if (removed.count !== items.length)
        throw new ConflictException(
          "Basket changed. Close this review and check the list again.",
        );
      return tx.item.createMany({
        data: items.map(({ id: _id, originalName: _name, ...entry }) => ({
          ...prepare(entry, today),
          userId: user.id,
        })),
      });
    });
  }
  @Patch(":id") update(
    @Req() { user }: Signed,
    @Param("id") key: string,
    @Body() data: unknown,
  ) {
    const patch = z
      .object({ name: label.optional(), checked: z.boolean().optional() })
      .parse(data);
    return db.shopping.update({
      where: { userId: user.id, id: id.parse(key) },
      data: patch.name ? { ...patch, quantity: null, unit: null } : patch,
    });
  }
  @Delete(":id") remove(@Req() { user }: Signed, @Param("id") key: string) {
    return db.shopping.deleteMany({
      where: { userId: user.id, id: id.parse(key) },
    });
  }
}
