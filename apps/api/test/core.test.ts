import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../src/app";
import { db } from "../src/auth";
import { after, dateAt, draft, normalize, prepare } from "../src/domain";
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
test("a malformed detection does not hide valid groceries in the same photo", () => {
  const items = parseDetections(
    JSON.stringify([
      { name: "Unidentified jar", confidence: 0.3 },
      { name: "Pear", confidence: 0.9, quantity: -1, box: [1, 1, 0, 0] },
      { name: "", confidence: 0.9 },
      { name: "Apple", confidence: 0.65 },
    ]),
  );
  assert.deepEqual(
    items.map((item) => item.name),
    ["Pear", "Apple"],
  );
  assert.equal(items[0].box, undefined);
  assert.equal(items[0].quantity, undefined);
  assert.equal(items[1].needsReview, true);
});
test("review merges aliases, drops conflicting counts and never invents a date", () => {
  const results = parseDetections(
    JSON.stringify({
      items: [
        { name: "Tomatoes", confidence: 0.7, quantity: 2 },
        {
          name: "Tomato",
          confidence: 0.93,
          quantity: 3,
          expiresAt: "2027-01-01",
        },
        {
          name: "Eggs",
          confidence: 0.9,
          quantity: 6,
          expiryLabel: "EXP 2027-01-02",
        },
        { name: "Juice", confidence: 0.9, expiryLabel: "MFG 2026-12-12" },
        { name: "Milk", confidence: 0.9, expiryLabel: "EXP 03/04/26" },
        { name: "Cheese", confidence: 0.9, expiryLabel: "Use by 2026-02-30" },
        {
          name: "Bread",
          confidence: 0.9,
          expiryLabel: "Best before 2027-03-02",
        },
        { name: "Unknown", confidence: 0.2 },
      ],
    }),
  );
  assert.equal(results.length, 6);
  assert.equal(results[0].name, "Tomato");
  assert.equal(results[0].quantity, undefined);
  assert.equal(results[0].needsReview, true);
  assert.equal(results[1].quantity, 6);
  assert.equal(results[1].suggestedExpiry, "2027-01-02");
  for (const [index, result] of results.entries()) {
    if (index !== 1) assert.equal(result.suggestedExpiry, undefined);
    assert.equal(prepare(draft.parse(result), "2026-12-14").expiresAt, null);
  }
});
test("unknown expiry stays unknown even for familiar or confident detections", () => {
  assert.equal(prepare({ name: "Jar" }, "2026-12-14").expiresAt, null);
  for (const name of ["Dragon fruit", "Eggs", "Spinach"]) {
    for (const confidence of [0.3, 0.99]) {
      const [item] = parseDetections(JSON.stringify([{ name, confidence }]));
      const saved = prepare(draft.parse(item), "2026-12-14");
      assert.equal(saved.expiresAt, null);
      assert.equal(saved.shelfLifeDays, null);
    }
  }
  const dated = prepare(
    { name: "Eggs", expiresAt: "2026-12-20" },
    "2026-12-14",
  );
  assert.equal(dated.shelfLifeDays, 6);
  assert.equal(
    prepare(draft.parse({ ...dated, expiresAt: null }), "2026-12-14").expiresAt,
    null,
  );
});
test("canonical names, timezones and original seed coverage", () => {
  assert.equal(normalize(" Tomatoes "), "tomato");
  assert.equal(normalize("Scallions"), "spring onion");
  assert.equal(
    dateAt("Asia/Yangon", new Date("2026-01-01T18:00Z")),
    "2026-01-02",
  );
  assert.equal(new Set(recipes.map((r) => r.id)).size, 60);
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
      const dateEdit = (
        previousExpiry: string | null,
        expiresAt: string | null,
      ) =>
        client
          .patch("/v1/pantry/" + item.id)
          .set(auth)
          .send({ previousExpiry, expiresAt });
      await dateEdit(item.expiresAt, null).expect(200);
      await dateEdit(item.expiresAt, null).expect(200);
      await dateEdit(item.expiresAt, after(today, 3)).expect(409);
      const dated = await dateEdit(null, today).expect(200);
      assert.equal(dated.body.name, "Eggs");
      assert.equal(dated.body.id, item.id);
      assert.equal((await get("pantry")).body.length, 1);
      const dateUpload = (await post("scans/upload-url", { size: 3 })).body;
      await client
        .put("/v1/scans/image/" + dateUpload.imageKey)
        .set(auth)
        .type("image/jpeg")
        .send(Buffer.from([255, 216, 255]))
        .expect(200);
      const dateJob = (
        await post("scans", { imageKey: dateUpload.imageKey, dateOnly: true })
      ).body;
      await new Promise((r) => setTimeout(r, 1200));
      const expiry = (await get("scans/" + dateJob.scanId)).body;
      assert.equal(expiry.result[0].suggestedExpiry, "2027-12-21");
      assert.equal(expiry.confirmedAt, null);
      const originalBatch = (await get("pantry")).body;
      assert.equal(originalBatch.length, 1);
      assert.equal(originalBatch[0].expiresAt, today);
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
      const scan = (await get("scans/" + scanId)).body;
      assert.equal(scan.status, "DONE");
      assert.ok(scan.result.every((i: any) => i.shelfLifeDays == null));
      assert.equal((await get("pantry")).body.length, 1);
      const confirm = () =>
        post("scans/" + scanId + "/confirm", { items: [{ name: "Spinach" }] });
      const [confirmed] = await Promise.all([confirm(), confirm()]);
      const spinach = confirmed.body[0];
      assert.equal(spinach.expiresAt, null);
      assert.equal(spinach.shelfLifeDays, null);
      const pantry = (await get("pantry?nullableDates=true")).body;
      assert.equal(
        pantry.find((i: any) => i.id === spinach.id).expiresAt,
        null,
      );
      assert.equal(
        (await get("pantry")).body.find((i: any) => i.id === spinach.id)
          .expiresAt,
        "",
      );
      assert.equal((await get("pantry")).body.length, 2);
      const recipe = (
        await get("recipes/suggestions?expiringOnly=true")
      ).body.find((r: any) => r.id === "spinach-omelette");
      assert.equal(recipe.coverage, 2 / 3);
      assert.deepEqual(recipe.expiring, ["Eggs"]);
      const edit = (expiresAt: string | null) =>
        client
          .patch("/v1/pantry/" + spinach.id)
          .set(auth)
          .send({ expiresAt })
          .expect(200);
      assert.equal((await edit(today)).body.expiresAt, today);
      assert.equal((await edit(null)).body.expiresAt, null);
      await post("recipes/" + recipe.id + "/save", {});
      assert.equal((await get("recipes/saved")).body.length, 1);
      await post("shopping", { names: recipe.need });
      assert.equal((await get("shopping")).body[0].name, "tomato");
      const tomato = (await get("shopping")).body[0];
      assert.equal(
        (await post("shopping", { names: [" Tomatoes ", "tomato"] })).body
          .count,
        0,
      );
      await client
        .patch("/v1/shopping/" + tomato.id)
        .set(auth)
        .send({ checked: true })
        .expect(200);
      await post("shopping", { names: ["Tomatoes"] });
      assert.equal((await get("shopping")).body[0].checked, false);
      await Promise.all([
        post("shopping", { names: ["Carrots", "olive oil"] }),
        post("shopping", { names: ["carrot", "oil"] }),
      ]);
      assert.equal((await get("shopping")).body.length, 4);
      await client
        .post("/v1/shopping")
        .set("Authorization", "Bearer " + other.access)
        .send({ names: ["Tomatoes"] })
        .expect(201, { count: 1 });
      const similar = (await get("recipes/tomato-omelette")).body;
      assert.equal(similar.inspiredBy, recipe.title);
      const kaleId = randomUUID();
      await post("pantry", { id: kaleId, name: "Kale", expiresAt: today });
      const candidate = (await get("recipes/mushroom-pasta")).body;
      assert.equal(candidate.swaps.length, 0);
      const swap = (await get("recipes/kale-omelette")).body;
      assert.equal(swap.swaps.length, 0);
      await post("recipes/kale-omelette/cooked", { ids: [kaleId] });
      const optional = (await get("recipes/kale-omelette")).body;
      assert.equal(optional.swaps[0].item.id, spinach.id);
      assert.deepEqual(optional.need, ["kale", "garlic"]);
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
      const yesterday = after(today, -1);
      await post("pantry/" + spinach.id + "/use", {
        status: "DISCARDED",
        resolvedOn: yesterday,
      });
      const replay = await post("pantry/" + spinach.id + "/use", {
        status: "DISCARDED",
      });
      assert.equal(replay.body.resolvedOn, yesterday);
      await client
        .post("/v1/pantry/" + spinach.id + "/use")
        .set(auth)
        .send({ status: "USED" })
        .expect(409);
      const insights = (await get("pantry/insights")).body;
      assert.equal(insights.week.used, 2);
      assert.equal(insights.week.discarded, 1);
      assert.equal(insights.week.history[5].discarded, 1);
      const isolated = await client
        .get("/v1/pantry/insights")
        .set("Authorization", "Bearer " + other.access)
        .expect(200);
      assert.equal(isolated.body.lifetimeUsed, 0);
      assert.equal(isolated.body.month.discarded, 0);
      const basket = (await get("shopping")).body;
      const check = (id: string) =>
        client
          .patch("/v1/shopping/" + id)
          .set(auth)
          .send({ checked: true })
          .expect(200);
      const items = basket
        .slice(0, 2)
        .map(({ id, name }: { id: string; name: string }) => ({
          id,
          name,
          originalName: name,
        }));
      await check(items[0].id);
      const transfer = (token = refreshed.access) =>
        client
          .post("/v1/shopping/restock")
          .set("Authorization", "Bearer " + token)
          .send({
            items: [
              { ...items[0], quantity: 3, unit: "bags", expiresAt: today },
              items[1],
            ],
          });
      await transfer().expect(409);
      assert.equal((await get("shopping")).body.length, basket.length);
      await check(items[1].id);
      await transfer(other.access).expect(409);
      const moves = await Promise.all([transfer(), transfer()]);
      assert.deepEqual(moves.map((r) => r.status).sort(), [201, 409]);
      const stocked = (await get("pantry?nullableDates=true")).body;
      assert.equal(stocked.length, 2);
      assert.equal(
        stocked.find((i: any) => i.name === items[0].name).quantity,
        3,
      );
      assert.equal(
        stocked.find((i: any) => i.name === items[1].name).expiresAt,
        null,
      );
      assert.equal((await get("shopping")).body.length, basket.length - 2);
      const eggs = (await post("pantry", { name: "Eggs", quantity: 6 })).body;
      const greens = (
        await post("pantry", { name: "Spinach", quantity: 0.3, unit: "kg" })
      ).body;
      const use = (items: object[]) =>
        client
          .post("/v1/recipes/spinach-omelette/consume")
          .set(auth)
          .send({ items });
      await use([{ ...eggs, used: 7 }]).expect(400);
      const portion = [
        { ...eggs, used: 2 },
        { ...greens, used: 0.1 },
      ];
      await use(portion).expect(201);
      await use(portion).expect(409);
      await use([
        { ...eggs, quantity: 4, used: 4 },
        { ...greens, used: 0.1 },
      ]).expect(409);
      const remaining = (await get("pantry?nullableDates=true")).body;
      assert.equal(remaining.find((i: any) => i.id === eggs.id).quantity, 4);
      assert.equal(
        remaining.find((i: any) => i.id === greens.id).quantity,
        0.2,
      );
      await use([{ ...eggs, quantity: 4, used: 4 }]).expect(201);
      assert.equal((await get("pantry/insights")).body.lifetimeUsed, 3);
      const receiptKey = (await post("scans/upload-url", { size: 3 })).body
        .imageKey;
      await client
        .put("/v1/scans/image/" + receiptKey)
        .set(auth)
        .type("image/jpeg")
        .send(Buffer.from([255, 216, 255]))
        .expect(200);
      const receiptId = (
        await post("scans", { imageKey: receiptKey, receipt: true })
      ).body.scanId;
      await new Promise((r) => setTimeout(r, 1200));
      const lines = (await get("scans/" + receiptId)).body.result;
      assert.equal(lines.length, 3);
      assert.ok(lines.every((row: any) => row.needsReview));
      const importReceipt = () =>
        post("scans/" + receiptId + "/confirm", { items: [lines[0]] });
      const [first, second] = await Promise.all([
        importReceipt(),
        importReceipt(),
      ]);
      assert.equal(first.body.length, 1);
      assert.equal(first.body[0].id, second.body[0].id);
      assert.equal(first.body[0].expiresAt, null);
      const shelf = async (userId: string) =>
        (
          await db.scan.create({
            data: {
              userId,
              imageKey: randomUUID(),
              status: "DONE",
              result: [],
            },
          })
        ).id;
      const primary = await shelf(original.user.id),
        secondShelf = await shelf(original.user.id),
        foreign = await shelf(other.user.id);
      const saveShelves = (additionalScans: string[]) =>
        client
          .post("/v1/scans/" + primary + "/confirm")
          .set(auth)
          .send({
            items: [{ name: "Papaya" }, { name: "Guava" }],
            additionalScans,
          });
      await saveShelves([secondShelf, foreign]).expect(400);
      assert.equal((await get("scans/" + secondShelf)).body.confirmedAt, null);
      const merged = await saveShelves([secondShelf]).expect(201);
      assert.equal(merged.body.length, 2);
      assert.ok((await get("scans/" + secondShelf)).body.confirmedAt);
      assert.deepEqual((await saveShelves([secondShelf])).body, merged.body);
      const weekly = (add?: string[]) =>
        post("shopping/week", {
          plans: [
            { day: today, id: "spinach-omelette" },
            { day: after(today, 2), id: "spinach-omelette" },
          ],
          add,
        });
      await client
        .patch("/v1/me")
        .set(auth)
        .send({ preferences: [] })
        .expect(200);
      await post("pantry", { name: "Eggs", quantity: 4, expiresAt: today });
      await post("pantry", { name: "Tomatoes", expiresAt: today });
      await post("pantry", { name: "Tomato", expiresAt: after(today, 3) });
      const missing = (await weekly()).body.rows;
      assert.deepEqual(missing, [
        { name: "egg", uses: 2, quantity: 4, unit: "pcs" },
      ]);
      const purchases = await Promise.all([
        weekly(["egg", "unrelated"]),
        weekly(["egg"]),
      ]);
      assert.equal(purchases[0].body.count + purchases[1].body.count, 1);
      const bought = (await get("shopping")).body.find(
        (i: any) => i.name === "egg",
      );
      assert.equal(bought.quantity, 4);
      assert.equal(bought.unit, "pcs");
      await check(bought.id);
      assert.equal((await weekly(["egg"])).body.count, 0);
      assert.ok(
        (await get("shopping")).body.find((i: any) => i.id === bought.id)
          .checked,
      );
      const key = today + "/Dinner",
        event = { event: randomUUID(), id: recipe.id, day: today };
      const plan = {
        changes: [{ key, from: null, to: recipe.id }],
        history: [event],
      };
      const syncBook = async (body: object) =>
        (await post("meals/sync", body)).body;
      const initial = await syncBook(plan);
      assert.equal(initial.meals[key].title, recipe.title);
      assert.equal((await syncBook(plan)).history.length, 1);
      const lunch = today + "/Lunch";
      const stale = await syncBook({
        changes: [
          { key, from: null, to: "kale-omelette" },
          { key: lunch, from: null, to: "kale-omelette" },
        ],
        history: [],
      });
      assert.deepEqual(stale.conflicts, [key]);
      assert.equal(stale.meals[lunch].id, "kale-omelette");
      assert.equal(stale.meals[key].id, recipe.id);
      const isolatedBook = await client
        .post("/v1/meals/sync")
        .set("Authorization", "Bearer " + other.access)
        .send({ changes: [], history: [] })
        .expect(201);
      assert.deepEqual(isolatedBook.body.meals, {});
      assert.deepEqual(isolatedBook.body.history, []);
      assert.equal(
        (
          await syncBook({
            changes: [{ key, from: recipe.id, to: null }],
            history: [],
          })
        ).meals[key],
        undefined,
      );
      await client
        .post("/v1/meals/sync")
        .set(auth)
        .send({
          changes: [{ key: "bad", from: null, to: recipe.id }],
          history: [],
        })
        .expect(400);
      await client.post("/v1/internal/jobs/expiry-check").expect(401);
      await post("auth/logout", { refresh: original.refresh });
      await client.delete("/v1/me").set(auth).expect(200);
      assert.equal(
        await db.mealBook.count({ where: { userId: login.user.id } }),
        0,
      );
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
