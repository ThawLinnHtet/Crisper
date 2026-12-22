import {
  Body,
  Controller,
  ConflictException,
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

import { summarize } from "./insights";
import { after, dateAt, draft, id, prepare } from "./domain";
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
  @Get("insights") async insights(@Req() { user }: Signed) {
    const today = dateAt(user.timezone),
      userId = user.id;
    const [rows, lifetimeUsed, undated] = await db.$transaction([
      db.item.findMany({
        where: {
          userId,
          status: { in: ["USED", "DISCARDED"] },
          resolvedOn: { gte: after(today, -59), lte: today },
        },
        select: { status: true, normalizedName: true, resolvedOn: true },
      }),
      db.item.count({ where: { userId, status: "USED" } }),
      db.item.count({
        where: {
          userId,
          status: { in: ["USED", "DISCARDED"] },
          resolvedOn: null,
        },
      }),
    ]);
    return {
      week: summarize(rows, today, 7),
      month: summarize(rows, today, 30),
      lifetimeUsed,
      undated,
    };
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
    const where = {
      userId: user.id,
      id: id.parse(key),
      status: "ACTIVE" as const,
    };
    const item = await db.item.findUniqueOrThrow({ where });
    // A date reviewed offline must not overwrite a newer date or restore a
    // quantity that was already used while the phone was disconnected.
    if (data && typeof data === "object" && "previousExpiry" in data) {
      const { previousExpiry, expiresAt } = z
        .object({
          previousExpiry: z.iso.date().nullable(),
          expiresAt: z.iso.date().nullable(),
        })
        .strict()
        .parse(data);
      const { shelfLifeDays } = prepare(
        { name: item.name, expiresAt },
        dateAt(user.timezone, item.addedAt),
      );
      const result = await db.item.updateMany({
        where: { ...where, OR: [{ expiresAt: previousExpiry }, { expiresAt }] },
        data: { expiresAt, shelfLifeDays },
      });
      if (!result.count)
        throw new ConflictException(
          "Expiry date changed. Refresh this item and review it again.",
        );
      return db.item.findUniqueOrThrow({ where });
    }
    const merged = draft.parse({ ...item, ...draft.partial().parse(data) });
    return db.item.update({
      where,
      data: prepare(merged, dateAt(user.timezone, item.addedAt)),
    });
  }
  @Post(":id/use") async use(
    @Req() { user }: Signed,
    @Param("id") key: string,
    @Body("status") raw: string,
    @Body("resolvedOn") recorded?: string,
  ) {
    const where = { id: id.parse(key), userId: user.id };
    const status = z.enum(["USED", "DISCARDED"]).parse(raw);
    const today = dateAt(user.timezone);
    const day = z.iso.date().optional().parse(recorded);
    const resolvedOn = day && day < today ? day : today;
    return db.$transaction(async (tx) => {
      await tx.item.updateMany({
        where: { ...where, status: "ACTIVE" },
        data: { status, resolvedOn },
      });
      const item = await tx.item.findUniqueOrThrow({ where });
      if (item.status !== status)
        throw new ConflictException(
          "This item was already marked differently.",
        );
      return item;
    });
  }
  @Delete(":id") remove(@Req() { user }: Signed, @Param("id") key: string) {
    return db.item.deleteMany({
      where: { id: id.parse(key), userId: user.id },
    });
  }
}
