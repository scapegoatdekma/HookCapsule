import { describe, expect, it } from "vitest";
import { eventType, redactPreview, redactValue } from "./security";

describe("redactValue", () => {
  it("redacts recursively and keeps aliases stable", () => {
    const input = { user: { email: "alice@example.com", phone: "+1 (555) 123-4567" }, again: "alice@example.com", password: "open-sesame", count: 3, active: true, empty: null };
    const result = redactValue(input, "inbox-a", []) as any;
    expect(result.user.email).toBe(result.again);
    expect(result.user.email).toMatch(/^user_[a-f0-9]{8}@example\.test$/);
    expect(result.user.phone).not.toBe(input.user.phone);
    expect(result.password).not.toContain("open-sesame");
    expect(result.count).toBe(3); expect(result.active).toBe(true); expect(result.empty).toBeNull();
  });
  it("redacts custom keys and preserves numeric types", () => {
    const result = redactValue({ customerReference: "prod-42", pin: 1234 }, "inbox-a", ["customer_reference", "pin"]) as any;
    expect(result.customerReference).toMatch(/^\[REDACTED_CUSTOM_/);
    expect(typeof result.pin).toBe("number"); expect(result.pin).not.toBe(1234);
  });
  it("changes aliases between inboxes", () => {
    expect(redactValue("alice@example.com", "a", [])).not.toBe(redactValue("alice@example.com", "b", []));
  });
  it("redacts sensitive fragments inside diagnostic text", () => {
    const result = redactValue("contact alice@example.com from 10.0.0.4; access_token=production-token", "inbox-a", []) as string;
    expect(result).not.toContain("alice@example.com");
    expect(result).not.toContain("10.0.0.4");
    expect(result).not.toContain("production-token");
  });
  it("redacts JSON response previews before persistence", () => {
    const result = redactPreview('{"email":"alice@example.com","accessToken":"prod-secret","nested":{"customer_ref":"ABC-SECRET"}}', "inbox-a", ["customer_ref"]);
    expect(result).not.toContain("alice@example.com");
    expect(result).not.toContain("prod-secret");
    expect(result).not.toContain("ABC-SECRET");
  });
});

describe("eventType", () => {
  it("prefers event headers over payload", () => expect(eventType({ "x-github-event": "push" }, { type: "fallback" }, "application/json")).toBe("push"));
});
