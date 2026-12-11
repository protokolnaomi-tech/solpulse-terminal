import { describe, expect, it } from "vitest";
import { LAVS_VERSION, computeLAVS, estimateSlippagePct } from "../src/lib/riskEngine";
import { thesisHash } from "../src/lib/solana";

describe("LAVS v1", () => {
  it("is versioned", () => {
    expect(LAVS_VERSION).toBe("v1");
  });

  // Vectors from the audit lane's independent reference implementation
  // (hand-computed from the documented formula; same vectors as its --selftest).
  it.each([
    // deep pool (reserve == depth reference), no volume, no move -> 0.0
    [{ volumeH24Usd: 0, reserveUsd: 100000, changeH24Pct: 0 }, 0.0],
    // turnover == 10x -> turnover term saturates -> 30.0
    [{ volumeH24Usd: 1000000, reserveUsd: 100000, changeH24Pct: 0 }, 30.0],
    // 33.33% move -> shock term saturates -> 50.0
    [{ volumeH24Usd: 0, reserveUsd: 100000, changeH24Pct: 33.333333333333336 }, 50.0],
    // zero reserve -> full depth penalty (0.20) + 10% move (0.15) -> 35.0
    [{ volumeH24Usd: 500, reserveUsd: 0, changeH24Pct: 10 }, 35.0],
    // live-verified pool (TWO/SOL, 11 Des 2026) -> 34.72
    [{ volumeH24Usd: 3044246.26942065, reserveUsd: 92575.2308, changeH24Pct: 2.155 }, 34.72],
  ])("vector %s -> %s", (input, expected) => {
    expect(computeLAVS(input).score).toBeCloseTo(expected as number, 2);
  });

  it("is deterministic", () => {
    const input = { volumeH24Usd: 3044246.26942065, reserveUsd: 92575.2308, changeH24Pct: 2.155 };
    expect(computeLAVS(input)).toEqual(computeLAVS({ ...input }));
  });
});

describe("estimateSlippagePct", () => {
  it("linear estimate against pool liquidity", () => {
    expect(estimateSlippagePct(10_000, 1_000_000)).toBe(1);
    expect(estimateSlippagePct(2_000_000, 1_000_000)).toBe(99); // capped
  });

  it("returns null without liquidity", () => {
    expect(estimateSlippagePct(10_000, null)).toBeNull();
  });
});

describe("thesisHash", () => {
  it("is deterministic SHA-256", () => {
    expect(thesisHash("hello")).toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
    expect(thesisHash("hello")).toBe(thesisHash("hello"));
    expect(thesisHash("hello")).not.toBe(thesisHash("Hello"));
  });
});
