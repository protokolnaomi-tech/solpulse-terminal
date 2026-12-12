// SolPulse Terminal — Solana helpers: SPL portfolio overlay + Memo attestation.
// No keypair ever lives on the server: the attest route builds an UNSIGNED
// transaction (base64) for the user's own wallet to sign. Memo program:
// MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr

import { createHash } from "crypto";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

export function thesisHash(thesis: string): string {
  return createHash("sha256").update(thesis, "utf-8").digest("hex");
}

export function getConnection(): Connection {
  const url =
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
  return new Connection(url, "confirmed");
}

/**
 * Connection used ONLY for read-only portfolio reads.
 *
 * Devnet is periodically reset by the Solana Foundation, so a devnet SPL
 * holding can vanish between recording a demo and a reviewer opening it.
 * Portfolio reads therefore default to mainnet-beta (real, permanent SPL
 * state), while transaction building (attestation) stays on devnet so no
 * mainnet SOL is ever involved.
 */
export function getPortfolioConnection(): Connection {
  const url =
    process.env.NEXT_PUBLIC_SOLANA_PORTFOLIO_RPC_URL ||
    "https://api.mainnet-beta.solana.com";
  return new Connection(url, "confirmed");
}

export function getPortfolioCluster(): string {
  return process.env.NEXT_PUBLIC_SOLANA_PORTFOLIO_CLUSTER || "mainnet-beta";
}

export interface SplBalance {
  mint: string;
  amount: string;
  decimals: number;
  uiAmount: number | null;
}

export async function getSplBalances(wallet: string): Promise<SplBalance[]> {
  const owner = new PublicKey(wallet);
  const conn = getPortfolioConnection();
  const res = await conn.getParsedTokenAccountsByOwner(owner, {
    programId: TOKEN_PROGRAM_ID,
  });
  return res.value
    .map((acc) => {
      const info = acc.account.data.parsed.info;
      return {
        mint: info.mint as string,
        amount: info.tokenAmount.amount as string,
        decimals: info.tokenAmount.decimals as number,
        uiAmount: info.tokenAmount.uiAmount as number | null,
      };
    })
    .filter((b) => b.uiAmount !== null && b.uiAmount > 0);
}

export interface AttestationTx {
  sha256: string;
  memo: string;
  txBase64: string;
  blockhash: string;
  cluster: string;
}

export async function buildAttestationTx(
  thesis: string,
  wallet: string
): Promise<AttestationTx> {
  const hash = thesisHash(thesis);
  const feePayer = new PublicKey(wallet);
  const conn = getConnection();
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  const memo = `SolPulse thesis sha256:${hash}`;
  const ix = new TransactionInstruction({
    keys: [{ pubkey: feePayer, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(memo, "utf-8"),
  });
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight }).add(ix);
  const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  return {
    sha256: hash,
    memo,
    txBase64: serialized.toString("base64"),
    blockhash,
    cluster: process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet",
  };
}
