import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import ipaddr from "ipaddr.js";
import { config } from "./config";

export function issueToken() { return randomBytes(32).toString("base64url"); }

export function tokenDigest(token: string) {
  return createHmac("sha256", config.tokenPepper).update(token).digest("hex");
}

export function safeDigestEqual(token: string, expected: string) {
  const actual = Buffer.from(tokenDigest(token));
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

const builtInKeys = new Set([
  "authorization", "cookie", "setcookie", "password", "passwd", "secret", "apikey",
  "accesstoken", "refreshtoken", "token", "email", "phone", "telephone", "ip", "ipaddress",
]);
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const jwtRe = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const ipv4Re = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const phoneRe = /^\+?[\d\s().-]{7,22}$/;
const embeddedEmailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const embeddedJwtRe = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const embeddedIpv4Re = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const embeddedNamedSecretRe = /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password)\s*([:=])\s*([A-Za-z0-9._~+/-]{6,})/gi;

function normalizeKey(key: string) { return key.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function keyForInbox(inboxId: string) { return createHmac("sha256", config.redactionSecret).update(inboxId).digest(); }
function fingerprint(inboxId: string, value: string) {
  return createHmac("sha256", keyForInbox(inboxId)).update(value.trim()).digest("hex").slice(0, 8);
}

function maskedNumber(inboxId: string, value: number) {
  const hex = fingerprint(inboxId, String(value));
  const candidate = Number.parseInt(hex, 16) % 1_000_000_000;
  return value < 0 ? -candidate : candidate;
}

function maskedPhone(inboxId: string, value: string) {
  const digits = fingerprint(inboxId, value).split("").map((x) => Number.parseInt(x, 16) % 10);
  let i = 0;
  return value.replace(/\d/g, () => String(digits[i++ % digits.length]));
}

function classify(key: string | undefined, value: string, custom: Set<string>) {
  const normalized = normalizeKey(key ?? "");
  if (custom.has(normalized)) return "custom";
  if (["email"].includes(normalized) || emailRe.test(value)) return "email";
  if (["phone", "telephone"].includes(normalized) || phoneRe.test(value)) return "phone";
  if (["ip", "ipaddress"].includes(normalized) || ipv4Re.test(value)) return "ip";
  try { if (ipaddr.isValid(value) && ipaddr.parse(value).kind() === "ipv6") return "ipv6"; } catch { /* not an IP */ }
  if (jwtRe.test(value)) return "jwt";
  if (builtInKeys.has(normalized)) return normalized.includes("cookie") ? "cookie" : "token";
  return null;
}

function maskString(inboxId: string, value: string, kind: string) {
  const id = fingerprint(inboxId, value);
  if (kind === "email") return `user_${id}@example.test`;
  if (kind === "phone") return maskedPhone(inboxId, value);
  if (kind === "ip") return `192.0.2.${(Number.parseInt(id.slice(0, 2), 16) % 253) + 1}`;
  if (kind === "ipv6") return `2001:db8::${id.slice(0, 4)}`;
  return `[REDACTED_${kind.toUpperCase()}_${id}]`;
}

export function redactText(value: string, inboxId: string) {
  return value
    .replace(embeddedEmailRe, (match) => maskString(inboxId, match, "email"))
    .replace(embeddedJwtRe, (match) => maskString(inboxId, match, "jwt"))
    .replace(embeddedIpv4Re, (match) => ipaddr.isValid(match) ? maskString(inboxId, match, "ip") : match)
    .replace(embeddedNamedSecretRe, (_match, name: string, separator: string, secret: string) => `${name}${separator}${maskString(inboxId, secret, "token")}`);
}

export function redactValue(value: unknown, inboxId: string, customKeys: string[], key?: string): unknown {
  const custom = new Set(customKeys.map(normalizeKey));
  const walk = (input: unknown, currentKey?: string): unknown => {
    if (input === null || typeof input === "boolean") return input;
    const sensitiveKey = builtInKeys.has(normalizeKey(currentKey ?? "")) || custom.has(normalizeKey(currentKey ?? ""));
    if (typeof input === "number") return sensitiveKey ? maskedNumber(inboxId, input) : input;
    if (typeof input === "string") {
      const kind = classify(currentKey, input, custom);
      return kind ? maskString(inboxId, input, kind) : redactText(input, inboxId);
    }
    if (Array.isArray(input)) return input.map((item) => walk(item, currentKey));
    if (typeof input === "object") return Object.fromEntries(Object.entries(input as Record<string, unknown>).map(([k, v]) => [k, walk(v, k)]));
    return input;
  };
  return walk(value, key);
}

export function redactPreview(value: string, inboxId: string, customKeys: string[]) {
  try { return JSON.stringify(redactValue(JSON.parse(value), inboxId, customKeys)); }
  catch { return redactText(value, inboxId); }
}

export function eventType(headers: Record<string, unknown>, body: unknown, contentType: string) {
  for (const key of ["x-github-event", "x-gitlab-event", "x-event-type", "x-webhook-event"]) {
    if (typeof headers[key] === "string") return String(headers[key]).slice(0, 80);
  }
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const candidate = (body as Record<string, unknown>).type ?? (body as Record<string, unknown>).event;
    if (typeof candidate === "string") return candidate.slice(0, 80);
  }
  return contentType || "application/json";
}

export function shortHash(value: string) { return createHash("sha256").update(value).digest("hex").slice(0, 12); }
