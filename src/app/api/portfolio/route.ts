import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getSplBalances } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") || "";
  if (!wallet) {
    return NextResponse.json({ error: "missing ?wallet=<solana-address>" }, { status: 400 });
  }
  try {
    new PublicKey(wallet);
  } catch {
    return NextResponse.json({ error: "invalid solana wallet address" }, { status: 400 });
  }
  try {
    const balances = await getSplBalances(wallet);
    const total = balances.reduce((sum, b) => sum + (b.uiAmount ?? 0), 0);
    return NextResponse.json({
      wallet,
      cluster: process.env.NEXT_PUBLIC_SOLANA_PORTFOLIO_CLUSTER || "mainnet-beta",
      count: balances.length,
      totalUiAmount: total,
      balances: balances.map((b) => ({
        ...b,
        sharePct: total > 0 ? Number((((b.uiAmount ?? 0) / total) * 100).toFixed(2)) : 0,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "solana rpc failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
