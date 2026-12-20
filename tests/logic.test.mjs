import { test } from "node:test";
import assert from "node:assert/strict";
import { extractLot, poolTotals, sharePct, netQuotes, myEstimate, offerWarning, soloVsPool, pickupWarning, SEED } from "../logic.js";

const today = new Date(2026, 11, 20);

test("extraction: 10 seed utterances", () => {
  const cases = [
    ["Mere paas 8 quintal pyaaz hai, kal tak bechna hai", "onion", 8, 1],
    ["5 quintal tamatar aaj ready hai", "tomato", 5, 0],
    ["Mere paas 1200 kg aloo hai parso tak", "potato", 12, 2],
    ["3 quintal mirchi kal", "chilli", 3, 1],
    ["10 quintal gehun aaj", "wheat", 10, 0],
    ["aath quintal pyaaz kal tak", "onion", 8, 1],
    ["मेरे पास 6 क्विंटल प्याज़ है कल तक", "onion", 6, 1],
    ["2.5 quintal tamatar parso", "tomato", 2.5, 2],
    ["800 kg pyaaz aaj", "onion", 8, 0],
    ["15 quintal aloo kal tak bechna hai", "potato", 15, 1],
  ];
  for (const [text, crop, qty, days] of cases) {
    const r = extractLot(text, today);
    assert.equal(r.cropId, crop, text);
    assert.equal(r.qtyQuintal, qty, text);
    assert.equal(r.readyInDays, days, text);
  }
});

test("extraction: ambiguous input warns instead of guessing", () => {
  const r = extractLot("kuch fasal hai bechna hai", today);
  assert.equal(r.cropId, "");
  assert.equal(r.qtyQuintal, null);
  assert.ok(r.warnings.length >= 2);
});

test("extraction: minimum price", () => {
  assert.equal(extractLot("8 quintal pyaaz kal, kam se kam 1800", today).minPrice, 1800);
});

test("pool totals and share", () => {
  const pool = SEED.pools[0]; // 38/50
  assert.deepEqual(poolTotals(pool), { totalQty: 38, farmers: 4, progressPct: 76 });
  const joined = poolTotals(pool, { farmer: "You", qtyQuintal: 12 });
  assert.equal(joined.totalQty, 50);
  assert.equal(joined.progressPct, 100);
  assert.equal(sharePct(12, 50), 24);
  assert.equal(sharePct(5, 0), 0);
});

test("net quotes: highest price is not best net (demo trap)", () => {
  const ranked = netQuotes(SEED.quotes, 40);
  // Hand calc: A 1850-60=1790, B 1920-95=1825, C 1980-130=1850, D 2100-363=1737 (14500/40=362.5→363)
  assert.equal(ranked[0].buyer.startsWith("Buyer C"), true);
  assert.equal(ranked[0].netPerQuintal, 1850);
  assert.equal(ranked.at(-1).buyer.startsWith("Buyer D"), true);
  assert.equal(ranked.at(-1).netPerQuintal, 1737);
});

test("my estimate: transport split by quantity", () => {
  // 12 of 50 quintal, ₹1920/q, vehicle ₹3800 → gross 23040, transport 912, net 22128
  assert.deepEqual(myEstimate(12, 1920, 3800, 50), { gross: 23040, transportShare: 912, net: 22128, sharePct: 24, soldQty: 12, shippedQty: 50 });
});

test("offer below minimum warns, above does not", () => {
  assert.match(offerWarning({ pricePerQuintal: 1700 }, 1800), /below your minimum/);
  assert.equal(offerWarning({ pricePerQuintal: 1920 }, 1800), "");
  assert.equal(offerWarning({ pricePerQuintal: 1700 }, null), "");
});

test("readyBy is local calendar date, not UTC-shifted", () => {
  assert.equal(extractLot("8 quintal pyaaz kal", today).readyBy, "2026-12-21");
  assert.equal(extractLot("8 quintal pyaaz aaj", today).readyBy, "2026-12-20");
});
test("minimum price: Hindi, comma, Devanagari digits, qty not captured", () => {
  assert.equal(extractLot("8 quintal pyaaz kal, कम से कम 1800", today).minPrice, 1800);
  assert.equal(extractLot("8 quintal pyaaz kal, kam se kam 1,800", today).minPrice, 1800);
  assert.equal(extractLot("८ क्विंटल प्याज़ कल, कम से कम १८००", today).minPrice, 1800);
  assert.equal(extractLot("100 quintal pyaaz kal minimum 1800", today).minPrice, 1800);
});
test("pro-rata offer: only offer quantity sells", () => {
  const e = myEstimate(8, 1920, 3800, 46, 40);
  assert.equal(e.soldQty, 6.96);
  assert.ok(e.net < myEstimate(8, 1920, 3800, 46).net);
});
test("net minimum warning uses net after transport", () => {
  assert.match(offerWarning({ pricePerQuintal: 1920, netPerQuintal: 1837 }, 1900), /below your minimum/);
});
test("solo vs pooled gain", () => {
  const c = soloVsPool(8, SEED.quotes[1], 46);
  assert.equal(c.aloneNet, 1445); assert.equal(c.pooledNet, 1837); assert.ok(c.gainTotal > 3000);
});
test("potato pool exists for example chip", () => {
  assert.ok(SEED.pools.some(p=>p.cropId==="potato"));
});

test("P1: negative quantity warns, not positive", () => {
  const r = extractLot("-5 quintal pyaaz kal", today);
  assert.equal(r.qtyQuintal, null); assert.ok(r.warnings.some(w=>/negative/.test(w)));
});
test("P1: multi-crop warns instead of dropping silently", () => {
  const r = extractLot("8 quintal pyaaz aur 5 quintal tamatar kal", today);
  assert.equal(r.cropId, "onion"); assert.ok(r.warnings.some(w=>/More than one crop/.test(w)));
});
test("P1: mixed units sum, not truncate", () => {
  assert.equal(extractLot("8 quintal 50 kg pyaaz kal", today).qtyQuintal, 8.5);
});
test("P1: bare price warns; per-kg converts with warning", () => {
  const bare = extractLot("8 quintal pyaaz kal 1800 rupaye", today);
  assert.equal(bare.minPrice, null); assert.ok(bare.warnings.some(w=>/no clear minimum/.test(w)));
  const perKg = extractLot("8 quintal pyaaz kal kam se kam 18 rupaye kilo", today);
  assert.equal(perKg.minPrice, 1800); assert.ok(perKg.warnings.some(w=>/per|kg/.test(w)));
});
test("P1: kal past-tense warns, not tomorrow", () => {
  const r = extractLot("8 quintal pyaaz kal becha tha", today);
  assert.equal(r.readyInDays, null); assert.ok(r.warnings.some(w=>/yesterday/.test(w)));
});
test("P1: offer follows crop; chilli/wheat have none", () => {
  assert.equal(SEED.offersByCrop.tomato.pricePerQuintal, 1020);
  assert.equal(SEED.offersByCrop.potato.qtyQuintal, 45);
  assert.equal(SEED.offersByCrop.chilli, undefined);
  assert.equal(SEED.offersByCrop.wheat, undefined);
  assert.ok(SEED.quotesByCrop.tomato[3].pricePerQuintal > SEED.quotesByCrop.tomato[0].pricePerQuintal);
});
test("P2: Devanagari number words, kg words, tonne, hundreds, explicit date", () => {
  assert.equal(extractLot("आठ क्विंटल प्याज़ कल", today).qtyQuintal, 8);
  assert.equal(extractLot("aath kilo pyaaz kal", today).qtyQuintal, 0.08);
  assert.equal(extractLot("1 tonne pyaaz kal", today).qtyQuintal, 10);
  assert.equal(extractLot("do sau kg aloo kal", today).qtyQuintal, 2);
  assert.equal(extractLot("8 quintal pyaaz 25 December tak", today).readyBy, "2026-12-25");
});
test("P2: huge quantity sanity warning; bilingual warnings", () => {
  const r = extractLot("100000 quintal pyaaz kal", today);
  assert.ok(r.warnings.some(w=>/very large/.test(w) && /बहुत बड़ी/.test(w)));
});
test("alias boundaries: 'value' is not aloo", () => {
  assert.equal(extractLot("value wala 8 quintal kal", today).cropId, "");
  assert.equal(extractLot("8 quintal aloo kal", today).cropId, "potato");
});

test("QA: multi-crop quantity is first crop only, never summed", () => {
  assert.equal(extractLot("8 quintal pyaaz aur 5 quintal tamatar kal", today).qtyQuintal, 8);
  assert.equal(extractLot("8 quintal 50 kg pyaaz aur 5 quintal tamatar kal", today).qtyQuintal, 8.5);
  assert.equal(extractLot("5 quintal onion and 2 quintal tomato today", today).qtyQuintal, 5);
});
test("QA: multi-crop crop is earliest in text, paired with its quantity", () => {
  const rev = extractLot("5 quintal tamatar aur 8 quintal pyaaz kal", today);
  assert.equal(rev.cropId, "tomato"); assert.equal(rev.qtyQuintal, 5);
  assert.ok(rev.warnings.some(w=>/More than one crop found \(Tomato, Onion\)/.test(w)));
  const fwd = extractLot("8 quintal pyaaz aur 5 quintal tamatar kal", today);
  assert.equal(fwd.cropId, "onion"); assert.equal(fwd.qtyQuintal, 8);
  // Devanagari order too
  const dev = extractLot("५ क्विंटल टमाटर और ८ क्विंटल प्याज़ कल", today);
  assert.equal(dev.cropId, "tomato"); assert.equal(dev.qtyQuintal, 5);
});
test("QA: tiny quantity warns bilingually", () => {
  const r = extractLot("500 gram mirchi kal", today);
  assert.equal(r.qtyQuintal, 0.005);
  assert.ok(r.warnings.some(w=>/very small/.test(w) && /बहुत छोटी/.test(w)));
});
test("QA: partial pickup transport divides by shipped qty; shares sum to vehicle cost", () => {
  const e = myEstimate(8, 1920, 3800, 46, 40);
  assert.equal(e.soldQty, 6.96); assert.equal(e.transportShare, 661); assert.equal(e.shippedQty, 40);
  const lots = [12, 8, 10, 8, 8]; // pool 46 incl. mine
  const sum = lots.reduce((acc, q) => acc + myEstimate(q, 1920, 3800, 46, 40).transportShare, 0);
  assert.ok(Math.abs(sum - 3800) <= lots.length, `shares sum ${sum}`);
});
test("QA: pickup earlier than ready-by warns", () => {
  assert.match(pickupWarning("2026-12-25", 1, today), /cannot collect/);
  assert.equal(pickupWarning("2026-12-21", 1, today), "");
  assert.equal(pickupWarning("2026-12-20", 0, today), "");
});
test("QA: server safePath rejects traversal/dotfiles, strips query", async () => {
  const { safePath } = await import("../server.mjs");
  assert.equal(safePath("/.git/config"), null);
  assert.equal(safePath("/../logic.js"), null);
  assert.equal(safePath("/%2e%2e/logic.js"), null);
  assert.ok(safePath("/app.js?v=1").endsWith("app.js"));
  assert.ok(safePath("/").endsWith("index.html"));
  // Allowlist: only the five public demo files
  for (const ok of ["/index.html","/app.js","/logic.js","/styles.css","/og.svg"]) assert.ok(safePath(ok), ok);
  for (const no of ["/tests/logic.test.mjs","/server.mjs","/package.json","/README.md","/LICENSE","/.github/workflows/test.yml"]) assert.equal(safePath(no), null, no);
});
test("QA: Devanagari hundreds — \\b never fires before Devanagari", () => {
  assert.equal(extractLot("दो सौ किलो आलू कल", today).qtyQuintal, 2);
  assert.equal(extractLot("पाँच सौ किलो आलू कल", today).qtyQuintal, 5);
  assert.equal(extractLot("दो सौ क्विंटल प्याज़ कल", today).qtyQuintal, 200);
  assert.equal(extractLot("do sau kg aloo kal", today).qtyQuintal, 2); // Hinglish unchanged
  // Same ASCII-\b class: Devanagari month, per-kg price, bare-price warning
  assert.equal(extractLot("8 quintal pyaaz 25 दिसंबर तक", today).readyBy, "2026-12-25");
  assert.equal(extractLot("8 क्विंटल प्याज़ कल कम से कम 18 रुपये किलो", today).minPrice, 1800);
  const bare = extractLot("8 क्विंटल प्याज़ कल 1800 रुपये", today);
  assert.equal(bare.minPrice, null); assert.ok(bare.warnings.some(w=>/no clear minimum/.test(w)));
});
