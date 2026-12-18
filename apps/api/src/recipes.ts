import {
  BadRequestException,
  ConflictException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, Signed } from "./auth";

import { dateAt, id, label, rank, sortRanked } from "./domain";
@Controller("recipes")
export class Recipes {
  async ranked({ user }: Signed) {
    const today = dateAt(user.timezone);
    const [items, recipes, saved] = await Promise.all([
      db.item.findMany({
        where: {
          userId: user.id,
          status: "ACTIVE",
          OR: [{ expiresAt: null }, { expiresAt: { gte: today } }],
        },
      }),
      db.recipe.findMany(),
      db.saved.findMany({ where: { userId: user.id } }),
    ]);
    const savedIds = new Set(saved.map((s) => s.recipeId));
    const favorites = recipes.filter(
      (r) =>
        savedIds.has(r.id) && user.preferences.every((t) => r.tags.includes(t)),
    );
    return recipes
      .map((r) => ({
        ...rank(r, items, today, favorites),
        saved: savedIds.has(r.id),
      }))
      .sort(sortRanked);
  }
  @Get("suggestions") async suggestions(
    @Req() req: Signed,
    @Query() q: Record<string, string>,
  ) {
    const list = (await this.ranked(req)).filter(
      (r) =>
        (q.showAll === "true" || r.coverage >= 0.4) &&
        (q.expiringOnly !== "true" || r.expiring.length) &&
        req.user.preferences.every((t) => r.tags.includes(t)),
    );
    const offset = q.cursor ? list.findIndex((i) => i.id === q.cursor) + 1 : 0;
    return list.slice(
      offset,
      offset + z.coerce.number().min(1).max(100).default(60).parse(q.limit),
    );
  }
  @Get("saved") async saved(@Req() req: Signed) {
    return (await this.ranked(req)).filter((r) => r.saved);
  }
  @Get(":key") async detail(@Req() req: Signed, @Param("key") key: string) {
    const item = (await this.ranked(req)).find((r) => r.id === key);
    if (!item) throw new BadRequestException();
    return item;
  }
  @Post(":key/save") async save(
    @Req() { user }: Signed,
    @Param("key") recipeId: string,
  ) {
    const data = { userId: user.id, recipeId };
    return db.saved.upsert({
      where: { userId_recipeId: data },
      create: data,
      update: {},
    });
  }
  @Delete(":key/save") unsave(
    @Req() { user }: Signed,
    @Param("key") recipeId: string,
  ) {
    return db.saved.deleteMany({ where: { userId: user.id, recipeId } });
  }
  @Post(":key/consume") async consume(
    @Req() req: Signed,
    @Param("key") key: string,
    @Body("items") raw: unknown,
  ) {
    const amount = z.number().positive().max(100000).nullable();
    const entries = z
      .array(
        z
          .object({
            id,
            name: label,
            unit: label.nullable(),
            quantity: amount,
            used: amount,
            expiresAt: z.iso.date().nullable(),
          })
          .refine(
            (i) =>
              i.quantity === null
                ? i.used === null
                : i.used !== null && i.used <= i.quantity,
            "Check the amount used.",
          ),
      )
      .min(1)
      .max(50)
      .parse(raw);
    if (new Set(entries.map((i) => i.id)).size !== entries.length)
      throw new BadRequestException();
    const recipe = await this.detail(req, key);
    const eligible = new Set(
      [...recipe.have, ...recipe.swaps.map((s) => s.item)].map((i) => i.id),
    );
    const changed = () =>
      new ConflictException(
        "Your pantry changed. Reopen this recipe to review the amounts.",
      );
    const today = dateAt(req.user.timezone);
    return db.$transaction(async (tx) => {
      // Compare with the quantities shown when cooking started. Even if a
      // response was lost, replaying a partial use cannot subtract it twice.
      for (const { used, ...entry } of entries.sort((a, b) =>
        a.id.localeCompare(b.id),
      )) {
        if (!eligible.has(entry.id)) throw changed();
        const remaining =
          entry.quantity === null || used === null
            ? 0
            : new Prisma.Decimal(entry.quantity).minus(used).toNumber();
        if (remaining === entry.quantity)
          throw new BadRequestException("Amount is too small.");
        const result = await tx.item.updateMany({
          where: { ...entry, userId: req.user.id, status: "ACTIVE" },
          data:
            remaining > 0
              ? { quantity: remaining }
              : { status: "USED", resolvedOn: today },
        });
        if (result.count !== 1) throw changed();
      }
      return { count: entries.length };
    });
  }
  @Post(":key/cooked") async cooked(
    @Req() req: Signed,
    @Param("key") key: string,
    @Body("ids") raw: string[],
  ) {
    const ids = z.array(id).max(50).parse(raw),
      recipe = await this.detail(req, key);
    const eligible = [...recipe.have, ...recipe.swaps.map((s) => s.item)];
    if (!ids.every((key) => eligible.some((i) => i.id === key)))
      throw new BadRequestException();
    return db.item.updateMany({
      where: {
        userId: req.user.id,
        id: { in: ids },
        status: "ACTIVE",
        OR: [
          { expiresAt: null },
          { expiresAt: { gte: dateAt(req.user.timezone) } },
        ],
      },
      data: { status: "USED", resolvedOn: dateAt(req.user.timezone) },
    });
  }
}
