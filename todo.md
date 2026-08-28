# ChainLink Hub — Shareable Tracking Links + Enhancements

## Phase 1: Backend (Express + SQLite) — mirrors SOS Wallets tracking
- [x] Create `backend/server.js` — Express server, SQLite schema for trackings/views/status_log
- [x] Admin auth (reuse PIN/JWT pattern) — POST /api/login, adminAuth middleware
- [x] Admin endpoints: POST/GET/GET-id/PATCH/DELETE /api/trackings
- [x] Public endpoints (no auth): GET /api/track/:token (JSON), GET /track/:token (HTML page), POST /api/track/:token/view, POST /api/track/:token/verify-pin
- [x] renderTrackingPage() — self-contained dark-theme HTML with progress stepper + live polling
- [x] Click/view tracking with IP + UA + 60s de-dup
- [x] Status history/timeline logging with notes
- [x] Optional PIN protection + expiry on tracking links
- [x] CORS + static file serving (serve the PWA from same origin)
- [x] package.json + start script
- [x] .gitignore (node_modules, data.db)

## Phase 2: Public tracking page (standalone, no auth)
- [x] Create `track.html` — standalone public page that reads ?t=TOKEN, polls /api/track/:token, renders progress + details + timeline
- [x] Embedded CSS matching ChainLink Hub dark theme
- [x] Live polling every 8s, auto-update status badge + stepper
- [x] "Tracking not found" + "expired" + "PIN required" states
- [x] QR + copy/share on the creator side
- [x] Terminal status (successful/failed) stops polling with "Finalized" message

## Phase 3: Frontend integration in the tracker module
- [x] New "Tracking Links" view in tracker (bottom nav item) — dashboard listing all created links
- [x] "Generate Tracking Link" form (label, amount, symbol, network, from, to, txhash, explorer, memo, status, optional PIN, optional expiry)
- [x] Result modal: URL + Copy + Open + QR
- [x] Dashboard table: status select (inline), view count, last opened, copy/open/details/delete
- [x] Details modal: full status history + view log (IP + UA + timestamp)
- [x] "Create tracking link from current transaction" button on Track view
- [x] js/tracking.js module (talks to backend API)
- [x] Wire into index.html (nav item, view section, modals, script tag) via _insert.py
- [x] Wire into tracker.js switchView (tracking view calls Tracking.loadDashboard)

## Phase 4: Additional functions
- [x] Optional PIN protection on public tracking links
- [x] Optional auto-expiry date
- [x] Export tracking data (JSON)
- [x] QR code for every tracking link
- [x] View tracking with IP + UA + 60s de-dup (notifications when a link is first viewed — visible in dashboard)

## Phase 5: Test + verify + commit
- [x] Boot backend, run endpoint tests — 27/27 pass
- [x] Browser test full flow: create → open public link → change status → verify live update + view count
- [x] Verify no regressions in existing linkgen/tracker/auth (app loads, account creation, module switching all work)
- [x] Fix track.html polling/view bugs (found: data.found check was wrong — fixed to use r.ok)
- [ ] Commit
