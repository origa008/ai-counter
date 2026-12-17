# AI Bus Ticket Counter

Voice-first ticket counter for bus companies in Pakistan. The customer
talks to Gemini Live, the AI auto-selects route, departure time and seat
on screen, then guides payment by QR or card and prints the ticket.
Tapping and typing also work at every step.

- Customer screen: `index.html`
- Owner dashboard: `admin.html` (separate page, never shown to customers)
- API (Vercel serverless, `api/`): `GET /api/routes`,
  `POST /api/book` (Firestore seat-lock, no double-booking),
  `GET /api/admin`, `POST /api/gemini-token` (ephemeral Gemini Live token)

## Data and keys

Bookings, routes and seat locks live in Firestore. All credentials are
read from Vercel environment variables only — never in code or repo:
`GEMINI_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
`FIREBASE_PRIVATE_KEY`. The browser only receives a short-lived,
single-use Gemini ephemeral token; the API key stays server-side.

## Honest limits

- Gemini Live runs on the free tier (rate-limited) until billing is
  enabled; if Live fails, the site falls back to browser speech,
  tap and type, and shows that status on screen.
- Payment is still a demo (QR pattern + simulated processing), but the
  booking itself is real and saved to Firestore with seat locking.
  No real JazzCash/Easypaisa/card integration yet; cash is a later phase.
- Admin page has no owner login yet — it is a separate URL only.
- Routes, times and fares are sample data, seeded into Firestore.
