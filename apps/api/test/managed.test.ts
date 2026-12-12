import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID, randomBytes } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import request from "supertest";
import { createApp } from "../src/app";
import { db, digest } from "../src/auth";
// A local issuer verifies the complete server-side exchange without sending credentials to Neon.
test(
  "managed mode verifies the signature and issuer before binding a mobile session",
  { skip: process.env.AUTH_MODE !== "local" },
  async () => {
    const { publicKey, privateKey } = await generateKeyPair("EdDSA");
    const jwk = await exportJWK(publicKey);
    const server = createServer((req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({ keys: [{ ...jwk, kid: "demo", alg: "EdDSA" }] }),
      );
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing port");
    const origin = "http://127.0.0.1:" + address.port;
    process.env.AUTH_MODE = "neon";
    process.env.NEON_AUTH_BASE_URL = origin + "/main/auth";
    process.env.NEON_AUTH_JWKS_URL = origin + "/jwks";
    const app = await createApp();
    await app.init();
    const client = request(app.getHttpServer());
    const subject = randomUUID(),
      email = subject + "@example.org";
    const verifier = randomBytes(32).toString("hex"),
      challenge = digest(verifier);
    const sign = (issuer: string) =>
      new SignJWT({ email })
        .setIssuer(issuer)
        .setSubject(subject)
        .setIssuedAt()
        .setExpirationTime("15m")
        .setProtectedHeader({ alg: "EdDSA", kid: "demo" })
        .sign(privateKey);
    try {
      await client.get("/v1/auth/browser").expect(200);
      await client
        .post("/v1/auth/handoff")
        .send({ token: await sign("https://wrong.invalid"), challenge })
        .expect(401);
      const proof = await client
        .post("/v1/auth/handoff")
        .send({ token: await sign(origin), challenge })
        .expect(201);
      const body = { verifier, code: proof.body.code };
      const session = await client
        .post("/v1/auth/exchange")
        .send(body)
        .expect(201);
      const me = await client
        .get("/v1/me")
        .set("Authorization", "Bearer " + session.body.access)
        .expect(200);
      assert.equal(me.body.email, email);
      await client.post("/v1/auth/exchange").send(body).expect(401);
    } finally {
      await db.user.deleteMany({ where: { neonId: subject } });
      await db.$disconnect();
      await app.close();
      server.close();
    }
  },
);
