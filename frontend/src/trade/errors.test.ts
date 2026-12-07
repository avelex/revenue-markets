import { describe, expect, test } from "vitest";
import { FAUCET_ERRORS, ORACLE_ERRORS, PERP_ERRORS } from "./chain/errors";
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

  test("every error name of the three programs has a message", () => {
    const names = [...ORACLE_ERRORS.values(), ...PERP_ERRORS.values(), ...FAUCET_ERRORS.values()];
    expect(FAUCET_ERRORS.size).toBe(1);
    expect(ORACLE_ERRORS.size).toBe(6);
    expect(PERP_ERRORS.size).toBe(23);
    for (const name of names) {
      expect(ALL_PROGRAM_ERROR_CODES, `no client code for ${name}`).toContain(name);
      expect(formatProgramError(name), `no message for ${name}`).toEqual(expect.any(String));
    }
    expect(PERP_ERRORS.get(6006)).toBe("OiCapExceeded");
    expect(ORACLE_ERRORS.get(6001)).toBe("SameAdminAndPublisher");
    // the same number in another program is another error
    expect(FAUCET_ERRORS.get(6000)).toBe("AlreadyFunded");
    expect(PERP_ERRORS.get(6000)).not.toBe("AlreadyFunded");
  });
});
