# GoPratle — Proposal-Based Booking & Reassignment Flow

Working full-stack prototype built with **Next.js (TypeScript + Tailwind CSS)** and **Node.js + Express + MongoDB (Mongoose)** demonstrating proposal-based event bookings, backend-enforced cancel & reassign guardrails, and an immutable booking audit trail.

## Live Deployments (Vercel)

- **Frontend Dashboard**: https://gopratle-bookings.vercel.app
- **Backend API**: https://gopratle-booking-api.vercel.app
  - Health Check: https://gopratle-booking-api.vercel.app/api/health
  - Requirements API: https://gopratle-booking-api.vercel.app/api/requirements

## Architecture & Tech Stack

- **Frontend (`frontend/`)**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Lucide Icons
- **Backend (`backend/`)**: Node.js + Express, Mongoose ODM, `node:test` integration suite
- **Database (`MongoDB`)**:
  - `event_requirements`: Requirement metadata (`title`, `category`, `city`, `eventStartTime`, `status`, `reassignmentCount`, guardrail thresholds)
  - `proposals`: Candidate proposals (`quoteAmount`, `status`: `ACTIVE | BOOKED | CANCELLED | REPLACED`) with a **partial unique index** guaranteeing at most one `BOOKED` proposal per requirement at the database level
  - `booking_histories`: Strictly **append-only immutable audit trail** protected by Mongoose mutation hooks (`updateOne`, `findOneAndUpdate`, `deleteOne`, etc. throw errors)

## Product & Guardrail Decisions

**Policy: Hybrid Client Self-Serve (with Guardrails) + Admin Escalation Override**

1. **Why not Client-only?** Unguarded client self-serve allows infinite proposal-shopping/swapping to pressure vendors on price or chaotic last-minute switches right before venue load-in.
2. **Why not Admin-only?** Requiring GoPratle Ops intervention for every routine cancellation creates operational bottlenecks when an event is still days away.
3. **Backend-Enforced Rules (`POST /api/requirements/:id/cancel-and-reassign`)**:
   - **Role Check (`x-actor-role`)**: `CLIENT` and `ADMIN` may trigger reassignments; `PROFESSIONAL` is blocked with **`403 FORBIDDEN_ROLE`**. Missing/invalid role returns **`400 INVALID_ACTOR_ROLE`**.
   - **Mandatory Cancellation Reason**: Reason must be at least 5 characters (`trim().length >= 5`); otherwise **`400 REASON_REQUIRED`**.
   - **Strict Candidate Eligibility**: Replacement candidate must belong to the same requirement and have status `ACTIVE`. Selecting `CANCELLED`, `REPLACED`, or already `BOOKED` candidates returns **`409 CANDIDATE_NOT_ACTIVE`** / **`409 SAME_PROPOSAL`**.
   - **Time-Cutoff Window (24 hours)**: Inside 24 hours of `eventStartTime`, `CLIENT` self-serve is blocked with **`403 CUTOFF_WINDOW_LOCKED`**. `ADMIN` may escalate and override (logged in `BookingHistory`).
   - **Max Reassignment Cap (2 per requirement)**: Once `reassignmentCount >= 2`, further `CLIENT` swaps return **`409 MAX_REASSIGNMENTS_REACHED`**. `ADMIN` may override for emergency incidents (logged in `BookingHistory`).

## Seeded Scenarios

1. **Annual Tech Summit Keynote & AV Production** (Bengaluru · 10 days away · `0/2` swaps): Eligible for Client Self-Serve reassignment.
2. **Royal Heritage Palace Sangeet & Floral Decor** (Jaipur · 5 days away · `2/2` swaps): Contains `BOOKED`, `ACTIVE`, `CANCELLED`, and `REPLACED` proposals + 5 historical audit records. Hits Client cap (`409`); `ADMIN` can override.
3. **Fintech CXO Dinner & Ambient Quartet** (Mumbai · 10 hours away · `0/2` swaps): Inside the 24h cutoff window. Blocks `CLIENT` (`403`); `ADMIN` can override.

## Running Locally

### Prerequisites
- Node.js 20+
- MongoDB running locally on `mongodb://127.0.0.1:27017`

### 1. Backend
```bash
cd backend
npm install
npm run seed    # Seeds 3 requirements & 16 proposals
npm test        # Runs 7 backend guardrail & immutability integration tests
npm run dev     # Starts Express API on http://localhost:5001
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev     # Starts Next.js dashboard on http://localhost:3000
```

## API Endpoints

- `GET /api/health` — Returns service & MongoDB connection health (`200` when connected)
- `GET /api/requirements` — Lists all event requirements enriched with proposals, active/unavailable pools, booking history, and computed guardrails
- `GET /api/requirements/:id` — Returns a single requirement with full proposal & audit details
- `POST /api/requirements/:id/cancel-and-reassign` — Backend-enforced cancel & reassign (`x-actor-role: CLIENT | ADMIN | PROFESSIONAL`, body `{ replacementProposalId, reason, cancelledProposalId? }`)
- `POST /api/seed/reset` — Resets MongoDB to the 3 initial seeded requirements & 16 proposals

## Deployment Guide (Vercel + Render/Railway + MongoDB Atlas)

1. **Database (MongoDB Atlas)**:
   - Create a free M0 cluster and copy the `mongodb+srv://...` connection string.
2. **Backend (Render or Railway)**:
   - Root directory: `backend`
   - Build command: `npm install`
   - Start command: `npm start` (auto-seeds on first boot if the database is empty)
   - Environment variables:
     - `MONGODB_URI`: your MongoDB Atlas URI
     - `CORS_ORIGIN`: your Vercel frontend URL (supports comma-separated origins, e.g. `https://your-app.vercel.app,http://localhost:3000`)
3. **Frontend (Vercel)**:
   - Root directory: `frontend`
   - Framework preset: Next.js
   - Environment variable:
     - `NEXT_PUBLIC_API_URL`: your deployed Render/Railway backend URL (no trailing slash)

## Production Improvements (Next Steps)

1. **Real Authentication & Signed JWTs**: Replace the demo `x-actor-role` header switcher with verified JWT/session auth (e.g., NextAuth/Auth0/Cognito) checking ownership (`req.user.id === requirement.clientId`).
2. **MongoDB Replica Set Multi-Document Transactions**: Run MongoDB Atlas as a replica set so `Proposal` updates, `EventRequirement` counter increments, and `BookingHistory` inserts execute inside a single ACID `session.withTransaction(...)`.
3. **Idempotency Keys & Notifications**: Add `Idempotency-Key` support on `POST /cancel-and-reassign` to prevent duplicate submissions, and trigger async email/WhatsApp/webhook notifications to cancelled and newly booked professionals.
4. **Escrow & Quote Delta Settlement**: Integrate payment authorization/refund workflows when the replacement proposal's `quoteAmount` differs from the cancelled booking.
