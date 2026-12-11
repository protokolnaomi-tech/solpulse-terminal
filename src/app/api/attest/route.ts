import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildAttestationTx } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { thesis?: unknown; wallet?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const thesis = typeof body.thesis === "string" ? body.thesis.trim() : "";
  const wallet = typeof body.wallet === "string" ? body.wallet.trim() : "";
  if (!thesis || thesis.length > 1000) {
    return NextResponse.json(
      { error: "thesis is required, max 1000 characters" },
      { status: 400 }
    );
  }
  try {
    new PublicKey(wallet);
  } catch {
    return NextResponse.json({ error: "invalid solana wallet address" }, { status: 400 });
  }
  try {
    const tx = await buildAttestationTx(thesis, wallet);
    return NextResponse.json({
      ...tx,
      note: "Unsigned transaction (base64). Sign it with your own wallet, then broadcast it to record the attestation on-chain.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "attestation build failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
