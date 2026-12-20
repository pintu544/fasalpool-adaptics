import { CROPS, SEED, extractLot, poolTotals, sharePct, netQuotes, myEstimate, offerWarning, soloVsPool, pickupWarning } from "./logic.js";

const $ = (s) => document.querySelector(s);
const cropName = (id) => { const c = CROPS.find((x) => x.id === id); return c ? `${c.hi} · ${c.en}` : id; };
const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };

let myLot = null, offerState = "pending";
try { const saved = JSON.parse(localStorage.getItem("fasalpool") || "null"); if (saved?.myLot) { myLot = saved.myLot; offerState = saved.offerState || "pending"; } } catch {}
const persist = () => { try { localStorage.setItem("fasalpool", JSON.stringify({ myLot, offerState })); } catch {} };

$("#f-crop").innerHTML = `<option value="">— चुनिए / pick —</option>` + CROPS.map((c) => `<option value="${c.id}">${c.hi} · ${c.en}</option>`).join("");
$("#f-ready").min = todayStr();
$("#cluster").textContent = SEED.cluster + " · All farmers, pools and quotes below are seeded demo data.";

document.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { $("#utterance").value = b.dataset.ex; draft(); }));
$("#draft-btn").addEventListener("click", draft);
$("#f-confirm").addEventListener("change", (e) => { $("#join-btn").disabled = !e.target.checked; });
["#f-crop","#f-qty","#f-ready","#f-min","#f-grade"].forEach((sel)=>$(sel).addEventListener("input",()=>{
  $("#f-confirm").checked=false; $("#join-btn").disabled=true;
  if (myLot) $("#unsaved").hidden = false; // pool board still shows old lot until re-join
}));

function draft() {
  const r = extractLot($("#utterance").value);
  $("#lot-card").hidden = false;
  $("#f-crop").value = r.cropId; $("#f-qty").value = r.qtyQuintal ?? "";
  $("#f-ready").value = r.readyBy ?? ""; $("#f-min").value = r.minPrice ?? "";
  $("#warnings").innerHTML = r.warnings.map((w) => `<li>${w}</li>`).join("");
  $("#f-confirm").checked = false; $("#join-btn").disabled = true;
  $("#lot-card").scrollIntoView({ behavior: "smooth", block: "nearest" });
  $("#lot-card h3").focus({ preventScroll: true });
}

$("#lot-card").addEventListener("submit", (e) => {
  e.preventDefault();
  if ($("#f-ready").value < todayStr()) { alert("तैयार होने की तारीख़ बीती हुई है / Ready-by date is in the past — please pick today or later."); return; }
  const qty = parseFloat($("#f-qty").value);
  if (qty > 1000 && !confirm(`मात्रा ${qty} क्विंटल बहुत बड़ी है / ${qty} quintal is very large. Continue?`)) return;
  myLot = { cropId: $("#f-crop").value, qtyQuintal: qty, grade: $("#f-grade").value, readyBy: $("#f-ready").value,
    minPrice: $("#f-min").value ? parseFloat($("#f-min").value) : null };
  offerState = "pending"; $("#unsaved").hidden = true; persist();
  renderPools(); renderQuotes(); renderOffer();
  $("#step-pools").scrollIntoView({ behavior: "smooth" });
  $("#h-pools").focus({ preventScroll: true });
});

function myPool() { return myLot ? SEED.pools.find((p) => p.cropId === myLot.cropId) || null : SEED.pools[0]; }
function quotesFor() { return myLot ? SEED.quotesByCrop[myLot.cropId] || null : SEED.quotes; }
function offerFor() { return myLot ? SEED.offersByCrop[myLot.cropId] || null : SEED.offer; }

function renderPools() {
  $("#pools").innerHTML = SEED.pools.map((pool) => {
    const mine = myLot && myPool() && pool.id === myPool().id;
    const t = poolTotals(pool, mine ? { farmer: "You", qtyQuintal: myLot.qtyQuintal } : null);
    const short = t.totalQty < pool.targetQty ? `<p class="meta">अभी लक्ष्य से ${pool.targetQty - t.totalQty} क्विंटल कम — तैयार होने तक पूल न भरे तो आप अकेले बेच सकते हैं या अगले पूल में जा सकते हैं, कोई बाध्यता नहीं। / Still ${pool.targetQty - t.totalQty} quintal short of target — if it does not fill by ready-by, you can sell alone or roll to the next pool, no obligation. (demo)</p>` : "";
    const share = mine ? `<p><strong>Your share: ${sharePct(myLot.qtyQuintal, t.totalQty)}%</strong> (${myLot.qtyQuintal} of ${t.totalQty} quintal${myLot.grade ? `, grade: ${myLot.grade}` : ""}) — you still own your share; the pool negotiates together.</p>` : "";
    return `<article class="pool${mine ? " mine" : ""}">
      <h3>${cropName(pool.cropId)} pool ${mine ? '<span class="badge">YOU JOINED</span>' : ""}</h3>
      <div class="bar" role="progressbar" aria-label="${cropName(pool.cropId)} pool progress: ${t.totalQty} of ${pool.targetQty} quintal" aria-valuenow="${t.progressPct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${t.progressPct}%"></i></div>
      <p class="meta">${t.totalQty} / ${pool.targetQty} quintal · ${t.farmers} farmers · ready ${pool.readyBy} · status: ${t.totalQty >= pool.targetQty ? "ready" : pool.status} (demo)</p>
      ${share}${mine ? short : ""}</article>`;
  }).join("") + (myLot && !myPool() ? `<article class="pool mine"><h3>${cropName(myLot.cropId)} — no pool yet</h3><p>You would start this pool with ${myLot.qtyQuintal} quintal. Invite neighbours to reach a buyer-ready quantity. No buyer offer exists for this crop yet. (demo)</p></article>` : "");
}

function renderQuotes() {
  if (myLot && (!myPool() || !quotesFor())) {
    // No matching pool: never borrow another crop's quotes/savings.
    $("#quotes caption").textContent = `No matching pool or offers yet for ${cropName(myLot.cropId)} (demo)`;
    $("#quotes tbody").innerHTML = `<tr><td colspan="5"><strong>इस फसल के लिए अभी कोई पूल या ऑफ़र नहीं / No matching pool or offers yet for ${cropName(myLot.cropId)}.</strong> Your lot starts a new pool — quotes appear when a matching pool forms. (demo)</td></tr>`;
    $("#solo-vs-pool").innerHTML = ""; return;
  }
  const pool = myPool() || SEED.pools[0];
  const total = poolTotals(pool, myLot && pool.cropId === myLot.cropId ? { qtyQuintal: myLot.qtyQuintal } : null).totalQty;
  const quotes = quotesFor();
  const ranked = netQuotes(quotes, total);
  const maxPrice = Math.max(...quotes.map((q) => q.pricePerQuintal));
  const worstNet = Math.min(...ranked.map((q) => q.netPerQuintal));
  $("#quotes caption").textContent = `Seeded demo buyer quotes${myLot ? ` for ${cropName(myLot.cropId)}` : ""}, ranked by net ₹/quintal after transport`;
  $("#quotes tbody").innerHTML = ranked.map((q, i) => `<tr class="${i === 0 ? "best" : ""}">
    <td>${q.buyer} ${i === 0 ? '<span class="badge">BEST NET</span>' : ""} ${q.pricePerQuintal === maxPrice && q.netPerQuintal === worstNet && i !== 0 ? '<span class="badge bad">HIGHEST PRICE, WORST NET</span>' : ""}</td>
    <td>${inr(q.pricePerQuintal)}</td><td class="hide-m">${q.distanceKm} km</td><td>−${inr(q.transportPerQuintal)}</td><td><strong>${inr(q.netPerQuintal)}</strong></td></tr>`).join("");
  const best = ranked[0];
  const cmp = myLot && myPool() ? soloVsPool(myLot.qtyQuintal, quotes.find(q=>q.buyer===best.buyer), total) : null;
  $("#solo-vs-pool").innerHTML = cmp ? `<div class="share"><h3>अकेले बनाम पूल · Selling alone vs pooled (demo)</h3><p>With ${best.buyer.split(" —")[0]}: alone you net <strong>${inr(cmp.aloneNet)}/q</strong> after paying the whole vehicle; pooled you net <strong>${inr(cmp.pooledNet)}/q</strong>. Pooling gains about <strong>${inr(cmp.gainPerQuintal)}/quintal</strong> — roughly <strong>${inr(cmp.gainTotal)}</strong> on your lot. Estimate on demo data, not a guarantee.</p></div>` : "";
}

function renderOffer() {
  const o = myLot && !myPool() ? null : offerFor();
  if (!o) {
    $("#offer-card").innerHTML = `<div class="offer"><p><strong>इस फसल के लिए अभी कोई ऑफ़र नहीं / No buyer offer yet for ${cropName(myLot.cropId)}.</strong> The pool stays open; offers for other crops are not shown as yours. (demo)</p></div>`;
    $("#timeline").innerHTML = `<li>○ Offer received — waiting</li>`;
    $("#my-share").innerHTML = ""; return;
  }
  const poolForOffer = myPool() || SEED.pools[0];
  const totalForOffer = poolTotals(poolForOffer, myLot && poolForOffer.cropId===myLot.cropId ? {qtyQuintal:myLot.qtyQuintal} : null).totalQty;
  const offerQuote = quotesFor().find(q=>q.buyer===o.buyer);
  const shippedQty = Math.min(o.qtyQuintal, totalForOffer);
  const offerNet = o.pricePerQuintal - Math.round((offerQuote?.vehicleCost||3800)/shippedQty);
  const pickupWarn = myLot ? pickupWarning(myLot.readyBy, o.pickupInDays) : "";
  const warn = offerWarning({...o, netPerQuintal: offerNet}, myLot?.minPrice);
  $("#offer-card").innerHTML = `<div class="offer">
    <p class="meta">${o.buyer} · ${myLot ? cropName(myLot.cropId) + " pool" : "onion pool"} · pickup ${o.pickup}</p>
    <p class="price">${inr(o.pricePerQuintal)} / quintal</p>
    <p>For ${o.qtyQuintal} quintal from the pool. Net after transport ≈ ${inr(offerNet)}/quintal (vehicle cost split over the ${shippedQty} quintal that actually ships). Demo offer — no payment happens in this prototype.</p>
    <p class="meta">Why ${o.buyer.split(" —")[0]} here when the table may rank another buyer higher? The table compares quotes; this is the firm demo offer with a set quantity and pickup. A higher-net quote is not yet a firm offer.</p>
    ${pickupWarn ? `<p class="warnings" style="list-style:none">${pickupWarn}</p>` : ""}
    ${warn ? `<p class="warnings" style="list-style:none">${warn}</p>` : ""}
    ${offerState === "pending" ? `<div class="row">
      <button class="primary" id="accept-btn" type="button" ${pickupWarn ? "disabled" : ""}>स्वीकार करें · Accept offer</button>
      <button class="secondary" id="decline-btn" type="button">मना करें · Decline</button></div>`
    : `<p><strong>${offerState === "accepted" ? "✅ Offer accepted (demo)." : "Offer declined — the pool stays open for other buyers (demo)."}</strong></p>
       <button class="secondary" id="undo-btn" type="button">↩ Undo / वापस लें</button>`}
  </div>`;
  $("#accept-btn")?.addEventListener("click", () => {
    if (confirm(`Accept ${inr(o.pricePerQuintal)}/quintal from ${o.buyer}? Demo only — no payment, nothing binding.`)) { offerState = "accepted"; persist(); renderOffer(); }
  });
  $("#decline-btn")?.addEventListener("click", () => {
    if (confirm("मना करें? / Decline this offer? You can undo after.")) { offerState = "declined"; persist(); renderOffer(); }
  });
  $("#undo-btn")?.addEventListener("click", () => { offerState = "pending"; persist(); renderOffer(); });

  const steps = ["Offer received", "Offer accepted", "Pickup scheduled", "Payment pending (display only — no payments in prototype)"];
  const doneUpTo = offerState === "accepted" ? 1 : 0; // pickup is NOT scheduled on accept
  $("#timeline").innerHTML = steps.map((s, i) => `<li class="${i <= doneUpTo ? "done" : ""}">${i <= doneUpTo ? "●" : "○"} ${s}</li>`).join("");

  if (myLot && offerState === "accepted") {
    const est = myEstimate(myLot.qtyQuintal, o.pricePerQuintal, offerQuote?.vehicleCost||3800, totalForOffer, o.qtyQuintal);
    $("#my-share").innerHTML = `<div class="share"><h3>मेरा हिस्सा · My share (estimate, demo data)</h3>
      <p>Your ${myLot.qtyQuintal} quintal = <strong>${est.sharePct}%</strong> of the pool. This offer covers ${o.qtyQuintal} quintal, so about <strong>${est.soldQty} quintal</strong> of yours sells pro-rata.<br>
      <strong>${est.soldQty} quintal sold → gross ${inr(est.gross)} − transport ${inr(est.transportShare)} → take-home estimate ${inr(est.net)}</strong>.<br>
      Transport is split over the ${est.shippedQty} quintal that ships. Estimate only — not a price guarantee.</p></div>`;
  } else $("#my-share").innerHTML = "";
}

if (myLot) { $("#lot-card").hidden = false; $("#f-crop").value = myLot.cropId; $("#f-qty").value = myLot.qtyQuintal; $("#f-min").value = myLot.minPrice ?? ""; $("#f-grade").value = myLot.grade || ""; if (myLot.readyBy) $("#f-ready").value = myLot.readyBy; }
renderPools(); renderQuotes(); renderOffer();
