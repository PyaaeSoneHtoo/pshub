"use strict";
/* PS Hub — static store. All data lives in this browser (localStorage). */
const LS = { products:"pshub_products", cart:"pshub_cart", orders:"pshub_orders", settings:"pshub_settings", sources:"pshub_sources" };
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
function load(key, fallback){ try{ const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; }catch{ return fallback; } }
function save(key, v){ localStorage.setItem(key, JSON.stringify(v)); }

let products = load(LS.products, []);
let cart = load(LS.cart, {});           // {productId: qty}
let orders = load(LS.orders, []);
let sources = load(LS.sources, []);
let settings = Object.assign(
  { profit:20, aedRate:3.67, mmkRate:"", currency:"MMK",
    payments:{ kbz:"", wave:"", bank:"", binance:"" } },
  load(LS.settings, {}));
settings.payments = Object.assign({kbz:"",wave:"",bank:"",binance:""}, settings.payments||{});
let activeCategory = "All";

/* ---------- pricing ---------- */
function prices(p){
  const base = Number(p.priceUSD) || 0;
  const mult = 1 + (Number(settings.profit)||0)/100;
  const mmkRate = Number(settings.mmkRate);
  return {
    USD: base * mult,
    USDT: base * mult,
    AED: base * (Number(settings.aedRate)||3.67) * mult,
    MMK: mmkRate > 0 ? base * mmkRate * mult : null
  };
}
function fmt(amount, cur){
  if(amount === null || amount === undefined) return null;
  if(cur === "MMK") return Math.round(amount).toLocaleString("en-US") + " ကျပ်";
  if(cur === "AED") return "AED " + amount.toFixed(2);
  if(cur === "USDT") return amount.toFixed(2) + " USDT";
  return "$" + amount.toFixed(2);
}
function priceHTML(p){
  const pr = prices(p), cur = settings.currency;
  const main = fmt(pr[cur], cur);
  if(main) return `<div class="price">${esc(main)}<small>${esc(fmt(pr.USD,"USD"))} · ${esc(fmt(pr.AED,"AED"))}${pr.MMK? " · "+esc(fmt(pr.MMK,"MMK")):""}</small></div>`;
  return `<div class="price">${esc(fmt(pr.USD,"USD"))}<small>MMK rate မသတ်မှတ်ရသေးပါ</small></div>`;
}

/* ---------- toast / modal ---------- */
let toastTimer;
function toast(msg, err){
  const t = $("#toast"); if(!t) return; t.textContent = msg; t.className = "toast" + (err ? " err" : "");
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.add("hidden"), 3200);
}
function showModal(html){ $("#modalContent").innerHTML = html; $("#modal").classList.remove("hidden"); }
if($("#modalClose")) $("#modalClose").onclick = () => $("#modal").classList.add("hidden");
$("#modal")?.addEventListener("click", e => { if(e.target.id === "modal") $("#modal").classList.add("hidden"); });

/* ---------- navigation ---------- */
function nav(view){
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-"+view));
  $$(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.nav === view));
  window.scrollTo({top:0, behavior:"smooth"});
  if(view === "orders") renderOrders();
}
document.addEventListener("click", e => {
  const n = e.target.closest("[data-nav]");
  if(n){ e.preventDefault(); nav(n.dataset.nav); }
});

/* ---------- shop ---------- */
function categories(){ return ["All", ...new Set(products.map(p => p.category || "General"))]; }
function renderShop(){
  if(!$("#productGrid")) return;
  $("#categoryBar").innerHTML = categories().map(c =>
    `<button class="chip ${c===activeCategory?"active":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  if($("#catList")) $("#catList").innerHTML = categories().slice(1).map(c => `<option value="${esc(c)}">`).join("");
  const q = ($("#searchInput").value || "").toLowerCase();
  const list = products.filter(p =>
    (activeCategory === "All" || (p.category||"General") === activeCategory) &&
    (!q || (p.name+" "+(p.category||"")+" "+(p.description||"")).toLowerCase().includes(q)));
  $("#emptyState").classList.toggle("hidden", products.length > 0);
  $("#productGrid").innerHTML = list.map(p => `
    <article class="card product">
      ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" onerror="this.outerHTML='<div class=ph>💎</div>'">` : `<div class="ph">💎</div>`}
      <span class="cat-tag">${esc(p.category || "General")}</span>
      <h3>${esc(p.name)}</h3>
      <p>${esc(p.description || "")}</p>
      ${p.stock !== undefined || p.deliveryType ? `<p class="muted">${p.stock===null||p.stock===undefined?"Supplier delivery":"Stock: "+esc(p.stock)}${p.deliveryType?" · "+esc(p.deliveryType):""}${p.available===false?" · ⚠️ Unavailable":""}</p>` : ""}
      ${priceHTML(p)}
      <button class="btn primary" data-add="${esc(p.id)}">Cart ထဲ ထည့်ရန်</button>
    </article>`).join("") ||
    (products.length ? `<p class="muted">ရှာတွေ့တာ မရှိပါ။</p>` : "");
  const notice = $("#rateNotice");
  if(settings.currency === "MMK" && !(Number(settings.mmkRate) > 0) && products.length){
    notice.textContent = "⚠️ MMK rate မသတ်မှတ်ရသေးလို့ စျေးကို USD နဲ့ ပြထားပါတယ်။ ";
    notice.classList.remove("hidden");
  } else notice.classList.add("hidden");
  renderCartCount();
}
$("#searchInput")?.addEventListener("input", renderShop);
$("#categoryBar")?.addEventListener("click", e => {
  const b = e.target.closest("[data-cat]"); if(!b) return;
  activeCategory = b.dataset.cat; renderShop();
});
if($("#currencySelect")) $("#currencySelect").value = settings.currency;
$("#currencySelect")?.addEventListener("change", e => {
  settings.currency = e.target.value; save(LS.settings, settings); renderShop(); renderCart();
});

/* ---------- cart ---------- */
function cartEntries(){
  return Object.entries(cart).map(([id, qty]) => ({ p: products.find(x => x.id === id), qty }))
    .filter(x => x.p && x.qty > 0);
}
function renderCartCount(){
  if(!$("#cartCount")) return;
  $("#cartCount").textContent = cartEntries().reduce((s,x)=>s+x.qty,0);
}
function cartTotal(){
  const cur = settings.currency;
  let total = 0;
  for(const {p, qty} of cartEntries()){
    const v = prices(p)[cur];
    if(v === null) return null;
    total += v * qty;
  }
  return total;
}
function renderCart(){
  if(!$("#cartItems")) return;
  const items = cartEntries();
  $("#cartItems").innerHTML = items.length ? items.map(({p, qty}) => `
    <div class="cart-item">
      <div class="grow"><b>${esc(p.name)}</b><div class="muted">${esc(fmt(prices(p)[settings.currency] ?? prices(p).USD, prices(p)[settings.currency]===null?"USD":settings.currency))}</div></div>
      <div class="qty">
        <button data-dec="${esc(p.id)}">−</button><span>${qty}</span><button data-inc="${esc(p.id)}">+</button>
      </div>
      <button class="icon-btn" data-remove="${esc(p.id)}" aria-label="Remove">✕</button>
    </div>`).join("") : `<p class="muted">Cart ဗလာဖြစ်နေပါတယ်။</p>`;
  const total = cartTotal();
  $("#cartTotal").textContent = items.length
    ? (total === null ? fmt(cartEntries().reduce((s,{p,qty})=>s+prices(p).USD*qty,0),"USD") + " (MMK rate မရှိသေး)"
                      : fmt(total, settings.currency))
    : "—";
  renderCartCount();
}
function openCart(){ renderCart(); $("#cartDrawer").classList.remove("hidden"); $("#cartOverlay").classList.remove("hidden"); }
function closeCart(){ $("#cartDrawer").classList.add("hidden"); $("#cartOverlay").classList.add("hidden"); }
if($("#cartBtn")) $("#cartBtn").onclick = openCart;
if($("#cartClose")) $("#cartClose").onclick = closeCart;
if($("#cartOverlay")) $("#cartOverlay").onclick = closeCart;
document.addEventListener("click", e => {
  const add = e.target.closest("[data-add]"), inc = e.target.closest("[data-inc]"),
        dec = e.target.closest("[data-dec]"), rem = e.target.closest("[data-remove]");
  if(add){ cart[add.dataset.add] = (cart[add.dataset.add]||0)+1; save(LS.cart, cart); renderCartCount(); toast("Cart ထဲ ထည့်ပြီးပါပြီ 🛒"); }
  if(inc){ cart[inc.dataset.inc]++; save(LS.cart, cart); renderCart(); }
  if(dec){ const id = dec.dataset.dec; cart[id]--; if(cart[id] <= 0) delete cart[id]; save(LS.cart, cart); renderCart(); }
  if(rem){ delete cart[rem.dataset.remove]; save(LS.cart, cart); renderCart(); }
});

/* ---------- checkout / orders ---------- */
const PAY_LABELS = { kbz:"KBZPay", wave:"Wave Money", bank:"ဘဏ်လွှဲ", binance:"Binance (USDT)" };
$("#checkoutForm")?.addEventListener("submit", e => {
  e.preventDefault();
  const items = cartEntries();
  if(!items.length){ toast("Cart ဗလာဖြစ်နေပါတယ်", true); return; }
  const method = $("#coPayment").value;
  const cur = settings.currency;
  const total = cartTotal();
  const order = {
    id: "PS" + Date.now().toString(36).toUpperCase(),
    date: new Date().toISOString(),
    name: $("#coName").value.trim(),
    contact: $("#coContact").value.trim(),
    note: $("#coNote").value.trim(),
    payment: method,
    currency: total === null ? "USD" : cur,
    total: total === null ? items.reduce((s,{p,qty})=>s+prices(p).USD*qty,0) : total,
    items: items.map(({p,qty}) => ({ name:p.name, qty, priceUSD:p.priceUSD })),
    status: "pending"
  };
  orders.unshift(order); save(LS.orders, orders);
  cart = {}; save(LS.cart, cart); renderCart(); closeCart();
  e.target.reset();
  const payDetail = (settings.payments[method] || "").trim();
  const summary = `PS Hub Order ${order.id}\n` +
    order.items.map(i => `- ${i.name} x${i.qty}`).join("\n") +
    `\nTotal: ${fmt(order.total, order.currency)}\nPayment: ${PAY_LABELS[method]}\nName: ${order.name}\nContact: ${order.contact}`;
  showModal(`
    <h3>✅ အော်ဒါတင်ပြီးပါပြီ</h3>
    <p>အော်ဒါနံပါတ် <b>${esc(order.id)}</b> · စုစုပေါင်း <b>${esc(fmt(order.total, order.currency))}</b></p>
    <div class="pay-box"><b>${esc(PAY_LABELS[method])} ဖြင့် ငွေချေရန်</b><br>
      ${payDetail ? esc(payDetail) : "ငွေချေရန် အချက်အလက် မထည့်ရသေးပါ — ဆိုင်ရှင်ကို ဆက်သွယ်ပြီး မေးပါ။"}
    </div>
    <p class="muted">ငွေချေပြီးရင် အော်ဒါနံပါတ်နဲ့အတူ ဆိုင်ရှင်ကို အကြောင်းကြားပါ။ အောက်က စာသားကို copy လုပ်ပြီး ပို့နိုင်ပါတယ်။</p>
    <textarea id="orderSummary" rows="7" readonly>${esc(summary)}</textarea>
    <div class="form-actions" style="margin-top:12px">
      <button class="btn primary" id="copyOrder">Copy လုပ်ရန်</button>
      <button class="btn ghost" onclick="document.querySelector('#modal').classList.add('hidden')">ပိတ်ရန်</button>
    </div>`);
  $("#copyOrder").onclick = async () => {
    try{ await navigator.clipboard.writeText(summary); toast("Copy လုပ်ပြီးပါပြီ"); }
    catch{ $("#orderSummary").select(); document.execCommand("copy"); toast("Copy လုပ်ပြီးပါပြီ"); }
  };
});
function orderHTML(o, admin){
  return `<div class="row-item">
    <div>
      <b>${esc(o.id)}</b> <span class="status ${esc(o.status)}">${esc(o.status)}</span>
      <div class="meta">${esc(new Date(o.date).toLocaleString())} · ${esc(o.name)} · ${esc(o.contact)}</div>
      <div class="meta">${o.items.map(i=>esc(i.name)+" x"+i.qty).join(", ")}</div>
      <div class="meta">${esc(PAY_LABELS[o.payment]||o.payment)} · <b>${esc(fmt(o.total,o.currency))}</b>${o.note? " · "+esc(o.note):""}</div>
    </div>
    ${admin ? `<div class="row-actions">
      <button class="btn small" data-ostatus="${esc(o.id)}:done">Done</button>
      <button class="btn small" data-ostatus="${esc(o.id)}:pending">Pending</button>
      <button class="btn small danger" data-ostatus="${esc(o.id)}:cancelled">Cancel</button>
    </div>` : ""}
  </div>`;
}
function renderOrders(){
  if(!$("#orderList")) return;
  $("#orderList").innerHTML = orders.length ? orders.map(o => orderHTML(o,false)).join("")
    : `<div class="empty"><div class="empty-icon">🧾</div><p>အော်ဒါ မရှိသေးပါ။</p></div>`;
}

/* ---------- admin ---------- */
$$(".atab").forEach(b => b.onclick = () => {
  $$(".atab").forEach(x => x.classList.toggle("active", x === b));
  $$(".atab-pane").forEach(p => p.classList.toggle("active", p.id === "atab-"+b.dataset.atab));
});
function renderAdmin(){
  if(!$("#adminProductList")) return;
  // products
  $("#adminProductList").innerHTML = products.length ? products.map(p => `
    <div class="row-item">
      <div><b>${esc(p.name)}</b><div class="meta">${esc(p.category||"General")} · supplier $${Number(p.priceUSD).toFixed(2)}${p.source? " · "+esc(p.source):""}${p.supplierId? " · #"+esc(p.supplierId):""}${p.stock!==undefined? " · stock "+(p.stock===null?"supplier":esc(p.stock)):""}</div></div>
      <div class="row-actions">
        <button class="btn small" data-edit="${esc(p.id)}">Edit</button>
        <button class="btn small danger" data-del="${esc(p.id)}">Delete</button>
      </div>
    </div>`).join("") : `<p class="muted">ပစ္စည်း မရှိသေးပါ။ အပေါ်မှာ ထည့်ပါ၊ Bot API sync လုပ်ပါ၊ သို့မဟုတ် JSON import လုပ်ပါ။</p>`;
  // sources (token masked)
  $("#sourceList").innerHTML = sources.length ? sources.map(s => `
    <div class="row-item">
      <div><b>${esc(s.name)}</b>
        <div class="meta">${esc(s.baseUrl)}${esc(s.path||"/products")}</div>
        <div class="meta">Token: ${s.token ? "••••" + esc(s.token.slice(-4)) : "(မရှိ)"}${s.lastSync? " · last sync "+esc(new Date(s.lastSync).toLocaleString()):""}</div>
      </div>
      <div class="row-actions">
        <button class="btn small primary" data-sync="${esc(s.id)}">Sync</button>
        <button class="btn small danger" data-delsource="${esc(s.id)}">Delete</button>
      </div>
    </div>`).join("") : `<p class="muted">Source မရှိသေးပါ။</p>`;
  // settings
  $("#setProfit").value = settings.profit;
  $("#setAed").value = settings.aedRate;
  $("#setMmk").value = settings.mmkRate;
  $("#payKbz").value = settings.payments.kbz;
  $("#payWave").value = settings.payments.wave;
  $("#payBank").value = settings.payments.bank;
  $("#payBinance").value = settings.payments.binance;
  // orders
  $("#adminOrderList").innerHTML = orders.length ? orders.map(o => orderHTML(o,true)).join("")
    : `<p class="muted">အော်ဒါ မရှိသေးပါ။ (ဒီ browser ထဲက အော်ဒါများသာ)</p>`;
  updatePricePreview();
}
function updatePricePreview(){
  if(!$("#pPrice")) return;
  const v = Number($("#pPrice").value);
  $("#pricePreview").textContent = v > 0
    ? "ရောင်းစျေး → " + [fmt(prices({priceUSD:v}).USD,"USD"), fmt(prices({priceUSD:v}).AED,"AED"),
        prices({priceUSD:v}).MMK ? fmt(prices({priceUSD:v}).MMK,"MMK") : "MMK rate မရှိသေး"].join(" · ")
    : "";
}
$("#pPrice")?.addEventListener("input", updatePricePreview);

$("#productForm")?.addEventListener("submit", e => {
  e.preventDefault();
  const id = $("#pId").value || uid();
  const data = { id, name:$("#pName").value.trim(), category:$("#pCategory").value.trim()||"General",
    priceUSD:Number($("#pPrice").value), image:$("#pImage").value.trim(), description:$("#pDesc").value.trim() };
  const i = products.findIndex(p => p.id === id);
  if(i >= 0) products[i] = Object.assign({}, products[i], data); else products.unshift(data);
  save(LS.products, products);
  e.target.reset(); $("#pId").value = ""; $("#productFormTitle").textContent = "ပစ္စည်းအသစ် ထည့်ရန်";
  $("#pCancel").classList.add("hidden");
  renderAdmin(); renderShop(); toast("ပစ္စည်း သိမ်းပြီးပါပြီ");
});
if($("#pCancel")) $("#pCancel").onclick = () => { $("#productForm").reset(); $("#pId").value=""; $("#pCancel").classList.add("hidden"); };
document.addEventListener("click", e => {
  const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]"),
        ds = e.target.closest("[data-delsource]"), sy = e.target.closest("[data-sync]"),
        os = e.target.closest("[data-ostatus]");
  if(ed){
    const p = products.find(x => x.id === ed.dataset.edit); if(!p) return;
    $("#pId").value = p.id; $("#pName").value = p.name; $("#pCategory").value = p.category||"";
    $("#pPrice").value = p.priceUSD; $("#pImage").value = p.image||""; $("#pDesc").value = p.description||"";
    $("#productFormTitle").textContent = "ပစ္စည်း ပြင်ရန်"; $("#pCancel").classList.remove("hidden");
    updatePricePreview(); window.scrollTo({top:0,behavior:"smooth"});
  }
  if(del && confirm("ဒီပစ္စည်းကို ဖျက်မလား?")){
    products = products.filter(p => p.id !== del.dataset.del); save(LS.products, products);
    renderAdmin(); renderShop(); toast("ဖျက်ပြီးပါပြီ");
  }
  if(ds && confirm("ဒီ source ကို ဖျက်မလား?")){
    sources = sources.filter(s => s.id !== ds.dataset.delsource); save(LS.sources, sources); renderAdmin();
  }
  if(sy) syncSource(sy.dataset.sync, sy);
  if(os){
    const [id, status] = os.dataset.ostatus.split(":");
    const o = orders.find(x => x.id === id); if(o){ o.status = status; save(LS.orders, orders); renderAdmin(); }
  }
});

/* ---------- bot API sources / sync ---------- */
$("#sourceForm")?.addEventListener("submit", e => {
  e.preventDefault();
  sources.unshift({ id:uid(), name:$("#sName").value.trim(),
    baseUrl:$("#sBase").value.trim().replace(/\/+$/,""),
    path:$("#sPath").value.trim()||"/products", token:$("#sToken").value.trim() });
  save(LS.sources, sources); e.target.reset(); renderAdmin(); toast("Source ထည့်ပြီးပါပြီ");
});
function normalizeItems(data, sourceName){
  const arr = Array.isArray(data) ? data : (data.products || data.items || data.data || []);
  if(!Array.isArray(arr)) throw new Error("Response format မမှန်ပါ");
  return arr.map(it => ({
    name: String(it.name || it.title || "").trim(),
    category: String(it.category || guessCategory(it.name || "")),
    priceUSD: Number(it.price_usd ?? it.priceUSD ?? it.usd ?? it.price),
    description: String(it.description || it.desc || [it.duration, it.warranty].filter(Boolean).join(" · ")),
    image: String(it.image || it.image_url || ""),
    source: sourceName,
    supplierId: it.id ?? it.product_id ?? null,
    stock: it.stock === undefined ? undefined : it.stock,
    deliveryType: it.delivery_type || it.fulfillment || "",
    available: it.available,
    inputKey: it.input_key || null,
    requiredFields: it.required_fields || []
  })).filter(it => it.name && it.priceUSD > 0);
}
function guessCategory(name){
  const n = String(name).toLowerCase();
  if(/telegram|stars|premium/.test(n)) return "Telegram";
  if(/netflix|spotify|youtube|disney|hbo|prime|stream/.test(n)) return "Streaming";
  if(/chatgpt|claude|gemini|ai |copilot|perplexity/.test(n)) return "AI Tools";
  if(/vpn|nord|express|surfshark/.test(n)) return "VPN";
  if(/game|pubg|mlbb|diamond|uc |robux|v-?bucks/.test(n)) return "Games";
  if(/gift|card|itunes|google play|steam/.test(n)) return "Gift Cards";
  return "Digital";
}
function upsertProducts(items){
  let added = 0, updated = 0;
  for(const it of items){
    const i = products.findIndex(p => p.name.toLowerCase() === it.name.toLowerCase());
    if(i >= 0){ products[i] = Object.assign({}, products[i], it); updated++; }
    else { products.unshift(Object.assign({id:uid()}, it)); added++; }
  }
  save(LS.products, products);
  return {added, updated};
}
async function syncSource(id, btn){
  const s = sources.find(x => x.id === id); if(!s) return;
  btn.disabled = true; btn.textContent = "Syncing…";
  try{
    const res = await fetch(s.baseUrl + (s.path||"/products"), {
      headers: s.token ? { "Authorization": "Bearer " + s.token } : {}
    });
    if(res.status === 401) throw new Error("401 Unauthorized — key မှား/masked key ဖြစ်နိုင်တယ်");
    if(res.status === 402) throw new Error("402 Insufficient balance — API balance မလုံလောက်");
    if(!res.ok) throw new Error("HTTP " + res.status);
    const items = normalizeItems(await res.json(), s.name);
    const {added, updated} = upsertProducts(items);
    s.lastSync = new Date().toISOString(); save(LS.sources, sources);
    renderAdmin(); renderShop();
    toast(`Sync ပြီးပါပြီ — အသစ် ${added}, update ${updated}`);
  }catch(err){
    toast("Sync fail: " + err.message + " (CORS ဖြစ်နိုင်ပါတယ် — JSON import သုံးပါ)", true);
  }finally{ btn.disabled = false; btn.textContent = "Sync"; }
}

/* ---------- import / export ---------- */
if($("#importBtn")) $("#importBtn").onclick = async () => {
  try{
    let text = $("#importText").value.trim();
    const file = $("#importFile").files[0];
    if(file) text = await file.text();
    if(!text){ toast("JSON ထည့်ပါ သို့မဟုတ် file ရွေးပါ", true); return; }
    const items = normalizeItems(JSON.parse(text), "Import");
    if(!items.length){ toast("မှန်ကန်တဲ့ ပစ္စည်း မတွေ့ပါ (name + price_usd လိုပါတယ်)", true); return; }
    const {added, updated} = upsertProducts(items);
    renderAdmin(); renderShop();
    toast(`Import ပြီးပါပြီ — အသစ် ${added}, update ${updated}`);
  }catch(err){ toast("Import fail: " + err.message, true); }
};
if($("#exportBtn")) $("#exportBtn").onclick = () => {
  const blob = new Blob([JSON.stringify(products, null, 2)], {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "pshub-products.json"; a.click();
  URL.revokeObjectURL(a.href);
};

/* ---------- settings ---------- */
$("#settingsForm")?.addEventListener("submit", e => {
  e.preventDefault();
  settings.profit = Number($("#setProfit").value) || 0;
  settings.aedRate = Number($("#setAed").value) || 3.67;
  settings.mmkRate = $("#setMmk").value === "" ? "" : Number($("#setMmk").value);
  settings.payments = { kbz:$("#payKbz").value.trim(), wave:$("#payWave").value.trim(),
    bank:$("#payBank").value.trim(), binance:$("#payBinance").value.trim() };
  save(LS.settings, settings);
  renderShop(); renderCart(); updatePricePreview();
  toast("Settings သိမ်းပြီးပါပြီ");
});


/* ---------- BoomPay supplier API (api.boompay.shop/docs, v1) ---------- */
const BP_BASE = "https://api.boompay.shop";
const bpStatusEl = () => $("#bpStatus");
function bpStatus(msg, err){
  const el = bpStatusEl(); el.textContent = msg;
  el.className = "notice full" + (err ? " warn" : "");
}
function bpGetKey(){ return (localStorage.getItem("pshub_boompay_key") || "").trim(); }
function bpValidate(k){
  if(!k) return "API key အရင် paste လုပ်ပြီး Save လုပ်ပါ။";
  if(/[•·*]/.test(k)) return "ဒါက masked key (•••• ပါတယ်) — သုံးလို့မရပါ။ BoomPay bot API panel က key အပြည့်အစုံ paste လုပ်ပါ။";
  return null;
}
function bpShowSaved(){
  if(!$("#bpKeySaved")) return;
  const k = bpGetKey();
  $("#bpKeySaved").textContent = k ? `Saved key: ••••${k.slice(-4)} (ဒီ browser ထဲမှာပဲ)` : "Key မသိမ်းရသေးပါ။";
}
async function bpFetch(path, opts = {}){
  const k = bpGetKey(); const err = bpValidate(k); if(err) throw new Error(err);
  opts.headers = Object.assign({ "Authorization": "Bearer " + k }, opts.headers || {});
  let res;
  try{ res = await fetch(BP_BASE + path, opts); }
  catch(e){ throw new Error("Network/CORS error — browser ကနေ api.boompay.shop တိုက်ရိုက်ခေါ်မရပါ။ Internet စစ်ပါ၊ မရရင် backend/proxy လိုမယ်။"); }
  let data = {}; try{ data = await res.json(); }catch(e){}
  if(res.status === 401) throw new Error("401 Unauthorized — key မှားနေတယ် သို့မဟုတ် masked key။ Key အပြည့်အစုံ ပြန် paste လုပ်ပါ။");
  if(res.status === 402) throw new Error("402 Insufficient balance — API balance မလုံလောက်။ Bot ရဲ့ API panel ကနေ ငွေလွှဲထည့်ပါ။");
  if(!res.ok) throw new Error(`HTTP ${res.status}${data.error ? " " + data.error : ""}${data.message ? " — " + data.message : ""}`);
  return data;
}
/* Order creation (not auto-fired at checkout — owner confirms payment first).
   POST /v1/orders needs Idempotency-Key; poll GET /v1/orders/{code} until COMPLETED. */
async function bpCreateOrder(productId, quantity = 1, input = "", customerData = null){
  const body = { product_id: productId, quantity };
  if(input) body.input = input;
  if(customerData) body.customer_data = customerData;
  return bpFetch("/v1/orders", { method:"POST",
    headers:{ "Content-Type":"application/json", "Idempotency-Key": (crypto.randomUUID ? crypto.randomUUID() : uid()+uid()) },
    body: JSON.stringify(body) });
}
if($("#bpSave")) $("#bpSave").onclick = () => {
  const k = $("#bpKey").value.trim(); const err = bpValidate(k);
  if(err){ bpStatus("❌ " + err, true); return; }
  localStorage.setItem("pshub_boompay_key", k); $("#bpKey").value = ""; bpShowSaved();
  bpStatus(`✅ Key သိမ်းပြီးပါပြီ (••••${k.slice(-4)})။ Test Connection နှိပ်ပါ။`);
};
if($("#bpClear")) $("#bpClear").onclick = () => { localStorage.removeItem("pshub_boompay_key"); bpShowSaved(); bpStatus("Key ဖျက်ပြီးပါပြီ။"); };
if($("#bpTest")) $("#bpTest").onclick = async e => {
  e.target.disabled = true; bpStatus("BoomPay ကို ဆက်သွယ်နေတယ်…");
  try{
    const d = await bpFetch("/v1/balance");
    bpStatus(`✅ Connection OK — API balance: $${d.balance} ${d.currency || "USD"} (Telegram balance နဲ့ သီးခြားပါ)`);
  }catch(err){ bpStatus("❌ " + err.message, true); }
  e.target.disabled = false;
};
if($("#bpSync")) $("#bpSync").onclick = async e => {
  e.target.disabled = true; bpStatus("ပစ္စည်းစာရင်း ဆွဲနေတယ်…");
  try{
    const d = await bpFetch("/v1/products");
    const items = normalizeItems(d, "BoomPay");
    if(!items.length){ bpStatus("❌ ပစ္စည်း မတွေ့ပါ။", true); }
    else{
      const {added, updated} = upsertProducts(items);
      renderAdmin(); renderShop();
      bpStatus(`✅ Sync ပြီးပါပြီ — ပစ္စည်း ${items.length} ခု (အသစ် ${added}, update ${updated}) catalog မှာ ပေါ်နေပါပြီ။`);
      toast("BoomPay sync ပြီးပါပြီ");
    }
  }catch(err){ bpStatus("❌ " + err.message, true); }
  e.target.disabled = false;
};
bpShowSaved();

/* ---------- init ---------- */
if($("#productGrid")) renderShop();
if($("#adminProductList")) renderAdmin();
