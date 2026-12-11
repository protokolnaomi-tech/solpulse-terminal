import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolPulse Terminal — Solana Liquidity Risk & On-Chain Thesis Attestation",
  description:
    "Liquidity risk terminal for the Solana ecosystem: LAVS scores from CoinGecko Analyst API data and on-chain trade thesis attestation via the Solana Memo program.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100">{children}</body>
    </html>
  );
}
