// Writes a Cloudflare API deploy payload for tradehax-quote (for the Cloudflare MCP `execute` tool).
// Usage: node worker-quote/deploy-payload.mjs /workspace/tradehax-deploy/deploy-quote.js
// `npx wrangler deploy` from worker-quote/ works too if you have a token. No secrets needed.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const out = process.argv[2] ?? "/workspace/tradehax-deploy/deploy-quote.js";
mkdirSync(dirname(out), { recursive: true });
const src = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const code = `async () => {
  const src = ${JSON.stringify(src)};
  const metadata = { main_module: 'worker.js', compatibility_date: '2026-11-30', bindings: [{ type: 'ratelimit', name: 'LIMITER', namespace_id: '3303', simple: { limit: 60, period: 60 } }], keep_bindings: ['plain_text','secret_text','secret_key'] };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('worker.js', new Blob([src], { type: 'application/javascript+module' }), 'worker.js');
  const r = await cloudflare.request({ method: 'POST', path: \`/accounts/\${accountId}/workers/scripts/tradehax-quote/versions\`, body: form });
  return { id: r.result.id, bindings: r.result.resources?.bindings?.map(b => ({name:b.name,type:b.type})) };
}`;
writeFileSync(out, code);
console.log(`wrote ${out} (${code.length} bytes)`);
