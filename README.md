# Easwar S — Portfolio

React 19 + Vite + TypeScript + Tailwind 3 + Three.js + Framer Motion (frontend) · Supabase Edge Function + Resend (contact form email).

## Run
```
cd frontend && npm install && npm run dev      # http://localhost:5173
```
Build/test: `npm run build`, `npm test` (frontend: vitest).

## Deploy
- **Frontend (Vercel):** root dir `frontend`, build `npm run build`, output `dist`. Env: `VITE_SUPABASE_URL=https://<project-ref>.supabase.co`.
- **Contact email (Supabase):** from the repo root run `npx supabase secrets set "RESEND_API_KEY=..." "CONTACT_TO_EMAIL=..." "ALLOWED_ORIGINS=https://easwar-dev.vercel.app,http://localhost:5173"` then `npx supabase functions deploy contact --no-verify-jwt`.
- **Admin portal:** `/#/admin` with a fine-grained GitHub token (Contents: read/write on this repo only).

## Features
Light-first + dark theme (persisted) · chrome/glass 3D ring scene (procedural, lazy-loaded, scroll-linked, pauses off-screen, mobile-reduced, WebGL fallback, reduced-motion) · real-portrait hero · section-aware voice narrator (browser speech, captions, never autoplays, queues instead of interrupting) · hash-routed case-study pages (`#/projects/<slug>`) · accessible nav/forms/modal.

## You must verify / supply
- Not visually tested in a browser by the author — check every section at 390 / 768 / 1440 px, both themes.
- Portrait: `frontend/public/easwar-portrait.png` is 460px B&W; replace with a higher-res (ideally transparent-cutout, ≥1200px) photo, same filename.
- Verify content in `frontend/src/data/portfolioData.ts`: education start year, skill list, ARASUMATE / ZONE / LegalMet details, architecture bullets, journey claims.
- Lip-sync is not implemented (needs recorded clips + a talking-head provider); narration = browser speech + captions.
- No screenshots for ARASUMATE, LearnTwin, ZONE, LegalMet; add to `public/` and set `image`.