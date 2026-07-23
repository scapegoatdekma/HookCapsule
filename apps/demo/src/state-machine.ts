export type PaymentState = "UNKNOWN" | "FAILED" | "RETRIED";
export type PaymentEvent = { type?: unknown; paymentId?: unknown };

export function applyPaymentEvent(current: PaymentState, event: PaymentEvent) {
  const type = String(event.type ?? "");
  if (type === "payment.failed") return { status: 202, next: "FAILED" as const, body: { accepted: true, state: "FAILED" } };
  if (type === "payment.retry" && current !== "FAILED") return { status: 409, next: current, body: { code: "RETRY_BEFORE_FAILURE", message: "payment.retry must follow payment.failed" } };
  if (type === "payment.retry") return { status: 204, next: "RETRIED" as const, body: null };
  return { status: 422, next: current, body: { code: "EVENT_UNSUPPORTED", message: "Demo accepts payment.failed and payment.retry" } };
}
