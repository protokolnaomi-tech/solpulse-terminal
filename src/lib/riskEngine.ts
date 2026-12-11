// SolPulse Terminal — Liquidity-Adjusted Volatility Score (LAVS), version v1.
//
// Formula (v1, shared with the audit lane's independent reference
// implementation so a judge or third party can reproduce the score by hand):
//
//   turnover   = volume_usd.h24 / reserve_in_usd
//   shock      = abs(price_change_percentage.h24) / 100
//   depth_term = 1 - min(1, reserve_in_usd / 100_000)
//
//   raw  = 0.50 * min(1, shock * 3)
//        + 0.30 * min(1, turnover / 10)
//        + 0.20 * depth_term
//
//   LAVS = round(100 * raw, 2)
//
// Interpretation: 0 = deep + calm pool, 100 = thin pool with a violent 24h
// move. Higher = higher liquidity/slippage risk for the pool's base token.
// Inputs are POOL-level (a pool's own 24h volume, reserve, and 24h change),
// parsed from strings with Number() — CoinGecko onchain endpoints return
// numbers as strings. Pure functions: no I/O, fully unit-tested.
// Bump LAVS_VERSION whenever the weights change, so historical claims stay
// checkable.

export const LAVS_VERSION = "v1";

export interface LavsInput {
  /** Pool 24h volume in USD (volume_usd.h24). */
  volumeH24Usd: number;
  /** Pool reserve in USD (reserve_in_usd). */
  reserveUsd: number;
  /** Pool 24h price change in percent (price_change_percentage.h24). */
  changeH24Pct: number;
}

export interface LavsResult {
  score: number;
  turnover: number;
  shock: number;
  depthTerm: number;
  terms: { shock: number; turnover: number; depth: number };
}

export function computeLAVS(input: LavsInput): LavsResult {
  const reserve = input.reserveUsd;
  const turnover = reserve > 0 ? input.volumeH24Usd / reserve : 0;
  const shock = Math.abs(input.changeH24Pct) / 100;
  const depthTerm = 1 - Math.min(1, reserve / 100_000);
  const shockTerm = Math.min(1, shock * 3);
  const turnoverTerm = Math.min(1, turnover / 10);
  const raw = 0.5 * shockTerm + 0.3 * turnoverTerm + 0.2 * depthTerm;
  return {
    score: Math.round(100 * raw * 100) / 100,
    turnover,
    shock,
    depthTerm,
    terms: { shock: shockTerm, turnover: turnoverTerm, depth: depthTerm },
  };
}

/**
 * Linear slippage approximation for a market order of `tradeUsd` against a
 * pool of `liquidityUsd`. Returns null when liquidity is unknown.
 * This is an estimator, not a quote: real execution depends on the AMM curve.
 */
export function estimateSlippagePct(
  tradeUsd: number,
  liquidityUsd: number | null
): number | null {
  if (liquidityUsd === null || liquidityUsd <= 0 || tradeUsd <= 0) return null;
  return Math.min(99, (tradeUsd / liquidityUsd) * 100);
}
