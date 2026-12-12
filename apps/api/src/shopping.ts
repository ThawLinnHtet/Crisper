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
    return db.shopping.createMany({
      data: names.map((name) => ({ name, recipeId, userId: user.id })),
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
