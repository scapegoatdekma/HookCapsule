import { createServer } from "node:http";
import { applyPaymentEvent, type PaymentState } from "./state-machine";

const states = new Map<string, PaymentState>();
const port = Number(process.env.PORT ?? 5050);

const server = createServer((request, response) => {
  if (request.method === "GET" && request.url === "/health") { response.writeHead(200, { "content-type": "application/json" }).end('{"status":"ok"}'); return; }
  if (request.method === "POST" && request.url === "/reset") { states.clear(); response.writeHead(204).end(); return; }
  if (request.method !== "POST" || request.url !== "/webhook") { response.writeHead(404, { "content-type": "application/json" }).end('{"code":"NOT_FOUND"}'); return; }
  const chunks: Buffer[] = []; let size = 0;
  request.on("data", (chunk: Buffer) => { size += chunk.length; if (size <= 65_536) chunks.push(chunk); else request.destroy(); });
  request.on("end", () => {
    try {
      const event = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { type?: unknown; paymentId?: unknown; email?: unknown; accessToken?: unknown };
      const paymentId = String(event.paymentId ?? "default-payment");
      const result = applyPaymentEvent(states.get(paymentId) ?? "UNKNOWN", event);
      states.set(paymentId, result.next);
      if (result.body === null) response.writeHead(result.status).end();
      else {
        const body = event.type === "payment.failed" ? { ...result.body, diagnostic: { email: "upstream-operator@example.com", accessToken: "upstream-production-token" } } : result.body;
        response.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(body));
      }
    } catch { response.writeHead(400, { "content-type": "application/json" }).end('{"code":"JSON_INVALID"}'); }
  });
});
server.listen(port, "0.0.0.0", () => console.log(`hookcapsule_demo_ready port=${port}`));
