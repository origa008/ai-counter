# AI Counter — Bus Ticket (Preview)

Voice-AI ticket counter for bus companies in Pakistan. The customer talks
to the screen, states the route, picks a departure and seats by voice or
tap, pays by QR/card, and the ticket prints — replacing the live
ticket-booking person at the terminal counter. The owner watches sales
and live bookings on a dashboard.

## What's in this preview

- **Live talk screen**: "KAHAN JANA HAI?" with the gradient orb avatar;
  browser voice (Urdu/English) plus tappable city rows and typing.
  Understands e.g. "Islamabad, 2 seats, 9 baje" and Roman Urdu numbers.
- **Route screen**: 3 departures with PKR fares, tap or voice selected.
- **Seat screen**: 24-seat map, black = selected, grey = booked.
- **Payment screen**: total, QR code, QR / CARD demo payment.
- **Ticket screen**: route, time, seats, ticket number, PRINT + DONE.
- **Owner dashboard** (OWNER, top right): sidebar, today's sales /
  tickets / terminals, live bookings table. Demo bookings are added to
  the table and persist in `localStorage`.
- Sample data: Lahore to Islamabad / Multan / Karachi / Faisalabad /
  Peshawar, 3 departures each.
- Design: black & white only, gradient orb avatar is the only color,
  DM Sans medium, all uppercase, minimal headline-first screens.

## Preview limits (honest)

- Voice uses the browser's Web Speech API, not a realtime cloud AI model
  yet. Best in Chrome; tap/type always works.
- Payment is a demo — the QR is illustrative, no real money moves.
- Data is stored in the browser (`localStorage`) — no cloud database,
  owner login, or integration with a bus company's booking system yet.

## Phase 2 (planned)

- Realtime cloud AI voice (OpenAI Realtime / Gemini Live) for a true
  live conversation, synced with the screen.
- Real payments: Raast / JazzCash / Easypaisa QR, card terminal;
  cash acceptor + change in a later phase.
- Integration with the bus company's existing booking system where one
  exists; otherwise the complete system.
- Ticket printer hardware, locked kiosk, multi-terminal cloud backend.

## Run / deploy

Static site, no build step. Open `index.html`, or deploy the folder to
Vercel (framework preset: Other). Production deploys from GitHub:
push to `main` auto-deploys to https://ai-counter-five.vercel.app
