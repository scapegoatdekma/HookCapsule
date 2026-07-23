import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { json } from "express";
import { rateLimit } from "express-rate-limit";
import { AppModule } from "./app.module";
import { ApiExceptionFilter } from "./http";
import { assertSafeConfig, config } from "./config";

async function bootstrap() {
  assertSafeConfig();
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: ["error", "warn", "log"] });
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", methods: ["GET", "POST", "PATCH", "DELETE"], allowedHeaders: ["content-type", "authorization"] });
  app.use("/hooks", rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false, message: { code: "RATE_LIMITED", message: "Webhook rate limit exceeded" } }));
  app.use(json({ limit: "256kb", type: ["application/json", "application/*+json"] }));
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.listen(config.port, "0.0.0.0");
  console.log(`hookcapsule_api_ready port=${config.port}`);
}
void bootstrap();
