/* ============================================================
   ChainLink Hub — Backend API Server
   ------------------------------------------------------------
   Adds a shareable transaction-tracking feature to the
   ChainLink Hub PWA:

     • Admin creates a tracking record (label, amount, network,
       from/to addresses, tx hash, explorer link, memo, status).
     • A unique, unguessable token is generated and a public URL
       is returned:  /track.html?t=TOKEN   (or  /track/:token)
     • The recipient opens the public tracking page — NO login
       required.  Every open is recorded (IP + user-agent, with
       60-second de-duplication) so the admin can see view counts
       and the last-opened time.
     • The admin manually controls the outcome status:
         pending → confirming → processing → failed / successful
       Each change is logged with a timestamp and optional note,
       producing a full status history / timeline.
     • The public page polls the JSON endpoint every 8 seconds and
       auto-updates the progress stepper in real time.
     • Optional PIN protection and optional auto-expiry date on
       each tracking link.

   Single-admin model (like SOS Wallets): one PIN login, JWT
   session.  The same server also serves the static PWA so the
   whole app runs from one origin.
   ============================================================ */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'clh-dev-secret-change-me';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

/* ---------- Middleware ---------- */
app.use(cors({ origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(','), credentials: true }));
app.use(express.json({ limit: '2mb' }));

/* Trust the first proxy (Render/Railway) so req.ip is the real client IP */
app.set('trust proxy', 1);

/* ---------- Database (SQLite — zero-config, file-based) ---------- */
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS admin (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    pin_hash TEXT NOT NULL,
    created_at INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE TABLE IF NOT EXISTS trackings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    label TEXT,
    amount TEXT,
    symbol TEXT,
    network TEXT,
    from_addr TEXT,
    to_addr TEXT,
    tx_hash TEXT,
    explorer TEXT,
    memo TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    pin_hash TEXT,
    expires_at INTEGER,
    created_at INTEGER DEFAULT (strftime('%s','now')),
    updated_at INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE TABLE IF NOT EXISTS tracking_views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_id INTEGER NOT NULL,
    viewed_at INTEGER DEFAULT (strftime('%s','now')),
    ip TEXT,
    user_agent TEXT,
    FOREIGN KEY (tracking_id) REFERENCES trackings(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tracking_status_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    note TEXT,
    ts INTEGER DEFAULT (strftime('%s','now')),
    FOREIGN KEY (tracking_id) REFERENCES trackings(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_trackings_token ON trackings(token);
  CREATE INDEX IF NOT EXISTS idx_views_tracking ON tracking_views(tracking_id);
  CREATE INDEX IF NOT EXISTS idx_log_tracking ON tracking_status_log(tracking_id);
`);

/* ============================================================
   TRACKING STATUS DEFINITIONS
   ============================================================ */
const TRACKING_STATUSES = ['pending', 'confirming', 'processing', 'failed', 'successful'];
const TRACKING_STATUS_LABELS = {
  pending: 'Pending',
  confirming: 'Confirming',
  processing: 'Processing',
  failed: 'Failed',
  successful: 'Successful',
};
const TRACKING_STATUS_META = {
  pending:     { label: 'Pending',     icon: '⏳', color: '#f59e0b', step: 0 },
  confirming:  { label: 'Confirming',  icon: '🔄', color: '#3b82f6', step: 1 },
  processing:  { label: 'Processing',  icon: '⚙️', color: '#9d6bff', step: 2 },
  failed:      { label: 'Failed',      icon: '❌', color: '#ef4444', step: 3 },
  successful:  { label: 'Successful',  icon: '✅', color: '#10b981', step: 3 },
};

/* ============================================================
   HELPERS
   ============================================================ */
function newTrackingToken() {
  return crypto.randomBytes(18).toString('base64url');
}

function publicBaseUrl() {
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '');
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  return `http://localhost:${PORT}`;
}

function trackingRowToObj(row) {
  if (!row) return null;
  return {
    id: row.id,
    token: row.token,
    label: row.label,
    amount: row.amount,
    symbol: row.symbol,
    network: row.network,
    from_addr: row.from_addr,
    to_addr: row.to_addr,
    tx_hash: row.tx_hash,
    explorer: row.explorer,
    memo: row.memo,
    status: row.status,
    status_label: TRACKING_STATUS_LABELS[row.status] || row.status,
    has_pin: !!row.pin_hash,
    expires_at: row.expires_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/* Record a view with 60-second de-duplication per IP. */
function recordTrackingView(trackingId, ip, userAgent) {
  const now = Math.floor(Date.now() / 1000);
  const cutoff = now - 60;
  const recent = db.prepare(
    'SELECT id FROM tracking_views WHERE tracking_id = ? AND ip = ? AND viewed_at > ? LIMIT 1'
  ).get(trackingId, ip || '', cutoff);
  if (recent) return false; // de-duped
  db.prepare(
    'INSERT INTO tracking_views (tracking_id, ip, user_agent) VALUES (?, ?, ?)'
  ).run(trackingId, ip || '', (userAgent || '').slice(0, 500));
  return true;
}

function logStatusChange(trackingId, status, note) {
  db.prepare(
    'INSERT INTO tracking_status_log (tracking_id, status, note) VALUES (?, ?, ?)'
  ).run(trackingId, status, note || null);
}

function isExpired(row) {
  return row && row.expires_at && row.expires_at > 0 && (Math.floor(Date.now() / 1000) > row.expires_at);
}

/* ============================================================
   AUTH — single admin, PIN login, JWT session
   ============================================================ */
function signToken() {
  return jwt.sign({ admin: true }, JWT_SECRET, { expiresIn: '7d' });
}

function adminAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded.admin) return res.status(403).json({ error: 'Forbidden' });
    req.admin = true;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

/* Ensure a default admin exists. First-run: PIN = "1234" (changeable). */
function ensureAdmin() {
  const existing = db.prepare('SELECT id FROM admin WHERE id = 1').get();
  if (!existing) {
    const hash = bcrypt.hashSync('1234', 10);
    db.prepare('INSERT INTO admin (id, pin_hash) VALUES (1, ?)').run(hash);
    console.log('[ChainLink Hub] Default admin created — PIN: 1234 (change it immediately)');
  }
}
ensureAdmin();

/* POST /api/login  { pin } */
app.post('/api/login', (req, res) => {
  const { pin } = req.body || {};
  if (!pin) return res.status(400).json({ error: 'PIN required' });
  const admin = db.prepare('SELECT * FROM admin WHERE id = 1').get();
  if (!admin) return res.status(500).json({ error: 'Admin not initialized' });
  if (!bcrypt.compareSync(String(pin), admin.pin_hash)) {
    return res.status(401).json({ error: 'Invalid PIN' });
  }
  res.json({ token: signToken() });
});

/* POST /api/change-pin  { currentPin, newPin }  (admin) */
app.post('/api/change-pin', adminAuth, (req, res) => {
  const { currentPin, newPin } = req.body || {};
  if (!currentPin || !newPin) return res.status(400).json({ error: 'Current and new PIN required' });
  if (!/^\d{4,8}$/.test(String(newPin))) return res.status(400).json({ error: 'New PIN must be 4-8 digits' });
  const admin = db.prepare('SELECT * FROM admin WHERE id = 1').get();
  if (!bcrypt.compareSync(String(currentPin), admin.pin_hash)) {
    return res.status(401).json({ error: 'Current PIN is incorrect' });
  }
  const hash = bcrypt.hashSync(String(newPin), 10);
  db.prepare('UPDATE admin SET pin_hash = ? WHERE id = 1').run(hash);
  res.json({ ok: true });
});

/* GET /api/me — verify token (admin) */
app.get('/api/me', adminAuth, (req, res) => {
  res.json({ admin: true });
});

/* ============================================================
   ADMIN TRACKING ENDPOINTS (require auth)
   ============================================================ */

/* POST /api/trackings — create a tracking link */
app.post('/api/trackings', adminAuth, (req, res) => {
  const b = req.body || {};
  const token = newTrackingToken();
  const status = TRACKING_STATUSES.includes(b.status) ? b.status : 'pending';
  let pinHash = null;
  if (b.pin && String(b.pin).length > 0) {
    pinHash = bcrypt.hashSync(String(b.pin), 10);
  }
  let expiresAt = null;
  if (b.expires_at) {
    const n = Number(b.expires_at);
    if (n > 0) expiresAt = n;
  }
  const info = db.prepare(`
    INSERT INTO trackings
      (token, label, amount, symbol, network, from_addr, to_addr, tx_hash, explorer, memo, status, pin_hash, expires_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    token,
    (b.label || '').slice(0, 120) || null,
    (b.amount || '').slice(0, 64) || null,
    (b.symbol || '').slice(0, 24) || null,
    (b.network || '').slice(0, 64) || null,
    (b.from_addr || '').slice(0, 120) || null,
    (b.to_addr || '').slice(0, 120) || null,
    (b.tx_hash || '').slice(0, 200) || null,
    (b.explorer || '').slice(0, 300) || null,
    (b.memo || '').slice(0, 300) || null,
    status,
    pinHash,
    expiresAt
  );
  logStatusChange(info.lastInsertRowid, status, 'Tracking link created');
  const row = db.prepare('SELECT * FROM trackings WHERE id = ?').get(info.lastInsertRowid);
  const obj = trackingRowToObj(row);
  obj.url = `${publicBaseUrl()}/track.html?t=${token}`;
  res.json(obj);
});

/* GET /api/trackings — list all (with view_count + last_viewed) */
app.get('/api/trackings', adminAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM trackings ORDER BY created_at DESC').all();
  const out = rows.map(r => {
    const v = db.prepare('SELECT COUNT(*) AS c, MAX(viewed_at) AS last FROM tracking_views WHERE tracking_id = ?').get(r.id);
    return {
      ...trackingRowToObj(r),
      view_count: v.c || 0,
      last_viewed: v.last || null,
    };
  });
  res.json(out);
});

/* GET /api/trackings/:id — single (with history + views) */
app.get('/api/trackings/:id', adminAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const history = db.prepare('SELECT status, note, ts FROM tracking_status_log WHERE tracking_id = ? ORDER BY ts ASC').all(row.id);
  const views = db.prepare('SELECT viewed_at, ip, user_agent FROM tracking_views WHERE tracking_id = ? ORDER BY viewed_at DESC').all(row.id);
  res.json({
    ...trackingRowToObj(row),
    url: `${publicBaseUrl()}/track.html?t=${row.token}`,
    history,
    views,
  });
});

/* PATCH /api/trackings/:id — update fields / change status */
app.patch('/api/trackings/:id', adminAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const fields = ['label', 'amount', 'symbol', 'network', 'from_addr', 'to_addr', 'tx_hash', 'explorer', 'memo'];
  const updates = [];
  const vals = [];
  fields.forEach(f => {
    if (b[f] !== undefined) {
      updates.push(`${f} = ?`);
      vals.push(b[f] || null);
    }
  });
  let statusChanged = false;
  let newStatus = row.status;
  let note = null;
  if (b.status !== undefined) {
    if (!TRACKING_STATUSES.includes(b.status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    if (b.status !== row.status) {
      statusChanged = true;
      newStatus = b.status;
      note = b.note || null;
      updates.push('status = ?');
      vals.push(b.status);
    }
  }
  if (updates.length) {
    updates.push('updated_at = strftime(\'%s\',\'now\')');
    vals.push(row.id);
    db.prepare(`UPDATE trackings SET ${updates.join(', ')} WHERE id = ?`).run(...vals);
  }
  if (statusChanged) {
    logStatusChange(row.id, newStatus, note);
  }
  const fresh = db.prepare('SELECT * FROM trackings WHERE id = ?').get(row.id);
  res.json(trackingRowToObj(fresh));
});

/* DELETE /api/trackings/:id */
app.delete('/api/trackings/:id', adminAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM trackings WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

/* GET /api/trackings-export — export all as JSON (admin) */
app.get('/api/trackings-export', adminAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM trackings ORDER BY created_at DESC').all();
  const out = rows.map(r => {
    const history = db.prepare('SELECT status, note, ts FROM tracking_status_log WHERE tracking_id = ? ORDER BY ts ASC').all(r.id);
    const views = db.prepare('SELECT viewed_at, ip, user_agent FROM tracking_views WHERE tracking_id = ? ORDER BY viewed_at DESC').all(r.id);
    return { ...trackingRowToObj(r), url: `${publicBaseUrl()}/track.html?t=${r.token}`, history, views };
  });
  res.setHeader('Content-Disposition', 'attachment; filename="chainlink-tracking-export.json"');
  res.json(out);
});

/* ============================================================
   PUBLIC TRACKING ENDPOINTS (NO auth)
   These MUST be registered BEFORE the static catch-all so they
   are reachable without a login token.
   ============================================================ */

/* GET /api/track/:token — JSON status (public) */
app.get('/api/track/:token', (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE token = ?').get(req.params.token);
  if (!row) return res.status(404).json({ found: false, error: 'Tracking not found' });
  if (isExpired(row)) return res.json({ found: true, expired: true, label: row.label, network: row.network });
  const history = db.prepare('SELECT status, note, ts FROM tracking_status_log WHERE tracking_id = ? ORDER BY ts ASC').all(row.id);
  const obj = trackingRowToObj(row);
  obj.history = history;
  obj.expired = false;
  res.json(obj);
});

/* POST /api/track/:token/view — record a view + return data (used by track.html) */
app.post('/api/track/:token/view', (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE token = ?').get(req.params.token);
  if (!row) return res.status(404).json({ found: false, error: 'Tracking not found' });
  const ip = req.ip || '';
  const ua = req.headers['user-agent'] || '';
  const recorded = recordTrackingView(row.id, ip, ua);
  if (isExpired(row)) return res.json({ found: true, expired: true });
  const history = db.prepare('SELECT status, note, ts FROM tracking_status_log WHERE tracking_id = ? ORDER BY ts ASC').all(row.id);
  res.json({ ...trackingRowToObj(row), history, expired: false, view_recorded: recorded });
});

/* POST /api/track/:token/verify-pin — verify a PIN-protected link */
app.post('/api/track/:token/verify-pin', (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE token = ?').get(req.params.token);
  if (!row) return res.status(404).json({ found: false, error: 'Tracking not found' });
  if (isExpired(row)) return res.json({ found: true, expired: true });
  if (!row.pin_hash) return res.json({ valid: true, no_pin: true });
  const { pin } = req.body || {};
  if (!pin) return res.status(400).json({ valid: false, error: 'PIN required' });
  if (!bcrypt.compareSync(String(pin), row.pin_hash)) {
    return res.status(401).json({ valid: false, error: 'Invalid PIN' });
  }
  // Record the view on successful PIN entry
  recordTrackingView(row.id, req.ip || '', (req.headers['user-agent'] || ''));
  const history = db.prepare('SELECT status, note, ts FROM tracking_status_log WHERE tracking_id = ? ORDER BY ts ASC').all(row.id);
  res.json({ valid: true, ...trackingRowToObj(row), history, expired: false });
});

/* GET /track/:token — server-rendered self-contained tracking page (public) */
app.get('/track/:token', (req, res) => {
  const row = db.prepare('SELECT * FROM trackings WHERE token = ?').get(req.params.token);
  if (!row) return res.send(renderTrackingPage(null));
  const ip = req.ip || '';
  const ua = req.headers['user-agent'] || '';
  recordTrackingView(row.id, ip, ua);
  res.send(renderTrackingPage(row));
});

/* ============================================================
   RENDER TRACKING PAGE — self-contained HTML (dark theme)
   Used by GET /track/:token.  The standalone track.html is the
   primary public page; this is a fallback that needs no static
   file and works even if track.html is missing.
   ============================================================ */
function renderTrackingPage(row) {
  if (!row) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tracking Not Found — ChainLink Hub</title>
<style>${TRACKING_PAGE_CSS()}</style></head><body><div class="wrap">
<div class="badge notfound">🔍</div>
<h1>Tracking Not Found</h1>
<p>This tracking link is invalid or has been removed.</p>
<p class="muted">Please contact the person who shared it with you.</p>
<div class="brand">ChainLink Hub</div>
</div></body></html>`;
  }
  const expired = isExpired(row);
  const meta = TRACKING_STATUS_META[row.status] || TRACKING_STATUS_META.pending;
  const steps = ['pending', 'confirming', 'processing'];
  const finalStep = row.status;
  const stepHTML = steps.map(s => {
    const m = TRACKING_STATUS_META[s];
    let cls = '';
    if (row.status === 'failed') {
      cls = (m.step < meta.step) ? 'done' : 'todo';
    } else if (finalStep === 'successful') {
      cls = 'done';
    } else if (TRACKING_STATUS_META[finalStep] && m.step < TRACKING_STATUS_META[finalStep].step) {
      cls = 'done';
    } else if (s === finalStep) {
      cls = 'current';
    } else {
      cls = 'todo';
    }
    return `<div class="step ${cls}"><div class="step-dot">${m.icon}</div><div class="step-label">${m.label}</div></div>`;
  }).join('<div class="step-line"></div>');

  const finalBadge = row.status === 'failed'
    ? `<div class="step final failed"><div class="step-dot">❌</div><div class="step-label">Failed</div></div>`
    : row.status === 'successful'
    ? `<div class="step final done"><div class="step-dot">✅</div><div class="step-label">Successful</div></div>`
    : '';

  const esc = (v) => String(v || '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const amountStr = (row.amount && row.symbol) ? `${esc(row.amount)} ${esc(row.symbol)}` : (row.amount ? esc(row.amount) : '');
  const explorerLink = row.explorer ? `<a class="explorer" href="${esc(row.explorer)}" target="_blank" rel="noopener">View on Explorer →</a>` : '';

  const body = expired ? `
    <div class="badge expired">⏰</div>
    <h1>Tracking Expired</h1>
    <p>This tracking link has expired and is no longer available.</p>
    <p class="muted">Label: ${esc(row.label || '—')}</p>` : `
    <div class="status-badge ${row.status}">${meta.icon} ${meta.label}</div>
    ${amountStr ? `<div class="amount">${amountStr}</div>` : ''}
    ${row.label ? `<div class="label">📌 ${esc(row.label)}</div>` : ''}
    ${row.network ? `<div class="network">⛓️ ${esc(row.network)}</div>` : ''}
    <div class="stepper">${stepHTML}${finalBadge ? '<div class="step-line"></div>' + finalBadge : ''}</div>
    <div class="details">
      ${row.tx_hash ? `<div class="row"><span>Tx Hash</span><span class="mono">${esc(row.tx_hash)}</span></div>` : ''}
      ${row.from_addr ? `<div class="row"><span>From</span><span class="mono">${esc(row.from_addr)}</span></div>` : ''}
      ${row.to_addr ? `<div class="row"><span>To</span><span class="mono">${esc(row.to_addr)}</span></div>` : ''}
      ${row.memo ? `<div class="row"><span>Memo</span><span>${esc(row.memo)}</span></div>` : ''}
    </div>
    ${explorerLink}
    <div class="live-indicator"><span class="pulse"></span> Live — auto-updates every 8s</div>`;

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(row.label || 'Transaction Tracking')} — ChainLink Hub</title>
<style>${TRACKING_PAGE_CSS()}</style></head><body>
<div class="wrap" id="page" data-token="${esc(row.token)}" data-expired="${expired ? '1' : '0'}">
${body}
<div class="brand">ChainLink Hub</div>
</div>
<script>${TRACKING_PAGE_JS()}</script>
</body></html>`;
}

function TRACKING_PAGE_CSS() {
  return `
    *{margin:0;padding:0;box-sizing:border-box;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}
    body{background:#0a0e1a;color:#e8edf7;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;
      background-image:radial-gradient(circle at 20% 20%,rgba(79,140,255,0.08),transparent 40%),radial-gradient(circle at 80% 80%,rgba(157,107,255,0.08),transparent 40%);}
    .wrap{max-width:520px;width:100%;background:#161d33;border:1px solid #243056;border-radius:20px;padding:36px 28px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.4);}
    .badge{font-size:52px;margin-bottom:12px;}
    h1{font-size:22px;font-weight:700;margin-bottom:10px;}
    p{color:#8a96b8;font-size:15px;line-height:1.6;margin-bottom:6px;}
    .muted{color:#5a6585;font-size:13px;}
    .status-badge{display:inline-block;padding:10px 22px;border-radius:999px;font-weight:700;font-size:16px;margin-bottom:18px;}
    .status-badge.pending{background:rgba(245,158,11,0.15);color:#f59e0b;border:1px solid rgba(245,158,11,0.3);}
    .status-badge.confirming{background:rgba(59,130,246,0.15);color:#3b82f6;border:1px solid rgba(59,130,246,0.3);}
    .status-badge.processing{background:rgba(157,107,255,0.15);color:#9d6bff;border:1px solid rgba(157,107,255,0.3);}
    .status-badge.failed{background:rgba(239,68,68,0.15);color:#ef4444;border:1px solid rgba(239,68,68,0.3);}
    .status-badge.successful{background:rgba(16,185,129,0.15);color:#10b981;border:1px solid rgba(16,185,129,0.3);}
    .amount{font-size:30px;font-weight:800;margin-bottom:6px;background:linear-gradient(135deg,#4f8cff,#9d6bff);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;}
    .label{font-size:15px;color:#e8edf7;margin-bottom:4px;}
    .network{font-size:13px;color:#8a96b8;margin-bottom:22px;}
    .stepper{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:0;margin:24px 0;}
    .step{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:72px;}
    .step-dot{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;border:2px solid #243056;background:#0d1426;}
    .step.todo .step-dot{opacity:0.4;}
    .step.done .step-dot{border-color:#10b981;background:rgba(16,185,129,0.15);}
    .step.current .step-dot{border-color:#4f8cff;background:rgba(79,140,255,0.15);animation:pulse 1.5s infinite;}
    .step.failed .step-dot{border-color:#ef4444;background:rgba(239,68,68,0.15);}
    .step-label{font-size:11px;color:#8a96b8;font-weight:600;}
    .step.current .step-label{color:#4f8cff;}
    .step.done .step-label{color:#10b981;}
    .step.failed .step-label{color:#ef4444;}
    .step-line{width:24px;height:2px;background:#243056;margin-top:-22px;}
    @keyframes pulse{0%,100%{box-shadow:0 0 0 0 rgba(79,140,255,0.4);}50%{box-shadow:0 0 0 8px rgba(79,140,255,0);}}
    .details{background:#0d1426;border:1px solid #243056;border-radius:14px;padding:16px;margin:20px 0;text-align:left;}
    .details .row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #1a2240;font-size:13px;}
    .details .row:last-child{border-bottom:none;}
    .details .row span:first-child{color:#8a96b8;flex-shrink:0;}
    .details .row span:last-child{color:#e8edf7;text-align:right;word-break:break-all;}
    .mono{font-family:'JetBrains Mono',monospace;font-size:12px;}
    .explorer{display:inline-block;margin:14px 0;color:#4f8cff;text-decoration:none;font-size:14px;font-weight:600;}
    .explorer:hover{text-decoration:underline;}
    .live-indicator{font-size:12px;color:#5a6585;margin-top:16px;display:flex;align-items:center;justify-content:center;gap:8px;}
    .pulse{width:8px;height:8px;border-radius:50%;background:#10b981;animation:pulse 1.5s infinite;}
    .brand{margin-top:24px;font-size:12px;color:#3a4a7a;font-weight:700;letter-spacing:0.5px;}
    .badge.notfound{color:#ef4444;}
    .badge.expired{color:#f59e0b;}
  `;
}

function TRACKING_PAGE_JS() {
  return `
    (function(){
      var page=document.getElementById('page');
      if(!page)return;
      if(page.getAttribute('data-expired')==='1')return;
      var token=page.getAttribute('data-token');
      if(!token)return;
      var apiBase=(window.location.origin+window.location.pathname).replace(/\\/track\\//+token,'').replace(/\\/$/,'');
      // Use absolute api path relative to origin
      var endpoint=window.location.origin+'/api/track/'+token+'/view';
      function poll(){
        fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
          .then(function(r){return r.json();})
          .then(function(d){
            if(d&&d.found&&!d.expired){location.reload();}
          })
          .catch(function(){});
      }
      setInterval(poll,8000);
    })();
  `;
}

/* ============================================================
   STATIC FILE SERVING — serve the PWA from the project root
   (registered AFTER all API + public routes)
   ============================================================ */
const STATIC_ROOT = path.join(__dirname, '..');
app.use(express.static(STATIC_ROOT, { index: 'index.html', extensions: ['html'] }));

/* SPA fallback: any non-API, non-file GET -> index.html */
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/track/')) return next();
  res.sendFile(path.join(STATIC_ROOT, 'index.html'));
});

/* ---------- Start ---------- */
app.listen(PORT, () => {
  console.log(`[ChainLink Hub] server running on :${PORT}`);
  console.log(`[ChainLink Hub] public base URL: ${publicBaseUrl()}`);
});

module.exports = app;
