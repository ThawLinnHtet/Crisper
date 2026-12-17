import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { db, Signed } from "./auth";

import { id, label } from "./domain";
// Limit merging to spelling variants. Recipe aliases such as "oil" and
// "olive oil" are too broad for a shopping list.
export function shoppingKey(value: string) {
  return value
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
          data: { checked: false, recipeId: recipeId ?? null },
        });
      return { count: add.length + reopen.length };
    });
  }
  @Patch(":id") update(
    @Req() { user }: Signed,
    @Param("id") key: string,
    @Body() data: unknown,
  ) {
    return db.shopping.update({
      where: { userId: user.id, id: id.parse(key) },
      data: z
        .object({ name: label.optional(), checked: z.boolean().optional() })
        .parse(data),
    });
  }
  @Delete(":id") remove(@Req() { user }: Signed, @Param("id") key: string) {
    return db.shopping.deleteMany({
      where: { userId: user.id, id: id.parse(key) },
    });
  }
}
