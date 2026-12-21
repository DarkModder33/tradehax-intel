/**
 * Browser account state. The session token lives in localStorage (`tradehax.session`) with a
 * SameSite=Lax cookie backup (`tradehax_session`) so sign-in survives Safari / private-mode
 * localStorage wipes. Bearer goes to tradehax-api / tradehax-ai. Plan cache (`tradehax.plan`, 24 h)
 * avoids Pro UI flash; the server re-checks on every page view and AI question.
 */
import type { Plan } from "./plans";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "https://tradehax-api.mike-flaherty.workers.dev").replace(/\/+$/, "");
const TOKEN_KEY = "tradehax.session";
const PLAN_KEY = "tradehax.plan";
const COOKIE_TOKEN = "tradehax_session";
const PLAN_TTL = 24 * 3600 * 1000;
const TOKEN_MAX_AGE = 30 * 86400; // matches SESSION_DAYS on the API

export interface Account {
  signedIn: boolean;
  plan: Plan;
  email?: string | null;
  status?: string | null;
  interval?: "month" | "year" | null;
  trialEnd?: number | null;
  periodEnd?: number | null;
  cancelAtPeriodEnd?: boolean;
  paymentFailed?: boolean;
  hasBilling?: boolean;
  trialUsed?: boolean;
  token?: string;
}

export interface BillingConfig {
  billing: boolean;
  emailLogin: boolean;
  passwordLogin?: boolean;
  trialDays: number;
  prices: { month: number; year: number };
  portalLoginUrl: string | null;
}

export interface SchwabStatus {
  connected: boolean;
  ordersEnabled: boolean;
  linkedAt: number | null;
}

export interface SchwabAccountNumber {
  accountNumber: string;
  hashValue: string;
}

export interface SchwabPosition {
  instrument?: { symbol?: string; description?: string };
  longQuantity?: number;
  shortQuantity?: number;
  marketValue?: number;
  averagePrice?: number;
}

export interface SchwabAccountDetail {
  securitiesAccount?: {
    accountNumber?: string;
    displayAcctId?: string;
    type?: string;
    roundTrips?: number;
    isDayTrader?: boolean;
    isClosingOnlyRestricted?: boolean;
    currentBalances?: Record<string, number>;
    initialBalances?: Record<string, number>;
    projectedBalances?: Record<string, number>;
    positions?: SchwabPosition[];
  };
  aggregatedBalance?: {
    currentLiquidationValue?: number;
    liquidationValue?: number;
    intradayBuyingPowerAmount?: number;
    currentIntradayBuyingPowerAmount?: number;
  };
}

export interface SchwabAccounts {
  accountNumbers: SchwabAccountNumber[];
  accounts: SchwabAccountDetail[];
}

export interface SchwabOrder {
  orderId?: number | string;
  status?: string;
  orderType?: string;
  price?: number | string;
  enteredTime?: string;
}

export interface SchwabOrderPreview {
  approvalToken: string;
  expiresIn: number;
  order: { symbol: string; instruction: "BUY_TO_OPEN" | "SELL_TO_CLOSE"; quantity: number; limitPrice: string };
  estimatedDebit: number;
  estimatedCredit: number;
  maximumLoss: number;
}

export interface State {
  plan: Plan;
  account: Account | null;
  loading: boolean;
}

export function readCachedPlan(raw: string | null, now = Date.now()): Plan {
  try {
    const parsed = raw ? (JSON.parse(raw) as { plan?: string; until?: number }) : null;
    return parsed?.plan === "pro" && typeof parsed.until === "number" && parsed.until > now ? "pro" : "free";
  } catch {
    return "free";
  }
}

export function planFromAccount(account: Pick<Account, "signedIn" | "plan"> | null): Plan {
  return account?.signedIn && account.plan === "pro" ? "pro" : "free";
}

const SERVER: State = { plan: "free", account: null, loading: false };
let state: State = SERVER;
let started = false;
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  if (typeof document !== "undefined") document.documentElement.dataset.plan = state.plan;
  for (const listener of listeners) listener();
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  try {
    const parts = document.cookie.split("; ");
    for (const part of parts) {
      const eq = part.indexOf("=");
      if (eq < 0) continue;
      if (part.slice(0, eq) === name) return decodeURIComponent(part.slice(eq + 1));
    }
    return null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string | null, maxAgeSec: number) {
  if (typeof document === "undefined") return;
  try {
    // Secure is required for Safari / iOS to retain the cookie across tabs and after the
    // temporary (device-link / checkout) sign-in flow; without it the backup is dropped.
    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    if (!value) {
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
      return;
    }
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax${secure}`;
  } catch {
    // Cookie blocked — localStorage is the primary store.
  }
}

export function getToken(): string | null {
  const fromStorage = storage()?.getItem(TOKEN_KEY);
  if (fromStorage) return fromStorage;
  const fromCookie = readCookie(COOKIE_TOKEN);
  if (fromCookie) {
    try {
      storage()?.setItem(TOKEN_KEY, fromCookie);
    } catch {
      /* ignore */
    }
    return fromCookie;
  }
  return null;
}

function saveAccount(account: Account) {
  const store = storage();
  if (account.token) {
    try {
      store?.setItem(TOKEN_KEY, account.token);
    } catch {
      /* private mode */
    }
    writeCookie(COOKIE_TOKEN, account.token, TOKEN_MAX_AGE);
  }
  const plan = planFromAccount(account);
  if (plan === "pro") {
    try {
      store?.setItem(PLAN_KEY, JSON.stringify({ plan, until: Date.now() + PLAN_TTL }));
    } catch {
      /* ignore */
    }
  } else {
    try {
      store?.removeItem(PLAN_KEY);
    } catch {
      /* ignore */
    }
  }
  const { token, ...rest } = account;
  void token;
  emit({ account: rest, plan, loading: false });
}

export function signOutLocal() {
  try {
    storage()?.removeItem(TOKEN_KEY);
    storage()?.removeItem(PLAN_KEY);
  } catch {
    /* ignore */
  }
  writeCookie(COOKIE_TOKEN, null, 0);
  emit({ account: { signedIn: false, plan: "free" }, plan: "free", loading: false });
}

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function api<T>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; body: T }> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...authHeaders(), ...(init.headers ?? {}) },
    cache: "no-store",
    credentials: "omit",
  });
  const body = (await response.json().catch(() => ({}))) as T;
  return { ok: response.ok, status: response.status, body };
}

/** Re-check the session with the server. Visitors without a token never call the API. */
export async function refresh(): Promise<void> {
  if (!getToken()) {
    emit({ account: { signedIn: false, plan: "free" }, plan: "free", loading: false });
    return;
  }
  emit({ loading: true });
  try {
    const { ok, body } = await api<Account>("/v1/me");
    if (!ok) throw new Error("me failed");
    if (!body.signedIn) signOutLocal();
    else {
      saveAccount({ ...body, token: body.token ?? getToken() ?? undefined });
    }
  } catch {
    emit({ loading: false });
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  const token = getToken();
  state = { plan: readCachedPlan(storage()?.getItem(PLAN_KEY) ?? null), account: null, loading: Boolean(token) };
  void refresh();
  window.addEventListener("storage", (event) => {
    if (event.key === TOKEN_KEY || event.key === PLAN_KEY) void refresh();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void refresh();
  });
}

export function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState(): State {
  return state;
}

export function getServerState(): State {
  return SERVER;
}

export async function getConfig(): Promise<BillingConfig | null> {
  try {
    const { ok, body } = await api<BillingConfig>("/v1/config");
    return ok ? body : null;
  } catch {
    return null;
  }
}

export async function startCheckout(interval: "month" | "year", email?: string): Promise<{ url?: string; error?: string; status: number }> {
  try {
    const { body, status } = await api<{ url?: string; message?: string; error?: string }>("/v1/checkout", { method: "POST", body: JSON.stringify({ interval, email }) });
    return { url: body.url, error: body.message ?? body.error, status };
  } catch {
    return { error: "Checkout could not be reached. Check your connection and try again.", status: 0 };
  }
}

export async function openPortal(): Promise<{ url?: string; error?: string }> {
  try {
    const { body } = await api<{ url?: string; message?: string; error?: string }>("/v1/portal", { method: "POST" });
    return { url: body.url, error: body.message ?? body.error };
  } catch {
    return { error: "Billing could not be reached. Try again in a minute." };
  }
}

export async function connectSchwab(): Promise<{ authorizeUrl?: string; error?: string }> {
  try {
    const { ok, body } = await api<{ authorizeUrl?: string; error?: string }>("/v1/schwab/connect", { method: "POST" });
    return { authorizeUrl: body.authorizeUrl, error: ok ? undefined : body.error ?? "Could not connect Schwab." };
  } catch {
    return { error: "Schwab account access could not be reached. Try again in a minute." };
  }
}

export async function getSchwabStatus(): Promise<{ status?: SchwabStatus; error?: string }> {
  try {
    const { ok, body } = await api<SchwabStatus & { error?: string }>("/v1/schwab/status");
    return ok ? { status: body } : { error: body.error ?? "Could not check the Schwab connection." };
  } catch {
    return { error: "Schwab account access could not be reached. Try again in a minute." };
  }
}

export async function disconnectSchwab(): Promise<{ error?: string }> {
  try {
    const { ok, body } = await api<{ error?: string }>("/v1/schwab/disconnect", { method: "POST" });
    return ok ? {} : { error: body.error ?? "Could not disconnect Schwab." };
  } catch {
    return { error: "Schwab account access could not be reached. Try again in a minute." };
  }
}

export async function getSchwabAccounts(): Promise<{ accounts?: SchwabAccounts; error?: string }> {
  try {
    const { ok, body } = await api<SchwabAccounts & { error?: string }>("/v1/schwab/accounts");
    return ok ? { accounts: body } : { error: body.error ?? "Could not load Schwab accounts." };
  } catch {
    return { error: "Schwab account access could not be reached. Try again in a minute." };
  }
}

export async function getSchwabOrders(accountHash: string): Promise<{ orders?: SchwabOrder[]; error?: string }> {
  try {
    const query = new URLSearchParams({ accountHash });
    const { ok, body } = await api<SchwabOrder[] | { error?: string }>(`/v1/schwab/orders?${query}`);
    if (ok && Array.isArray(body)) return { orders: body };
    return { error: Array.isArray(body) ? "Could not load Schwab orders." : body.error ?? "Could not load Schwab orders." };
  } catch {
    return { error: "Schwab account access could not be reached. Try again in a minute." };
  }
}

export type SchwabOrderInput = {
  accountHash: string;
  symbol: string;
  instruction: "BUY_TO_OPEN" | "SELL_TO_CLOSE";
  quantity: number;
  limitPrice: number;
};

export async function previewSchwabOrder(order: SchwabOrderInput): Promise<{ preview?: SchwabOrderPreview; error?: string }> {
  try {
    const { ok, body } = await api<SchwabOrderPreview & { error?: string }>("/v1/schwab/orders/preview", { method: "POST", body: JSON.stringify(order) });
    return ok ? { preview: body } : { error: body.error ?? "Could not preview this order." };
  } catch {
    return { error: "Schwab account access could not be reached. Try again in a minute." };
  }
}

export async function submitSchwabOrder(approvalToken: string): Promise<{ orderId?: string | number | null; error?: string }> {
  try {
    const { ok, body } = await api<{ orderId?: string | number | null; error?: string }>("/v1/schwab/orders", { method: "POST", body: JSON.stringify({ approvalToken }) });
    return ok ? { orderId: body.orderId } : { error: body.error ?? "Schwab did not accept the order." };
  } catch {
    return { error: "Schwab account access could not be reached. Check the order status in Schwab before trying again." };
  }
}

async function signInWith(path: string, payload: object): Promise<{ error?: string }> {
  try {
    const { ok, body } = await api<Account & { error?: string }>(path, { method: "POST", body: JSON.stringify(payload) });
    if (!ok || !body.token) return { error: body.error ?? "Sign-in failed." };
    saveAccount(body);
    return {};
  } catch {
    return { error: "Sign-in could not be reached. Try again in a minute." };
  }
}

export const claimCheckout = (sessionId: string) => signInWith("/v1/auth/checkout", { session_id: sessionId });
export const redeemLink = (token: string) => signInWith("/v1/auth/redeem", { token });
export const loginPassword = (email: string, password: string) => signInWith("/v1/auth/password", { email, password });

export async function requestEmailLink(email: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, body } = await api<{ error?: string }>("/v1/auth/email", { method: "POST", body: JSON.stringify({ email }) });
    return { ok, error: body.error };
  } catch {
    return { ok: false, error: "Could not reach sign-in. Try again in a minute." };
  }
}

export async function deviceLink(): Promise<{ url?: string; error?: string }> {
  try {
    const { body } = await api<{ url?: string; error?: string }>("/v1/auth/link", { method: "POST" });
    return body;
  } catch {
    return { error: "Could not create a link. Try again." };
  }
}

export async function signOutEverywhere(): Promise<void> {
  await api("/v1/auth/logout-all", { method: "POST" }).catch(() => null);
  signOutLocal();
}
