import { useEffect, useState } from "react";
import { DAY } from "../config";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { SectorSprite } from "../components/SectorIcon";
import { json, useLoaded, type Board, type Print, type Protocol } from "../lib/data";
import { Calc } from "./Calc";
import { Closing } from "./Closing";
import { Hero } from "./Hero";
import { Markets } from "./Markets";
import { Products } from "./Products";
import { Verify } from "./Verify";

// Started once per page load and kept, so returning to "/" does not fetch again.
let loads: { print: Promise<Print>; board: Promise<Board> } | undefined;
function start() {
  const registry = json<Protocol[]>("/registry/protocols.json"), print = json<Print>(`/data/${DAY}/index.json`);
  const board = Promise.all([print, registry]);
  for (const p of [registry, print, board]) p.catch(() => {});
  return { print, board };
}

export default function Landing() {
  loads ??= start();
  const [menu, setMenu] = useState(false);
  const print = useLoaded(loads.print);
  const board = useLoaded(loads.board);

  // The blocks render after the script runs, so the browser cannot scroll to the hash by itself.
  useEffect(() => {
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }, []);

  return (
    <>
      <SectorSprite />
      <Header menu={menu} setMenu={setMenu} />
      <main inert={menu}>
        <Hero print={print} />
        <Products data={board} />
        <Calc data={board} />
        <Markets data={board} />
        <Verify data={board} />
      </main>
      <Footer inert={menu}>
        <Closing print={print} />
      </Footer>
    </>
  );
}
