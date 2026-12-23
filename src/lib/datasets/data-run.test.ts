import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildDatasets } from "../../../scripts/data/run.mjs";
import { oiChange } from "../../../scripts/data/jobs.mjs";

const dirs: string[] = [];
async function temp() {
  const dir = await mkdtemp(path.join(tmpdir(), "tradehax-data-test-"));
  dirs.push(dir);
  return dir;
}
async function read(dir: string, file: string) { return JSON.parse(await readFile(path.join(dir, file), "utf8")); }
afterEach(async () => { await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))); });

describe("published dataset integrity", () => {
  it("preserves the last OI publication and continues other jobs when the calendar needs updating", async () => {
    const dir = await temp();
    const meta = { source: "test", rows: 0, asOf: "2028-12-29T13:00:00Z", stale: false, unavailable: false };
    const baseline = { version: 2, symbols: {} };
    await writeFile(path.join(dir, "oi-change.json"), JSON.stringify({ meta, rows: [] }));
    await writeFile(path.join(dir, "oi-snapshot.json"), JSON.stringify(baseline));
    const manifest = await buildDatasets(dir, { "oi-change": () => oiChange(new Date("2029-01-01T15:00:00Z")), downstream: async () => ({ meta, rows: [] }) });
    expect(manifest.datasets["oi-change"]).toMatchObject({ stale: true, unavailable: false, error: expect.stringContaining("calendar unavailable") });
    expect(await read(dir, "oi-snapshot.json")).toEqual(baseline);
    expect(manifest.datasets.downstream).toEqual(meta);
  });
  it("keeps last-good rows and timestamp while displaying the same stale state in file and manifest", async () => {
    const dir = await temp();
    const meta = { source: "test", rows: 1, asOf: "2026-12-22T13:00:00Z", stale: false, unavailable: false };
    await writeFile(path.join(dir, "feed.json"), JSON.stringify({ meta, rows: [{ id: 1 }] }));
    const manifest = await buildDatasets(dir, { feed: async () => ({ meta: { ...meta, asOf: null, rows: 0, unavailable: true, error: "upstream unavailable" }, rows: [] }) });
    const file = await read(dir, "feed.json");
    expect(file.rows).toEqual([{ id: 1 }]);
    expect(file.meta).toEqual(manifest.datasets.feed);
    expect(file.meta).toMatchObject({ ...meta, stale: true, error: "upstream unavailable" });
  });

  it("retains a successfully published empty OI result on collection failure", async () => {
    const dir = await temp();
    const meta = { source: "test", rows: 0, asOf: "2026-12-22T13:00:00Z", stale: false, unavailable: false };
    await buildDatasets(dir, { "oi-change": async () => ({ meta, rows: [], note: "baseline warming" }) });
    await buildDatasets(dir, { "oi-change": async () => ({ meta: { ...meta, asOf: null, unavailable: true, error: "offline" }, rows: [] }) });
    expect(await read(dir, "oi-change.json")).toMatchObject({ meta: { ...meta, stale: true, error: "offline" }, rows: [], note: "baseline warming" });
  });

  it("marks retained IV sidecars stale, then clears the flag on successful refresh", async () => {
    const dir = await temp();
    const meta = { source: "test", rows: 1, asOf: "2026-12-22T13:00:00Z", stale: false, unavailable: false };
    const history = { series: { SPY: [] } };
    const options = { asOf: meta.asOf, series: { SPY: [] } };
    const jobs = { iv: async () => ({ meta, rows: [{ symbol: "SPY" }], history, files: { "options-history.json": options } }) };
    await buildDatasets(dir, jobs);
    await buildDatasets(dir, { iv: async () => ({ meta: { ...meta, rows: 0, unavailable: true, error: "offline" }, rows: [] }) });
    expect(await read(dir, "iv-history.json")).toMatchObject({ ...history, stale: true });
    expect(await read(dir, "options-history.json")).toMatchObject({ ...options, stale: true });
    await buildDatasets(dir, jobs);
    expect(await read(dir, "iv-history.json")).toEqual(history);
    expect(await read(dir, "options-history.json")).toEqual(options);
  });

  it("publishes a small OI table and stores its baseline separately, retaining it after failure", async () => {
    const dir = await temp();
    const meta = { source: "test", rows: 1, asOf: "2026-12-22T13:00:00Z", stale: false, unavailable: false };
    const state = { version: 2, symbols: { SPY: { latest: { day: "2026-12-22", source: "test", contracts: { OCC: 50 } } } } };
    await buildDatasets(dir, { "oi-change": async () => ({ meta, rows: [{ symbol: "OCC", change: 20 }], note: "changed", files: { "oi-snapshot.json": state } }) });
    expect(await read(dir, "oi-change.json")).toEqual({ meta, rows: [{ symbol: "OCC", change: 20 }], note: "changed" });
    expect(await read(dir, "oi-snapshot.json")).toEqual(state);
    await buildDatasets(dir, { "oi-change": async () => ({ meta: { ...meta, rows: 0, unavailable: true }, rows: [] }) });
    expect(await read(dir, "oi-snapshot.json")).toEqual(state);
    expect((await read(dir, "oi-change.json")).meta.stale).toBe(true);
  });
});
