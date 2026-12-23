import { describe, it, expect, vi, afterEach } from "vitest";
import worker from "./index.js";
const endpoint = "https://tradehax-cron.example/v1/discord-test";
afterEach(() => vi.unstubAllGlobals());
describe("cron webhook posting", () => {
  it("never makes outgoing requests for retired HTTP test requests, even with a legacy token", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const env = { DISCORD_WEBHOOK_URL: "https://example.invalid/webhook", DISCORD_TEST_TOKEN: "test-only" };
    for(const request of [new Request(endpoint), new Request(endpoint, { method: "POST" }), new Request(endpoint, { method: "POST", headers: { Authorization: "Bearer test-only" } })]) {
      expect((await worker.fetch(request, env)).status).toBe(404);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("retains the scheduled post behavior, with all outbound calls mocked", async () => {
    const webhook = "https://example.invalid/webhook";
    const fetcher = vi.fn(async (url, init) => {
      if (String(url).includes("api.github.com")) return Response.json({ workflow_runs: [{ id: 1, status: "in_progress", created_at: new Date().toISOString() }] });
      if (String(url).includes("/v1/chain-summary/")) return Response.json({ spot: 6000, levels: {} });
      if (String(url).includes("/data/alerts.json")) return Response.json({ alerts: [] });
      if (url === webhook) return new Response(null, { status: init?.method === "POST" ? 204 : 405 });
      throw new Error("unexpected external call");
    });
    vi.stubGlobal("fetch", fetcher);
    let pending;
    await worker.scheduled({ cron: "test" }, { GH_TOKEN: "fixture-only", DISCORD_WEBHOOK_URL: webhook }, { waitUntil: promise => { pending = promise; } });
    await pending;
    const calls = fetcher.mock.calls.filter(([url]) => url === webhook);
    expect(calls).toHaveLength(1);
    const [, init] = calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toMatchObject({ username: "TradeHax Signal Desk", content: expect.stringContaining("**SPX GEX** spot **6000.00**") });
  });
});
