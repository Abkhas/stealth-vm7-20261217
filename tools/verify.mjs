// DOWNWIND verifier: counts the campaign and proves the scent maths,
// the priced decisions and the gated exit from the same data the game
// loads. Run: node tools/verify.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const D = require("../game/campaign.js");

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name); }
}

const T = D.totals();
ok("15 markets", T.markets === 15);
ok("78 wardens", T.wardens === 78);
ok("7 kinds, all fielded", T.kinds === 7 && D.KINDS.length === 7);
ok("6 priced tools", T.tools === 6 && D.TOOLS.every(t => t.price > 0));
ok("45 stars", T.stars === 45);
ok("silver counted, five figures", T.silver > 10000);
ok("Sella keeps markets 8/11/15",
  [7, 10, 14].every(i => D.MARKETS[i].wardens.includes("sella")));
ok("cover market is Sella's, 6 wardens",
  D.MARKETS[7].name === "Sella's Market" && D.MARKETS[7].wardens.length === 6);
ok("cover carried $420", D.COVER.carried === 420);

const s0 = D.freshState();
const reach = D.plumeReach(s0);
ok("cover plume reaches the hound (300px+)", reach >= 300);
ok("sneak shortens plume", D.plumeReach({ ...s0, sneaking: true }) < reach);
ok("run lengthens plume", D.plumeReach({ ...s0, running: true }) > reach);
ok("spice smoke cuts plume hard", D.plumeReach({ ...s0, masked: 8 }) < reach * 0.25);
ok("charcoal + wet cloth stack",
  D.plumeReach({ ...s0, tools: { charcoal: true, "wet-cloth": true } }) < reach * 0.4);
ok("more wind, longer plume",
  D.plumeReach({ ...s0, windKnots: 23 }) > D.plumeReach({ ...s0, windKnots: 8 }));

const player = { x: 238, y: 338 }, east = { x: 1, y: 0 };
ok("hound downwind smells you behind stalls",
  D.smellsYou({ x: 512, y: 344, kind: "hound" }, player, east, s0));
ok("hound upwind smells nothing",
  !D.smellsYou({ x: 60, y: 338, kind: "hound" }, player, east, s0));
ok("hound far off-axis smells nothing",
  !D.smellsYou({ x: 512, y: 160, kind: "hound" }, player, east, s0));
ok("Sella smells twice as far",
  D.smellsYou({ x: 238 + reach + 120, y: 338, kind: "sella" }, player, east, s0) &&
  !D.smellsYou({ x: 238 + reach + 120, y: 338, kind: "hound" }, player, east, s0));
ok("crate dam bends the plume short",
  !D.smellsYou({ x: 512, y: 344, kind: "hound" }, player, east,
    { ...s0, crateDam: true }));
ok("fish oil files you as cargo to hounds",
  !D.smellsYou({ x: 512, y: 344, kind: "hound" }, player, east,
    { ...s0, tools: { "fish-oil": true } }));

const smoked = D.decide(s0, 1);
ok("smoke costs $70, masks 8s, heat +6",
  smoked.purse === s0.purse - 70 && smoked.masked === 8 && smoked.heat === s0.heat + 6);
const fished = D.decide(s0, 2);
ok("fish pays +$110, heat +14",
  fished.purse === s0.purse + 110 && fished.heat === s0.heat + 14 && fished.fishOpen);
ok("smoke refused when purse is light",
  D.decide({ ...s0, purse: 40 }, 1).masked === 0);
ok("purse cannot overspend on tools",
  D.buyTool({ ...s0, purse: 30 }, "fan-key").purse === 30);
ok("tool purchase deducts once",
  D.buyTool(D.buyTool(s0, "pepper"), "pepper").purse === s0.purse - 35);

const caught = D.tryExit({ ...s0, smelled: true });
ok("exit while smelled out: caught, drops $420",
  caught.caught && caught.dropped === 420 && caught.carried === 0);
const hunted = D.tryExit({ ...s0, suspicion: 0.9 });
ok("exit while hunted: caught, drops $420", hunted.caught && hunted.dropped === 420);
const clean = D.tryExit({ ...s0, suspicion: 0.1 });
ok("clean exit banks carried + bonus, 3 stars",
  !clean.caught && clean.banked === 540 && clean.starsEarned === 3);

const gusted = D.gust(s0);
ok("gust turns wind one point E->SE", gusted.windLabel === "SE");
const locked = D.gust({ ...s0, tools: { "fan-key": true }, fanLocked: 12 });
ok("fan key holds the wind", locked.wind.x === 1 && locked.wind.y === 0);

console.log("\nDOWNWIND totals: " + JSON.stringify(T));
console.log(pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
console.log("ALL CHECKS PASS");
