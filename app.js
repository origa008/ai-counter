"use strict";
/*
  AI Counter — Bus Ticket (preview).
  Voice: browser Web Speech API (recognition + synthesis), Urdu/English.
  Intent: deterministic local matching against route data.
  Payment: demo only. Bookings persist in localStorage.
*/

const ROUTES = {
  ISLAMABAD:  { aliases: ["islamabad", "اسلام آباد", "pindi", "rawalpindi", "راولپنڈی"],
    departures: [ { time: "9:00 AM", fare: 2800 }, { time: "11:30 AM", fare: 2200 }, { time: "2:00 PM", fare: 1600 } ] },
  MULTAN:     { aliases: ["multan", "ملتان"],
    departures: [ { time: "8:00 AM", fare: 1900 }, { time: "12:30 PM", fare: 1600 }, { time: "4:00 PM", fare: 1300 } ] },
  KARACHI:    { aliases: ["karachi", "کراچی"],
    departures: [ { time: "8:00 PM", fare: 4700 }, { time: "10:00 PM", fare: 4200 }, { time: "6:00 AM", fare: 3800 } ] },
  FAISALABAD: { aliases: ["faisalabad", "فیصل آباد"],
    departures: [ { time: "7:30 AM", fare: 1100 }, { time: "11:00 AM", fare: 950 }, { time: "3:30 PM", fare: 800 } ] },
  PESHAWAR:   { aliases: ["peshawar", "پشاور"],
    departures: [ { time: "6:30 AM", fare: 2400 }, { time: "10:30 AM", fare: 2100 }, { time: "5:00 PM", fare: 1800 } ] },
};
const SEAT_COUNT = 24;
const STORAGE_KEY = "aiCounterBusBookings";
const SEED_BOOKINGS = [
  { ticket: 5821, route: "LAHORE TO ISLAMABAD", time: "9:00 AM", seats: "12-13", total: 5600, status: "PAID" },
  { ticket: 5820, route: "LAHORE TO MULTAN", time: "10:30 AM", seats: "5", total: 1900, status: "PAID" },
  { ticket: 5819, route: "LAHORE TO KARACHI", time: "8:00 PM", seats: "21-22", total: 9400, status: "BOARDING" },
];
const BASE_SALES = 384500, BASE_TICKETS = 214;

const state = { destination: null, departureIndex: 0, seats: new Set(), wantedSeats: 0, ticketNo: null };

const $ = (id) => document.getElementById(id);
const fmt = (n) => "RS " + n.toLocaleString("en-PK");

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $("screen-" + name).classList.add("active");
  window.scrollTo(0, 0);
}
function setStatus(text) { $("statusPill").textContent = text; }

function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = /[؀-ۿ]/.test(text) ? "ur-PK" : "en-US";
    u.rate = 1;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch (e) { /* voice is optional */ }
}

/* ---------- parsing ---------- */
const NUM_WORDS = { ek: 1, aik: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4,
  paanch: 5, panch: 5, five: 5, chhe: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8 };

function parseUtterance(raw) {
  const text = " " + String(raw || "").toLowerCase().trim() + " ";
  let destination = null;
  for (const [city, data] of Object.entries(ROUTES)) {
    if (data.aliases.some((a) => text.includes(a))) { destination = city; break; }
  }
  let seats = 0;
  const seatMatch = text.match(/(\d+)\s*(seat|seats|ticket|tickets|banday|bande|log|آدمی|سیٹ)/);
  if (seatMatch) seats = parseInt(seatMatch[1], 10);
  if (!seats) {
    for (const [word, n] of Object.entries(NUM_WORDS)) {
      if (new RegExp("\\b" + word + "\\b[^.]*\\b(seat|seats|ticket|tickets)\\b").test(text) ||
          new RegExp("\\b(seat|seats|ticket|tickets)\\b[^.]*\\b" + word + "\\b").test(text)) { seats = n; break; }
    }
  }
  let hour = null;
  for (const m of text.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje|bajay|بجے)?/g)) {
    if (!m[3] && !m[2]) continue;
    hour = parseInt(m[1], 10);
    if (m[3] === "pm" && hour < 12) hour += 12;
    if (m[3] === "am" && hour === 12) hour = 0;
    break;
  }
  return { destination, seats, hour };
}

function pickDeparture(city, hour) {
  const deps = ROUTES[city].departures;
  if (hour === null) return 0;
  let best = 0, bestDiff = Infinity;
  deps.forEach((d, i) => {
    const m = d.time.match(/(\d+):(\d+)\s*(AM|PM)/);
    let h = parseInt(m[1], 10);
    if (m[3] === "PM" && h < 12) h += 12;
    if (m[3] === "AM" && h === 12) h = 0;
    const diff = Math.abs(h - hour);
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  });
  return best;
}

function handleUtterance(raw) {
  const { destination, seats, hour } = parseUtterance(raw);
  if (!destination) {
    setStatus("SAMAJH NAHI AAYA");
    speak("Maazrat, kahan jana hai? Islamabad, Multan, Karachi, Faisalabad ya Peshawar?");
    return;
  }
  state.wantedSeats = seats || 0;
  chooseDestination(destination, pickDeparture(destination, hour));
}

/* ---------- flow ---------- */
function chooseDestination(city, departureIndex) {
  state.destination = city;
  state.departureIndex = departureIndex || 0;
  state.seats = new Set();
  $("routeHeadline").textContent = "LAHORE TO " + city;
  renderDepartures();
  showScreen("route");
  const d = ROUTES[city].departures[state.departureIndex];
  speak("Lahore to " + city + ". " + d.time + " wali bus, " + d.fare + " rupay per seat. Time choose kar lein.");
}

function renderDepartures() {
  const wrap = $("departureRows");
  wrap.innerHTML = "";
  ROUTES[state.destination].departures.forEach((d, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-row" + (i === state.departureIndex ? " selected" : "");
    btn.innerHTML = "<span>" + d.time + "</span><span class='fare'>" + fmt(d.fare) + "</span>";
    btn.addEventListener("click", () => { state.departureIndex = i; renderDepartures(); });
    wrap.appendChild(btn);
  });
}

function bookedSeats() {
  // deterministic demo occupancy per route + departure
  const seed = state.destination.length * 7 + state.departureIndex * 13;
  const booked = new Set();
  for (let i = 1; i <= SEAT_COUNT; i++) if ((i * seed) % 5 === 0) booked.add(i);
  return booked;
}

function renderSeats() {
  const grid = $("seatGrid");
  const booked = bookedSeats();
  grid.innerHTML = "";
  for (let i = 1; i <= SEAT_COUNT; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = i;
    btn.className = "seat" + (booked.has(i) ? " booked" : "") + (state.seats.has(i) ? " selected" : "");
    btn.disabled = booked.has(i);
    btn.setAttribute("aria-label", "Seat " + i);
    btn.addEventListener("click", () => {
      state.seats.has(i) ? state.seats.delete(i) : state.seats.add(i);
      renderSeats();
    });
    grid.appendChild(btn);
  }
  $("seatHeadline").textContent = state.seats.size
    ? state.seats.size + (state.seats.size === 1 ? " SEAT" : " SEATS")
    : "SEAT CHOOSE KAREIN";
  $("seatNext").disabled = state.seats.size === 0;
}

function currentDeparture() { return ROUTES[state.destination].departures[state.departureIndex]; }
function currentTotal() { return currentDeparture().fare * state.seats.size; }

function renderPayment() {
  $("payTotal").textContent = fmt(currentTotal());
  drawQR($("qrCanvas"), state.destination + currentDeparture().time + [...state.seats].join(",") + currentTotal());
  speak("Total " + currentTotal() + " rupay. QR scan kar lein ya card se pay karein.");
}

function drawQR(canvas, seedText) {
  const ctx = canvas.getContext("2d");
  const cells = 25, size = canvas.width / cells;
  let seed = 0;
  for (const ch of seedText) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    if (rand() > 0.52) ctx.fillRect(x * size, y * size, size, size);
  }
  const finder = (fx, fy) => {
    ctx.fillStyle = "#fff"; ctx.fillRect(fx * size, fy * size, size * 7, size * 7);
    ctx.fillStyle = "#000"; ctx.fillRect(fx * size, fy * size, size * 7, size * 7);
    ctx.fillStyle = "#fff"; ctx.fillRect((fx + 1) * size, (fy + 1) * size, size * 5, size * 5);
    ctx.fillStyle = "#000"; ctx.fillRect((fx + 2) * size, (fy + 2) * size, size * 3, size * 3);
  };
  finder(0, 0); finder(cells - 7, 0); finder(0, cells - 7);
}

function loadBookings() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch (e) { return []; }
}
function saveBooking(booking) {
  const all = loadBookings();
  all.unshift(booking);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch (e) { /* demo */ }
}

function pay(method) {
  $("payTotal").textContent = "PROCESSING";
  document.querySelectorAll(".pay-btn").forEach((b) => { b.disabled = true; });
  setTimeout(() => {
    document.querySelectorAll(".pay-btn").forEach((b) => { b.disabled = false; });
    const seats = [...state.seats].sort((a, b) => a - b);
    state.ticketNo = 5822 + loadBookings().length;
    saveBooking({
      ticket: state.ticketNo,
      route: "LAHORE TO " + state.destination,
      time: currentDeparture().time,
      seats: seats.join(", "),
      total: currentTotal(),
      status: "PAID",
    });
    $("ticketRoute").textContent = "LAHORE TO " + state.destination;
    $("ticketTime").textContent = currentDeparture().time;
    $("ticketSeats").textContent = "SEATS " + seats.join(", ");
    $("ticketNo").textContent = "TICKET " + state.ticketNo;
    $("ticketTotal").textContent = fmt(currentTotal());
    showScreen("ticket");
    speak("Payment ho gaya. Ticket ready hai, print kar lein.");
  }, 1100);
}

function resetFlow() {
  state.destination = null; state.departureIndex = 0; state.seats = new Set(); state.wantedSeats = 0;
  setStatus("AI SUN RAHA HAI");
  showScreen("talk");
}

/* ---------- dashboard ---------- */
function renderDashboard() {
  const mine = loadBookings();
  const rows = [...mine, ...SEED_BOOKINGS];
  $("bookingRows").innerHTML = rows.map((b) =>
    "<tr><td>" + b.ticket + "</td><td>" + b.route + "</td><td>" + b.time + "</td><td>" +
    b.seats + "</td><td>" + fmt(b.total) + "</td><td><span class='status-pill'>" + b.status + "</span></td></tr>"
  ).join("");
  const extraSales = mine.reduce((s, b) => s + b.total, 0);
  const extraTickets = mine.reduce((s, b) => s + String(b.seats).split(",").length, 0);
  $("statSales").textContent = fmt(BASE_SALES + extraSales);
  $("statTickets").textContent = BASE_TICKETS + extraTickets;
}

/* ---------- voice ---------- */
let recognition = null;
function startListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    setStatus("VOICE NAHI — TAP KAREIN");
    speak("Voice is browser mein available nahi. City tap kar lein.");
    return;
  }
  if (recognition) { recognition.stop(); return; }
  recognition = new SR();
  recognition.lang = "ur-PK";
  recognition.interimResults = false;
  recognition.onstart = () => { document.body.classList.add("listening"); setStatus("AI SUN RAHA HAI"); };
  recognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    setStatus(text.toUpperCase());
    handleUtterance(text);
  };
  recognition.onerror = () => setStatus("PHIR SE BOLEIN");
  recognition.onend = () => { document.body.classList.remove("listening"); recognition = null; };
  recognition.start();
}

/* ---------- wire up ---------- */
function init() {
  const cityWrap = $("cityRows");
  Object.keys(ROUTES).forEach((city) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "city-row";
    btn.innerHTML = "<span>" + city + "</span><span>" + fmt(ROUTES[city].departures[0].fare) + "</span>";
    btn.addEventListener("click", () => chooseDestination(city, 0));
    cityWrap.appendChild(btn);
  });

  document.querySelectorAll(".mic-btn").forEach((b) => b.addEventListener("click", startListening));
  $("resetBtn").addEventListener("click", resetFlow);
  $("typeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    handleUtterance($("typeInput").value);
    $("typeInput").value = "";
  });
  $("routeNext").addEventListener("click", () => { renderSeats(); showScreen("seats"); });
  $("seatNext").addEventListener("click", () => { renderPayment(); showScreen("pay"); });
  document.querySelectorAll("[data-pay]").forEach((b) =>
    b.addEventListener("click", () => pay(b.dataset.pay)));
  $("printBtn").addEventListener("click", () => window.print());
  $("doneBtn").addEventListener("click", resetFlow);

  $("ownerToggle").addEventListener("click", () => {
    const dash = $("dashboardView");
    const showing = !dash.hidden;
    dash.hidden = showing;
    $("customerView").hidden = !showing;
    $("ownerToggle").hidden = !showing;
    if (!showing) renderDashboard();
  });
  $("backBtn").addEventListener("click", () => $("ownerToggle").click());
}

if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init);
if (typeof module !== "undefined") module.exports = { parseUtterance, pickDeparture, ROUTES };
