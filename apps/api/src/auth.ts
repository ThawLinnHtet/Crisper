import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  Injectable,
  Inject,
  Post,
  UnauthorizedException,
  Req,
  CanActivate,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaClient, User } from "@prisma/client";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { day, publicUser } from "./domain";
import { hasAccess, invitedEmails, requireInvitation } from "./invitations";
export const db = new PrismaClient();
export const open = () => SetMetadata("public", true);
export type Signed = Request & { user: User };
const secret = () => randomBytes(32).toString("hex");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const passwordHash = (password: string, salt: string) =>
  new Promise<Buffer>((ok, fail) =>
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? fail(err) : ok(key)),
    ),
  );
const creds = z.object({
  email: z.email().toLowerCase(),
  password: z.string().min(8).max(200),
});
export const managed = () => process.env.AUTH_MODE === "neon";
// Sessions issued before verified, invite-only access must sign in again.
function sessionDigest(token: string) {
  return digest(invitedEmails() === null ? token : "invited:" + token);
}
function assertLocal() {
  if (
    process.env.AUTH_MODE !== "local" ||
    process.env.NODE_ENV === "production"
  )
    throw new UnauthorizedException();
}
export async function authenticate(token: string) {
  if (!token) throw new UnauthorizedException();
  const session = await db.session.findUnique({
    where: { access: sessionDigest(token) },
    include: { user: true },
  });
  if (
    !session ||
    !hasAccess(session.user.email) ||
    session.validUntil <= new Date() ||
    !!session.user.neonId !== managed()
  )
    throw new UnauthorizedException();
  return session.user;
}
@Injectable()
export class Guard implements CanActivate {
  constructor(@Inject(Reflector) private reflector: Reflector) {}
  async canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride("public", [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<Signed>();
    request.user = await authenticate(
      request.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || "",
    );
    return true;
  }
}
async function issue(user: User) {
  const access = secret(),
    refresh = secret();
  await db.session.create({
    data: {
      id: sessionDigest(refresh),
      access: sessionDigest(access),
      userId: user.id,
      validUntil: new Date(Date.now() + 900000),
      expiresAt: new Date(Date.now() + 30 * day),
    },
  });
  return { access, refresh, user: publicUser(user) };
}
const code = z.string().regex(/^[a-f0-9]{64}$/);
let keys:
  | ReturnType<
      typeof import("jose", {
        with: { "resolution-mode": "import" },
      }).createRemoteJWKSet
    >
  | undefined;
export async function verifyIdentity(token: string) {
  const { createRemoteJWKSet, jwtVerify } = await import("jose");
  keys ??= createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL!));
  const { payload } = await jwtVerify(token, keys, {
    issuer: new URL(process.env.NEON_AUTH_BASE_URL!).origin,
    algorithms: ["EdDSA"],
    requiredClaims: ["exp", "sub", "email"],
  }).catch(() => {
    throw new UnauthorizedException();
  });
  if (payload.role === "anonymous" || !payload.sub)
    throw new UnauthorizedException();
  if (invitedEmails() !== null && payload.emailVerified !== true)
    throw new HttpException("Verify your invited email before signing in.", 403);
  return {
    subject: payload.sub,
    email: z.email().parse(payload.email).toLowerCase(),
  };
}
function neonBase() {
  const url = process.env.NEON_AUTH_BASE_URL;
  if (!url) throw new HttpException("Sign-in unavailable.", 502);
  return url.replace(/\/+$/, "");
}
function cookieHeader(res: globalThis.Response) {
  const list =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [];
  return list
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}
async function neonAuthenticate(
  action: "register" | "login",
  email: string,
  password: string,
) {
  const base = neonBase();
  const origin =
    process.env.RENDER_EXTERNAL_URL ||
    process.env.API_ORIGIN ||
    "http://localhost:3000";
  const path = action === "register" ? "/sign-up/email" : "/sign-in/email";
  const payload =
    action === "register"
      ? { email, password, name: email.split("@")[0] || "Crisper" }
      : { email, password };
  let res: globalThis.Response;
  try {
    res = await fetch(base + path, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new HttpException("Sign-in service unavailable. Try again.", 502);
  }
  const body = (await res.json().catch(() => null)) as {
    message?: string;
    code?: string;
  } | null;
  if (!res.ok) {
    const code = body?.code || "";
    if (res.status === 401 || code.includes("INVALID_EMAIL_OR_PASSWORD"))
      throw new UnauthorizedException("Check your email and password.");
    if (res.status === 409 || code.includes("USER_ALREADY_EXISTS"))
      throw new HttpException(
        "An account with this email already exists.",
        409,
      );
    if (code === "INVALID_ORIGIN")
      throw new HttpException("Sign-in service configuration error.", 502);
    if (code.includes("EMAIL_NOT_VERIFIED"))
      throw new HttpException("Verify your email, then sign in again.", 403);
    if (res.status === 429)
      throw new HttpException("Too many attempts. Try again in a moment.", 429);
    if (res.status >= 400 && res.status < 500)
      throw new BadRequestException(body?.message || "Could not sign in.");
    throw new HttpException("Sign-in service unavailable. Try again.", 502);
  }
  const cookies = cookieHeader(res);
  let jwt = res.headers.get("set-auth-jwt") || "";
  try {
    if (!jwt && cookies) {
      try {
        const tokenRes = await fetch(base + "/token", {
          method: "GET",
          signal: AbortSignal.timeout(15000),
          headers: { Cookie: cookies, Origin: origin },
        });
        if (tokenRes.ok) {
          const tokenBody = (await tokenRes.json().catch(() => null)) as {
            token?: string;
          } | null;
          jwt = tokenBody?.token || tokenRes.headers.get("set-auth-jwt") || "";
        }
      } catch {
        throw new HttpException("Sign-in service unavailable. Try again.", 502);
      }
    }
  } finally {
    if (cookies) {
      void fetch(base + "/sign-out", {
        method: "POST",
        signal: AbortSignal.timeout(5000),
        headers: {
          "Content-Type": "application/json",
          Cookie: cookies,
          Origin: origin,
        },
        body: "{}",
      }).catch(() => {});
    }
  }
  if (!jwt && cookies)
    throw new HttpException("Sign-in service unavailable. Try again.", 502);
  if (!jwt)
    throw new HttpException("Verify your email, then sign in again.", 403);
  const { subject: neonId, email: verifiedEmail } = await verifyIdentity(jwt);
  if (verifiedEmail !== email) throw new UnauthorizedException();
  requireInvitation(verifiedEmail);
  const user = await db.user.upsert({
    where: { neonId },
    create: { neonId, email: verifiedEmail },
    update: { email: verifiedEmail },
  });
  return issue(user);
}
@open()
@Controller("auth")
export class Auth {
  @Get("mode") mode() {
    return {
      mode: managed() ? "neon" : "local",
      demo: process.env.VISION_PROVIDER === "demo",
    };
  }
  @Post("register") async register(@Body() data: unknown) {
    const { email, password } = creds.parse(data);
    requireInvitation(email);
    if (managed()) return neonAuthenticate("register", email, password);
    assertLocal();
    const salt = secret();
    const hash = await passwordHash(password, salt);
    return issue(
      await db.user.create({
        data: { email, passwordHash: salt + ":" + hash.toString("hex") },
      }),
    );
  }
  @Post("login") async login(@Body() data: unknown) {
    const { email, password } = creds.parse(data);
    requireInvitation(email);
    if (managed()) return neonAuthenticate("login", email, password);
    assertLocal();
    const user = await db.user.findUnique({ where: { email } });
    const [salt, hash] = user?.passwordHash?.split(":") ?? [secret(), ""];
    const key = await passwordHash(password, salt);
    if (!user || !hash || !timingSafeEqual(key, Buffer.from(hash, "hex")))
      throw new UnauthorizedException("Check your email and password.");
    return issue(user);
  }
  @Post("refresh") async refresh(@Body("refresh") token: string) {
    const id = sessionDigest(code.parse(token));
    const session = await db.session.findUnique({
      where: { id },
      include: { user: true },
    });
    if (
      !session ||
      !hasAccess(session.user.email) ||
      session.expiresAt <= new Date() ||
      !!session.user.neonId !== managed() ||
      !(await db.session.deleteMany({ where: { id } })).count
    )
      throw new UnauthorizedException();
    return issue(session.user);
  }
  @Post("logout") async logout(@Body("refresh") token: string) {
    await db.session.deleteMany({ where: { id: sessionDigest(code.parse(token)) } });
    return { ok: true };
  }
}
