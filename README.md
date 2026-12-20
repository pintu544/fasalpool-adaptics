# FasalPool 🌾

**Small harvests negotiate like big ones.** FasalPool helps small farmers pool
same-crop lots with neighbours into one buyer-ready quantity, compare buyer
quotes by **net price after transport**, and share one vehicle with costs
split by quantity.

Adaptics – Open Innovation Hackathon (Makers Need More / MnM) prototype — **Top 100, Round 2**.

▶ **Live demo:** https://fasalpool-adaptics.vercel.app

## 60-second demo

1. **Add your lot** — type it like a voice note: *"Mere paas 8 quintal pyaaz
   hai, kal tak bechna hai, kam se kam 1800"*. Rule-based extraction drafts a
   lot card (crop, quintals, ready-by, minimum price); ambiguous input warns
   instead of guessing, and the **farmer confirm gate** blocks joining until
   the card is checked.
2. **Pool board** — same-crop pools with target progress; joining shows your
   share %. You still own your share; the pool negotiates together.
3. **Price compare** — seeded buyer quotes ranked by net ₹/quintal
   (price − transport share). The demo deliberately includes a highest-price
   quote that pays the worst net after a long trip.
4. **Alone vs pooled** — the same vehicle paid alone vs split by quantity:
   pooling gain per quintal and on your lot, shown as a labelled estimate.
5. **Buyer offer** — accept/decline with confirmation, status timeline, and a
   my-share estimate with transport split by quantity.

## Honesty labels

- All farmers, pools, quotes and offers are **seeded demo data**, labelled in
  the UI. No real buyers, no real mandi prices.
- **No payments** in this prototype; payment status is display-only.
- **No price guarantees** — amounts shown are estimates on demo data.
- Revenue idea (small fee per pooled lot) is a hypothesis to test, not a claim.
- Extraction is rule-based (Hindi/Hinglish/English crop + quantity + day +
  minimum price), not an LLM, so the demo never depends on a network call.

## Run / test

Static site, no build step: open `index.html` via any static server
(`npm start` — zero-dependency Node server). Core logic is pure and unit-tested:

```bash
node --test "tests/*.test.mjs"   # 21 tests: extraction incl. P1 silent-wrong-answer regressions (negative, multi-crop, mixed units, bare/per-kg price, kal past-tense, crop-aware offers), IST ready-by, Hindi/comma/Devanagari prices, pool/share, net ranking, pro-rata offer, solo-vs-pool
```

## Stack

Vanilla HTML/CSS/JS (ES modules), Hindi-first large-touch UI for a farmer
audience, mobile-first. `logic.js` = pure domain logic, `app.js` = UI wiring.
