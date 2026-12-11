import { NextResponse } from "next/server";
import {
  fetchMarkets,
  fetchOhlcSpread,
  fetchTrendingPools,
  getApiMode,
} from "@/lib/coingecko";
import { LAVS_VERSION, computeLAVS } from "@/lib/riskEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const attempted = getApiMode();
  const [{ coins: markets, source: marketsSource }, { pools, source: poolsSource }] =
    await Promise.all([fetchMarkets(), fetchTrendingPools()]);
  const mode = marketsSource === "live" ? attempted : "FIXTURE_REPLAY";
  let ohlcLive = 0;
  let ohlcTotal = 0;

  // Pool-level LAVS v1 scores (the auditable unit; same formula as the
  // audit lane's reference implementation).
  const poolScores = pools.map((pool) => ({
    name: pool.name,
    reserveUsd: pool.reserve_in_usd,
    volumeH24Usd: pool.volume_h24_usd,
    changeH24Pct: pool.price_change_h24_pct,
    lavs: computeLAVS({
      volumeH24Usd: pool.volume_h24_usd,
      reserveUsd: pool.reserve_in_usd,
      changeH24Pct: pool.price_change_h24_pct,
    }),
  }));

  const rows = await Promise.all(
    markets.slice(0, 10).map(async (coin) => {
      const { spread, source } = await fetchOhlcSpread(coin.id);
      ohlcTotal += 1;
      if (source === "live") ohlcLive += 1;
      // A coin inherits the LAVS of its matched trending pool (pool name
      // starts with the coin symbol, e.g. "SOL / USDC"). No matched pool
      // means no pool-level score — reported as null, never invented.
      const pool = pools.find((p) =>
        p.name.toUpperCase().startsWith(coin.symbol.toUpperCase() + " ")
      );
      const lavs = pool
        ? computeLAVS({
            volumeH24Usd: pool.volume_h24_usd,
            reserveUsd: pool.reserve_in_usd,
            changeH24Pct: pool.price_change_h24_pct,
          })
        : null;
      return {
        id: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        price: coin.current_price,
        marketCap: coin.market_cap,
        volume24h: coin.total_volume,
        change24hPct: coin.price_change_percentage_24h,
        spreadPct: Number(spread.toFixed(2)),
        liquidityUsd: pool ? pool.reserve_in_usd : null,
        lavs,
      };
    })
  );
  const ohlcSource =
    ohlcTotal === 0 ? "fixture" : ohlcLive === ohlcTotal ? "live" : ohlcLive === 0 ? "fixture" : "mixed";
  return NextResponse.json({
    mode,
    lavsVersion: LAVS_VERSION,
    sources: { markets: marketsSource, pools: poolsSource, ohlc: ohlcSource },
    count: rows.length,
    rows,
    pools: poolScores,
  });
}
