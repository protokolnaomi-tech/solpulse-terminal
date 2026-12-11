// SolPulse Terminal — CoinGecko API client.
// Live-first, fixture fallback: the public endpoint (api.coingecko.com) needs
// no key, but it is flaky for onchain pools (intermittent 401) and it ignores
// the `category` filter, so public mode uses a curated `ids` list instead.
// With COINGECKO_API_KEY set we use the pro host + category filter (Analyst).
// Every fetch reports its source ("live" | "fixture") so the UI banner and
// the API response stay honest about which mode actually served the data.
// 45s in-memory cache (matches CoinGecko's documented 45s refresh interval for
// /coins/markets), 429-aware.

import { readFileSync } from "fs";
import { join } from "path";

export type ApiMode = "LIVE_ANALYST_API" | "LIVE_PUBLIC_API" | "FIXTURE_REPLAY";
export type DataSource = "live" | "fixture";

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  price_change_percentage_24h: number;
  price_change_percentage_1h_in_currency: number;
}

export interface TrendingPool {
  id: string;
  name: string;
  reserve_in_usd: number;
  volume_h24_usd: number;
  price_change_h24_pct: number;
  base_token_id: string;
}

const CACHE_TTL_MS = 45_000;
const cache = new Map<string, { at: number; value: unknown }>();

function cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return Promise.resolve(hit.value as T);
  return loader().then((value) => {
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

/** Attempted live mode: Analyst when a key is set, otherwise public. */
export function getApiMode(): ApiMode {
  return process.env.COINGECKO_API_KEY ? "LIVE_ANALYST_API" : "LIVE_PUBLIC_API";
}

function hasKey(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY);
}

function baseUrl(): string {
  if (hasKey()) {
    return process.env.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3";
  }
  return "https://api.coingecko.com/api/v3";
}

/** Curated Solana-ecosystem ids: the public endpoint ignores `category`. */
const PUBLIC_IDS = [
  "solana",
  "jupiter",
  "raydium",
  "pyth-network",
  "helium",
  "bonk",
  "drift-protocol",
  "jito",
  "marinade-staked-sol",
  "orca",
].join(",");

async function cgFetch(path: string): Promise<unknown> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (hasKey()) headers["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY as string;
  const res = await fetch(`${baseUrl()}${path}`, { headers });
  if (res.status === 429) {
    throw new Error("CoinGecko rate limit (429) — try again shortly");
  }
  if (!res.ok) {
    throw new Error(`CoinGecko ${res.status} on ${path}`);
  }
  return res.json();
}

export interface FixtureData {
  markets: MarketCoin[];
  ohlc: Record<string, number[][]>;
  trending_pools: Array<{
    id: string;
    attributes: { name: string; reserve_in_usd: string; volume_usd: { h24: string }; price_change_percentage: { h24: string } };
    relationships: { base_token: { data: { id: string } } };
  }>;
}

export function loadFixture(): FixtureData {
  const raw = readFileSync(join(process.cwd(), "fixtures", "coingecko-solana-sample.json"), "utf-8");
  return JSON.parse(raw) as FixtureData;
}

export function normalizePools(raw: FixtureData["trending_pools"]): TrendingPool[] {
  return raw.map((p) => ({
    id: p.id,
    name: p.attributes.name,
    // Live + fixture values arrive as strings — parse Float, never cast blindly.
    reserve_in_usd: Number(p.attributes.reserve_in_usd),
    volume_h24_usd: Number(p.attributes.volume_usd.h24),
    price_change_h24_pct: Number(p.attributes.price_change_percentage.h24),
    base_token_id: p.relationships.base_token.data.id,
  }));
}

function spreadFromOhlc(rows: number[][]): number {
  if (!rows || rows.length === 0) return 0;
  const day = rows[rows.length - 1];
  const high = day[2];
  const low = day[3];
  return low > 0 ? ((high - low) / low) * 100 : 0;
}

export async function fetchMarkets(): Promise<{ coins: MarketCoin[]; source: DataSource }> {
  try {
    const path = hasKey()
      ? "/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=25"
      : `/coins/markets?vs_currency=usd&ids=${PUBLIC_IDS}&order=volume_desc&per_page=25`;
    const coins = await cached(`markets:${hasKey() ? "pro" : "public"}`, async () => {
      return (await cgFetch(path)) as MarketCoin[];
    });
    return { coins, source: "live" };
  } catch {
    return { coins: loadFixture().markets, source: "fixture" };
  }
}

export async function fetchOhlcSpread(
  coinId: string
): Promise<{ spread: number; source: DataSource }> {
  try {
    const rows = await cached(`ohlc:${coinId}`, async () => {
      return (await cgFetch(`/coins/${coinId}/ohlc?vs_currency=usd&days=1`)) as number[][];
    });
    return { spread: spreadFromOhlc(rows), source: "live" };
  } catch {
    return { spread: spreadFromOhlc(loadFixture().ohlc[coinId] ?? []), source: "fixture" };
  }
}

export async function fetchTrendingPools(): Promise<{ pools: TrendingPool[]; source: DataSource }> {
  try {
    const pools = await cached("trending_pools", async () => {
      const data = (await cgFetch("/onchain/networks/solana/trending_pools?page=1")) as {
        data: FixtureData["trending_pools"];
      };
      return normalizePools(data.data);
    });
    return { pools, source: "live" };
  } catch {
    return { pools: normalizePools(loadFixture().trending_pools), source: "fixture" };
  }
}
