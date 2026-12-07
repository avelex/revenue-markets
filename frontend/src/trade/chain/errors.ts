import * as oracle from "./generated/oraclePrint/errors/oraclePrint";
import * as perp from "./generated/perpMarket/errors/perpMarket";
import * as faucet from "./generated/testFaucet/errors/testFaucet";
import type { ProgramErrorCode } from "../contract";

// Error number -> canonical name, read from the generated constants (`PERP_MARKET_ERROR__OI_CAP_EXCEEDED = 0x1776`).
function table(mod: Record<string, unknown>, prefix: string): ReadonlyMap<number, ProgramErrorCode> {
  const pascal = (s: string) => s.toLowerCase().replace(/(?:^|_)([a-z])/g, (_, c: string) => c.toUpperCase());
  return new Map(
    Object.entries(mod)
      .filter((e): e is [string, number] => e[0].startsWith(prefix) && typeof e[1] === "number")
      .map(([k, v]) => [v, pascal(k.slice(prefix.length)) as ProgramErrorCode])
  );
}

export const ORACLE_ERRORS = table(oracle, "ORACLE_PRINT_ERROR__");
export const PERP_ERRORS = table(perp, "PERP_MARKET_ERROR__");
// Every program numbers its errors from 6000: a number means a name only in its own table.
export const FAUCET_ERRORS = table(faucet, "TEST_FAUCET_ERROR__");
