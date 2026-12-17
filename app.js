"use strict";
/*
  AI Counter preview v1.
  Voice layer: browser Web Speech API (recognition + synthesis).
  Intent layer: deterministic local matching against catalog data.
  Phase 2: replace `handleUtterance` transport with a realtime AI API
  (OpenAI Realtime / Gemini Live) calling the same cart/booking tools.
*/

const BUSINESSES = {
  restaurant: {
    label: "Restaurant", name: "Lahore Bites", kind: "order",
    meta: "Main Boulevard, Gulberg, Lahore · 11 AM – 12 AM",
    hours: "11 AM to 12 midnight", location: "Main Boulevard, Gulberg, Lahore",
    catalogTitle: "Menu", taxRate: 0.05, taxLabel: "Tax (5%)",
    greeting: "Assalamu Alaikum! Welcome to Lahore Bites. Bol kar ya touch karke order karein — maslan, 2 zinger burger.",
    quick: ["Menu dikhao", "2 zinger burger", "Sab se sasta kya hai?", "Timings kya hain?"],
    items: [
      { id: "zinger", name: "Zinger Burger", price: 550, desc: "Crispy chicken, spicy sauce", aliases: ["zinger burger", "zinger"] },
      { id: "chicken-burger", name: "Chicken Burger", price: 380, desc: "Grilled chicken fillet", aliases: ["chicken burger"] },
      { id: "fries", name: "Masala Fries", price: 250, desc: "Large, masala sprinkled", aliases: ["masala fries", "fries"] },
      { id: "pizza", name: "Chicken Tikka Pizza", price: 1299, desc: "Medium, serves 2–3", aliases: ["chicken tikka pizza", "tikka pizza", "pizza"] },
      { id: "biryani", name: "Chicken Biryani", price: 420, desc: "Single plate, raita included", aliases: ["chicken biryani", "biryani"] },
      { id: "shawarma", name: "Chicken Shawarma", price: 300, desc: "Garlic sauce, pickles", aliases: ["chicken shawarma", "shawarma"] },
      { id: "cold-drink", name: "Cold Drink 345ml", price: 120, desc: "Chilled can", aliases: ["cold drink", "coke", "pepsi", "drink", "soda"] },
      { id: "chai", name: "Doodh Patti Chai", price: 150, desc: "Karachi style", aliases: ["doodh patti chai", "doodh patti", "chai", "tea"] }
    ]
  },
  clinic: {
    label: "Clinic", name: "Sehat Clinic", kind: "booking",
    meta: "Johar Town, Lahore · 9 AM – 9 PM",
    hours: "9 AM to 9 PM, Monday to Saturday", location: "Johar Town, Lahore",
    catalogTitle: "Services", taxRate: 0, taxLabel: "Tax",
    greeting: "Assalamu Alaikum! Sehat Clinic mein khush amdeed. Appointment ke liye service bolein — maslan, ek general checkup.",
    quick: ["Services dikhao", "Ek general checkup", "Doctor ki timings?", "Location kahan hai?"],
    items: [
      { id: "checkup", name: "General Checkup", price: 1500, desc: "Doctor consultation, 15 min", aliases: ["general checkup", "checkup", "doctor consultation", "consultation"] },
      { id: "dental", name: "Dental Cleaning", price: 3500, desc: "Scaling and polish, 30 min", aliases: ["dental cleaning", "teeth cleaning", "dental"] },
      { id: "blood", name: "Blood Test (CBC)", price: 900, desc: "Report same day", aliases: ["blood test", "cbc", "test"] },
      { id: "bp", name: "BP / Sugar Check", price: 300, desc: "Walk-in, 5 min", aliases: ["bp sugar check", "bp check", "sugar check", "bp", "sugar"] },
      { id: "physio", name: "Physiotherapy Session", price: 2500, desc: "45 min session", aliases: ["physiotherapy session", "physiotherapy", "physio"] },
      { id: "vaccine", name: "Vaccination", price: 2000, desc: "By appointment", aliases: ["vaccination", "vaccine", "teeka"] }
    ]
  },
  retail: {
    label: "Retail", name: "City Mart", kind: "order",
    meta: "Model Town, Lahore · 8 AM – 11 PM",
    hours: "8 AM to 11 PM, every day", location: "Model Town, Lahore",
    catalogTitle: "Products", taxRate: 0, taxLabel: "Tax",
    greeting: "Assalamu Alaikum! City Mart mein khush amdeed. Product ka naam bolein — maslan, 2 doodh ke packet.",
    quick: ["Products dikhao", "2 doodh", "Atta hai?", "Timings kya hain?"],
    items: [
      { id: "milk", name: "Milk 1 Litre", price: 290, desc: "Fresh, full cream", aliases: ["milk", "doodh"] },
      { id: "bread", name: "Bread Large", price: 180, desc: "White sandwich bread", aliases: ["bread", "double roti"] },
      { id: "eggs", name: "Eggs (12)", price: 420, desc: "Farm eggs, dozen", aliases: ["eggs", "anday", "ande"] },
      { id: "atta", name: "Atta 10kg", price: 1450, desc: "Whole wheat flour", aliases: ["atta", "flour"] },
      { id: "rice", name: "Basmati Rice 5kg", price: 2100, desc: "Premium basmati", aliases: ["basmati rice", "rice", "chawal"] },
      { id: "oil", name: "Cooking Oil 3L", price: 1890, desc: "Canola oil", aliases: ["cooking oil", "oil", "tail"] },
      { id: "sugar", name: "Sugar 1kg", price: 165, desc: "Refined sugar", aliases: ["sugar", "cheeni"] },
      { id: "tea-pack", name: "Tea 475g", price: 980, desc: "Danedar chai patti", aliases: ["tea pack", "chai patti", "tea"] }
    ]
  },
  salon: {
    label: "Salon", name: "Glow Studio Salon", kind: "booking",
    meta: "DHA Phase 5, Lahore · 10 AM – 8 PM",
    hours: "10 AM to 8 PM, Tuesday to Sunday", location: "DHA Phase 5, Lahore",
    catalogTitle: "Services", taxRate: 0, taxLabel: "Tax",
    greeting: "Assalamu Alaikum! Glow Studio mein khush amdeed. Booking ke liye service bolein — maslan, ek haircut.",
    quick: ["Services dikhao", "Ek haircut", "Facial ki price?", "Location kahan hai?"],
    items: [
      { id: "haircut", name: "Haircut", price: 1200, desc: "Wash + cut + blow dry", aliases: ["haircut", "hair cut", "baal kaatna"] },
      { id: "beard", name: "Beard Trim", price: 600, desc: "Shape and line-up", aliases: ["beard trim", "beard", "darhi"] },
      { id: "facial", name: "Facial", price: 3500, desc: "Hydra glow, 60 min", aliases: ["facial"] },
      { id: "color", name: "Hair Color", price: 6000, desc: "Full head, ammonia-free", aliases: ["hair color", "hair colour", "color", "rang"] },
      { id: "manicure", name: "Manicure", price: 1500, desc: "Soak, scrub, massage", aliases: ["manicure"] },
      { id: "massage", name: "Head Massage", price: 1000, desc: "20 min relaxing", aliases: ["head massage", "massage", "maalish"] }
    ]
  }
};

const NUMBER_WORDS = {
  one: 1, ek: 1, aik: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, chaar: 4, char: 4,
  five: 5, paanch: 5, panch: 5, six: 6, chhe: 6, seven: 7, saat: 7,
  eight: 8, aath: 8, nine: 9, nau: 9, ten: 10, dus: 10, das: 10
};
const TIME_SLOTS = ["10:00 AM", "11:00 AM", "12:00 PM", "1:00 PM", "2:00 PM", "3:00 PM", "4:00 PM", "5:00 PM", "6:00 PM", "7:00 PM"];
const STATUSES = ["New", "Preparing / In Service", "Done"];
const STORE_KEY = "ai-counter-v1";

let state = loadState();
let mode = "restaurant";
let lang = "en"; // en | ur (recognition + reply style)
let cart = new Map(); // itemId -> qty

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const s = JSON.parse(raw); if (s && s.orders && s.overrides) return s; }
  } catch (e) { /* fresh state */ }
  return { orders: [], overrides: {}, seq: 1000 };
}
function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }

const $ = (id) => document.getElementById(id);
const money = (n) => "Rs " + Math.round(n).toLocaleString("en-PK");
const biz = () => BUSINESSES[mode];

function itemView(item) {
  const o = (state.overrides[mode] || {})[item.id] || {};
  return { ...item, price: o.price != null ? o.price : item.price, available: o.available !== false };
}
function catalog() { return biz().items.map(itemView); }
function findItem(id) { return catalog().find((i) => i.id === id); }

/* ---------- rendering ---------- */
function renderModes() {
  $("modeSwitch").innerHTML = Object.entries(BUSINESSES).map(([key, b]) =>
    `<button type="button" class="mode-btn${key === mode ? " active" : ""}" data-mode="${key}" aria-pressed="${key === mode}">${b.label}</button>`
  ).join("");
  document.querySelectorAll(".mode-btn").forEach((btn) =>
    btn.addEventListener("click", () => switchMode(btn.dataset.mode)));
}

function switchMode(next) {
  mode = next; cart.clear();
  renderModes(); renderBusiness(); renderCatalog(); renderCart(); renderDashboard();
  say(biz().greeting, false);
}

function renderBusiness() {
  $("bizName").textContent = biz().name;
  $("bizMeta").textContent = biz().meta;
  $("catalogTitle").textContent = biz().catalogTitle;
  $("bookingBox").hidden = biz().kind !== "booking";
  $("quickRow").innerHTML = biz().quick.map((q) =>
    `<button type="button" class="quick-btn">${q}</button>`).join("");
  document.querySelectorAll(".quick-btn").forEach((btn) =>
    btn.addEventListener("click", () => handleUtterance(btn.textContent)));
}

function renderCatalog() {
  $("catalogGrid").innerHTML = catalog().map((item) => `
    <button type="button" class="item${item.available ? "" : " unavailable"}" data-id="${item.id}"
      ${item.available ? "" : "disabled"} aria-label="Add ${item.name}, ${money(item.price)}">
      <span class="name">${item.name}</span>
      <span class="desc">${item.desc}</span>
      ${item.available ? "" : '<span class="tag">Unavailable</span>'}
      <span class="price">${money(item.price)}</span>
    </button>`).join("");
  document.querySelectorAll(".item").forEach((btn) =>
    btn.addEventListener("click", () => { addToCart(btn.dataset.id, 1); announceCart(); }));
}

function cartTotals() {
  let subtotal = 0;
  for (const [id, qty] of cart) { const it = findItem(id); if (it) subtotal += it.price * qty; }
  const tax = subtotal * biz().taxRate;
  return { subtotal, tax, total: subtotal + tax };
}

function renderCart() {
  const box = $("cartLines");
  if (cart.size === 0) {
    box.innerHTML = `<p class="cart-empty">Bill khaali hai. Bol kar ya touch karke item add karein.</p>`;
  } else {
    box.innerHTML = [...cart.entries()].map(([id, qty]) => {
      const it = findItem(id); if (!it) return "";
      return `<div class="cart-line">
        <div class="info"><strong>${it.name}</strong><span>${money(it.price)} × ${qty} = ${money(it.price * qty)}</span></div>
        <div class="qty">
          <button type="button" data-act="dec" data-id="${id}" aria-label="Remove one ${it.name}">−</button>
          <output aria-label="Quantity">${qty}</output>
          <button type="button" data-act="inc" data-id="${id}" aria-label="Add one ${it.name}">+</button>
        </div></div>`;
    }).join("");
    box.querySelectorAll("button[data-act]").forEach((btn) =>
      btn.addEventListener("click", () => {
        addToCart(btn.dataset.id, btn.dataset.act === "inc" ? 1 : -1, true);
      }));
  }
  const t = cartTotals();
  $("subTotal").textContent = money(t.subtotal);
  $("taxRow").style.display = biz().taxRate ? "" : "none";
  $("taxLabel").textContent = biz().taxLabel;
  $("taxTotal").textContent = money(t.tax);
  $("grandTotal").textContent = money(t.total);
  $("payBtn").disabled = cart.size === 0;
  $("payBtn").textContent = biz().kind === "booking" ? "Confirm Booking & Pay" : "Confirm & Pay";
  updateChange();
}

function addToCart(id, delta, silent) {
  const it = findItem(id);
  if (!it || !it.available) return false;
  const next = (cart.get(id) || 0) + delta;
  if (next <= 0) cart.delete(id); else cart.set(id, Math.min(next, 50));
  renderCart();
  return true;
}

function announceCart() {
  const t = cartTotals();
  const lines = [...cart.entries()].map(([id, q]) => `${q} × ${findItem(id).name}`).join(", ");
  say(lines ? `Bill mein hai: ${lines}. Total ${money(t.total)}. Kuch aur chahiye ya payment karein?`
            : "Bill khaali hai.");
}

/* ---------- conversation ---------- */
function addMessage(text, who) {
  const div = document.createElement("div");
  div.className = "msg " + who;
  div.textContent = text;
  $("messages").appendChild(div);
  $("messages").scrollTop = $("messages").scrollHeight;
}

function say(text, speak = true) {
  addMessage(text, "ai");
  if (speak && "speechSynthesis" in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "ur" ? "ur-PK" : "en-PK";
    u.rate = 1.02;
    speechSynthesis.speak(u);
  }
}

function parseQuantity(text, aliasIndex) {
  const before = text.slice(0, aliasIndex).trim().split(/\s+/).slice(-2);
  for (const w of before.reverse()) {
    if (/^\d+$/.test(w)) return parseInt(w, 10);
    if (NUMBER_WORDS[w]) return NUMBER_WORDS[w];
  }
  return 1;
}

function handleUtterance(raw) {
  const text = " " + raw.toLowerCase().replace(/[?!.,]/g, " ").replace(/\s+/g, " ").trim() + " ";
  addMessage(raw, "user");
  const b = biz();

  if (/\b(clear|khaali|khali|cancel all|sab hatao)\b/.test(text)) {
    cart.clear(); renderCart(); say("Bill clear kar diya hai. Dobara order bolein."); return;
  }
  if (/\b(timing|timings|time|khulta|band|hours|open|close)\b/.test(text) && !matchItems(text).length) {
    say(`${b.name} ke timings: ${b.hours}.`); return;
  }
  if (/\b(location|kahan|address|pata)\b/.test(text) && !matchItems(text).length) {
    say(`Hum ${b.location} par hain.`); return;
  }
  if (/\b(menu|services|products|list|dikhao|show|kya hai|kya kya)\b/.test(text) && !matchItems(text).length) {
    const list = catalog().filter((i) => i.available)
      .map((i) => `${i.name} ${money(i.price)}`).join(", ");
    say(`Ye available hai: ${list}. Kya add karoon?`); return;
  }
  if (/\b(sasta|sasti|cheapest|kam price)\b/.test(text)) {
    const cheapest = catalog().filter((i) => i.available).sort((a, c) => a.price - c.price)[0];
    if (cheapest) { say(`Sab se sasta ${cheapest.name} hai, ${money(cheapest.price)}. Add karoon?`); return; }
  }
  if (/\b(total|bill kitna|kitna hua|hisab)\b/.test(text) && !matchItems(text).length) {
    const t = cartTotals();
    say(cart.size ? `Aap ka total ${money(t.total)} hai.` : "Bill abhi khaali hai."); return;
  }

  const removing = /\b(remove|hatao|hata do|nikaal|nikal|minus)\b/.test(text);
  const found = matchItems(text);
  const hasQty = /\d/.test(text) || Object.keys(NUMBER_WORDS).some((w) => text.includes(" " + w + " "));
  if (found.length && !removing && /\b(price|kitne ka|kitne ki|rate)\b/.test(text)) {
    say(found.map(({ item }) => `${item.name} ${money(item.price)} ka hai`).join(", ") + ". Add karoon?");
    return;
  }
  if (found.length && !removing && !hasQty && /\b(hai|available|milega|milta hai)\b/.test(text)
      && !/\b(chahiye|add|de do|dedo|lagao)\b/.test(text)) {
    say(found.map(({ item }) => item.available
      ? `Ji, ${item.name} available hai, ${money(item.price)}`
      : `Maazrat, ${item.name} abhi available nahi hai`).join(". ") + ". Add karoon?");
    return;
  }
  if (found.length) {
    const done = [];
    for (const { item, qty } of found) {
      if (!item.available) { say(`Maazrat, ${item.name} abhi available nahi hai.`); continue; }
      addToCart(item.id, removing ? -qty : qty, true);
      done.push(`${qty} × ${item.name}`);
    }
    if (done.length) {
      const t = cartTotals();
      say(removing
        ? `${done.join(", ")} hata diya. Total ab ${money(t.total)} hai.`
        : `${done.join(", ")} add kar diya. Total ${money(t.total)}. Kuch aur? Ya payment ke liye Confirm dabayein.`);
    }
    return;
  }

  if (/\b(price|kitne|kitna|rate)\b/.test(text)) {
    say("Kis item ki price pooch rahe hain? Naam bolein, maslan: " + catalog()[0].name + " ki price.");
    return;
  }
  say("Samajh nahi aaya. Item ka naam bolein — maslan \"" + b.quick[1] + "\" — ya screen se touch karke select karein.");
}

function matchItems(text) {
  const found = [];
  const used = [];
  const candidates = [];
  for (const item of catalog()) {
    for (const alias of item.aliases) candidates.push({ item, alias });
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);
  for (const { item, alias } of candidates) {
    const idx = text.indexOf(" " + alias + " ");
    const idx2 = text.indexOf(" " + alias + "s ");
    const at = idx >= 0 ? idx : idx2;
    if (at < 0) continue;
    if (used.some(([s, e]) => at >= s && at < e)) continue;
    if (found.some((f) => f.item.id === item.id)) continue;
    used.push([at, at + alias.length + 2]);
    found.push({ item, qty: parseQuantity(text, at) });
  }
  return found;
}

/* ---------- payment / booking ---------- */
function selectedPay() {
  const r = document.querySelector('input[name="pay"]:checked');
  return r ? r.value : "Cash";
}
function updateChange() {
  const method = selectedPay();
  $("cashBox").style.display = method === "Cash" ? "" : "none";
  const given = parseFloat($("cashGiven").value) || 0;
  const change = given - cartTotals().total;
  $("changeOut").textContent = given ? money(Math.max(change, 0)) + (change < 0 ? " (kam hain)" : "") : "Rs 0";
}

function confirmPay() {
  if (cart.size === 0) return;
  const b = biz();
  const t = cartTotals();
  const method = selectedPay();
  const given = method === "Cash" ? (parseFloat($("cashGiven").value) || 0) : t.total;
  if (method === "Cash" && given < t.total) {
    say(`Cash kam hai. Total ${money(t.total)} hai, aap ne ${money(given)} diye. Baqi ${money(t.total - given)} aur dein.`);
    return;
  }
  const name = $("custName").value.trim();
  if (b.kind === "booking" && !name) {
    say("Booking ke liye apna naam bill wale khane mein likh dein, phir confirm karein.");
    $("custName").focus(); return;
  }
  state.seq += 1;
  const order = {
    id: state.seq, mode, business: b.name, kind: b.kind,
    items: [...cart.entries()].map(([id, qty]) => {
      const it = findItem(id); return { name: it.name, price: it.price, qty };
    }),
    subtotal: t.subtotal, tax: t.tax, total: t.total,
    payment: method, cashGiven: given, change: Math.max(given - t.total, 0),
    customer: name || "Walk-in", time: b.kind === "booking" ? $("custTime").value : "",
    status: 0, createdAt: new Date().toISOString()
  };
  state.orders.unshift(order);
  saveState();
  showReceipt(order);
  say(b.kind === "booking"
    ? `Shukriya ${order.customer}! Aap ka token number ${order.id} hai, time ${order.time}. ${money(order.total)} ${method} se mil gaye (demo).`
    : `Shukriya! Order number ${order.id} confirm ho gaya. ${money(order.total)} ${method} se mil gaye (demo)${method === "Cash" && order.change ? ", baqaya " + money(order.change) : ""}.`);
  cart.clear(); $("cashGiven").value = ""; $("custName").value = "";
  renderCart(); renderDashboard();
}

function showReceipt(order) {
  const rows = order.items.map((i) =>
    `<tr><td>${i.qty} × ${i.name}</td><td>${money(i.price * i.qty)}</td></tr>`).join("");
  $("receiptBody").innerHTML = `
    <p style="text-align:center" class="muted">${order.business}<br>
    ${order.kind === "booking" ? "Token" : "Order"} #${order.id} · ${new Date(order.createdAt).toLocaleString("en-PK")}
    ${order.kind === "booking" ? `<br>${order.customer} · ${order.time}` : ""}</p>
    <table>${rows}
      ${order.tax ? `<tr><td>Tax</td><td>${money(order.tax)}</td></tr>` : ""}
      <tr class="r-total"><td>Total</td><td>${money(order.total)}</td></tr>
      <tr><td>Paid (${order.payment}, demo)</td><td>${money(order.cashGiven)}</td></tr>
      ${order.payment === "Cash" ? `<tr><td>Change</td><td>${money(order.change)}</td></tr>` : ""}
    </table>
    <p style="text-align:center" class="muted">Shukriya! Phir tashreef layein.</p>`;
  $("receiptModal").hidden = false;
  $("closeReceiptBtn").focus();
}

/* ---------- dashboard ---------- */
function renderDashboard() {
  const today = new Date().toDateString();
  const todays = state.orders.filter((o) => new Date(o.createdAt).toDateString() === today);
  const sales = todays.reduce((s, o) => s + o.total, 0);
  $("statSales").textContent = money(sales);
  $("statOrders").textContent = todays.length;
  $("statAvg").textContent = todays.length ? money(sales / todays.length) : "Rs 0";
  const counts = {};
  todays.forEach((o) => o.items.forEach((i) => { counts[i.name] = (counts[i.name] || 0) + i.qty; }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  $("statTop").textContent = top ? `${top[0]} (${top[1]})` : "—";

  $("orderList").innerHTML = state.orders.length ? state.orders.slice(0, 20).map((o) => `
    <div class="order">
      <div class="order-head">
        <strong>#${o.id} · ${o.business}</strong>
        <span class="status">${STATUSES[o.status]}</span>
      </div>
      <p>${o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
      ${o.kind === "booking" ? `· ${o.customer}, ${o.time}` : ""}
      · ${money(o.total)} (${o.payment})</p>
      ${o.status < 2 ? `<button type="button" class="advance" data-order="${o.id}">Mark: ${STATUSES[o.status + 1]}</button>` : ""}
    </div>`).join("")
    : `<p class="muted">Abhi koi order nahi. Customer screen se pehla order karein.</p>`;
  document.querySelectorAll(".advance").forEach((btn) =>
    btn.addEventListener("click", () => {
      const order = state.orders.find((o) => o.id === Number(btn.dataset.order));
      if (order && order.status < 2) { order.status += 1; saveState(); renderDashboard(); }
    }));

  $("editorTitle").textContent = biz().name + " — catalog settings";
  $("catalogEditor").innerHTML = catalog().map((item) => `
    <div class="editor-row">
      <span class="info">${item.name}</span>
      <label class="sr-only" for="price-${item.id}">Price for ${item.name}</label>
      <input type="number" id="price-${item.id}" min="0" value="${item.price}" data-price="${item.id}">
      <label class="switch"><input type="checkbox" data-avail="${item.id}" ${item.available ? "checked" : ""}> Available</label>
    </div>`).join("");
  document.querySelectorAll("[data-price]").forEach((input) =>
    input.addEventListener("change", () => {
      setOverride(input.dataset.price, { price: Math.max(0, Number(input.value) || 0) });
    }));
  document.querySelectorAll("[data-avail]").forEach((input) =>
    input.addEventListener("change", () => setOverride(input.dataset.avail, { available: input.checked })));
}

function setOverride(itemId, patch) {
  if (!state.overrides[mode]) state.overrides[mode] = {};
  state.overrides[mode][itemId] = { ...(state.overrides[mode][itemId] || {}), ...patch };
  saveState(); renderCatalog(); renderCart();
}

/* ---------- voice input ---------- */
let recognition = null;
function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    $("voiceHint").textContent = "Is browser mein voice input available nahi — type karein ya touch se select karein. (Chrome mein voice chalta hai.)";
    $("micBtn").disabled = true;
    $("micBtn").style.opacity = ".45";
    return;
  }
  recognition = new SR();
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    if (transcript) handleUtterance(transcript);
  };
  recognition.onend = () => $("micBtn").classList.remove("listening");
  recognition.onerror = () => {
    $("micBtn").classList.remove("listening");
    say("Awaaz sunai nahi di. Dobara mic dabayein ya type kar dein.", false);
  };
  $("micBtn").addEventListener("click", () => {
    recognition.lang = lang === "ur" ? "ur-PK" : "en-PK";
    try { recognition.start(); $("micBtn").classList.add("listening"); }
    catch (e) { /* already listening */ }
  });
}

/* ---------- wiring ---------- */
function init() {
  $("custTime").innerHTML = TIME_SLOTS.map((t) => `<option>${t}</option>`).join("");
  renderModes(); renderBusiness(); renderCatalog(); renderCart(); renderDashboard();
  say(biz().greeting, false);
  setupVoice();

  $("typeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("typeInput").value.trim();
    if (v) { handleUtterance(v); $("typeInput").value = ""; }
  });
  document.querySelectorAll('input[name="pay"]').forEach((r) =>
    r.addEventListener("change", updateChange));
  $("cashGiven").addEventListener("input", updateChange);
  $("payBtn").addEventListener("click", confirmPay);
  $("clearBtn").addEventListener("click", () => { cart.clear(); renderCart(); });
  $("closeReceiptBtn").addEventListener("click", () => { $("receiptModal").hidden = true; });
  $("printBtn").addEventListener("click", () => window.print());
  $("langToggle").addEventListener("click", () => {
    lang = lang === "en" ? "ur" : "en";
    $("langToggle").textContent = lang === "ur" ? "اردو / EN" : "EN / اردو";
    say(lang === "ur" ? "Theek hai, ab Urdu mein baat karte hain. Kya chahiye?" : "Okay, English now. What would you like?", false);
  });
  $("viewToggle").addEventListener("click", () => {
    const dash = $("dashboardView").hidden;
    $("dashboardView").hidden = !dash;
    $("customerView").hidden = dash;
    $("viewToggle").textContent = dash ? "Customer Screen" : "Owner Dashboard";
    if (dash) renderDashboard();
  });
  $("resetBtn").addEventListener("click", () => {
    state = { orders: [], overrides: {}, seq: 1000 };
    saveState(); cart.clear();
    renderCatalog(); renderCart(); renderDashboard();
  });
}
document.addEventListener("DOMContentLoaded", init);
