# AI Bus Ticket Counter (Preview)

Voice-first ticket counter for bus companies in Pakistan. The customer
speaks the destination, the AI auto-selects the route, speaks the
available departure times, auto-selects the time and seat number from
the customer's reply, then guides payment by QR or card on screen and
prints the ticket. Tapping also works at every step.

- Customer screen: `index.html`
- Owner dashboard: `admin.html` (separate page, never shown to customers)

## Preview limits (honest)

- Voice is the browser Web Speech API (ur-PK), **not** realtime AI
  (OpenAI Realtime / Gemini Live is Phase 2). Best in Chrome.
- Payment is a demo (QR pattern + simulated processing), no real
  JazzCash/Easypaisa/card integration yet. Cash handling is a later phase.
- Bookings are stored in browser `localStorage` only — no cloud
  database, no owner login, no multi-terminal sync yet.
- Routes, times and fares are sample data.

Static site, no build step: `index.html`, `admin.html`, `styles.css`,
`app.js`.
