/* ============================================================
   ChainLink Hub — Tracking Links Module
   ------------------------------------------------------------
   Adds the shareable transaction-tracking feature to the
   ChainLink Hub PWA.  Talks to the backend (backend/server.js)
   for all tracking data.  The public page recipients open is
   track.html (no login); this module is the CREATOR-side
   dashboard inside the authenticated app.

   Public surface (called from index.html / tracker.js):
     TrackingAPI.login(pin)
     TrackingAPI.isAuthed()
     TrackingAPI.logout()
     TrackingAPI.base()
     Tracking.createFromCurrentTx()   — prefill from Track view
     Tracking.openGenerateModal(prefill?)
     Tracking.loadDashboard()
     Tracking.openLoginModal()
   ============================================================ */

(function () {
  'use strict';

  /* ---------- Config ---------- */
  // The backend serves the PWA from the same origin, so the API
  // is just the current origin.  If the PWA is hosted separately
  // from the backend, set window.TRACKING_API_BASE.
  function apiBase() {
    if (window.TRACKING_API_BASE) return window.TRACKING_API_BASE.replace(/\/$/, '');
    return window.location.origin;
  }

  var TOKEN_KEY = 'clh-tracking-token';
  var TRACK_STATUSES = ['pending', 'confirming', 'processing', 'failed', 'successful'];
  var STATUS_META = {
    pending:    { label: 'Pending',    icon: '⏳', color: '#f59e0b' },
    confirming: { label: 'Confirming', icon: '🔄', color: '#3b82f6' },
    processing: { label: 'Processing', icon: '⚙️', color: '#9d6bff' },
    failed:     { label: 'Failed',     icon: '❌', color: '#ef4444' },
    successful: { label: 'Successful', icon: '✅', color: '#10b981' },
  };

  /* ---------- Auth ---------- */
  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {} }

  async function api(method, path, body) {
    var headers = { 'Content-Type': 'application/json' };
    var tok = getToken();
    if (tok) headers['Authorization'] = 'Bearer ' + tok;
    var opt = { method: method, headers: headers };
    if (body !== undefined) opt.body = JSON.stringify(body);
    var r = await fetch(apiBase() + path, opt);
    var data = null; try { data = await r.json(); } catch (e) {}
    if (r.status === 401) {
      // token invalid/expired — clear it
      setToken('');
      var err = new Error('Authentication required');
      err.status = 401; err.data = data;
      throw err;
    }
    if (!r.ok) {
      var e2 = new Error((data && data.error) || ('HTTP ' + r.status));
      e2.status = r.status; e2.data = data; throw e2;
    }
    return data;
  }

  /* ============================================================
     PUBLIC API
     ============================================================ */
  var TrackingAPI = {
    base: apiBase,
    isAuthed: function () { return !!getToken(); },
    getToken: getToken,

    login: async function (pin) {
      var r = await fetch(apiBase() + '/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: String(pin) })
      });
      var d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Login failed');
      setToken(d.token);
      return d.token;
    },

    changePin: async function (currentPin, newPin) {
      return api('POST', '/api/change-pin', { currentPin: String(currentPin), newPin: String(newPin) });
    },

    logout: function () { setToken(''); },

    list: async function () { return api('GET', '/api/trackings'); },
    get: async function (id) { return api('GET', '/api/trackings/' + id); },
    create: async function (payload) { return api('POST', '/api/trackings', payload); },
    update: async function (id, payload) { return api('PATCH', '/api/trackings/' + id, payload); },
    remove: async function (id) { return api('DELETE', '/api/trackings/' + id); },
    exportAll: async function () {
      var tok = getToken();
      var r = await fetch(apiBase() + '/api/trackings-export', { headers: { 'Authorization': 'Bearer ' + tok } });
      return r.json();
    },
  };
  window.TrackingAPI = TrackingAPI;

  /* ============================================================
     UI HELPERS
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts * 1000);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  function shortAddr(a) {
    if (!a) return '—';
    if (a.length <= 16) return a;
    return a.slice(0, 10) + '…' + a.slice(-8);
  }
  function toast(msg, type) {
    var t = $('toast');
    if (!t) return;
    t.textContent = (type === 'error' ? '⚠️ ' : type === 'success' ? '✅ ' : '') + msg;
    t.style.borderColor = type === 'error' ? 'var(--accent-red)' : 'var(--accent-green)';
    t.classList.add('visible');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('visible'); }, 2800);
  }
  function openModal(id) {
    var m = $(id); if (m) { m.classList.add('visible'); document.body.style.overflow = 'hidden'; }
  }
  function closeModal(id) {
    var m = $(id); if (m) { m.classList.remove('visible'); document.body.style.overflow = ''; }
  }
  // close on backdrop click
  document.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('tracking-modal-backdrop')) {
      closeModal(e.target.id);
    }
  });

  /* ============================================================
     NETWORK OPTIONS (mirrors tracker blockchains)
     ============================================================ */
  var NETWORKS = [
    { id: 'ethereum', name: 'Ethereum', symbol: 'ETH' },
    { id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC' },
    { id: 'solana', name: 'Solana', symbol: 'SOL' },
    { id: 'polygon', name: 'Polygon', symbol: 'MATIC' },
    { id: 'bsc', name: 'BNB Smart Chain', symbol: 'BNB' },
    { id: 'arbitrum', name: 'Arbitrum One', symbol: 'ETH' },
    { id: 'other', name: 'Other / Custom', symbol: '' },
  ];

  function populateNetworks(selectId) {
    var sel = $(selectId); if (!sel) return;
    sel.innerHTML = NETWORKS.map(function (n) {
      return '<option value="' + n.id + '">' + esc(n.name) + '</option>';
    }).join('');
  }

  function networkSymbol(netId) {
    var n = NETWORKS.find(function (x) { return x.id === netId; });
    return n ? n.symbol : '';
  }

  function networkName(netId) {
    var n = NETWORKS.find(function (x) { return x.id === netId; });
    return n ? n.name : netId;
  }

  /* ============================================================
     GENERATE MODAL
     ============================================================ */
  function openGenerateModal(prefill) {
    if (!TrackingAPI.isAuthed()) { openLoginModal(); return; }
    // reset fields
    $('tkLabel').value = (prefill && prefill.label) || '';
    $('tkAmount').value = (prefill && prefill.amount) || '';
    $('tkSymbol').value = (prefill && prefill.symbol) || '';
    populateNetworks('tkNetwork');
    if (prefill && prefill.network) $('tkNetwork').value = prefill.network;
    else $('tkNetwork').value = 'ethereum';
    $('tkFrom').value = (prefill && prefill.from) || '';
    $('tkTo').value = (prefill && prefill.to) || '';
    $('tkTxHash').value = (prefill && prefill.txHash) || '';
    $('tkExplorer').value = (prefill && prefill.explorer) || '';
    $('tkMemo').value = (prefill && prefill.memo) || '';
    $('tkStatus').value = (prefill && prefill.status) || 'pending';
    $('tkPin').value = '';
    $('tkExpiry').value = '';
    // auto-fill symbol when network changes
    var onNet = function () {
      var sym = networkSymbol($('tkNetwork').value);
      if (sym && !$('tkSymbol').value) $('tkSymbol').value = sym;
    };
    $('tkNetwork').onchange = onNet;
    onNet();
    openModal('trackingGenModal');
  }
  window.Tracking = window.Tracking || {};
  window.Tracking.openGenerateModal = openGenerateModal;

  /* Called from the Track view "Create tracking link" button */
  window.Tracking.createFromCurrentTx = function () {
    if (!TrackingAPI.isAuthed()) { openLoginModal(); return; }
    // read current tracker form / state
    var prefill = {};
    try {
      var params = new URLSearchParams(window.location.search);
      var chain = params.get('chain') || (window.__chaintrackState && window.__chaintrackState.selectedChain) || 'ethereum';
      prefill.network = chain;
      prefill.txHash = (params.get('tx') || ($('trackTxHash') && $('trackTxHash').value) || '').trim();
      prefill.amount = (params.get('amount') || ($('trackAmount') && $('trackAmount').value) || '').trim();
      prefill.from = (params.get('from') || ($('trackFrom') && $('trackFrom').value) || '').trim();
      prefill.to = (params.get('to') || ($('trackTo') && $('trackTo').value) || '').trim();
      prefill.memo = (params.get('note') || ($('trackNote') && $('trackNote').value) || '').trim();
      var cfg = window.BlockchainConfig && window.BlockchainConfig[chain];
      if (cfg) {
        prefill.symbol = cfg.symbol;
        if (prefill.txHash) prefill.explorer = cfg.explorerUrl + prefill.txHash;
      }
    } catch (e) {}
    openGenerateModal(prefill);
  };

  async function createTracking() {
    var btn = $('tkCreateBtn'); btn.disabled = true; btn.textContent = 'Creating…';
    try {
      var netId = $('tkNetwork').value;
      var payload = {
        label: $('tkLabel').value.trim(),
        amount: $('tkAmount').value.trim(),
        symbol: $('tkSymbol').value.trim() || networkSymbol(netId),
        network: networkName(netId),
        from_addr: $('tkFrom').value.trim(),
        to_addr: $('tkTo').value.trim(),
        tx_hash: $('tkTxHash').value.trim(),
        explorer: $('tkExplorer').value.trim(),
        memo: $('tkMemo').value.trim(),
        status: $('tkStatus').value,
        pin: $('tkPin').value.trim() || undefined,
      };
      var expiry = $('tkExpiry').value;
      if (expiry) {
        var t = new Date(expiry).getTime() / 1000;
        if (t > 0) payload.expires_at = t;
      }
      var data = await TrackingAPI.create(payload);
      closeModal('trackingGenModal');
      // show result modal
      $('tkResultUrl').value = data.url;
      $('tkResultUrl').dataset.token = data.token;
      // QR
      try {
        if (typeof ChainTrackQR !== 'undefined') {
          var qr = new ChainTrackQR(data.url);
          $('tkResultQr').innerHTML = qr.createImgTag(5, 2);
        }
      } catch (e) {}
      openModal('trackingResultModal');
      loadDashboard();
      toast('Tracking link created!', 'success');
    } catch (e) {
      if (e.status === 401) { closeModal('trackingGenModal'); openLoginModal(); }
      else toast(e.message || 'Failed to create', 'error');
    }
    btn.disabled = false; btn.textContent = '🔗 Generate Tracking Link';
  }
  window.Tracking.createTracking = createTracking;

  window.Tracking.copyResultUrl = function () {
    var v = $('tkResultUrl').value;
    navigator.clipboard.writeText(v).then(function () {
      toast('Link copied!', 'success');
      var b = $('tkResultCopy'); if (b) { b.textContent = '✓ Copied'; setTimeout(function () { b.textContent = '📋 Copy'; }, 1800); }
    });
  };
  window.Tracking.openResultUrl = function () {
    var v = $('tkResultUrl').value;
    if (v) window.open(v, '_blank');
  };
  window.Tracking.closeResultModal = function () { closeModal('trackingResultModal'); };

  /* ============================================================
     DASHBOARD
     ============================================================ */
  async function loadDashboard() {
    if (!TrackingAPI.isAuthed()) { renderDashboardAuth(); return; }
    var wrap = $('trackingDashboardList');
    if (!wrap) return;
    wrap.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-secondary)">Loading tracking links…</div>';
    try {
      var list = await TrackingAPI.list();
      renderDashboard(list);
    } catch (e) {
      if (e.status === 401) { renderDashboardAuth(); }
      else wrap.innerHTML = '<div style="text-align:center;padding:30px;color:var(--accent-red)">Failed to load: ' + esc(e.message) + '</div>';
    }
  }
  window.Tracking.loadDashboard = loadDashboard;

  function renderDashboardAuth() {
    var wrap = $('trackingDashboardList');
    if (!wrap) return;
    wrap.innerHTML = '<div class="clh-empty">' +
      '<div class="clh-empty-icon">🔐</div>' +
      '<div class="clh-empty-title">Login required</div>' +
      '<p>Log in to the tracking backend to create and manage tracking links.</p>' +
      '<button class="btn btn-primary" style="margin-top:14px" onclick="Tracking.openLoginModal()">🔑 Log In</button>' +
      '</div>';
  }

  function renderDashboard(list) {
    var wrap = $('trackingDashboardList');
    if (!wrap) return;
    // summary header
    var total = list.length;
    var views = list.reduce(function (a, t) { return a + (t.view_count || 0); }, 0);
    var opened = list.filter(function (t) { return (t.view_count || 0) > 0; }).length;

    if (total === 0) {
      wrap.innerHTML = '<div class="clh-empty">' +
        '<div class="clh-empty-icon">📍</div>' +
        '<div class="clh-empty-title">No tracking links yet</div>' +
        '<p>Generate a tracking link to share transaction progress with anyone.</p>' +
        '<button class="btn btn-primary" style="margin-top:14px" onclick="Tracking.openGenerateModal()">🔗 Generate Tracking Link</button>' +
        '</div>';
      return;
    }

    var html = '<div class="clh-stats">' +
      '<div class="clh-stat"><div class="clh-stat-v">' + total + '</div><div class="clh-stat-l">Links</div></div>' +
      '<div class="clh-stat"><div class="clh-stat-v">' + views + '</div><div class="clh-stat-l">Total Views</div></div>' +
      '<div class="clh-stat"><div class="clh-stat-v">' + opened + '</div><div class="clh-stat-l">Opened</div></div>' +
      '</div>';

    html += '<div class="clh-actions">' +
      '<button class="btn btn-primary" onclick="Tracking.openGenerateModal()">➕ New Tracking Link</button>' +
      '<button class="btn btn-secondary" onclick="Tracking.exportData()">⬇️ Export JSON</button>' +
      '</div>';

    html += '<div class="clh-table-wrap"><table class="clh-table"><thead><tr>' +
      '<th>Label / Network</th><th>Amount</th><th>Status</th><th>Views</th><th>Last Opened</th><th>Actions</th>' +
      '</tr></thead><tbody>';

    list.forEach(function (t) {
      var m = STATUS_META[t.status] || STATUS_META.pending;
      var statusOpts = TRACK_STATUSES.map(function (s) {
        return '<option value="' + s + '"' + (s === t.status ? ' selected' : '') + '>' + (STATUS_META[s].icon || '') + ' ' + STATUS_META[s].label + '</option>';
      }).join('');
      var openedCls = (t.view_count > 0) ? '' : 'clh-dim';
      html += '<tr data-id="' + t.id + '">' +
        '<td><div class="clh-cell-label">' + esc(t.label || 'Untitled') + '</div><div class="clh-cell-sub">' + esc(t.network || '—') + (t.has_pin ? ' 🔐' : '') + (t.expires_at ? ' ⏰' : '') + '</div></td>' +
        '<td>' + esc(t.amount || '—') + (t.symbol ? ' <span class="clh-sym">' + esc(t.symbol) + '</span>' : '') + '</td>' +
        '<td><select class="clh-status-select" data-id="' + t.id + '" onchange="Tracking.changeStatus(' + t.id + ', this.value)" style="color:' + m.color + ';border-color:' + m.color + '44">' + statusOpts + '</select></td>' +
        '<td class="' + openedCls + '"><strong>' + (t.view_count || 0) + '</strong>' + ((t.view_count || 0) > 0 ? ' 👁️' : '') + '</td>' +
        '<td class="clh-cell-time ' + openedCls + '">' + fmtTime(t.last_viewed) + '</td>' +
        '<td class="clh-cell-actions">' +
          '<button class="clh-mini-btn" title="Copy link" onclick="Tracking.copyLink(' + t.id + ')">📋</button>' +
          '<button class="clh-mini-btn" title="Open public page" onclick="Tracking.openLink(' + t.id + ')">↗️</button>' +
          '<button class="clh-mini-btn" title="Details" onclick="Tracking.showDetail(' + t.id + ')">ℹ️</button>' +
          '<button class="clh-mini-btn clh-danger" title="Delete" onclick="Tracking.deleteLink(' + t.id + ')">🗑️</button>' +
        '</td>' +
      '</tr>';
    });
    html += '</tbody></table></div>';

    wrap.innerHTML = html;
  }

  /* ---------- Row actions ---------- */
  var _cache = {};
  async function refreshCache() {
    try { _cache = {}; var list = await TrackingAPI.list(); list.forEach(function (t) { _cache[t.id] = t; }); } catch (e) {}
  }

  window.Tracking.changeStatus = async function (id, status) {
    try {
      await TrackingAPI.update(id, { status: status });
      toast('Status updated to ' + (STATUS_META[status] ? STATUS_META[status].label : status), 'success');
    } catch (e) {
      if (e.status === 401) { openLoginModal(); return; }
      toast(e.message || 'Update failed', 'error');
      loadDashboard();
    }
  };

  window.Tracking.copyLink = async function (id) {
    try {
      var t = _cache[id];
      if (!t) { var list = await TrackingAPI.list(); t = list.find(function (x) { return x.id === id; }); }
      if (t && t.url) {
        navigator.clipboard.writeText(t.url).then(function () { toast('Link copied!', 'success'); });
      } else if (t && t.token) {
        navigator.clipboard.writeText(apiBase() + '/track.html?t=' + t.token).then(function () { toast('Link copied!', 'success'); });
      }
    } catch (e) { toast('Could not copy', 'error'); }
  };

  window.Tracking.openLink = async function (id) {
    try {
      var t = _cache[id];
      if (!t) { var list = await TrackingAPI.list(); t = list.find(function (x) { return x.id === id; }); }
      var url = (t && t.url) || (apiBase() + '/track.html?t=' + (t && t.token));
      if (url) window.open(url, '_blank');
    } catch (e) {}
  };

  window.Tracking.deleteLink = async function (id) {
    if (!confirm('Delete this tracking link? The public page will stop working.')) return;
    try {
      await TrackingAPI.remove(id);
      toast('Deleted', 'success');
      loadDashboard();
    } catch (e) {
      if (e.status === 401) { openLoginModal(); return; }
      toast(e.message || 'Delete failed', 'error');
    }
  };

  window.Tracking.showDetail = async function (id) {
    try {
      var t = await TrackingAPI.get(id);
      // header
      var m = STATUS_META[t.status] || STATUS_META.pending;
      $('tkDetailTitle').textContent = t.label || 'Untitled';
      $('tkDetailStatus').textContent = m.icon + ' ' + m.label;
      $('tkDetailStatus').style.color = m.color;
      $('tkDetailUrl').value = t.url || (apiBase() + '/track.html?t=' + t.token);

      // history timeline
      var histHtml = '';
      if (t.history && t.history.length) {
        histHtml = t.history.map(function (h) {
          var hm = STATUS_META[h.status] || { icon: '•', label: h.status };
          return '<div class="clh-hist-item"><span class="clh-hist-dot" style="color:' + (hm.color || '#888') + '">' + hm.icon + '</span>' +
            '<div class="clh-hist-content"><div class="clh-hist-status">' + esc(hm.label) + (h.note ? ' — <span class="clh-hist-note">' + esc(h.note) + '</span>' : '') + '</div>' +
            '<div class="clh-hist-time">' + fmtTime(h.ts) + '</div></div></div>';
        }).join('');
      } else {
        histHtml = '<div class="clh-empty-mini">No history yet.</div>';
      }
      $('tkDetailHistory').innerHTML = histHtml;

      // views
      var viewsHtml = '';
      if (t.views && t.views.length) {
        viewsHtml = '<div class="clh-views-count">' + t.views.length + ' view' + (t.views.length > 1 ? 's' : '') + ' total</div>';
        viewsHtml += t.views.slice(0, 20).map(function (v) {
          return '<div class="clh-view-item"><span class="clh-view-time">' + fmtTime(v.viewed_at) + '</span>' +
            '<span class="clh-view-ip">' + esc(v.ip || '—') + '</span>' +
            '<span class="clh-view-ua" title="' + esc(v.user_agent) + '">' + esc((v.user_agent || '').slice(0, 50)) + '</span></div>';
        }).join('');
        if (t.views.length > 20) viewsHtml += '<div class="clh-views-more">+' + (t.views.length - 20) + ' more…</div>';
      } else {
        viewsHtml = '<div class="clh-empty-mini">No views yet — the link hasn\'t been opened.</div>';
      }
      $('tkDetailViews').innerHTML = viewsHtml;

      openModal('trackingDetailModal');
    } catch (e) {
      if (e.status === 401) { openLoginModal(); return; }
      toast(e.message || 'Failed to load details', 'error');
    }
  };
  window.Tracking.closeDetailModal = function () { closeModal('trackingDetailModal'); };
  window.Tracking.copyDetailUrl = function () {
    var v = $('tkDetailUrl').value;
    navigator.clipboard.writeText(v).then(function () { toast('Link copied!', 'success'); });
  };

  window.Tracking.exportData = async function () {
    try {
      var data = await TrackingAPI.exportAll();
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = 'chainlink-tracking-export.json'; a.click();
      URL.revokeObjectURL(url);
      toast('Exported!', 'success');
    } catch (e) {
      if (e.status === 401) { openLoginModal(); return; }
      toast(e.message || 'Export failed', 'error');
    }
  };

  /* ============================================================
     LOGIN MODAL
     ============================================================ */
  function openLoginModal() {
    $('tkLoginPin').value = '';
    $('tkLoginError').textContent = '';
    openModal('trackingLoginModal');
    setTimeout(function () { var i = $('tkLoginPin'); if (i) i.focus(); }, 100);
  }
  window.Tracking.openLoginModal = openLoginModal;
  window.Tracking.closeLoginModal = function () { closeModal('trackingLoginModal'); };

  window.Tracking.doLogin = async function () {
    var pin = $('tkLoginPin').value.trim();
    if (!pin) { $('tkLoginError').textContent = 'Enter PIN'; return; }
    var btn = $('tkLoginBtn'); btn.disabled = true; btn.textContent = 'Logging in…';
    try {
      await TrackingAPI.login(pin);
      closeModal('trackingLoginModal');
      toast('Logged in to tracking backend!', 'success');
      loadDashboard();
    } catch (e) {
      $('tkLoginError').textContent = e.message || 'Login failed';
    }
    btn.disabled = false; btn.textContent = '🔑 Log In';
  };

  /* Change PIN modal */
  window.Tracking.openChangePinModal = function () {
    if (!TrackingAPI.isAuthed()) { openLoginModal(); return; }
    $('tkCurPin').value = ''; $('tkNewPin').value = ''; $('tkNewPin2').value = '';
    $('tkPinError').textContent = '';
    openModal('trackingPinModal');
  };
  window.Tracking.closePinModal = function () { closeModal('trackingPinModal'); };
  window.Tracking.doChangePin = async function () {
    var cur = $('tkCurPin').value.trim();
    var np = $('tkNewPin').value.trim();
    var np2 = $('tkNewPin2').value.trim();
    if (!cur || !np) { $('tkPinError').textContent = 'Fill all fields'; return; }
    if (np !== np2) { $('tkPinError').textContent = 'New PINs do not match'; return; }
    if (!/^\d{4,8}$/.test(np)) { $('tkPinError').textContent = 'PIN must be 4-8 digits'; return; }
    var btn = $('tkPinSaveBtn'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await TrackingAPI.changePin(cur, np);
      closeModal('trackingPinModal');
      toast('PIN changed!', 'success');
    } catch (e) {
      $('tkPinError').textContent = e.message || 'Failed';
    }
    btn.disabled = false; btn.textContent = '💾 Save';
  };

  window.Tracking.logoutTracking = function () {
    TrackingAPI.logout();
    toast('Logged out of tracking backend', 'success');
    loadDashboard();
  };

  /* Expose refreshCache for dashboard load */
  window.Tracking.refreshCache = refreshCache;

  console.log('[Tracking] tracking.js loaded');
})();
