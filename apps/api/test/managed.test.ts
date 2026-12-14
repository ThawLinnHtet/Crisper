import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import request from "supertest";
import { createApp } from "../src/app";
import { db } from "../src/auth";
// A local issuer verifies the complete server-side exchange without sending credentials to Neon.
test(
  "managed mode verifies the signature and issuer before binding a mobile session",
  { skip: process.env.AUTH_MODE !== "local" },
  async () => {
    const { publicKey, privateKey } = await generateKeyPair("EdDSA");
    const jwk = await exportJWK(publicKey);
    const subject = randomUUID(),
      email = subject + "@example.org",
      password = "test-" + randomUUID();
    let emailVerified = true;
    const sign = (issuer: string, userEmail = email) =>
      new SignJWT({ email: userEmail, emailVerified })
        .setIssuer(issuer)
        .setSubject(subject)
        .setIssuedAt()
        .setExpirationTime("15m")
        .setProtectedHeader({ alg: "EdDSA", kid: "demo" })
        .sign(privateKey);
    let origin = "";
    let issuer = "";
    const server = createServer(async (req, res) => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/jwks") {
        res.end(
          JSON.stringify({ keys: [{ ...jwk, kid: "demo", alg: "EdDSA" }] }),
        );
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = chunks.length
        ? JSON.parse(Buffer.concat(chunks).toString())
        : {};
      if (req.url === "/main/auth/sign-up/email") {
        res.setHeader(
          "Set-Cookie",
          "neon-auth.session_token=mock-session; Path=/",
        );
        res.end(JSON.stringify({ user: { id: subject, email: body.email } }));
        return;
      }
      if (req.url === "/main/auth/sign-in/email") {
        if (body.password !== password) {
          res.statusCode = 401;
          res.end(
            JSON.stringify({
              code: "INVALID_EMAIL_OR_PASSWORD",
              message: "Invalid email or password",
            }),
          );
          return;
        }
        res.setHeader("set-auth-jwt", await sign(issuer, body.email));
        res.end(JSON.stringify({ user: { id: subject, email: body.email } }));
        return;
      }
      if (req.url === "/main/auth/token") {
        if (
          req.headers.cookie?.includes("neon-auth.session_token=mock-session")
        ) {
          res.end(JSON.stringify({ token: await sign(origin) }));
          return;
        }
        res.statusCode = 401;
        res.end(JSON.stringify({ message: "Unauthorized" }));
        return;
      }
      if (req.url === "/main/auth/sign-out") {
        res.end(JSON.stringify({ success: true }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ message: "Not found" }));
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing port");
    origin = "http://127.0.0.1:" + address.port;
    issuer = origin;
    process.env.API_ORIGIN = origin;
    process.env.AUTH_MODE = "neon";
    process.env.CRISPER_INVITED_EMAILS =
      " other@example.org, " + email.toUpperCase();
    process.env.NEON_AUTH_BASE_URL = origin + "/main/auth";
    process.env.NEON_AUTH_JWKS_URL = origin + "/jwks";
    const app = await createApp();
    await app.init();
    const client = request(app.getHttpServer());

    try {
      const signedUp = await client
        .post("/v1/auth/register")
        .send({ email, password })
        .expect(201);
      assert.equal(signedUp.body.user.email, email);
      emailVerified = false;
      await client.post("/v1/auth/login").send({ email, password }).expect(403);
      emailVerified = true;
      await client
        .post("/v1/auth/login")
        .send({ email, password: "wrong-password" })
        .expect(401);
      const signedIn = await client
        .post("/v1/auth/login")
        .send({ email, password })
        .expect(201);
      const nativeMe = await client
        .get("/v1/me")
        .set("Authorization", "Bearer " + signedIn.body.access)
        .expect(200);
      assert.equal(nativeMe.body.email, email);
      await client.get("/v1/auth/browser").expect(404);
      issuer = "https://wrong.invalid";
      await client.post("/v1/auth/login").send({ email, password }).expect(401);
      const session = await client
        .post("/v1/auth/refresh")
        .send({ refresh: signedIn.body.refresh })
        .expect(201);
      await client
        .post("/v1/auth/logout")
        .send({ refresh: session.body.refresh })
        .expect(201);
      await client
        .get("/v1/me")
        .set("Authorization", "Bearer " + session.body.access)
        .expect(401);
      process.env.CRISPER_INVITED_EMAILS = "";
      await client
        .get("/v1/me")
        .set("Authorization", "Bearer " + signedUp.body.access)
        .expect(401);
      await client
        .post("/v1/auth/refresh")
        .send({ refresh: signedUp.body.refresh })
        .expect(401);
    } finally {
      delete process.env.CRISPER_INVITED_EMAILS;
      await db.user.deleteMany({ where: { neonId: subject } });
      await db.$disconnect();
      await app.close();
      server.close();
    }
  },
);
