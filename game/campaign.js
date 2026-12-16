// DOWNWIND campaign data and rules. One source of truth: the browser game
// loads this file, and tools/verify.mjs counts and proves the same numbers,
// so the title, the cover footer and the README can never drift apart.
//
// The stealth grammar is scent, not sight. At noon in a spice market every
// stall hides you from eyes, but the wind carries your smell in a plume
// downwind of your body. A hound standing in that plume knows you are there
// even behind three awnings. Cross upwind of the hounds, wait for the gust
// to turn, mask yourself in spice smoke, or open the fish barrels and let a
// stronger smell argue with yours — each choice is priced, and being caught
// drops the saffron you are carrying.
(function (root) {
  "use strict";

  var KINDS = [
    { id: "hound",     name: "Hound",       sense: "scent",  note: "smells your plume through stalls, hunts upwind to its source" },
    { id: "watcher",   name: "Watcher",     sense: "sight",  note: "long noon gaze down the aisle, blind to smell" },
    { id: "fan-tender",name: "Fan-tender",  sense: "wind",   note: "turns the great fans, swings the wind one point early" },
    { id: "porter",    name: "Porter",      sense: "wind",   note: "hauls crates that dam the wind and bend your plume" },
    { id: "spice-keeper", name: "Spice-keeper", sense: "scent", note: "re-lights braziers, spice smoke masks half as long near her" },
    { id: "taster",    name: "Taster",      sense: "scent",  note: "knows fish from saffron, decoys do not fool him twice" },
    { id: "sella",     name: "Sella Vane",  sense: "scent",  note: "houndmaster, reads a wind shift before it lands, scent x2" }
  ];

  var TOOLS = [
    { id: "pepper",  name: "Pepper pouch",  price: 35, note: "burst blinds every nose within 90px for 4s" },
    { id: "charcoal",name: "Charcoal mask", price: 45, note: "your plume shortens by a third, all market" },
    { id: "wet-cloth", name: "Wet cloth",   price: 50, note: "wrap the saffron, carried smell halves" },
    { id: "anise",   name: "Anise decoy",   price: 60, note: "throw a false plume, hounds hunt the wrong aisle" },
    { id: "fan-key", name: "Fan key",       price: 75, note: "lock one great fan, the wind holds your way 12s" },
    { id: "fish-oil",name: "Fish oil flask",price: 85, note: "smell of the docks, hounds file you as cargo" }
  ];

  // Fifteen noon markets. Wardens per market sum to the footer count; Sella
  // Vane keeps markets 8, 11 and 15, so the cover market is hers.
  var MARKET_NAMES = [
    "Saffron Row", "Cumin Court", "The Pepper Steps", "Anise Arcade",
    "Turmeric Yard", "Cardamom Gate", "The Salt Exchange", "Sella's Market",
    "Cinnamon Wharf", "Clove Corner", "The Nutmeg Stalls", "Sella's Upper Yard",
    "Ginger Terrace", "The Vanilla Vaults", "Sella's Noon Court"
  ];
  var WARDENS_PER_MARKET = [3, 3, 4, 4, 4, 5, 5, 6, 5, 5, 6, 7, 6, 7, 8];
  var KIND_ROTATION = ["hound", "watcher", "porter", "hound", "fan-tender",
    "watcher", "spice-keeper", "hound", "taster", "watcher"];

  function buildMarkets() {
    return MARKET_NAMES.map(function (name, i) {
      var wardens = [];
      for (var w = 0; w < WARDENS_PER_MARKET[i]; w++) {
        wardens.push(KIND_ROTATION[(i * 3 + w) % KIND_ROTATION.length]);
      }
      if (i === 7 || i === 10 || i === 14) wardens[0] = "sella";
      return {
        n: i + 1,
        name: name,
        wardens: wardens,
        stars: 3,
        silver: 430 + i * 92 + (i % 4) * 45,
        carried: 300 + i * 15,
        windKnots: 8 + (i % 5) * 3
      };
    });
  }
  var MARKETS = buildMarkets();

  function totals() {
    var wardens = 0, stars = 0, silver = 0, kinds = {};
    MARKETS.forEach(function (m) {
      wardens += m.wardens.length;
      stars += m.stars;
      silver += m.silver;
      m.wardens.forEach(function (k) { kinds[k] = true; });
    });
    return {
      markets: MARKETS.length,
      wardens: wardens,
      kinds: Object.keys(kinds).length,
      tools: TOOLS.length,
      stars: stars,
      silver: silver
    };
  }

  // --- Scent maths -------------------------------------------------------
  // Your plume reaches downwind. Base reach grows with wind speed and with
  // how much saffron you carry; sneaking and masks shorten it, running and
  // an open fish barrel lengthen the argument your smell is making.
  var BASE_PLUME = 172;
  function plumeReach(state) {
    var reach = BASE_PLUME + state.windKnots * 6 + state.carried * 0.12;
    if (state.sneaking) reach *= 0.62;
    if (state.running) reach *= 1.45;
    if (state.tools && state.tools.charcoal) reach *= 0.67;
    if (state.tools && state.tools["wet-cloth"]) reach *= 0.5;
    if (state.masked > 0) reach *= 0.18;
    if (state.fishOpen) reach *= 1.3;
    return Math.round(reach);
  }

  // A nose smells you when it stands inside the plume: downwind of you,
  // within reach, and inside a cone that widens with distance. Stalls do
  // not block smell; crates a porter stacked dam the wind and cut reach.
  function smellsYou(nose, player, wind, state) {
    var dx = nose.x - player.x, dy = nose.y - player.y;
    var along = dx * wind.x + dy * wind.y;          // downwind distance
    var across = Math.abs(dx * -wind.y + dy * wind.x); // sideways offset
    var reach = plumeReach(state);
    if (nose.kind === "sella") reach *= 2;
    if (state.crateDam) reach *= 0.55;
    if (state.pepperBlind > 0 && Math.hypot(dx, dy) < 90) return false;
    if (state.tools && state.tools["fish-oil"] && nose.kind === "hound") return false;
    return along > 12 && along < reach && across < 26 + along * 0.34;
  }

  // --- The priced decision on the cover ----------------------------------
  var COVER = { market: 8, carried: 420, smokePrice: 70, fishGain: 110 };
  function freshState() {
    return {
      market: COVER.market, purse: 260, carried: COVER.carried,
      heat: 18, windKnots: 14, wind: { x: 1, y: 0 },
      sneaking: false, running: false, masked: 0, fishOpen: false,
      pepperBlind: 0, crateDam: false, tools: {}, suspicion: 0,
      seen: false, smelled: false, banked: 0, caught: false, log: []
    };
  }

  function decide(state, choice) {
    var s = Object.assign({}, state, { tools: Object.assign({}, state.tools), log: state.log.slice() });
    if (choice === 1) {           // burn spice smoke, mask the plume
      if (s.purse < COVER.smokePrice) { s.log.push("purse too light for smoke"); return s; }
      s.purse -= COVER.smokePrice;
      s.masked = 8;
      s.heat += 6;
      s.log.push("spice smoke: plume cut for 8s, heat +6%");
    } else if (choice === 2) {    // open the fish barrels, decoy + silver
      s.purse += COVER.fishGain;
      s.fishOpen = true;
      s.heat += 14;
      s.log.push("fish barrels open: hounds argue with the docks, heat +14%");
    } else if (choice === 3) {    // cross downwind as you are
      s.log.push("crossing downwind, plume at full reach");
    }
    return s;
  }

  function buyTool(state, id) {
    var tool = TOOLS.filter(function (t) { return t.id === id; })[0];
    var s = Object.assign({}, state, { tools: Object.assign({}, state.tools), log: state.log.slice() });
    if (!tool || s.tools[id]) return s;
    if (s.purse < tool.price) { s.log.push("cannot afford " + tool.name); return s; }
    s.purse -= tool.price;
    s.tools[id] = true;
    s.log.push("bought " + tool.name + " $" + tool.price);
    return s;
  }

  // The exit is gated: leaving while seen, smelled out, or hunted is being
  // caught on the threshold and drops everything you carry. Blind pressing
  // E is negative-EV by construction, never a free win.
  function tryExit(state) {
    var s = Object.assign({}, state, { log: state.log.slice() });
    if (s.seen || s.smelled || s.suspicion >= 0.85) {
      s.caught = true;
      s.dropped = s.carried;
      s.carried = 0;
      s.log.push("caught at the gate, dropped $" + s.dropped + " of saffron");
      return s;
    }
    s.banked += s.carried + (s.suspicion < 0.2 ? 120 : 40);
    s.starsEarned = s.suspicion < 0.2 ? 3 : s.suspicion < 0.55 ? 2 : 1;
    s.carried = 0;
    s.log.push("out clean, banked $" + s.banked);
    return s;
  }

  // Wind turns one compass point at a gust; a fan-tender turns it early,
  // a fan key locks it. Sella reads the shift a breath before it lands.
  var COMPASS = [
    { x: 1, y: 0, label: "E" }, { x: 0.7, y: 0.7, label: "SE" },
    { x: 0, y: 1, label: "S" }, { x: -0.7, y: 0.7, label: "SW" },
    { x: -1, y: 0, label: "W" }, { x: -0.7, y: -0.7, label: "NW" },
    { x: 0, y: -1, label: "N" }, { x: 0.7, y: -0.7, label: "NE" }
  ];
  function gust(state, steps) {
    var idx = COMPASS.findIndex(function (c) {
      return Math.abs(c.x - state.wind.x) < 0.01 && Math.abs(c.y - state.wind.y) < 0.01;
    });
    var next = COMPASS[(idx + (steps || 1) + COMPASS.length) % COMPASS.length];
    var s = Object.assign({}, state, { log: state.log.slice() });
    if (s.tools && s.tools["fan-key"] && s.fanLocked > 0) {
      s.log.push("fan key holds the wind");
      return s;
    }
    s.wind = { x: next.x, y: next.y };
    s.windLabel = next.label;
    s.log.push("gust: wind now blows " + next.label);
    return s;
  }

  var api = {
    KINDS: KINDS, TOOLS: TOOLS, MARKETS: MARKETS, COVER: COVER,
    COMPASS: COMPASS, totals: totals, plumeReach: plumeReach,
    smellsYou: smellsYou, freshState: freshState, decide: decide,
    buyTool: buyTool, tryExit: tryExit, gust: gust
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DOWNWIND = api;
})(typeof window !== "undefined" ? window : globalThis);
