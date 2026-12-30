import { afterEach, expect, test, vi } from "vitest";
import { alert } from "../src/alert.ts";
import { read } from "../server/messages.ts";
import { POST } from "../src/app/api/crash/route.ts";
import { env } from "../src/env.ts";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

test("oyuna uymayan ileti ulaşmaz, uyanın metni temizlenir", () => {
  for (const bad of ["", "null", "[]", "{", '{"t":"hack"}', '{"t":"move","m":5,"ply":0}', '{"t":"move","m":"e3-e4","ply":-1}', '{"t":"move","m":"e3-e4","ply":"0"}']) expect(read(bad), bad).toBeNull();
  expect(read(JSON.stringify({ t: "create", name: " <b>Ayşe\u0007</b> ", ruler: "timur", side: 7, minutes: 999 }))).toEqual({ t: "create", name: "bAyşe/b", ruler: "timur", side: 0, minutes: 0 });
  expect(read('{"t":"join","code":"abcdef","name":"","ruler":""}')).toMatchObject({ code: "ABCDEF" });
});

test("bozuk ayar adıyla bildirilir, değeriyle değil", () => {
  vi.stubEnv("WS_PORT", "gizli-deger"); expect(() => env()).toThrow(/WS_PORT/); expect(() => env()).not.toThrow(/gizli-deger/);
});
test("hata alarmı adres varsa bir kez gider, yoksa ya da bozuksa sessiz kalır", async () => {
  const sent = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status: 200 }));
  for (const none of ["", "bozuk"]) { vi.stubEnv("ERROR_ALERT_WEBHOOK_URL", none); await alert("a"); } expect(sent).not.toHaveBeenCalled();
  vi.stubEnv("ERROR_ALERT_WEBHOOK_URL", "https://alarm.test/x"); await alert("bir"); await alert("iki"); expect(sent).toHaveBeenCalledOnce(); expect(sent.mock.calls[0]![1]!.body).toBe('{"text":"bir"}');
});
test("canlıda SITE_URL olmadan başlamaz", async () => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("SITE_URL", undefined); vi.resetModules(); const live = await import("../src/env.ts"); expect(() => live.env()).toThrow(/SITE_URL/); });

test("bir ziyaretçi çökme raporunu tüketince ötekiler etkilenmez", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(console, "log").mockImplementation(() => {});
  const post = async (ip: string, body: unknown) => (await POST(new Request("http://localhost/api/crash", { method: "POST", headers: { "cf-connecting-ip": ip }, body: JSON.stringify(body) }))).status, ok = { kind: "error", message: "deneme" };
  expect(await post("192.0.2.9", { kind: "yok", message: "x" })).toBe(400);
  const first = await post("192.0.2.1", ok); expect(first).toBeLessThan(300); for (let i = 0; i < 9; i++) await post("192.0.2.1", ok);
  expect(await post("192.0.2.1", ok)).toBe(429); expect(await post("192.0.2.2", ok)).toBe(first);
});
