import {
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from "@nestjs/common";

import { db, open } from "./auth";
import { sweep } from "./scans";
import { hasAccess } from "./invitations";
import { dateAt, diff, id, after } from "./domain";
@Controller("internal/jobs")
export class Jobs {
  @open() @Post("expiry-check") async run(
    @Headers("x-job-secret") secret: string,
  ) {
    if (!secret || secret !== process.env.JOB_SECRET)
      throw new UnauthorizedException();
    await sweep();
    const users = await db.user.findMany({
      where: { notifyHour: { not: null }, devices: { some: {} } },
      include: { devices: true },
    });
    let sent = 0;
    for (const user of users) {
      if (!hasAccess(user.email)) continue;
      const now = new Date(),
        today = dateAt(user.timezone, now);
      const hour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: user.timezone,
          hourCycle: "h23",
          hour: "2-digit",
        }).format(now),
      );
      if (hour < user.notifyHour! || user.lastNotifiedOn === today) continue;
      const items = await db.item.findMany({
        where: {
          userId: user.id,
          status: "ACTIVE",
          expiresAt: { gte: today, lte: after(today, 2) },
        },
        orderBy: { expiresAt: "asc" },
      });
      if (!items[0]?.expiresAt) continue;
      const claimed = await db.user.updateMany({
        where: { id: user.id, lastNotifiedOn: user.lastNotifiedOn },
        data: { lastNotifiedOn: today },
      });
      if (!claimed.count) continue;
      const when = ["today", "tomorrow", "in two days"][
        diff(items[0].expiresAt, today)
      ];
      const body =
        items.length === 1
          ? items[0].name + " expires " + when + ". Find a recipe."
          : items.length +
            " items expire soon, including " +
            items[0].name +
            ".";
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.EXPO_ACCESS_TOKEN
            ? { Authorization: "Bearer " + process.env.EXPO_ACCESS_TOKEN }
            : {}),
        },
        body: JSON.stringify(
          user.devices.map((d) => ({
            to: d.token,
            title: "Use what you have",
            body,
            data: { expiringOnly: true },
          })),
        ),
      });
      if (!response.ok) continue;
      const result = await response.json();
      for (const [i, ticket] of result.data.entries()) {
        if (ticket.details?.error === "DeviceNotRegistered")
          await db.device.deleteMany({
            where: { token: user.devices[i].token, userId: user.id },
          });
        if (ticket.status === "ok") sent++;
      }
    }
    return { sent };
  }
}
