import { describe, expect, it } from "vitest";
import { isBlockedAddress, parseTargetUrl, safeRequest, validateResolvedAddresses } from "./ssrf";

describe("SSRF address policy", () => {
  it.each(["127.0.0.1", "10.0.0.1", "169.254.1.1", "::1", "fc00::1", "0.0.0.0"])("blocks %s", (address) => expect(isBlockedAddress(address)).toBe(true));
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (address) => expect(isBlockedAddress(address)).toBe(false));
  it("rejects the entire DNS answer set when one answer is private", () => {
    expect(() => validateResolvedAddresses([{ address: "8.8.8.8", family: 4 }, { address: "127.0.0.1", family: 4 }], true)).toThrowError(/non-public/);
  });
  it("rejects URL credentials and non-HTTP protocols", () => {
    expect(() => parseTargetUrl("https://user:secret@example.com/hook")).toThrowError(/without credentials/);
    expect(() => parseTargetUrl("file:///etc/passwd")).toThrowError(/HTTP/);
  });
  it("stops before resolving a fourth redirect", async () => {
    await expect(safeRequest("https://example.com", "POST", {}, {}, 4)).rejects.toThrow("REDIRECT_LIMIT");
  });
});
