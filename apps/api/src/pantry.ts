import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { db, Signed } from "./auth";

import { dateAt, draft, id, prepare } from "./domain";
@Controller("pantry")
export class Pantry {
  @Get() async list(
    @Req() { user }: Signed,
    @Query("status") status = "ACTIVE",
    @Query("nullableDates") nullableDates?: string,
  ) {
    const items = await db.item.findMany({
      where: {
        userId: user.id,
        status: z.enum(["ACTIVE", "USED", "DISCARDED"]).parse(status),
      },
      orderBy: { expiresAt: "asc" },
    });
    // Older APKs call localeCompare on the date and already accept empty strings.
    return nullableDates === "true"
      ? items
      : items.map((i) => ({ ...i, expiresAt: i.expiresAt ?? "" }));
  }
  @Post() async add(@Req() { user }: Signed, @Body() data: unknown) {
    const input = draft.extend({ id: id.optional() }).parse(data);
    const fields = {
      ...prepare(input, dateAt(user.timezone)),
      userId: user.id,
    };
    if (!input.id) return db.item.create({ data: fields });
    const item = await db.item.upsert({
      where: { id: input.id, userId: user.id },
      create: fields,
      update: {},
    });
    return item;
  }
  @Patch(":id") async edit(
    @Req() { user }: Signed,
    @Param("id") key: string,
    @Body() data: unknown,
  ) {
    const where = { userId: user.id, id: id.parse(key) };
    const item = await db.item.findUniqueOrThrow({ where });
    const merged = draft.parse({ ...item, ...draft.partial().parse(data) });
    return db.item.update({
      where,
      data: prepare(merged, dateAt(user.timezone, item.addedAt)),
    });
  }
  @Post(":id/use") use(
    @Req() { user }: Signed,
    @Param("id") key: string,
    @Body("status") status: string,
  ) {
    return db.item.update({
      where: { id: id.parse(key), userId: user.id },
      data: { status: z.enum(["USED", "DISCARDED"]).parse(status) },
    });
  }
  @Delete(":id") remove(@Req() { user }: Signed, @Param("id") key: string) {
    return db.item.deleteMany({
      where: { id: id.parse(key), userId: user.id },
    });
  }
}
