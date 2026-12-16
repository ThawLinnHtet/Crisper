import {
  BadRequestException,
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
import { db, Signed } from "./auth";

import { dateAt, id, rank, sortRanked } from "./domain";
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
