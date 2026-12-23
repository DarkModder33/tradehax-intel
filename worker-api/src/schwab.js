import { b64url, fromB64url, randomToken, sha256Hex } from "./session.js";

const TOKEN_URL = "https://api.schwabapi.com/v1/oauth/token";
const TRADER_API = "https://api.schwabapi.com/trader/v1";
const STATE_TTL = 10 * 60;
const APPROVAL_TTL = 2 * 60;
const refreshes = new WeakMap();

export class SchwabError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "SchwabError";
    this.status = status;
  }
}

export function schwabConfigured(env) {
  return Boolean(env.SCHWAB_APP_KEY && env.SCHWAB_APP_SECRET && env.SCHWAB_REDIRECT_URI && env.SCHWAB_TOKEN_ENCRYPTION_KEY);
}

function requireConfigured(env) {
  if (!schwabConfigured(env)) throw new SchwabError("Schwab account access is not configured.", 503);
}

function encryptionKey(env) {
  let bytes;
  try {
    bytes = fromB64url(env.SCHWAB_TOKEN_ENCRYPTION_KEY);
  } catch {
    throw new SchwabError("Schwab token encryption is misconfigured.", 503);
  }
  if (bytes.length !== 32) throw new SchwabError("Schwab token encryption is misconfigured.", 503);
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encryptTokens(env, tokens) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(env), new TextEncoder().encode(JSON.stringify(tokens)));
  return JSON.stringify({ iv: b64url(iv), data: b64url(cipher) });
}

async function decryptTokens(env, blob) {
  try {
    const sealed = JSON.parse(blob);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64url(sealed.iv) }, await encryptionKey(env), fromB64url(sealed.data));
    const tokens = JSON.parse(new TextDecoder().decode(plain));
    if (typeof tokens.access_token !== "string" || typeof tokens.refresh_token !== "string" || !Number.isFinite(tokens.expires_at)) throw new Error("invalid token record");
    return tokens;
  } catch {
    throw new SchwabError("Stored Schwab authorization is unreadable. Reconnect your account.", 401);
  }
}

async function saveTokens(env, userId, tokens) {
  const now = Math.floor(Date.now() / 1000);
  const accessExpiresAt = now + Math.max(0, Number(tokens.expires_in) || 0);
  const current = await env.DB.prepare("SELECT token_blob FROM schwab_connections WHERE user_id = ?").bind(userId).first();
  const saved = {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: accessExpiresAt,
  };
  if (!saved.refresh_token && current) {
    const previous = await decryptTokens(env, current.token_blob);
    saved.refresh_token = previous.refresh_token;
  }
  if (!saved.access_token || !saved.refresh_token || !saved.expires_at) {
    throw new SchwabError("Schwab did not return usable OAuth tokens.", 502);
  }
  await env.DB.prepare(
    `INSERT INTO schwab_connections (user_id, token_blob, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET token_blob = excluded.token_blob, updated_at = excluded.updated_at`,
  ).bind(userId, await encryptTokens(env, saved), now).run();
}

function basicAuth(env) {
  return `Basic ${btoa(`${env.SCHWAB_APP_KEY}:${env.SCHWAB_APP_SECRET}`)}`;
}

async function tokenRequest(env, params) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: basicAuth(env), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(10000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      throw new SchwabError("Schwab rejected the app credentials or authorization (401). Check Trader API approval, app key/secret, and the exact registered redirect URI.", 401);
    }
    throw new SchwabError(`Schwab OAuth failed (${response.status}).`, response.status >= 400 && response.status < 500 ? 401 : 502);
  }
  return body;
}

export async function beginSchwabConnect(env, userId) {
  requireConfigured(env);
  const state = randomToken();
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("DELETE FROM schwab_oauth_states WHERE expires_at < ? OR used_at IS NOT NULL").bind(now).run();
  await env.DB.prepare("INSERT INTO schwab_oauth_states (state_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256Hex(state), userId, now + STATE_TTL).run();
  const authorize = new URL("https://api.schwabapi.com/v1/oauth/authorize");
  authorize.searchParams.set("client_id", env.SCHWAB_APP_KEY);
  authorize.searchParams.set("redirect_uri", env.SCHWAB_REDIRECT_URI);
  authorize.searchParams.set("scope", "api");
  authorize.searchParams.set("state", state);
  return { authorizeUrl: authorize.toString(), expiresIn: STATE_TTL };
}

function accountRedirect(env, status) {
  const base = (env.SITE_URL || "https://tradehaxai.tech").replace(/\/+$/, "");
  return `${base}/account/?schwab=${encodeURIComponent(status)}`;
}

export async function completeSchwabConnect(env, url) {
  requireConfigured(env);
  const state = url.searchParams.get("state") ?? "";
  if (state.length < 20 || state.length > 100) return accountRedirect(env, "error");
  const stateHash = await sha256Hex(state);
  const now = Math.floor(Date.now() / 1000);
  const consumed = await env.DB.prepare(
    "UPDATE schwab_oauth_states SET used_at = ? WHERE state_hash = ? AND used_at IS NULL AND expires_at > ?",
  ).bind(now, stateHash, now).run();
  if (!consumed?.meta?.changes) return accountRedirect(env, "error");
  const row = await env.DB.prepare("SELECT user_id FROM schwab_oauth_states WHERE state_hash = ?").bind(stateHash).first();
  if (!row?.user_id || url.searchParams.has("error")) return accountRedirect(env, "error");
  const code = url.searchParams.get("code");
  if (!code) return accountRedirect(env, "error");
  try {
    const tokens = await tokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: env.SCHWAB_REDIRECT_URI });
    await saveTokens(env, row.user_id, tokens);
    return accountRedirect(env, "connected");
  } catch (error) {
    console.error("Schwab OAuth callback failed", String(error?.message ?? error).slice(0, 200));
    return accountRedirect(env, "error");
  }
}

async function readTokens(env, userId) {
  const row = await env.DB.prepare("SELECT token_blob FROM schwab_connections WHERE user_id = ?").bind(userId).first();
  return row ? decryptTokens(env, row.token_blob) : null;
}

async function refreshTokens(env, userId, current, force = false) {
  if (!current?.refresh_token) throw new SchwabError("Schwab authorization expired. Reconnect your account.", 401);
  let pending = refreshes.get(env);
  if (!pending) {
    pending = new Map();
    refreshes.set(env, pending);
  }
  if (!pending.has(userId)) {
    const refresh = (async () => {
      try {
        const latest = await readTokens(env, userId);
        if (latest?.expires_at > Math.floor(Date.now() / 1000) + 60 && (!force || latest.access_token !== current.access_token)) return latest;
        const refreshed = await tokenRequest(env, { grant_type: "refresh_token", refresh_token: (latest ?? current).refresh_token });
        await saveTokens(env, userId, { ...refreshed, refresh_token: refreshed.refresh_token ?? (latest ?? current).refresh_token });
        return readTokens(env, userId);
      } catch (error) {
        if (error instanceof SchwabError && error.status === 401) {
          throw new SchwabError("Schwab authorization expired or the app is not authorized. Reconnect your account and verify Trader API access.", 401);
        }
        throw error;
      }
    })();
    pending.set(userId, refresh);
  }
  try {
    return await pending.get(userId);
  } finally {
    pending.delete(userId);
    if (pending.size === 0) refreshes.delete(env);
  }
}

async function accessToken(env, userId, forceRefresh = false) {
  requireConfigured(env);
  const tokens = await readTokens(env, userId);
  if (!tokens) throw new SchwabError("Connect a Schwab account first.", 401);
  if (forceRefresh || tokens.expires_at <= Math.floor(Date.now() / 1000) + 60) {
    return (await refreshTokens(env, userId, tokens, forceRefresh)).access_token;
  }
  return tokens.access_token;
}

function upstreamError(response, body) {
  const detail = body?.errors?.[0]?.detail;
  if (response.status === 401) {
    return new SchwabError("Schwab rejected this app or access token (401). Verify Trader API approval and reconnect if the token is expired.", 401);
  }
  if (response.status === 403) return new SchwabError("Schwab denied this account operation (403). Verify the authorized account and API permissions.", 403);
  return new SchwabError(`Schwab API request failed (${response.status})${detail ? `: ${String(detail).slice(0, 160)}` : ""}.`, 502);
}

async function schwabFetch(env, userId, path, init = {}) {
  const call = (token) => fetch(`${TRADER_API}${path}`, {
    ...init,
    headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10000),
  });
  let response = await call(await accessToken(env, userId));
  if (response.status === 401) response = await call(await accessToken(env, userId, true));
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw upstreamError(response, body);
  }
  const text = await response.text();
  return { body: text ? JSON.parse(text) : null, response };
}

export async function schwabStatus(env, userId) {
  const configured = schwabConfigured(env);
  const table = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schwab_connections'").first();
  const row = table ? await env.DB.prepare("SELECT updated_at FROM schwab_connections WHERE user_id = ?").bind(userId).first() : null;
  return { configured, connected: Boolean(row), ordersEnabled: configured && env.SCHWAB_TRADING_ENABLED === "true", linkedAt: row?.updated_at ?? null };
}

export async function disconnectSchwab(env, userId) {
  for (const table of ["schwab_connections","schwab_order_approvals","schwab_oauth_states"]) {
    if (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first())
      await env.DB.prepare("DELETE FROM " + table + " WHERE user_id = ?").bind(userId).run();
  }
  return { ok: true };
}

async function listAccountNumbers(env, userId) {
  const { body } = await schwabFetch(env, userId, "/accounts/accountNumbers");
  if (!Array.isArray(body)) throw new SchwabError("Schwab returned an invalid account list.", 502);
  return body;
}

export async function schwabAccounts(env, userId) {
  const accountNumbers = await listAccountNumbers(env, userId);
  const accounts = (await schwabFetch(env, userId, "/accounts?fields=positions")).body;
  return { accountNumbers, accounts };
}

async function ownedAccountHash(env, userId, accountHash) {
  if (typeof accountHash !== "string" || accountHash.length < 8 || accountHash.length > 100) throw new SchwabError("Choose a valid linked account.", 400);
  const accounts = await listAccountNumbers(env, userId);
  if (!accounts.some((account) => account.hashValue === accountHash)) throw new SchwabError("That account is not linked to this user.", 403);
  return encodeURIComponent(accountHash);
}

export async function schwabOrders(env, userId, accountHash, from, to) {
  const account = await ownedAccountHash(env, userId, accountHash);
  const now = Date.now();
  const toDate = to ? new Date(to) : new Date(now);
  const fromDate = from ? new Date(from) : new Date(now - 24 * 60 * 60 * 1000);
  if (!Number.isFinite(toDate.getTime()) || !Number.isFinite(fromDate.getTime()) || fromDate > toDate || toDate.getTime() > now + 60_000 || toDate.getTime() - fromDate.getTime() > 60 * 24 * 60 * 60 * 1000) {
    throw new SchwabError("Use a valid order-history range of 60 days or less.", 400);
  }
  const query = new URLSearchParams({ fromEnteredTime: fromDate.toISOString(), toEnteredTime: toDate.toISOString() });
  return (await schwabFetch(env, userId, `/accounts/${account}/orders?${query}`)).body;
}

function safeOrderLimit(env, body) {
  const symbol = body?.symbol;
  const instruction = body?.instruction;
  const quantity = Number(body?.quantity);
  const limitPrice = Number(body?.limitPrice);
  const maxQuantity = Math.max(1, Math.min(100, Number(env.SCHWAB_MAX_ORDER_QUANTITY) || 1));
  const maxNotional = Math.max(1, Number(env.SCHWAB_MAX_ORDER_NOTIONAL) || 500);
  if (typeof symbol !== "string" || symbol.length !== 21 || !symbol.slice(0, 6).trim() || !/^[A-Z0-9. ]{6}\d{6}[CP]\d{8}$/.test(symbol)) throw new SchwabError("Use a valid OCC option symbol.", 400);
  if (!["BUY_TO_OPEN", "SELL_TO_CLOSE"].includes(instruction)) throw new SchwabError("Only long-option buys and sell-to-close orders are enabled.", 400);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity) throw new SchwabError(`Quantity must be between 1 and ${maxQuantity}.`, 400);
  if (!Number.isFinite(limitPrice) || limitPrice <= 0 || Math.round(limitPrice * 100) !== limitPrice * 100) throw new SchwabError("Use a positive limit price with no more than two decimal places.", 400);
  const premiumValue = Math.round(limitPrice * quantity * 100 * 100) / 100;
  if (premiumValue > maxNotional) throw new SchwabError(`Estimated option premium exceeds the configured $${maxNotional} per-order limit.`, 400);
  return {
    symbol,
    instruction,
    quantity,
    limitPrice: limitPrice.toFixed(2),
    estimatedDebit: instruction === "BUY_TO_OPEN" ? premiumValue : 0,
    estimatedCredit: instruction === "SELL_TO_CLOSE" ? premiumValue : 0,
  };
}

export async function previewSchwabOrder(env, userId, body) {
  if (env.SCHWAB_TRADING_ENABLED !== "true") throw new SchwabError("Live order submission is disabled. Enable it only after confirming the Schwab app and account.", 503);
  const accountHash = await ownedAccountHash(env, userId, body?.accountHash);
  const order = safeOrderLimit(env, body);
  const approvalToken = randomToken();
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("DELETE FROM schwab_order_approvals WHERE expires_at < ? OR used_at IS NOT NULL").bind(now).run();
  await env.DB.prepare(
    "INSERT INTO schwab_order_approvals (approval_hash, user_id, account_hash, order_json, expires_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(await sha256Hex(approvalToken), userId, decodeURIComponent(accountHash), JSON.stringify(order), now + APPROVAL_TTL).run();
  return {
    approvalToken,
    expiresIn: APPROVAL_TTL,
    order,
    estimatedDebit: order.estimatedDebit,
    estimatedCredit: order.estimatedCredit,
    maximumLoss: order.estimatedDebit,
  };
}

export async function submitSchwabOrder(env, userId, approvalToken) {
  if (env.SCHWAB_TRADING_ENABLED !== "true") throw new SchwabError("Live order submission is disabled.", 503);
  if (typeof approvalToken !== "string" || approvalToken.length < 20 || approvalToken.length > 100) throw new SchwabError("A valid, unexpired order approval is required.", 400);
  const approvalHash = await sha256Hex(approvalToken);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    "SELECT account_hash, order_json FROM schwab_order_approvals WHERE approval_hash = ? AND user_id = ? AND used_at IS NULL AND expires_at > ?",
  ).bind(approvalHash, userId, now).first();
  if (!row) throw new SchwabError("Order approval is expired or already used. Preview the order again.", 400);
  const claimed = await env.DB.prepare(
    "UPDATE schwab_order_approvals SET used_at = ? WHERE approval_hash = ? AND user_id = ? AND used_at IS NULL AND expires_at > ?",
  ).bind(now, approvalHash, userId, now).run();
  if (!claimed?.meta?.changes) throw new SchwabError("Order approval is expired or already used. Preview the order again.", 400);
  const account = await ownedAccountHash(env, userId, row.account_hash);
  const order = JSON.parse(row.order_json);
  const payload = {
    session: "NORMAL",
    duration: "DAY",
    orderType: "LIMIT",
    price: order.limitPrice,
    orderStrategyType: "SINGLE",
    orderLegCollection: [{
      instruction: order.instruction,
      quantity: order.quantity,
      instrument: { symbol: order.symbol, assetType: "OPTION" },
    }],
  };
  const { body, response } = await schwabFetch(env, userId, `/accounts/${account}/orders`, { method: "POST", body: JSON.stringify(payload) });
  const location = response.headers.get("Location");
  const orderId = location?.split("/").filter(Boolean).at(-1) ?? null;
  return { submitted: true, orderId, status: response.status, result: body };
}
