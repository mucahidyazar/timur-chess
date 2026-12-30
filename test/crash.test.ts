import { afterEach, beforeEach, expect, test, vi } from "vitest";

let POST: typeof import("../src/app/api/crash/route.ts").POST, log: ReturnType<typeof vi.spyOn>;
const send = (body: unknown, ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36") => POST(new Request("http://x/api/crash", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "user-agent": ua, "cf-connecting-ip": "203.0.113.9" } }));
beforeEach(async () => { vi.resetModules(); ({ POST } = await import("../src/app/api/crash/route.ts")); log = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { log.mockRestore(); });
test("çökme sürüm ve tarayıcı ailesiyle yazılır; IP, e-posta ve oda kodu yazılmaz", async () => {
  const r = await send({ kind: "error", message: "bozuk ayse@ornek.com", stack: "at f (x.js?room=ABC234)\n at g", webgl: true, name: "Ayşe" }); expect(r.status).toBe(204);
  const line = String(log.mock.calls[0]![0]); expect(JSON.parse(line)).toMatchObject({ event: "client-crash", release: "dev", kind: "error", browser: "Chrome 150", device: "macOS", webgl: true }); for (const x of ["203.0.113.9", "ayse@ornek.com", "ABC234", "Ayşe"]) expect(line).not.toContain(x); expect(line).not.toContain("\n");
});
test("tanınmayan, bozuk ve büyük gövde reddedilir", async () => { expect((await send({ kind: "x", message: "a" })).status).toBe(400); expect((await send("{")).status).toBe(400); expect((await send("null")).status).toBe(400); expect((await send("a".repeat(5000))).status).toBe(413); expect(log).not.toHaveBeenCalled(); });
test("bildirim yağmuru dakikada otuzda durur", async () => { let last = 0; for (let i = 0; i < 31; i++) last = (await send({ kind: "error", message: "a" })).status; expect(last).toBe(429); });
