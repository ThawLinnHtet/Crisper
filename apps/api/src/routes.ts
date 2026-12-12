import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";
import { db, open, Signed, managed } from "./auth";
import { cleanup, sweep } from "./scans";
import {
  dateAt,
  diff,
  draft,
  id,
  label,
  prepare,
  publicUser,
  rank,
  sortRanked,
  after,
} from "./domain";
const prefs = z.object({
  name: label.nullable().optional(),
  timezone: z
    .string()
    .refine((v) => {
      try {
        dateAt(v);
        return true;
      } catch {
        return false;
      }
    })
    .optional(),
  notifyHour: z.number().int().min(0).max(23).nullable().optional(),
  preferences: z
    .array(z.enum(["Vegetarian", "Vegan", "Dairy-free", "Gluten-free"]))
    .max(4)
    .optional(),
});
@Controller()
export class Account {
  @open() @Get("health") health() {
    return { ok: true };
  }
  @Get("me") me(@Req() { user }: Signed) {
    return publicUser(user);
  }
  @Patch("me") async patch(@Req() { user }: Signed, @Body() data: unknown) {
    return publicUser(
      await db.user.update({ where: { id: user.id }, data: prefs.parse(data) }),
    );
  }
  @Delete("me") async remove(@Req() { user }: Signed) {
    const scans = await db.scan.findMany({ where: { userId: user.id } });
    for (const scan of scans) if (scan.imageKey) await cleanup(scan.imageKey);
    await db.$transaction(async (tx) => {
      await tx.user.delete({ where: { id: user.id } });
      if (managed() && user.neonId) {
        const count =
          await tx.$executeRaw`DELETE FROM neon_auth."user" WHERE id::text = ${user.neonId}`;
        if (count !== 1)
          throw new HttpException("Could not delete the linked account.", 502);
      }
    });
    return { ok: true };
  }
  @Post("devices") register(
    @Req() { user }: Signed,
    @Body("token") value: string,
  ) {
    const token = z
      .string()
      .max(250)
      .regex(/^(Exponent|Expo)PushToken\[[a-zA-Z0-9_-]+\]$/)
      .parse(value);
    return db.device.upsert({
      where: { token },
      create: { userId: user.id, token },
      update: { userId: user.id },
      select: { userId: true },
    });
  }
  @Delete("devices/:token") revoke(
    @Req() { user }: Signed,
    @Param("token") token: string,
  ) {
    return db.device.deleteMany({ where: { userId: user.id, token } });
  }
}
