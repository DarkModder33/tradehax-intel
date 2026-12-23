import { describe, it, expect, vi, afterEach } from "vitest";
import worker from "./index.js";
const endpoint = "https://tradehax-cron.example/v1/discord-test";
afterEach(() => vi.unstubAllGlobals());
describe("cron manual webhook test", () => {
  it("does not make requests if disabled, unauthorized or using the wrong method", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const env = { DISCORD_WEBHOOK_URL: "https://example.invalid/webhook" };
    expect((await worker.fetch(new Request(endpoint, { method: "POST" }), env)).status).toBe(404);
    expect((await worker.fetch(new Request(endpoint, { method: "POST" }), { ...env, DISCORD_TEST_TOKEN: "test-only" })).status).toBe(401);
    expect((await worker.fetch(new Request(endpoint, { method: "POST", headers: { Authorization: "Bearer wrong" } }), { ...env, DISCORD_TEST_TOKEN: "test-only" })).status).toBe(401);
    expect((await worker.fetch(new Request(endpoint), { ...env, DISCORD_TEST_TOKEN: "test-only" })).status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("allows only an authorized test and preserves the no-webhook behavior", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const response = await worker.fetch(new Request(endpoint, { method: "POST", headers: { Authorization: "Bearer test-only" } }), { DISCORD_TEST_TOKEN: "test-only" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ discord: "skipped-no-webhook" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
