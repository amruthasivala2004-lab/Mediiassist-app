# Project memory

## Product intent & audience

- MediAssist — "A Smart Location-Based System for Drug Availability and Rapid Blood Donor Mobilization Using Mobile Technology."
- Core goals: location-based pharmacy discovery, real-time medicine availability, emergency blood requests, smart donor matching, donor notifications, admin dashboard.
- Users: patients searching medicines/pharmacies, blood donors, requesters in emergencies, admins managing data. Mobile-first usage implied.

## Brand personality & voice

- Health/utility app: trustworthy, clear, urgency-aware for emergency flows without being alarming.
- Friendly plain-English status messaging (e.g. donor responses: "I'm available / Confirmed / Can't help").

## Visual design & UX direction

- React SPA (22 screens originally documented) with auth, search, pharmacy, blood request, notifications, profile, and admin areas.
- Location-centric UX: GPS-sorted pharmacy lists with radius filters (5/10/25/50 km), stock summaries, call/directions buttons.
- Emergency flow emphasizes immediacy: request creation auto-triggers donor matching and notifications.
- Real-time updates expected for notifications and donor responses.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Imported project arrived incomplete: only configs/docs; original Express/MongoDB backend and app source were missing. App was rebuilt from documented notes.
- Backend replaced by Supabase (already connected) with per-user row-level security; authentication handled there (no secrets in repo/memory).
- Preserved core feature: medicine matching by brand name, brand aliases (e.g. "Dolo" → Paracetamol), similar names, and active composition; includes same-composition alternatives with pharmacist-verification warnings.
- Seeded data: 50 medicines, 8 pharmacies (Bengaluru), 96 stock rows.
- Donor matching logic: exact blood group first, then compatible groups (e.g. O− universal donor), nearest first via GPS.
- Stale `server/` startup scripts and backend reference files removed; dev server runs Vite directly.
- Incremental delivery: new features added without breaking existing functionality; verify with typecheck + production build each step.

## Open questions & assumptions

- Seeded pharmacies are Bengaluru demo data; real pharmacy/stock data sources unconfirmed.
- Typecheck and build pass, but no live UI testing possible in the environment — user should verify request→donor response flow across two accounts.
- Stock updates currently manual via admin dashboard; no automated pharmacy inventory feed assumed.
- Donor availability/verification is self-reported via profile toggles and responses.