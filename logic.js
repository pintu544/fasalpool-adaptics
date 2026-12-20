// FasalPool core logic — pure, testable, no network, no payments.
export const CROPS = [
  { id: "onion", hi: "प्याज़", en: "Onion", aliases: ["pyaaz", "pyaz", "onion", "प्याज़", "प्याज"] },
  { id: "tomato", hi: "टमाटर", en: "Tomato", aliases: ["tamatar", "tomato", "टमाटर"] },
  { id: "potato", hi: "आलू", en: "Potato", aliases: ["aloo", "alu", "potato", "आलू"] },
  { id: "chilli", hi: "मिर्च", en: "Chilli", aliases: ["mirchi", "mirch", "chilli", "chili", "मिर्च"] },
  { id: "wheat", hi: "गेहूँ", en: "Wheat", aliases: ["gehun", "gehu", "wheat", "गेहूँ", "गेहूं"] },
];

const NUM_WORDS = { ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15, bees: 20 };

const DEV_DIGITS = { "०":0,"१":1,"२":2,"३":3,"४":4,"५":5,"६":6,"७":7,"८":8,"९":9 };
export function extractLot(text, today = new Date()) {
  const raw = String(text || "").trim();
  const normalized = raw.replace(/[०-९]/g, (d) => DEV_DIGITS[d]).replace(/(\d),(\d)/g, "$1$2");
  const t = " " + normalized.toLowerCase() + " ";
  const warnings = [];
  const crop = CROPS.find((c) => c.aliases.some((a) => t.includes(a))) || null;
  if (!crop) warnings.push("Crop not recognised — please pick it on the card.");

  let qtyQuintal = null;
  const kg = t.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|किलो)/);
  const q = t.match(/(\d+(?:\.\d+)?)\s*(quintal|qtl|क्विंटल)/);
  if (q) qtyQuintal = parseFloat(q[1]);
  else if (kg) qtyQuintal = Math.round((parseFloat(kg[1]) / 100) * 100) / 100;
  else {
    const word = Object.keys(NUM_WORDS).find((w) => new RegExp(`\\b${w}\\s+(quintal|qtl)\\b`).test(t));
    if (word) qtyQuintal = NUM_WORDS[word];
  }
  if (qtyQuintal == null) warnings.push("Quantity not found — add quintals on the card.");
  if (qtyQuintal != null && qtyQuintal <= 0) warnings.push("Quantity must be more than zero.");

  let readyInDays = null;
  if (/\b(aaj|today)\b|आज/.test(t)) readyInDays = 0;
  else if (/\b(kal|tomorrow)\b|कल/.test(t)) readyInDays = 1;
  else if (/\bparso\b|परसों/.test(t)) readyInDays = 2;
  if (readyInDays == null) warnings.push("Ready-by day not found — pick it on the card.");
  const readyDate = readyInDays == null ? null : new Date(today.getFullYear(), today.getMonth(), today.getDate() + readyInDays);
  const readyBy = readyDate == null ? null : `${readyDate.getFullYear()}-${String(readyDate.getMonth()+1).padStart(2,"0")}-${String(readyDate.getDate()).padStart(2,"0")}`;

  let minPrice = null;
  const price = t.match(/(?:kam se kam|कम से कम|minimum|min|₹|rs\.?)\s*(\d{3,6})/) ||
    t.match(/(\d{3,6})\s*(?:₹|rs\.?)?\s*(?:\/|per\s*)?(?:quintal|qtl)?\s*(?:se kam nahi|minimum)/);
  if (price) minPrice = parseInt(price[1], 10);

  return { cropId: crop?.id || "", qtyQuintal, readyBy, readyInDays, minPrice, warnings, sourceText: raw };
}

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
  return quotes
    .map((q) => {
      const transportPerQuintal = totalQty > 0 ? Math.round(q.vehicleCost / totalQty) : 0;
      return { ...q, transportPerQuintal, netPerQuintal: q.pricePerQuintal - transportPerQuintal };
    })
    .sort((a, b) => b.netPerQuintal - a.netPerQuintal);
}

export function myEstimate(myQty, acceptedPricePerQuintal, vehicleCost, totalQty, offerQty = null) {
  const soldQty = offerQty && totalQty > offerQty ? Math.round((myQty * offerQty / totalQty) * 100) / 100 : myQty;
  const transportShare = totalQty > 0 ? Math.round((vehicleCost * soldQty) / totalQty) : 0;
  const gross = Math.round(soldQty * acceptedPricePerQuintal);
  return { gross, transportShare, net: gross - transportShare, sharePct: sharePct(myQty, totalQty), soldQty };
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
    return `Offer nets ₹${net}/quintal after transport, below your minimum ₹${minPrice}. You can still accept — it is your choice.`;
  return "";
}

export const SEED = {
  cluster: "Demo cluster — Rampur–Siswa (seeded)",
  pools: [
    {
      id: "pool-onion-1", cropId: "onion", targetQty: 50, readyBy: "Tomorrow", status: "forming",
      lots: [
        { farmer: "Ramesh (demo)", qtyQuintal: 12 }, { farmer: "Sunita (demo)", qtyQuintal: 8 },
        { farmer: "Anil (demo)", qtyQuintal: 10 }, { farmer: "Geeta (demo)", qtyQuintal: 8 },
      ],
    },
    {
      id: "pool-potato-1", cropId: "potato", targetQty: 60, readyBy: "Day after tomorrow", status: "forming",
      lots: [
        { farmer: "Suresh (demo)", qtyQuintal: 18 }, { farmer: "Meena (demo)", qtyQuintal: 14 },
        { farmer: "Arun (demo)", qtyQuintal: 16 },
      ],
    },
    {
      id: "pool-tomato-1", cropId: "tomato", targetQty: 40, readyBy: "Today", status: "ready",
      lots: [
        { farmer: "Mohan (demo)", qtyQuintal: 15 }, { farmer: "Kavita (demo)", qtyQuintal: 12 },
        { farmer: "Ravi (demo)", qtyQuintal: 13 },
      ],
    },
  ],
  // Demo quotes: Buyer D quotes the highest price but the worst net after transport.
  quotes: [
    { buyer: "Buyer A — local aggregator (demo)", pricePerQuintal: 1850, distanceKm: 6, vehicleCost: 2400 },
    { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: 1920, distanceKm: 14, vehicleCost: 3800 },
    { buyer: "Buyer C — mandi trader (demo)", pricePerQuintal: 1980, distanceKm: 22, vehicleCost: 5200 },
    { buyer: "Buyer D — distant wholesaler (demo)", pricePerQuintal: 2100, distanceKm: 68, vehicleCost: 14500 },
  ],
  offer: { buyer: "Buyer B — FPO collection (demo)", pricePerQuintal: 1920, qtyQuintal: 40, pickup: "Tomorrow, 7:00 AM (demo)" },
};
