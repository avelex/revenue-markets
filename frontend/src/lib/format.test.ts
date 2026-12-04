import { expect, test } from "vitest";
import { amount, short } from "./format";

test("amount", () => {
  expect(amount("-1500", 3) === "-1.5" && amount("246", 6) === "0.000246" && amount("7", 0) === "7" && amount("1000000", 2) === "10,000").toBe(true);
});

test("short", () => {
  expect(short("3ezm2SWBEn76AF6MKii9rZGw1UigcXSEjG2yX8bxWFr19U4Yddoz3U1hWWNvPqLqEGQEgSn6yN2rpp9G1vCTko5k") === "3ezm…ko5k" && short("APPS") === "APPS").toBe(true);
});
