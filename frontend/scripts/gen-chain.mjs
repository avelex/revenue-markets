// Renders the program clients from the Anchor IDL files into src/trade/chain/generated/.
// Run after `cd onchain && anchor build`; the output is committed.
import { readFileSync, writeFileSync } from "node:fs";
import { createFromRoot } from "codama";
import { rootNodeFromAnchor } from "@codama/nodes-from-anchor";
import { renderVisitor } from "@codama/renderers-js";

const frontend = new URL("..", import.meta.url).pathname;
for (const [idl, folder] of [["oracle_print", "oraclePrint"], ["perp_market", "perpMarket"], ["test_faucet", "testFaucet"]]) {
  const anchor = JSON.parse(readFileSync(new URL(`../../onchain/target/idl/${idl}.json`, import.meta.url), "utf8"));
  await createFromRoot(rootNodeFromAnchor(anchor)).accept(
    renderVisitor(frontend, {
      generatedFolder: `src/trade/chain/generated/${folder}`,
      kitImportStrategy: "rootOnly",
      syncPackageJson: false,
    })
  );
}

// The error pages test `process.env["NODE_ENV"]`, which a browser does not have.
for (const name of ["oraclePrint/errors/oraclePrint.ts", "perpMarket/errors/perpMarket.ts", "testFaucet/errors/testFaucet.ts"]) {
  const file = `${frontend}src/trade/chain/generated/${name}`;
  writeFileSync(file, readFileSync(file, "utf8").replaceAll('process.env["NODE_ENV"] !== "production"', "import.meta.env.DEV"));
}
