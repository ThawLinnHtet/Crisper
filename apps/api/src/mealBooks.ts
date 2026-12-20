import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { db, Signed } from "./auth";
import { dateAt, label } from "./domain";

const slot = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d\/(Breakfast|Lunch|Dinner)$/)
  .refine((k) => z.iso.date().safeParse(k.slice(0, 10)).success);
const event = z.object({ event: label, day: z.iso.date(), id: label });
const request = z.object({
  changes: z
    .array(
      z.object({ key: slot, from: label.nullable(), to: label.nullable() }),
    )
    .max(180),
  history: z.array(event).max(60),
});
type Log = z.infer<typeof event>[];
type Meals = Record<string, { id: string; title: string }>;

@Controller("meals")
export class MealBooks {
  @Post("sync") async sync(@Req() { user }: Signed, @Body() raw: unknown) {
    const { changes, history } = request.parse(raw);
    if (new Set(changes.map((c) => c.key)).size !== changes.length)
      throw new BadRequestException();
    const userId = user.id,
      today = dateAt(user.timezone);
    return db.$transaction(async (tx) => {
      // Lock the parent even on the first sync, before a book exists.
      if (changes.length || history.length)
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      const row = await tx.mealBook.findUnique({ where: { userId } });
      const meals: Meals = Object.fromEntries(
        Object.entries((row?.meals ?? {}) as Meals).filter(
          ([key]) => key.slice(0, 10) >= today,
        ),
      );
      const saved = (row?.history ?? []) as Log;
      const conflicts: string[] = [];
      if (!changes.length && !history.length)
        return { meals, history: saved, conflicts };
      const ids = new Set([
        ...changes.flatMap((c) => (c.to ? [c.to] : [])),
        ...history.map((h) => h.id),
      ]);
      const recipes = await tx.recipe.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, title: true },
      });
      const lookup = new Map(recipes.map((r) => [r.id, r]));
      if (ids.size !== recipes.length)
        throw new BadRequestException("Recipe unavailable.");
      for (const { key, from, to } of changes) {
        if (key.slice(0, 10) < today) continue;
        const existing = meals[key]?.id ?? null;
        if (existing === to) continue;
        if (existing !== from) {
          conflicts.push(key);
          continue;
        }
        if (to) meals[key] = lookup.get(to)!;
        else delete meals[key];
      }
      if (Object.keys(meals).length > 1100)
        throw new BadRequestException("Plan up to 1,100 meals at a time.");
      const known = new Set(saved.map((h) => h.event));
      const additions = history.filter((h) => {
        if (known.has(h.event)) return false;
        known.add(h.event);
        return true;
      });
      const merged = [...additions, ...saved]
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, 60);
      const data = { meals, history: merged };
      await tx.mealBook.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      return { ...data, conflicts };
    });
  }
}
