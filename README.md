# SolPulse Terminal — Solana Liquidity Risk & On-Chain Trade Thesis Attestation

SolPulse Terminal is a liquidity-risk terminal for the Solana ecosystem, built for the
**Long Tail Hackathon (CoinGecko API x Superteam Solana)**, track **Trading & Financial Markets**.

Traders often swap on spot price alone, ignoring pool liquidity vs 24h volume (turnover risk),
which causes high slippage and sudden drawdowns. Trade theses usually live off-chain and can be
edited after the fact. SolPulse fixes both: it scores every Solana token with a deterministic
**Liquidity-Adjusted Volatility Score (LAVS, 0–100)** from CoinGecko market and pool data, and it
records the SHA-256 of each trade thesis on Solana via the **Memo program**, so every
recommendation has a publicly verifiable transaction signature.

## Quickstart (1 command reproduce)

```bash
git clone https://github.com/protokolnaomi-tech/solpulse-terminal && cd solpulse-terminal
cp .env.example .env
npm ci && npm test && npm run build && npm start
```

Open http://localhost:3000. The server is live-first and honest about its mode:

- `MODE: LIVE_PUBLIC_API` (default, no key needed) — `api.coingecko.com` public
  endpoints. Verified live: markets, OHLC, and trending pools all return HTTP 200
  without a key. Two limits: the public endpoint ignores the `category` filter
  (so public mode uses a curated Solana `ids` list) and trending pools is flaky
  (intermittent 401) — any failed live call falls back to the fixture below.
- `MODE: LIVE_ANALYST_API` — set `COINGECKO_API_KEY` in `.env` to switch to the
  pro host (`pro-api.coingecko.com`), the `category=solana-ecosystem` filter,
  trending-pools pagination past page 10, looser rate limits, and WebSocket.
  The Analyst key is claimed through the hackathon's official Tally form — it is
  an upgrade path, and a separate listing gate, not a build blocker.
- `MODE: FIXTURE_REPLAY` — when a live call fails, the server replays the
  validated sample in `fixtures/coingecko-solana-sample.json` and says so in the
  banner. `npm test` never needs a network or a key.

A redacted live public-API sample is saved at
`fixtures/coingecko-public-sample-{markets,pools,ohlc}.json` as evidence.

## How CoinGecko API is Used

Data provided by CoinGecko. Four CoinGecko API surfaces, all through `src/lib/coingecko.ts`
(the first three work on the public tier; the WebSocket surface requires an Analyst key, so in
public mode the dashboard falls back to REST polling)
with a 45-second in-memory cache (matching CoinGecko's documented 45s refresh
interval for `/coins/markets`) and 429-aware error handling:

- `GET /api/v3/coins/markets` — price, market cap, 24h volume, 1h/24h change for
  Solana-ecosystem tokens (`vs_currency=usd`, `order=volume_desc`, `per_page=25`).
- `GET /api/v3/coins/{id}/ohlc` — intraday high-low spread feeding the LAVS volatility leg.
- `GET /api/v3/onchain/networks/solana/trending_pools` — DEX pool liquidity
  (`reserve_in_usd`, `volume_usd.h24`) feeding the LAVS turnover leg.
- CoinGecko Analyst WebSocket — sub-minute price streaming, consumed **server-side only**
  (the browser cannot set the `x-cg-pro-api-key` header on a WebSocket handshake, and
  putting the key in a query string would leak it into logs; the key stays server-side
  without `NEXT_PUBLIC_`). When no key is configured, the dashboard falls back to REST
  polling at the 45-second source refresh interval.

LAVS formula v1 (`src/lib/riskEngine.ts`, deterministic, unit-tested):
`turnover = volume_usd.h24 / reserve_in_usd`,
`shock = |price_change_percentage.h24| / 100`,
`depth_term = 1 - min(1, reserve_in_usd / 100_000)`,
`LAVS = round(100 * (0.50 * min(1, shock * 3) + 0.30 * min(1, turnover / 10) + 0.20 * depth_term), 2)`.
The score is computed per POOL from that pool's own 24h volume, reserve, and 24h
change; a coin inherits the score of its matched trending pool, and shows no score
when no pool matches instead of an invented number. The version is pinned as
`LAVS_VERSION = "v1"` in code — if the weights ever change, the version rises so
historical claims stay checkable.

Worked example (live-verified pool TWO/SOL, 11 Des 2026): reserve $92,575.23,
volume 24h $3,044,246.27, change +2.155% → turnover 32.88 → turnover term 1.0;
shock 0.0216 → shock term 0.065; depth term 0.074 → LAVS = 34.72.

## How Solana is Used

- **Portfolio overlay** (`src/app/api/portfolio/route.ts`): reads real SPL token balances
  via Solana RPC `getParsedTokenAccountsByOwner` and maps exposure shares.
- **Thesis attestation** (`src/app/api/attest/route.ts`): the SHA-256 of a trade thesis is
  written with the Solana Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`).
  The server builds an **unsigned** transaction (base64) — the user signs it with their own
  wallet, so no keypair ever lives on the server. The resulting `tx_signature` is verifiable
  on Solscan / Solana Explorer. Devnet by default (`NEXT_PUBLIC_SOLANA_CLUSTER=devnet`),
  Mainnet-beta for production.

## Architecture

```
Next.js 14 (App Router, TypeScript) + Tailwind CSS — one process
src/app/api/market/route.ts     — CoinGecko REST aggregator + LAVS calculator
src/app/api/portfolio/route.ts  — Solana RPC SPL balances + risk exposure
src/app/api/attest/route.ts     — Solana Memo attestation transaction builder
src/lib/coingecko.ts            — CoinGecko REST client + rate-limit handler
src/lib/riskEngine.ts           — deterministic LAVS + slippage estimator
src/lib/solana.ts               — Solana RPC + Memo instruction builder
tests/riskEngine.test.ts        — deterministic unit tests (vitest)
```

## Live demo

The demo is running and reachable over the public internet:

- Demo URL: https://barbie-duration-either-copyrights.trycloudflare.com/
  (quick tunnel re-provisioned 12 Des 2026 ~15:56 WIB; hostname rotates on every re-provision;
  the demo host is supervised by a detached supervisor so the tunnel is restored automatically if it drops)
- Demo video: `docs/solpulse-demo.mp4` (23 s, screen recording of the live demo:
  market table, pool-level LAVS table, the loaded on-chain portfolio overlay, and
  the attestation builder)

What the demo shows, in order: the live market table (CoinGecko public API, no
key), the pool-level LAVS table with live scores, and the on-chain portfolio
overlay — read from **mainnet-beta** for the wallet
`2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf8dqmWGHG8S` (582 SPL token accounts,
`"cluster": "mainnet-beta"`). Portfolio reads are mainnet-beta on purpose: Solana
devnet is periodically reset by the Solana Foundation, so a devnet SPL holding
can disappear between recording a demo and a reviewer opening it. Transaction
building (the attestation) stays on devnet, so no mainnet SOL is ever involved.

Notes on the demo URL: it is served from a temporary Cloudflare quick tunnel,
so the hostname changes when the tunnel is re-provisioned and the URL stays
available only while the demo host is running. A permanent URL is the last
open item before submission (see Limitations).

## Limitations (read this before judging the claims)

- **Public CoinGecko access is partial.** Without an API key the server uses
  `api.coingecko.com`. The onchain trending-pools endpoint is not consistently
  available on the public host — it returns HTTP 401 ("Requests without API key
  are not allowed for this endpoint") or HTTP 429 depending on load. A redacted
  live sample is committed at `fixtures/coingecko-public-sample-pools.json` as
  evidence of the data shape; the live request itself may fail for a third
  party without a key. Full, stable access (pagination past page 10, higher
  rate limits, WebSocket, and the `category` filter) requires a CoinGecko
  Analyst key from the hackathon's official access form.
- **Claim scope follows the evidence.** `claims.txt` maps each submission claim
  to a file in this repository, not to a live endpoint that may rate-limit.
  The trading-thesis hash, the public demo URL, and the demo video are listed
  as evidence only once those artefacts exist.
- **The demo URL is served from a temporary tunnel.** It works today and the
  screen recording in `docs/solpulse-demo.mp4` is the durable evidence; the
  URL itself stops resolving when the demo host is stopped.
- **The portfolio overlay reads mainnet-beta, the attestation builds on devnet.**
  Two different clusters by design: devnet gets reset by the Solana Foundation,
  so a devnet token balance shown in a recording can be gone by the time a
  reviewer looks, while mainnet-beta balances are permanent. Read-only portfolio
  calls touch no funds; the attestation transaction is unsigned and is built
  against devnet.
- **The memo record is a timestamped on-chain record, not a third-party
  attestation.** The Memo program proves that a specific wallet wrote a
  specific string at a specific time. The SHA-256 payload alone cannot be
  recomputed by a verifier without the snapshot; publish the snapshot
  alongside the hash if you want recomputation.

## Submission package

- `claims.txt` maps every submission claim to its evidence (`claim | proof`).
- `audit_submission.sh` verifies that mapping from a clean clone: every evidence path in
  `claims.txt` resolves, the vitest suite passes, the Next production build succeeds, and
  the demo video is present. Exit code 0 means SUBMIT-READY on repo evidence, 1 means
  NOT-READY.
- `fixtures/coingecko-solana-sample.json` is the validated offline replay fixture.
- `package-lock.json` is committed for a deterministic install.
