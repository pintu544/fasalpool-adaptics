// FasalPool core logic — pure, testable, no network, no payments.
// Design principle: warn instead of guessing. Silent wrong answers are bugs.
export const CROPS = [
  { id: "onion", hi: "प्याज़", en: "Onion", aliases: ["pyaaz", "pyaz", "onion", "प्याज़", "प्याज"] },
  { id: "tomato", hi: "टमाटर", en: "Tomato", aliases: ["tamatar", "tomato", "टमाटर"] },
  { id: "potato", hi: "आलू", en: "Potato", aliases: ["aloo", "alu", "potato", "आलू"] },
  { id: "chilli", hi: "मिर्च", en: "Chilli", aliases: ["mirchi", "mirch", "chilli", "chili", "मिर्च"] },
  { id: "wheat", hi: "गेहूँ", en: "Wheat", aliases: ["gehun", "gehu", "wheat", "गेहूँ", "गेहूं"] },
];

const NUM_WORDS = { ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15, bees: 20,
  "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "ग्यारह": 11, "बारह": 12, "पंद्रह": 15, "बीस": 20 };
const MONTHS = { january:0, february:1, march:2, april:3, may:4, june:5, july:6, august:7, september:8, october:9, november:10, december:11,
  jan:0, feb:1, mar:2, apr:3, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11,
  "जनवरी":0, "फ़रवरी":1, "फरवरी":1, "मार्च":2, "अप्रैल":3, "मई":4, "जून":5, "जुलाई":6, "अगस्त":7, "सितंबर":8, "अक्टूबर":9, "नवंबर":10, "दिसंबर":11 };
const DEV_DIGITS = { "०":0,"१":1,"२":2,"३":3,"४":4,"५":5,"६":6,"७":7,"८":8,"९":9 };
const warn = (hi, en) => `⚠ ${hi} / ${en}`;

export function extractLot(text, today = new Date()) {
  const raw = String(text || "").trim();
  const normalized = raw.replace(/[०-९]/g, (d) => DEV_DIGITS[d]).replace(/(\d),(\d)/g, "$1$2");
  const t = " " + normalized.toLowerCase() + " ";
  const warnings = [];

  // Earliest alias position in the text, not CROPS array order — otherwise
  // "5 quintal tamatar aur 8 quintal pyaaz" pairs onion with tomato's 5.
  const aliasIndex = (a) => {
    if (/^[a-z ]+$/.test(a)) {
      const m = t.match(new RegExp(`(^|[^a-z])(${a})([^a-z]|$)`));
      return m ? m.index + m[1].length : -1;
    }
    return t.indexOf(a);
  };
  const foundCrops = CROPS
    .map((c) => ({ crop: c, at: Math.min(...c.aliases.map(aliasIndex).filter((i) => i >= 0), Infinity) }))
    .filter((x) => x.at !== Infinity)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.crop);
  const crop = foundCrops[0] || null;
  if (!crop) warnings.push(warn("फसल समझ नहीं आई — कार्ड पर चुनिए", "Crop not recognised — please pick it on the card."));
  if (foundCrops.length > 1) warnings.push(warn(`एक से ज़्यादा फसल मिली (${foundCrops.map(c=>c.en).join(", ")}) — सिर्फ़ पहली ली है, बाकी अलग से जोड़िए`, `More than one crop found (${foundCrops.map(c=>c.en).join(", ")}) — only the first was taken; add the rest separately.`));

  // Quantity: sum every stated unit instead of truncating (8 quintal 50 kg = 8.5 q).
  let qtyQuintal = null;
  const negative = /-\s*\d/.test(t);
  if (negative) warnings.push(warn("मात्रा ऋणात्मक लगी — सही मात्रा कार्ड पर लिखिए", "Quantity looks negative — please enter the correct quantity on the card."));
  else {
    let total = 0, seen = false;
    const add = (v) => { total += v; seen = true; };
    const qtyMatches = [];
    const collect = (re, factor) => { for (const m of t.matchAll(re)) qtyMatches.push({ index: m.index, end: m.index + m[0].length, value: parseFloat(m[1]) * factor }); };
    collect(/(\d+(?:\.\d+)?)\s*(quintal|qtl|क्विंटल)/g, 1);
    collect(/(\d+(?:\.\d+)?)\s*(tonne|ton|टन)/g, 10);
    collect(/(\d+(?:\.\d+)?)\s*(kg|kilo|किलो)/g, 1/100);
    collect(/(\d+(?:\.\d+)?)\s*(gram|gm|ग्राम)/g, 1/100000);
    qtyMatches.sort((a,b)=>a.index-b.index);
    if (foundCrops.length > 1 && qtyMatches.length) {
      // Only the first crop's quantity: first amount plus an immediately
      // adjacent mixed unit ("8 quintal 50 kg pyaaz aur 5 quintal tamatar"
      // = 8.5, never 13). A gap naming a crop / "aur" ends the first lot.
      add(qtyMatches[0].value);
      for (let i=1;i<qtyMatches.length;i++) {
        const gap = t.slice(qtyMatches[i-1].end, qtyMatches[i].index);
        if (/^\s*$/.test(gap)) add(qtyMatches[i].value); else break;
      }
    } else for (const m of qtyMatches) add(m.value);
    if (!seen) {
      // Number words before quintal OR kg, incl. hundreds ("do sau kg",
      // "दो सौ किलो"). No \b: JS \b is ASCII-only, never fires before Devanagari.
      const hundred = t.match(new RegExp(`(^|\\s)(${Object.keys(NUM_WORDS).join("|")})\\s+(sau|सौ)\\s*(kg|kilo|किलो|quintal|qtl|क्विंटल)(?![a-z])`));
      if (hundred) { const base = NUM_WORDS[hundred[2]] * 100; add(/quintal|qtl|क्विंटल/.test(hundred[4]) ? base : base / 100); }
      else {
        const word = Object.keys(NUM_WORDS).find((w) => new RegExp(`(^|\\s)${w}\\s+(quintal|qtl|क्विंटल|kg|kilo|किलो)(\\s|$)`).test(t));
        if (word) { const unit = t.match(new RegExp(`${word}\\s+(quintal|qtl|क्विंटल|kg|kilo|किलो)`))[1]; add(/kg|kilo|किलो/.test(unit) ? NUM_WORDS[word] / 100 : NUM_WORDS[word]); }
      }
    }
    if (seen) qtyQuintal = Math.round(total * 10000) / 10000;
  }
  if (qtyQuintal == null && !negative) warnings.push(warn("मात्रा नहीं मिली — कार्ड पर क्विंटल जोड़िए", "Quantity not found — add quintals on the card."));
  if (qtyQuintal != null && qtyQuintal <= 0) { warnings.push(warn("मात्रा शून्य से ज़्यादा होनी चाहिए", "Quantity must be more than zero.")); qtyQuintal = null; }
  if (qtyQuintal != null && qtyQuintal < 0.1) warnings.push(warn(`मात्रा बहुत छोटी लगी (${qtyQuintal} क्विंटल) — जाँच लीजिए, पूल के लिए आमतौर पर ज़्यादा चाहिए`, `Quantity looks very small (${qtyQuintal} quintal) — please check it; pooling usually needs more.`));
  if (qtyQuintal != null && qtyQuintal > 1000) warnings.push(warn(`मात्रा बहुत बड़ी लगी (${qtyQuintal} क्विंटल) — जाँच लीजिए`, `Quantity looks very large (${qtyQuintal} quintal) — please check it.`));

  // Ready-by. "kal" = yesterday AND tomorrow; past-tense markers warn, never guess.
  let readyInDays = null, readyBy = null;
  const pastKal = /(kal|कल)[^.]*\b(becha tha|bech diya|bika tha|sold)\b|बेचा था|बेच दिया/.test(t);
  const dateMatch = t.match(new RegExp(`(\\d{1,2})\\s+(${Object.keys(MONTHS).join("|")})(?![a-z])`)); // (?![a-z]) not \b: Devanagari months
  if (dateMatch) {
    let d = new Date(today.getFullYear(), MONTHS[dateMatch[2]], parseInt(dateMatch[1], 10));
    if (d < new Date(today.getFullYear(), today.getMonth(), today.getDate())) d = new Date(today.getFullYear() + 1, MONTHS[dateMatch[2]], parseInt(dateMatch[1], 10));
    readyInDays = Math.round((d - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    readyBy = fmtDate(d);
  } else if (pastKal) {
    warnings.push(warn("'कल' बीता हुआ लग रहा है (बेचा था) — तैयार होने का दिन कार्ड पर चुनिए", "'Kal' sounds like yesterday (sold) — pick the ready-by day on the card."));
  } else if (/\b(aaj|today)\b|आज/.test(t)) readyInDays = 0;
  else if (/\b(kal|tomorrow)\b|कल/.test(t)) readyInDays = 1;
  else if (/\bparso\b|परसों/.test(t)) readyInDays = 2;
  if (readyInDays == null && !pastKal) warnings.push(warn("तैयार होने का दिन नहीं मिला — कार्ड पर चुनिए", "Ready-by day not found — pick it on the card."));
  if (readyBy == null && readyInDays != null) readyBy = fmtDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + readyInDays));

  // Minimum price. Per-kg converts (×100) with a warning; bare price warns, never silently drops.
  let minPrice = null;
  const perKg = t.match(/(?:kam se kam|कम से कम|minimum|min|₹|rs\.?)\s*(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupaye|रुपये)?\s*(?:\/|per\s*)?(?:kg|kilo|किलो)(?![a-z])/) ||
    t.match(/(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupaye|रुपये)\s*(?:\/|per\s*)?(?:kg|kilo|किलो)(?![a-z])/);
  const price = t.match(/(?:kam se kam|कम से कम|minimum|min|₹|rs\.?)\s*(\d{3,6})/) ||
    t.match(/(\d{3,6})\s*(?:₹|rs\.?)?\s*(?:\/|per\s*)?(?:quintal|qtl)?\s*(?:se kam nahi|minimum)/);
  if (perKg && parseFloat(perKg[1]) < 200) {
    minPrice = Math.round(parseFloat(perKg[1]) * 100);
    warnings.push(warn(`दाम ₹${perKg[1]}/किलो समझा — कार्ड पर ₹${minPrice}/क्विंटल लिखा है, जाँच लीजिए`, `Price read as ₹${perKg[1]}/kg — written as ₹${minPrice}/quintal on the card, please check.`));
  } else if (price) minPrice = parseInt(price[1], 10);
  else {
    const bare = t.match(/(\d{3,6})\s*(rupaye|रुपये|₹|rs\.?)(?![a-z])/) || t.match(/(?:₹|rs\.?)\s*(\d{3,6})/);
    if (bare) warnings.push(warn(`दाम ₹${bare[1]} दिखा पर 'कम से कम' साफ़ नहीं — न्यूनतम दाम कार्ड पर लिखिए`, `A price of ₹${bare[1]} was seen but no clear minimum — enter your minimum price on the card.`));
  }

  return { cropId: crop?.id || "", qtyQuintal, readyBy, readyInDays, minPrice, warnings, sourceText: raw };
}
function fmtDate(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }

export function poolTotals(pool, extraLot = null) {
  const lots = extraLot ? [...pool.lots, extraLot] : pool.lots;
  const totalQty = lots.reduce((s, l) => s + Number(l.qtyQuintal || 0), 0);
  return { totalQty, farmers: lots.length, progressPct: Math.min(100, Math.round((totalQty / pool.targetQty) * 100)) };
}
export function sharePct(myQty, totalQty) {
  if (!totalQty || totalQty <= 0) return 0;
  return Math.round((myQty / totalQty) * 1000) / 10;
}
// Net to farmer per quintal = buyer price − (vehicle cost split by quantity).
export function netQuotes(quotes, totalQty) {
  return quotes.map((q) => {
      const transportPerQuintal = totalQty > 0 ? Math.round(q.vehicleCost / totalQty) : 0;
      return { ...q, transportPerQuintal, netPerQuintal: q.pricePerQuintal - transportPerQuintal };
    }).sort((a, b) => b.netPerQuintal - a.netPerQuintal);
}
export function myEstimate(myQty, acceptedPricePerQuintal, vehicleCost, totalQty, offerQty = null) {
  const soldQty = offerQty && totalQty > offerQty ? Math.round((myQty * offerQty / totalQty) * 100) / 100 : myQty;
  // Per-farmer shares round independently; summed shares can differ from the
  // vehicle cost by a few rupees. Largest-remainder split before real money.
  // Vehicle cost is for the shipment that actually moves: when the offer
  // takes only part of the pool, divide by shipped (offer) quantity, not
  // pool quantity — otherwise shares sum to only offer/pool of the cost.
  const shippedQty = offerQty && totalQty > offerQty ? offerQty : totalQty;
  const transportShare = shippedQty > 0 ? Math.round((vehicleCost * soldQty) / shippedQty) : 0;
  const gross = Math.round(soldQty * acceptedPricePerQuintal);
  return { gross, transportShare, net: gross - transportShare, sharePct: sharePct(myQty, totalQty), soldQty, shippedQty };
}
export function soloVsPool(myQty, quote, totalQty) {
  if (!myQty || !totalQty) return null;
  const aloneNet = quote.pricePerQuintal - Math.round(quote.vehicleCost / myQty);
  const pooledNet = quote.pricePerQuintal - Math.round(quote.vehicleCost / totalQty);
  return { aloneNet, pooledNet, gainPerQuintal: pooledNet - aloneNet, gainTotal: (pooledNet - aloneNet) * myQty };
}
export function offerWarning(offer, minPrice) {
  const net = offer.netPerQuintal ?? offer.pricePerQuintal;
  if (minPrice && net < minPrice)
    return `⚠ ऑफ़र ढुलाई के बाद ₹${net}/क्विंटल देता है, आपके न्यूनतम ₹${minPrice} से कम। फिर भी स्वीकार कर सकते हैं — फ़ैसला आपका है। / Offer nets ₹${net}/quintal after transport, below your minimum ₹${minPrice}. You can still accept — it is your choice.`;
  return "";
}

export function pickupWarning(readyBy, pickupInDays, today = new Date()) {
  if (!readyBy || pickupInDays == null) return "";
  const pickup = new Date(today.getFullYear(), today.getMonth(), today.getDate() + pickupInDays);
  const ready = new Date(readyBy + "T00:00:00");
  if (ready > pickup) return warn(`पिकअप ${fmtDate(pickup)} को है, पर आपकी फसल ${readyBy} को तैयार होगी — यह ऑफ़र समय पर नहीं उठ सकता`, `Pickup is ${fmtDate(pickup)} but your lot is ready ${readyBy} — this offer cannot collect it in time.`);
  return "";
}
const quoteSet = (a,b,c,d) => [
  { buyer: "Buyer A — local aggregator (demo)", pricePerQuintal: a, distanceKm: 6, vehicleCost: 2400 },
  { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: b, distanceKm: 14, vehicleCost: 3800 },
  { buyer: "Buyer C — mandi trader (demo)", pricePerQuintal: c, distanceKm: 22, vehicleCost: 5200 },
  // Buyer D quotes the highest price but the worst net after transport (demo trap).
  { buyer: "Buyer D — distant wholesaler (demo)", pricePerQuintal: d, distanceKm: 68, vehicleCost: 14500 },
];
export const SEED = {
  cluster: "Demo cluster — Rampur–Siswa (seeded)",
  pools: [
    { id: "pool-onion-1", cropId: "onion", targetQty: 50, readyBy: "Tomorrow", status: "forming",
      lots: [ { farmer: "Ramesh (demo)", qtyQuintal: 12 }, { farmer: "Sunita (demo)", qtyQuintal: 8 }, { farmer: "Anil (demo)", qtyQuintal: 10 }, { farmer: "Geeta (demo)", qtyQuintal: 8 } ] },
    { id: "pool-potato-1", cropId: "potato", targetQty: 60, readyBy: "Day after tomorrow", status: "forming",
      lots: [ { farmer: "Suresh (demo)", qtyQuintal: 18 }, { farmer: "Meena (demo)", qtyQuintal: 14 }, { farmer: "Arun (demo)", qtyQuintal: 16 } ] },
    { id: "pool-tomato-1", cropId: "tomato", targetQty: 40, readyBy: "Today", status: "ready",
      lots: [ { farmer: "Mohan (demo)", qtyQuintal: 15 }, { farmer: "Kavita (demo)", qtyQuintal: 12 }, { farmer: "Ravi (demo)", qtyQuintal: 13 } ] },
  ],
  quotes: quoteSet(1850, 1920, 1980, 2100),
  // Quotes/offers follow the crop — never show the onion offer for a tomato lot.
  quotesByCrop: { onion: quoteSet(1850,1920,1980,2100), tomato: quoteSet(950,1020,1080,1250), potato: quoteSet(1150,1220,1280,1450) },
  offersByCrop: {
    onion: { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: 1920, qtyQuintal: 40, pickupInDays: 1, pickup: "Tomorrow, 7:00 AM (demo)" },
    tomato: { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: 1020, qtyQuintal: 35, pickupInDays: 0, pickup: "Today, 5:00 PM (demo)" },
    potato: { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: 1220, qtyQuintal: 45, pickupInDays: 2, pickup: "Day after tomorrow, 7:00 AM (demo)" },
    // chilli / wheat: no pool, no offer yet — UI must say so, not borrow onion's.
  },
  offer: { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: 1920, qtyQuintal: 40, pickupInDays: 1, pickup: "Tomorrow, 7:00 AM (demo)" },
};
