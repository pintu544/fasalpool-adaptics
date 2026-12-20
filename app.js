import { CROPS, SEED, extractLot, poolTotals, sharePct, netQuotes, myEstimate, offerWarning, soloVsPool } from "./logic.js";

const $ = (s) => document.querySelector(s);
const cropName = (id) => { const c = CROPS.find((x) => x.id === id); return c ? `${c.hi} · ${c.en}` : id; };
const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");

let myLot = null; // {cropId, qtyQuintal, minPrice}
let offerState = "pending"; // pending | accepted | declined

$("#f-crop").innerHTML = `<option value="">— चुनिए / pick —</option>` + CROPS.map((c) => `<option value="${c.id}">${c.hi} · ${c.en}</option>`).join("");
$("#cluster").textContent = SEED.cluster + " · All farmers, pools and quotes below are seeded demo data.";

document.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { $("#utterance").value = b.dataset.ex; draft(); }));
$("#draft-btn").addEventListener("click", draft);
$("#f-confirm").addEventListener("change", (e) => { $("#join-btn").disabled = !e.target.checked; });
["#f-crop","#f-qty","#f-ready","#f-min"].forEach((sel)=>$(sel).addEventListener("input",()=>{ $("#f-confirm").checked=false; $("#join-btn").disabled=true; }));

function draft() {
  const r = extractLot($("#utterance").value);
  $("#lot-card").hidden = false;
  $("#f-crop").value = r.cropId;
  $("#f-qty").value = r.qtyQuintal ?? "";
  $("#f-ready").value = r.readyBy ?? "";
  $("#f-min").value = r.minPrice ?? "";
  $("#warnings").innerHTML = r.warnings.map((w) => `<li>${w}</li>`).join("");
  $("#f-confirm").checked = false;
  $("#join-btn").disabled = true;
  $("#lot-card").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

$("#lot-card").addEventListener("submit", (e) => {
  e.preventDefault();
  myLot = {
    cropId: $("#f-crop").value,
    qtyQuintal: parseFloat($("#f-qty").value),
    minPrice: $("#f-min").value ? parseInt($("#f-min").value, 10) : null,
  };
  offerState = "pending";
  renderPools(); renderQuotes(); renderOffer();
  $("#step-pools").scrollIntoView({ behavior: "smooth" });
});

function myPool() {
  if (!myLot) return SEED.pools[0];
  return SEED.pools.find((p) => p.cropId === myLot.cropId) || null;
}

function renderPools() {
  $("#pools").innerHTML = SEED.pools.map((pool) => {
    const mine = myLot && myPool() && pool.id === myPool().id;
    const t = poolTotals(pool, mine ? { farmer: "You", qtyQuintal: myLot.qtyQuintal } : null);
    const share = mine ? `<p><strong>Your share: ${sharePct(myLot.qtyQuintal, t.totalQty)}%</strong> (${myLot.qtyQuintal} of ${t.totalQty} quintal) — you still own your share; the pool negotiates together.</p>` : "";
    return `<article class="pool${mine ? " mine" : ""}">
      <h3>${cropName(pool.cropId)} pool ${mine ? '<span class="badge">YOU JOINED</span>' : ""}</h3>
      <div class="bar" role="progressbar" aria-valuenow="${t.progressPct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${t.progressPct}%"></i></div>
      <p class="meta">${t.totalQty} / ${pool.targetQty} quintal · ${t.farmers} farmers · ready ${pool.readyBy} · status: ${t.totalQty >= pool.targetQty ? "ready" : pool.status} (demo)</p>
      ${share}</article>`;
  }).join("") + (myLot && !myPool() ? `<article class="pool mine"><h3>${cropName(myLot.cropId)} — no pool yet</h3><p>You would start this pool with ${myLot.qtyQuintal} quintal. Invite neighbours to reach a buyer-ready quantity. (demo)</p></article>` : "");
}

function renderQuotes() {
  const pool = myPool() || SEED.pools[0];
  const total = poolTotals(pool, myLot && pool.cropId === myLot.cropId ? { qtyQuintal: myLot.qtyQuintal } : null).totalQty;
  const ranked = netQuotes(SEED.quotes, total);
  const maxPrice = Math.max(...SEED.quotes.map((q) => q.pricePerQuintal));
  const worstNet = Math.min(...ranked.map((q) => q.netPerQuintal));
  $("#quotes tbody").innerHTML = ranked.map((q, i) => `<tr class="${i === 0 ? "best" : ""}">
    <td>${q.buyer} ${i === 0 ? '<span class="badge">BEST NET</span>' : ""} ${q.pricePerQuintal === maxPrice && q.netPerQuintal === worstNet && i !== 0 ? '<span class="badge bad">HIGHEST PRICE, WORST NET</span>' : ""}</td>
    <td>${inr(q.pricePerQuintal)}</td><td class="hide-m">${q.distanceKm} km</td><td class="hide-m">−${inr(q.transportPerQuintal)}</td><td><strong>${inr(q.netPerQuintal)}</strong></td></tr>`).join("");
  const best = ranked[0];
  const cmp = myLot ? soloVsPool(myLot.qtyQuintal, SEED.quotes.find(q=>q.buyer===best.buyer), total) : null;
  $("#solo-vs-pool").innerHTML = cmp ? `<div class="share"><h3>अकेले बनाम पूल · Selling alone vs pooled (demo)</h3><p>With ${best.buyer.split(" —")[0]}: alone you net <strong>${inr(cmp.aloneNet)}/q</strong> after paying the whole vehicle; pooled you net <strong>${inr(cmp.pooledNet)}/q</strong>. Pooling gains about <strong>${inr(cmp.gainPerQuintal)}/quintal</strong> — roughly <strong>${inr(cmp.gainTotal)}</strong> on your lot. Estimate on demo data, not a guarantee.</p></div>` : "";
}

function renderOffer() {
  const o = SEED.offer;
  const poolForOffer = myPool() || SEED.pools[0];
  const totalForOffer = poolTotals(poolForOffer, myLot && poolForOffer.cropId===myLot.cropId ? {qtyQuintal:myLot.qtyQuintal} : null).totalQty;
  const offerQuote = SEED.quotes.find(q=>q.buyer===o.buyer);
  const offerNet = o.pricePerQuintal - Math.round((offerQuote?.vehicleCost||3800)/totalForOffer);
  const warn = offerWarning({...o, netPerQuintal: offerNet}, myLot?.minPrice);
  $("#offer-card").innerHTML = `<div class="offer">
    <p class="meta">${o.buyer} · pickup ${o.pickup}</p>
    <p class="price">${inr(o.pricePerQuintal)} / quintal</p>
    <p>For ${o.qtyQuintal} quintal from the pool. Demo offer — no payment happens in this prototype.</p>
    ${warn ? `<p class="warnings" style="list-style:none">${warn}</p>` : ""}
    ${offerState === "pending" ? `<div class="row">
      <button class="primary" id="accept-btn" type="button">स्वीकार करें · Accept offer</button>
      <button class="secondary" id="decline-btn" type="button">मना करें · Decline</button></div>`
    : `<p><strong>${offerState === "accepted" ? "✅ Offer accepted (demo)." : "Offer declined — the pool stays open for other buyers (demo)."}</strong></p>`}
  </div>`;
  $("#accept-btn")?.addEventListener("click", () => {
    if (confirm(`Accept ${inr(o.pricePerQuintal)}/quintal from ${o.buyer}? Demo only — no payment, nothing binding.`)) {
      offerState = "accepted"; renderOffer();
    }
  });
  $("#decline-btn")?.addEventListener("click", () => { offerState = "declined"; renderOffer(); });

  const steps = ["Offer received", "Offer accepted", "Pickup scheduled", "Payment pending (display only — no payments in prototype)"];
  const doneUpTo = offerState === "accepted" ? 2 : 0;
  $("#timeline").innerHTML = steps.map((s, i) => `<li class="${i <= doneUpTo ? "done" : ""}">${i <= doneUpTo ? "●" : "○"} ${s}</li>`).join("");

  if (myLot && offerState === "accepted") {
    const pool = myPool() || SEED.pools[0];
    const total = poolTotals(pool, pool.cropId===myLot.cropId ? { qtyQuintal: myLot.qtyQuintal } : null).totalQty;
    const est = myEstimate(myLot.qtyQuintal, o.pricePerQuintal, offerQuote?.vehicleCost||3800, total, o.qtyQuintal);
    $("#my-share").innerHTML = `<div class="share"><h3>मेरा हिस्सा · My share (estimate, demo data)</h3>
      <p>Your ${myLot.qtyQuintal} quintal = <strong>${est.sharePct}%</strong> of the pool. This offer covers ${o.qtyQuintal} quintal, so about <strong>${est.soldQty} quintal</strong> of yours sells pro-rata.<br>
      Gross at accepted price: <strong>${inr(est.gross)}</strong> · transport share (by quantity): <strong>−${inr(est.transportShare)}</strong><br>
      Estimated net to you: <strong>${inr(est.net)}</strong>. Estimate only — not a price guarantee.</p></div>`;
  } else $("#my-share").innerHTML = "";
}

renderPools(); renderQuotes(); renderOffer();
