import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../src/app";
import { digest, Handoffs, db } from "../src/auth";
import { after, dateAt, normalize, shelf } from "../src/domain";
import { recipes } from "../src/seed";
import { parseDetections } from "../src/scans";

test("Groq object and array responses use the same detection validation", () => {
  const item = { name: "Tomato", confidence: 0.95, quantity: 3 };
  for (const wrap of [
    (items: unknown[]) => items,
    (items: unknown[]) => ({ items }),
  ]) {
    const parse = (items: unknown[]) =>
      parseDetections(JSON.stringify(wrap(items)));
    assert.deepEqual(parse([item]), [item]);
    assert.throws(() => parse([{ ...item, confidence: 2 }]));
    assert.throws(() => parse(Array(25).fill(item)));
  }
  assert.throws(() => parseDetections("{}"));
});
test("canonical names, defaults, timezones and original seed coverage", () => {
  assert.equal(normalize(" Tomatoes "), "tomato");
  assert.equal(normalize("Scallions"), "spring onion");
  assert.equal(shelf("Eggs"), 21);
  assert.equal(
    dateAt("Asia/Yangon", new Date("2026-01-01T18:00Z")),
    "2026-01-02",
  );
  assert.equal(new Set(recipes.map((r) => r.id)).size, 60);
});
test("mobile handoff requires proof and cannot be replayed", () => {
  const pending = new Handoffs();
  const key = pending.create("id", "test@example.org", digest("secret"));
  assert.throws(() => pending.consume(key, "wrong"));
  assert.equal(pending.consume(key, "secret").subject, "id");
  assert.throws(() => pending.consume(key, "secret"));
});
test(
  "local Postgres journey and ownership boundaries",
  {
    skip:
      process.env.AUTH_MODE !== "local" ||
      process.env.VISION_PROVIDER !== "demo",
  },
  async () => {
    const app = await createApp();
    await app.init();
    const client = request(app.getHttpServer()),
      password = "test-" + randomUUID();
    const credentials = { email: randomUUID() + "@example.org", password };
    const otherEmail = randomUUID() + "@example.org";
    try {
      await client.get("/v1/me").expect(401);
      const original = (
        await client.post("/v1/auth/register").send(credentials).expect(201)
      ).body;
      const login = (
        await client.post("/v1/auth/login").send(credentials).expect(201)
      ).body;
      const other = (
        await client
          .post("/v1/auth/register")
          .send({ email: otherEmail, password })
          .expect(201)
      ).body;
      const refreshed = (
        await client
          .post("/v1/auth/refresh")
          .send({ refresh: login.refresh })
          .expect(201)
      ).body;
      await client
        .post("/v1/auth/refresh")
        .send({ refresh: login.refresh })
        .expect(401);
      const auth = { Authorization: "Bearer " + refreshed.access };
      const post = (p: string, body: object) =>
        client
          .post("/v1/" + p)
          .set(auth)
          .send(body)
          .expect(201);
      const get = (p: string) =>
        client
          .get("/v1/" + p)
          .set(auth)
          .expect(200);
      const today = dateAt("UTC");
      const item = {
        name: "Eggs",
        id: randomUUID(),
        expiresAt: after(today, -1),
      };
      await post("pantry", item);
      await post("pantry", item);
      assert.equal((await get("pantry")).body.length, 1);
      await client
        .delete("/v1/pantry/" + item.id)
        .set("Authorization", "Bearer " + other.access)
        .expect(200, { count: 0 });
      assert.equal((await get("recipes/spinach-omelette")).body.have.length, 0);
      await client
        .patch("/v1/pantry/" + item.id)
        .set(auth)
        .send({ expiresAt: today })
        .expect(200);
      const { imageKey } = (await post("scans/upload-url", { size: 3 })).body;
      await client
        .put("/v1/scans/image/" + imageKey)
        .set(auth)
        .type("image/jpeg")
        .send(Buffer.from([255, 216, 255]))
        .expect(200);
      const { scanId } = (await post("scans", { imageKey })).body;
      await new Promise((r) => setTimeout(r, 1200));
      assert.equal((await get("scans/" + scanId)).body.status, "DONE");
      assert.equal((await get("pantry")).body.length, 1);
      const confirm = () =>
        post("scans/" + scanId + "/confirm", { items: [{ name: "Spinach" }] });
      await Promise.all([confirm(), confirm()]);
      assert.equal((await get("pantry")).body.length, 2);
      const recipe = (
        await get("recipes/suggestions?expiringOnly=true")
      ).body.find((r: any) => r.id === "spinach-omelette");
      assert.equal(recipe.coverage, 2 / 3);
      await post("recipes/" + recipe.id + "/save", {});
      assert.equal((await get("recipes/saved")).body.length, 1);
      await post("shopping", { names: recipe.need });
      assert.equal((await get("shopping")).body[0].name, "tomato");
      await post("recipes/" + recipe.id + "/cooked", { ids: [item.id] });
      assert.equal((await get("pantry")).body.length, 1);
      await client
        .patch("/v1/me")
        .set(auth)
        .send({ preferences: ["Vegan"] })
        .expect(200);
      assert.ok(
        (await get("recipes/suggestions?showAll=true")).body.every((r: any) =>
          r.tags.includes("Vegan"),
        ),
      );
      await client.post("/v1/internal/jobs/expiry-check").expect(401);
      await post("auth/logout", { refresh: original.refresh });
      await client.delete("/v1/me").set(auth).expect(200);
      await client.get("/v1/me").set(auth).expect(401);
    } finally {
      await db.user.deleteMany({
        where: { email: { in: [credentials.email, otherEmail] } },
      });
      await db.$disconnect();
      await app.close();
    }
  },
);
