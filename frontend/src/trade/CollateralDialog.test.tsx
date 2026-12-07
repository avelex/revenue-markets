import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CollateralDialog } from "./CollateralDialog";

// The states of the faucet line, read from the markup: the project has no DOM test environment.
// The claim itself, its errors and the double activation are covered in chain/client.test.ts and localnet.test.ts.
const render = (props: Partial<Parameters<typeof CollateralDialog>[0]>) =>
  renderToStaticMarkup(
    <CollateralDialog
      devnet
      open
      initialMode="deposit"
      marketId="APPS"
      walletUsdc={0}
      collateral={0}
      withdrawable={0}
      onClose={() => {}}
      onSubmit={async () => null}
      onSimulation={() => {}}
      onClaim={async () => ({ ok: true, errorCode: null, error: null })}
      {...props}
    />
  );
const deposit = (html: string) => /<button type="submit"[^>]*>/.exec(html)![0];

describe("faucet line of the deposit dialog", () => {
  test("a wallet without test USDC is offered the faucet and Simulation, and cannot deposit yet", () => {
    const html = render({});
    expect(html).toContain("Get test USDC");
    expect(html).toContain("Use Simulation instead");
    expect(html).not.toContain("does not hand it out");
    expect(deposit(html)).toContain("disabled");
  });

  test("below the cap the faucet is offered and a deposit is possible", () => {
    const html = render({ walletUsdc: 2500 });
    expect(html).toContain("Get test USDC");
    expect(html).not.toContain("Use Simulation instead");
    expect(deposit(html)).not.toContain("disabled");
  });

  test("at the cap there is no faucet control", () => {
    expect(render({ walletUsdc: 10_000 })).not.toContain("Get test USDC");
  });

  test("a client without a faucet shows no control", () => {
    expect(render({ devnet: false, onClaim: undefined, walletUsdc: 50_000 })).not.toContain("Get test USDC");
    expect(render({ onClaim: undefined })).not.toContain("Get test USDC");
  });

  test("withdraw shows no faucet control", () => {
    expect(render({ initialMode: "withdraw" })).not.toContain("Get test USDC");
  });
});
