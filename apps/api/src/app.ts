import "reflect-metadata";
import {
  Module,
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
} from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { raw } from "express";
import { Auth, Guard } from "./auth";
import { Account } from "./routes";
import { Pantry } from "./pantry";
import { Recipes } from "./recipes";
import { Shopping } from "./shopping";
import { MealBooks } from "./mealBooks";
import { Jobs } from "./jobs";
import { Scans, realtime } from "./scans";
@Module({
  controllers: [
    Auth,
    Account,
    Pantry,
    Recipes,
    Shopping,
    Jobs,
    Scans,
    MealBooks,
  ],
  providers: [{ provide: APP_GUARD, useClass: Guard }],
})
class AppModule {}
@Catch()
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    let status = 500,
      message = "Something went wrong. Try again.";
    if (error instanceof ZodError) {
      status = 400;
      message = error.issues[0].path.join(".") + " " + error.issues[0].message;
    }
    if (error instanceof HttpException) {
      status = error.getStatus();
      message = error.message;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025" || error.code === "P2003") {
        status = 404;
        message = "Item unavailable.";
      }
      if (error.code === "P2002") {
        status = 409;
        message = "Already exists.";
      }
    }
    if (status >= 500)
      console.error(
        JSON.stringify({
          status,
          type: error instanceof Error ? error.name : "Unknown",
        }),
      );
    host
      .switchToHttp()
      .getResponse()
      .status(status)
      .json({ code: status, message });
  }
}
export async function createApp() {
  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn"],
  });
  app.setGlobalPrefix("v1");
  if (process.env.RENDER === "true") {
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  }
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use("/v1/scans/image", raw({ type: "image/jpeg", limit: "5mb" }));
  app.use("/v1", rateLimit({ windowMs: 60000, limit: 240 }));
  app.use(
    ["/v1/auth/register", "/v1/auth/login"],
    rateLimit({ windowMs: 60000, limit: 5 }),
  );
  app.useGlobalFilters(new Errors());
  SwaggerModule.setup(
    "docs",
    app,
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle("Crisper")
        .setVersion("1")
        .addBearerAuth()
        .build(),
    ),
  );
  realtime(app.getHttpServer());
  return app;
}
