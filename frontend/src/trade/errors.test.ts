import { describe, expect, test } from "vitest";
import { ALL_PROGRAM_ERROR_CODES } from "./contract";
import { formatProgramError } from "./errors";

const BANNED_VOCAB = /\b(print|provisional|dune|defillama)\b/i;

describe("canonical program error message mapping", () => {
  test("every ProgramErrorCode maps to a non-empty plain-vocabulary message", () => {
    for (const code of ALL_PROGRAM_ERROR_CODES) {
      const msg = formatProgramError(code);
      expect(msg.trim().length, `empty message for ${code}`).toBeGreaterThan(10);
      expect(msg, `banned vocabulary in ${code}: ${msg}`).not.toMatch(BANNED_VOCAB);
    }
  });

  test("contextual formatting interpolates order and withdrawal details cleanly", () => {
    expect(formatProgramError("PriceBandExceeded", { priceBandPct: 10 })).toContain("±10%");
    expect(formatProgramError("PositionFlipRejected", { positionSize: 0.5 })).toContain("0.50-contract");
    expect(
      formatProgramError("SlippageExceeded", { estimatedFillPp: 31.8, maxSlippagePct: 1.0 })
    ).toContain("31.80 pp");
    expect(formatProgramError("WithdrawalLimitExceeded", { maxWithdrawableUsd: 2250 })).toContain("$2,250.00");
  });
});
