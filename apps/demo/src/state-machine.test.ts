import { describe, expect, it } from "vitest";
import { applyPaymentEvent } from "./state-machine";

describe("demo payment state machine", () => {
  it("accepts failed then retry", () => {
    const failed = applyPaymentEvent("UNKNOWN", { type: "payment.failed" });
    expect(failed.status).toBe(202);
    expect(applyPaymentEvent(failed.next, { type: "payment.retry" }).status).toBe(204);
  });
  it("reproduces an out-of-order failure", () => {
    expect(applyPaymentEvent("UNKNOWN", { type: "payment.retry" })).toMatchObject({ status: 409, body: { code: "RETRY_BEFORE_FAILURE" } });
  });
});
