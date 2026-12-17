# AI Counter — Receptionist + Cashier (Preview v1)

Voice-AI counter for restaurants, clinics, retail shops and salons.
Customer talks to the screen; the system answers from business data,
builds the bill, takes payment, returns change, and logs everything
to an owner dashboard — automating the receptionist + cashier counter.

## What's in this preview

- **4 business modes** (switch at top): Restaurant, Clinic, Retail, Salon —
  each with sample catalog, PKR prices, availability, timings, location.
- **Customer kiosk screen**: large mic button, spoken replies, Urdu/English
  toggle, type + touch fallback, live bill for customer confirmation.
- **Receptionist**: answers services/prices/timings/location from data only;
  clinic/salon appointment/token booking (name + time + token number);
  restaurant orders go to the live queue; retail availability/price answers.
- **Cashier**: understands "2 zinger burger" / "ek haircut" style English +
  Roman Urdu, add/remove/quantity, totals from catalog only, demo payment
  (QR / card / cash) with cash-tendered and change calculation, printable
  receipt with order/token number.
- **Owner dashboard**: today's sales, orders/bookings, average bill, top
  item, live orders (New → Preparing/In Service → Done), price editing and
  availability toggles. Data persists in `localStorage`; reset button included.

## Preview limits (honest)

- Voice uses the browser's Web Speech API, not a cloud AI model yet.
  Best in Chrome; typing/touch always works.
- Payment is a demo — no real money moves.
- Data is stored in the browser (`localStorage`) — no cloud database,
  login, or multi-business backend yet.

## Phase 2 (planned)

- Realtime cloud AI voice (OpenAI Realtime / Gemini Live) calling the same
  cart/booking tools — see `handleUtterance` in `app.js`.
- Real payments: JazzCash / Easypaisa / Raast QR, card terminal.
- Hardware: locked Android kiosk, directional mic, receipt printer,
  barcode scanner, cash acceptor + change dispenser.
- Multi-business cloud backend with owner login and reports.

## Run / deploy

Static site, no build step. Open `index.html`, or deploy the folder to
Vercel (framework preset: Other). Production is deployed from GitHub:
push to `main` auto-deploys.
