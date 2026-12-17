# AI Bus Ticket Counter

Voice-first ticket counter for bus companies in Pakistan. The customer
talks to Gemini Live, the AI auto-selects route, departure time and seat
on screen, then guides payment by QR or card and prints the ticket.
Tapping also works at every step. Gemini always speaks Urdu (Roman Urdu, female voice and female grammar, no English sentences, no Hindi words) and greets every new customer with Assalamu Alaikum.

- Customer screen: `index.html`
- Owner dashboard: `admin.html` (separate page, never shown to customers)
- API (Vercel serverless, `api/`): `GET /api/routes`,
  `POST /api/book` (Firestore seat-lock, booking starts PENDING_PAYMENT),
  `GET/POST /api/payment-status` (POS/bank webhook marks PAID),
  `GET /api/admin`, `POST /api/gemini-token` (ephemeral Gemini Live token)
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
- Routes, times and fares are sample data, seeded into Firestore.
