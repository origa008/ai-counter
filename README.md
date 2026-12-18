# AI Counter — Bus, Clinics, Salons, Gyms, Restaurants, Institutes

Voice-first counter for six categories in Pakistan: bus, clinics
(multiple doctors), salons, gyms, restaurants, institutes. On load a
small centre popup lists the six category tabs (no sign-up); the chosen
category's system shows in the exact same design. The customer talks to
Gemini Live, the AI auto-selects item, time slot and seat/quantity on
screen, then guides payment by QR or card and prints the
ticket/token/receipt.
Tapping also works at every step. Gemini always speaks Urdu (Roman Urdu, female voice and female grammar, no English sentences, no Hindi words) and greets every new customer with Assalamu Alaikum.

- Customer screen: `index.html`
- Owner dashboard: `admin.html` (separate page, never shown to customers)
- API (Vercel serverless, `api/`): `GET/POST /api/catalog?category=`
  (live items/slots/prices; admin add/update/delete), `GET /api/routes`
  (legacy bus view), `POST /api/book` (generic booking, bus seat-lock /
  token locks, starts PENDING_PAYMENT), `GET/POST /api/payment-status`
  (POS/bank webhook marks PAID), `GET /api/admin?category=`,
  `POST /api/gemini-token` (per-category instruction/tools from live catalog)
- Admin manage form per category: bus cities/stations, company, bus
  name/number, time slots, prices, female/male seat allocation; doctors,
  services, plans, menu, courses with slots and prices. Changes reflect
  live on the customer screen and in what the AI speaks. Admin table
  shows DATE as DD MMM YY (18 DEC 26) instead of customer.
- Auto-start: tapping the avatar pill toggles auto-start on/off (first
  tap grants mic/camera permission once);
  after that, presence detection (center-weighted frame vs adaptive
  background, FaceDetector where available) or voice activity (adaptive
  noise floor) starts Gemini the moment a customer is in front of the
  screen or speaks — even standing still. Gemini token is pre-warmed
  while watching so the greeting is instant. Status line shows
  WATCHING / CUSTOMER DETECTED. Counter resets fresh after ticket or
  120s inactivity. Browser permission rules mean the very first enable
  always needs a tap.
- Payment screen shows the QR code directly with amount/route/time/seats
  and waits for the payment signal automatically (no QR button). Small
  CARD option replaces the QR with 'POS MACHINE PAR APNA CARD SCAN KAR
  LEIN'. Card details are never asked on screen. Demo confirm button is
  hidden unless the URL has ?demo=1.

## Data and keys

Bookings, routes and seat locks live in Firestore. All credentials are
read from Vercel environment variables only — never in code or repo:
`GEMINI_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
`FIREBASE_PRIVATE_KEY`. The browser only receives a short-lived,
single-use Gemini ephemeral token; the API key stays server-side.

## Honest limits

- Gemini Live runs on the free tier (rate-limited) until billing is
  enabled. Gemini Live is the only voice — there is no browser
  speech/TTS fallback; if Live fails, tap selection still works silently.
- No real money moves yet: QR is a demo pattern and card needs a real
  POS terminal + bank merchant account calling `/api/payment-status`
  with header `x-payment-secret` matching env `PAYMENT_WEBHOOK_SECRET`.
  Until then the DEMO confirm button (visible only with ?demo=1) tests
  the flow (disable with env `DEMO_PAYMENT=off`). Booking + seat lock are real.
  No JazzCash/Easypaisa yet; cash is a later phase.
- Admin page has no owner login yet — it is a separate URL only.
- Items, times and prices are sample data seeded into Firestore per category, editable from admin.
