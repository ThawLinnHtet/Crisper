import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Injectable,
  Inject,
  Post,
  UnauthorizedException,
  Req,
  Res,
  CanActivate,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaClient, User } from "@prisma/client";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { resolve } from "node:path";
import type { Response, Request } from "express";
import { z } from "zod";
import { day, publicUser } from "./domain";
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
    where: { access: digest(token) },
    include: { user: true },
  });
  if (
    !session ||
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
      id: digest(refresh),
      access: digest(access),
      userId: user.id,
      validUntil: new Date(Date.now() + 900000),
      expiresAt: new Date(Date.now() + 30 * day),
    },
  });
  return { access, refresh, user: publicUser(user) };
}
const code = z.string().regex(/^[a-f0-9]{64}$/);
export class Handoffs {
  private codes = new Map<
    string,
    { subject: string; email: string; challenge: string; expires: number }
  >();
  create(subject: string, email: string, challenge: string) {
    for (const [key, value] of this.codes)
      if (value.expires <= Date.now()) this.codes.delete(key);
    const key = secret();
    this.codes.set(key, {
      subject,
      email,
      challenge,
      expires: Date.now() + 60000,
    });
    return key;
  }
  consume(key: string, verifier: string) {
    const item = this.codes.get(key);
    if (
      !item ||
      item.expires <= Date.now() ||
      item.challenge !== digest(verifier)
    )
      throw new UnauthorizedException();
    this.codes.delete(key);
    return item;
  }
}
const pending = new Handoffs();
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
  return {
    subject: payload.sub,
    email: z.email().parse(payload.email).toLowerCase(),
  };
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
    assertLocal();
    const { email, password } = creds.parse(data),
      salt = secret();
    const hash = await passwordHash(password, salt);
    return issue(
      await db.user.create({
        data: { email, passwordHash: salt + ":" + hash.toString("hex") },
      }),
    );
  }
  @Post("login") async login(@Body() data: unknown) {
    assertLocal();
    const { email, password } = creds.parse(data);
    const user = await db.user.findUnique({ where: { email } });
    const [salt, hash] = user?.passwordHash?.split(":") ?? [secret(), ""];
    const key = await passwordHash(password, salt);
    if (!user || !hash || !timingSafeEqual(key, Buffer.from(hash, "hex")))
      throw new UnauthorizedException("Check your email and password.");
    return issue(user);
  }
  @Post("refresh") async refresh(@Body("refresh") token: string) {
    const id = digest(code.parse(token));
    const session = await db.session.findUnique({
      where: { id },
      include: { user: true },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      !!session.user.neonId !== managed() ||
      !(await db.session.deleteMany({ where: { id } })).count
    )
      throw new UnauthorizedException();
    return issue(session.user);
  }
  @Post("logout") async logout(@Body("refresh") token: string) {
    await db.session.deleteMany({ where: { id: digest(code.parse(token)) } });
    return { ok: true };
  }
  @Get("browser") @Header("Content-Type", "text/html") browser(
    @Res() res: Response,
  ) {
    if (!managed()) throw new BadRequestException();
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self' " +
        new URL(process.env.NEON_AUTH_BASE_URL!).origin +
        "; style-src 'unsafe-inline'; frame-ancestors 'none'",
    );
    res.sendFile(resolve("browser/index.html"));
  }
  @Get("client.js") script(@Res() res: Response) {
    res.sendFile(resolve("dist/client.js"));
  }
  @Get("config") config() {
    return { url: process.env.NEON_AUTH_BASE_URL };
  }
  @Post("handoff") async handoff(@Body() body: unknown) {
    if (!managed()) throw new UnauthorizedException();
    const data = z
      .object({ token: z.string().max(8192), challenge: code })
      .parse(body);
    const identity = await verifyIdentity(data.token);
    return {
      code: pending.create(identity.subject, identity.email, data.challenge),
    };
  }
  @Post("exchange") async exchange(@Body() body: unknown) {
    if (!managed()) throw new UnauthorizedException();
    const data = z.object({ code, verifier: code }).parse(body);
    const { subject: neonId, email } = pending.consume(
      data.code,
      data.verifier,
    );
    const user = await db.user.upsert({
      where: { neonId },
      create: { neonId, email },
      update: { email },
    });
    return issue(user);
  }
}
