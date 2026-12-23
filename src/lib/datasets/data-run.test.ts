import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildDatasets } from "../../../scripts/data/run.mjs";

const dirs: string[] = [];
async function temp() {
  const dir = await mkdtemp(path.join(tmpdir(), "tradehax-data-test-"));
  dirs.push(dir);
  return dir;
}
async function read(dir: string, file: string) { return JSON.parse(await readFile(path.join(dir, file), "utf8")); }
afterEach(async () => { await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))); });

describe("published dataset integrity", () => {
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
