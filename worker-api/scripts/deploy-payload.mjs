// Bundles tradehax-api and tradehax-ai with esbuild and writes a Cloudflare API deploy payload
// (an async arrow function for the Cloudflare MCP `execute` tool) to the given path.
// Usage: node worker-api/scripts/deploy-payload.mjs /workspace/tradehax-deploy/deploy.js
// Execute the generated payload to stage versions only, then verify bindings and deploy explicitly.
// Existing secrets are preserved; provisioning/rotating the shared session secret requires a separate action.
// `npx wrangler deploy` from worker-api/ and worker-ai/ works too if you have a token.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const out = process.argv[2] ?? "/workspace/tradehax-deploy/deploy.js";
mkdirSync(dirname(out), { recursive: true });
const bundle = (entry) => execFileSync("npx", ["--yes", "esbuild", entry, "--bundle", "--format=esm", "--platform=neutral", "--log-level=warning"], { encoding: "utf8", maxBuffer: 1 << 26 });
const api = bundle("worker-api/src/index.js");
const ai = bundle("worker-ai/index.js");
const d1 = /database_id = "([^"]+)"/.exec(readFileSync("worker-api/wrangler.toml", "utf8"))[1];

const code = `async () => {
  const api = ${JSON.stringify(api)};
  const ai = ${JSON.stringify(ai)};
  const upload = async (name, src, bindings) => {
    const metadata = { main_module: 'worker.js', compatibility_date: '2026-11-30', bindings, keep_bindings: ['plain_text', 'secret_text', 'secret_key'] };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('worker.js', new Blob([src], { type: 'application/javascript+module' }), 'worker.js');
    const r = await cloudflare.request({ method: 'POST', path: \`/accounts/\${accountId}/workers/scripts/\${name}/versions\`, body: form });
    return { id: r.result.id, bindings: r.result.resources?.bindings?.map(b => ({name:b.name,type:b.type})) };
  };
  const d1 = { type: 'd1', name: 'DB', id: '${d1}' };
  const out = {};
  out.api = await upload('tradehax-api', api, [d1, { type: 'ratelimit', name: 'LIMITER', namespace_id: '3302', simple: { limit: 20, period: 60 } }]);
  out.ai = await upload('tradehax-ai', ai, [d1, { type: 'ai', name: 'AI' }, { type: 'ratelimit', name: 'LIMITER', namespace_id: '3301', simple: { limit: 6, period: 60 } }, { type: 'kv_namespace', name: 'USAGE', namespace_id: 'f173a2ad2bad4975be38889c7c143fea' }]);
  return out;
}`;
writeFileSync(out, code);
console.log(`wrote ${out} (${code.length} bytes; api ${api.length}, ai ${ai.length})`);
