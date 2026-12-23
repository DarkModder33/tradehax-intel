import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { JOBS } from "./jobs.mjs";

const root = path.resolve(process.env.DATA_DIR ?? "data");

function metaOf(payload) {
  if (payload?.earnings) {
    return {
      asOf: payload.earnings.meta?.asOf ?? null,
      source: "Nasdaq calendars",
      rows: (payload.earnings.meta?.rows ?? 0) + (payload.economic.meta?.rows ?? 0),
      delay: "daily",
      unavailable: Boolean(payload.earnings.meta?.unavailable && payload.economic.meta?.unavailable),
      error: payload.earnings.meta?.error,
    };
  }
  return payload.meta;
}

/** @param {string} dir
 * @param {Record<string, () => Promise<object>>} jobs
 */
export async function buildDatasets(dir = root, jobs = JOBS) {
  await mkdir(dir, { recursive: true });
  /** @type {Record<string, unknown>} */
  const datasets = {};
  for (const [name, job] of Object.entries(jobs)) {
    const payload = await job();
    datasets[name] = metaOf(payload);
    const file = path.join(dir, `${name}.json`);
    // A failed source keeps the last good file instead of blanking the page. The manifest
    // still records the failure so /status shows it.
    if (datasets[name]?.unavailable) {
      // IV and options-history are both read independently of iv.json by downstream consumers.
      if (name === "iv") {
        for (const extra of ["iv-history.json", "options-history.json"]) {
          const dest = path.join(dir, extra);
          const priorExtra = await readFile(dest, "utf8").then(JSON.parse).catch(() => null);
          if (priorExtra && typeof priorExtra === "object" && !Array.isArray(priorExtra)) {
            await writeFile(dest, JSON.stringify({ ...priorExtra, stale: true, error: datasets[name].error ?? "IV source failed" }));
          }
        }
      }
      const prior = await readFile(file, "utf8").then(JSON.parse).catch(() => null);
      const priorRows = prior?.rows;
      const validRows = Array.isArray(priorRows) || Boolean(priorRows && typeof priorRows === "object");
      // An observed empty result is a valid publication, not a failed source.
      if (validRows && prior?.meta?.unavailable === false && typeof prior.meta.asOf === "string" && Number.isFinite(Date.parse(prior.meta.asOf))) {
        datasets[name] = { ...prior.meta, stale: true, error: datasets[name].error ?? "source failed; kept the last good file" };
        // The dataset page reads the file directly, and must see the same stale state as /status.
        // Do not discard valid rows, timestamps or secondary snapshots on a failed fetch.
        const retained = { ...prior, meta: datasets[name] };
        if (name === "oi-change") { delete retained.snapshot; delete retained.files; }
        await writeFile(file, JSON.stringify(retained, null, 2));
        console.log(`${name}: unavailable, kept last good file from ${prior.meta?.asOf ?? "unknown"}`);
        continue;
      }
    }
    // Sidecar files are stored separately; never duplicate the large label-free OI baseline
    // inside the small public change table fetched by browsers and the news job.
    const published = name === "oi-change" ? { meta: payload.meta, rows: payload.rows, note: payload.note } : payload;
    await writeFile(file, JSON.stringify(published, null, 2));
    if (payload.history) await writeFile(path.join(dir, "iv-history.json"), JSON.stringify(payload.history, null, 2));
    if (payload.snapshot) await writeFile(path.join(dir, "oi-snapshot.json"), JSON.stringify({ snapshot: payload.snapshot }));
    for (const [extra, body] of Object.entries(payload.files ?? {})) await writeFile(path.join(dir, extra), JSON.stringify(body));
    console.log(`${name}: ${datasets[name].unavailable ? "unavailable" : datasets[name].rows + " rows"}`);
  }
  const manifest = { generatedAt: new Date().toISOString(), datasets };
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("run.mjs")) {
  await buildDatasets();
}
