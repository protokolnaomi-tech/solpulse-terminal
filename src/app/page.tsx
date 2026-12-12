"use client";

import { useEffect, useState } from "react";

interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  price: number;
  volume24h: number;
  change24hPct: number;
  spreadPct: number;
  liquidityUsd: number | null;
  lavs: { score: number; turnover: number } | null;
}

interface PortfolioResp {
  wallet?: string;
  cluster?: string;
  count?: number;
  totalUiAmount?: number;
  balances?: Array<{
    mint: string;
    amount: string;
    decimals: number;
    uiAmount: number | null;
    sharePct: number;
  }>;
  error?: string;
}

interface PoolScore {
  name: string;
  reserveUsd: number;
  volumeH24Usd: number;
  changeH24Pct: number;
  lavs: { score: number };
}

interface MarketResp {
  mode: string;
  lavsVersion: string;
  rows: MarketRow[];
  pools: PoolScore[];
  error?: string;
}

function lavsColor(score: number): string {
  if (score >= 70) return "bg-red-500";
  if (score >= 40) return "bg-amber-400";
  return "bg-emerald-500";
}

export default function Home() {
  const [market, setMarket] = useState<MarketResp | null>(null);
  const [wallet, setWallet] = useState("");
  const [portfolio, setPortfolio] = useState<PortfolioResp | null>(null);
  const [thesis, setThesis] = useState("");
  const [attest, setAttest] = useState<Record<string, unknown> | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    fetch("/api/market")
      .then((r) => r.json())
      .then(setMarket)
      .catch((e) => setNote(`Market load failed: ${String(e)}`));
  }, []);

  async function loadPortfolio() {
    setPortfolio(null);
    const r = await fetch(`/api/portfolio?wallet=${encodeURIComponent(wallet)}`);
    setPortfolio(await r.json());
  }

  async function submitThesis() {
    setAttest(null);
    const r = await fetch("/api/attest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ thesis, wallet }),
    });
    setAttest(await r.json());
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">SolPulse Terminal</h1>
      <p className="mt-1 text-slate-400">
        Solana liquidity risk terminal &amp; on-chain trade thesis attestation.
        Data provided by CoinGecko.
      </p>

      {market && (
        <div
          className={`mt-4 rounded px-3 py-2 text-sm font-mono ${
            market.mode === "LIVE_ANALYST_API"
              ? "bg-emerald-900 text-emerald-200"
              : "bg-amber-900 text-amber-200"
          }`}
        >
          MODE: {market.mode} · LAVS {market.lavsVersion}
          {market.mode === "FIXTURE_REPLAY" &&
            " — no CoinGecko API key set, replaying the validated sample fixture."}
        </div>
      )}
      {market?.error && <p className="mt-4 text-red-400">{market.error}</p>}
      {note && <p className="mt-4 text-red-400">{note}</p>}

      <h2 className="mt-8 text-xl font-semibold">Market LAVS — Solana ecosystem</h2>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-slate-400">
            <th className="py-2">Token</th>
            <th>Price</th>
            <th>24h Vol</th>
            <th>24h %</th>
            <th>Liquidity</th>
            <th>LAVS</th>
          </tr>
        </thead>
        <tbody>
          {(market?.rows ?? []).map((row) => (
            <tr key={row.id} className="border-t border-slate-800">
              <td className="py-2 font-medium">
                {row.name} <span className="text-slate-400">({row.symbol.toUpperCase()})</span>
              </td>
              <td>${row.price.toLocaleString()}</td>
              <td>${(row.volume24h / 1e6).toFixed(1)}M</td>
              <td className={row.change24hPct >= 0 ? "text-emerald-400" : "text-red-400"}>
                {row.change24hPct.toFixed(2)}%
              </td>
              <td>
                {row.liquidityUsd !== null
                  ? `$${(row.liquidityUsd / 1e6).toFixed(1)}M`
                  : "unknown"}
              </td>
              <td>
                {row.lavs !== null ? (
                  <span
                    className={`inline-block rounded px-2 py-0.5 font-mono text-white ${lavsColor(
                      row.lavs.score
                    )}`}
                  >
                    {row.lavs.score}
                  </span>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-10 text-xl font-semibold">Top trending pools — LAVS v1</h2>
      <p className="mt-1 text-sm text-slate-400">
        Pool-level scores (the documented LAVS v1 formula). A coin with no
        matched pool shows — instead of an invented score.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-slate-400">
            <th className="py-2">Pool</th>
            <th>Reserve</th>
            <th>Vol 24h</th>
            <th>24h %</th>
            <th>LAVS</th>
          </tr>
        </thead>
        <tbody>
          {(market?.pools ?? []).slice(0, 5).map((pool) => (
            <tr key={pool.name} className="border-t border-slate-800">
              <td className="py-2 font-medium">{pool.name}</td>
              <td>${pool.reserveUsd.toLocaleString()}</td>
              <td>${pool.volumeH24Usd.toLocaleString()}</td>
              <td>{pool.changeH24Pct.toFixed(2)}%</td>
              <td>
                <span
                  className={`inline-block rounded px-2 py-0.5 font-mono text-white ${lavsColor(
                    pool.lavs.score
                  )}`}
                >
                  {pool.lavs.score}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-10 text-xl font-semibold">Portfolio risk overlay</h2>
      <p className="mt-1 text-sm text-slate-400">
        Reads SPL token accounts for any Solana address on{" "}
        {portfolio?.cluster ?? "mainnet-beta"} — read-only, no key, no signature.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={wallet}
          onChange={(e) => setWallet(e.target.value)}
          placeholder="Solana wallet address"
          className="w-full rounded bg-slate-900 px-3 py-2 text-sm outline-none ring-slate-700 focus:ring"
        />
        <button
          onClick={loadPortfolio}
          className="rounded bg-emerald-600 px-4 py-2 text-sm font-semibold"
        >
          Load
        </button>
      </div>
      {portfolio && (
        <pre className="mt-3 overflow-auto rounded bg-slate-900 p-3 text-xs">
          {JSON.stringify(portfolio, null, 2)}
        </pre>
      )}

      <h2 className="mt-10 text-xl font-semibold">Attest a trade thesis on-chain</h2>
      <p className="mt-1 text-sm text-slate-400">
        The SHA-256 of your thesis is written to Solana via the Memo program. The server
        builds an unsigned transaction — you sign it with your own wallet.
      </p>
      <textarea
        value={thesis}
        onChange={(e) => setThesis(e.target.value)}
        placeholder="e.g. SOL long: turnover risk low, LAVS 12, thesis valid while SOL holds $200"
        rows={3}
        className="mt-3 w-full rounded bg-slate-900 px-3 py-2 text-sm outline-none ring-slate-700 focus:ring"
      />
      <button
        onClick={submitThesis}
        className="mt-2 rounded bg-emerald-600 px-4 py-2 text-sm font-semibold"
      >
        Build attestation transaction
      </button>
      {attest && (
        <pre className="mt-3 overflow-auto rounded bg-slate-900 p-3 text-xs">
          {JSON.stringify(attest, null, 2)}
        </pre>
      )}
    </main>
  );
}
