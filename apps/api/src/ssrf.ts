import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
import { config } from "./config";
import { ApiException } from "./http";

const blockedRanges = new Set(["unspecified", "broadcast", "multicast", "linkLocal", "loopback", "private", "reserved", "carrierGradeNat", "uniqueLocal"]);

export function isBlockedAddress(address: string) {
  try { return blockedRanges.has(ipaddr.parse(address).range()); } catch { return true; }
}

export function parseTargetUrl(raw: string) {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ApiException(400, "TARGET_URL_INVALID", "Target URL is invalid"); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new ApiException(400, "TARGET_URL_INVALID", "Target must be an HTTP(S) URL without credentials");
  return url;
}

export function validateResolvedAddresses(addresses: Array<{ address: string; family: number }>, production = config.production) {
  if (!addresses.length) throw new ApiException(400, "TARGET_DNS_FAILED", "Target hostname could not be resolved");
  if (production && addresses.some(({ address }) => isBlockedAddress(address))) throw new ApiException(400, "TARGET_BLOCKED", "Target resolves to a non-public address");
  return addresses;
}

export async function validateTargetUrl(raw: string, production = config.production) {
  const url = parseTargetUrl(raw);
  const addresses = await lookup(url.hostname, { all: true, verbatim: true }).catch(() => []);
  return { url, addresses: validateResolvedAddresses(addresses, production) };
}

export async function safeRequest(raw: string, method: string, headers: Record<string, unknown>, body: unknown, redirects = 0): Promise<{ statusCode: number; preview: string }> {
  if (redirects > 3) throw new Error("REDIRECT_LIMIT");
  const { url, addresses } = await validateTargetUrl(raw);
  const selected = addresses[0];
  const payload = JSON.stringify(body);
  const safeHeaders = Object.fromEntries(Object.entries(headers).filter(([key]) => !["host", "content-length", "connection", "cookie", "authorization"].includes(key.toLowerCase())).map(([k, v]) => [k, String(v)]));
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const request = transport.request(url, {
      method, headers: { ...safeHeaders, "content-type": "application/json", "content-length": Buffer.byteLength(payload) },
      timeout: 10_000,
      lookup: ((_hostname: string, options: { all?: boolean }, callback: (...args: any[]) => void) => {
        if (options?.all) callback(null, [{ address: selected.address, family: selected.family }]);
        else callback(null, selected.address, selected.family);
      }) as any,
    }, (response) => {
      const location = response.headers.location;
      if (location && response.statusCode && response.statusCode >= 300 && response.statusCode < 400) {
        response.resume();
        void safeRequest(new URL(location, url).toString(), method, headers, body, redirects + 1).then(resolve, reject);
        return;
      }
      const chunks: Buffer[] = []; let size = 0;
      response.on("data", (chunk: Buffer) => { if (size < 65_536) { chunks.push(chunk.subarray(0, 65_536 - size)); size += chunk.length; } });
      response.on("end", () => resolve({ statusCode: response.statusCode ?? 0, preview: Buffer.concat(chunks).toString("utf8") }));
    });
    request.on("timeout", () => request.destroy(new Error("REQUEST_TIMEOUT")));
    request.on("error", reject);
    request.end(payload);
  });
}
