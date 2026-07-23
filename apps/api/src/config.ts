export const config = {
  port: Number(process.env.PORT ?? 4000),
  publicApiUrl: process.env.PUBLIC_API_URL ?? "http://localhost:4000",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  tokenPepper: process.env.TOKEN_PEPPER ?? "development-token-pepper-change-me-now",
  redactionSecret: process.env.REDACTION_SECRET ?? "development-redaction-secret-change-me",
  production: process.env.NODE_ENV === "production",
};

export function assertSafeConfig() {
  if (config.production && (config.tokenPepper.startsWith("development-") || config.redactionSecret.startsWith("development-"))) {
    throw new Error("Production requires TOKEN_PEPPER and REDACTION_SECRET");
  }
}
