/* ===== ChainTrack App — Main Controller ===== */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const state = {
    view: 'generate',
    selectedChain: 'ethereum',
    deferredPrompt: null,
    currentTrackData: null,
    trackTimer: null,
    lastTrackStatus: null,
    auditLog: [],
  };

  const blockchains = [
    { id: 'ethereum', name: 'Ethereum', icon: '⟠' },
    { id: 'bitcoin', name: 'Bitcoin', icon: '₿' },
    { id: 'solana', name: 'Solana', icon: '◎' },
    { id: 'polygon', name: 'Polygon', icon: '🟣' },
    { id: 'bsc', name: 'BNB Chain', icon: '🟡' },
    { id: 'arbitrum', name: 'Arbitrum', icon: '🔷' },
  ];

  /* ===== Init ===== */
  function init() {
    registerSW();
    setupNav();
    setupGenerateForm();
    setupTrackForm();
    setupSettings();
    checkInstallPrompt();
    loadTheme();
    handleDeepLink();
    renderBlockchainGrids();
  }

  /* ===== Service Worker ===== */
  /* The hub shell (hub.js) registers the unified service worker once.
     We keep this as a no-op to avoid duplicate registrations. */
  function registerSW() {}

  /* ===== Theme ===== */
  function loadTheme() {
    const s = window.Store.getSettings();
    const isLight = s.theme === 'light';
    if (isLight) {
      document.body.classList.add('light-mode');
      var mod = document.getElementById('module-tracker');
      if (mod) mod.classList.add('light-mode');
    }
    const btn = $('#themeToggle');
    if (btn) btn.textContent = isLight ? '🌙' : '☀️';
  }
  function toggleTheme() {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    // Mirror the class onto the tracker module element so the scoped
    // .tracker-module.light-mode CSS rules apply inside the hub shell.
    var mod = document.getElementById('module-tracker');
    if (mod) mod.classList.toggle('light-mode', isLight);
    window.Store.saveSettings({ theme: isLight ? 'light' : 'dark' });
    $('#themeToggle').textContent = isLight ? '🌙' : '☀️';
  }

  /* ===== Install prompt ===== */
  /* The hub shell (hub.js) centrally handles beforeinstallprompt and
     wires the shared #installBanner / #installBtn / #installDismiss.
     We keep this as a no-op here to avoid duplicate listeners. */
  function checkInstallPrompt() {}

  /* ===== Navigation ===== */
  function setupNav() {
    $$('.nav-item').forEach(item => {
      item.addEventListener('click', () => switchView(item.dataset.view));
    });
    $('#themeToggle').addEventListener('click', toggleTheme);
  }

  function switchView(view) {
    state.view = view;
    $$('.view').forEach(v => v.classList.remove('active'));
    $('#view-' + view).classList.add('active');
    $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === view));
    window.scrollTo(0, 0);
    if (view === 'history') renderHistory();
    if (view === 'addresses') renderAddressBook();
    if (view === 'tracking' && window.Tracking && typeof window.Tracking.loadDashboard === 'function') {
      try { window.Tracking.loadDashboard(); } catch (e) { console.warn('Tracking loadDashboard failed', e); }
    }
  }
  window.chaintrackSwitchView = switchView;

  /* ===== Blockchain grids ===== */
  function renderBlockchainGrids() {
    ['genBlockchain', 'trackBlockchain'].forEach(id => {
      const grid = $('#' + id);
      if (!grid) return;
      grid.innerHTML = '';
      blockchains.forEach(bc => {
        const el = document.createElement('div');
        el.className = 'blockchain-option' + (bc.id === state.selectedChain ? ' active' : '');
        el.dataset.id = bc.id;
        el.innerHTML = `<div class="bc-icon">${bc.icon}</div><div class="bc-name">${bc.name}</div>`;
        el.addEventListener('click', () => {
          $$('#' + id + ' .blockchain-option').forEach(o => o.classList.remove('active'));
          el.classList.add('active');
          state.selectedChain = bc.id;
          // sync both grids
          ['genBlockchain', 'trackBlockchain'].forEach(gid => {
            $$('#' + gid + ' .blockchain-option').forEach(o => o.classList.toggle('active', o.dataset.id === bc.id));
          });
        });
        grid.appendChild(el);
      });
    });
  }

  /* ===== Generate View ===== */
  function setupGenerateForm() {
    $('#genBtn').addEventListener('click', () => {
      const txHash = $('#genTxHash').value.trim();
      const amount = $('#genAmount').value.trim();
      const from = $('#genFrom').value.trim();
      const to = $('#genTo').value.trim();
      const note = $('#genNote').value.trim();

      if (!txHash) { showToast('Please enter a transaction hash', 'error'); $('#genTxHash').focus(); return; }

      const params = new URLSearchParams();
      params.set('chain', state.selectedChain);
      params.set('tx', txHash);
      if (amount) params.set('amount', amount);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (note) params.set('note', note);

      const baseUrl = window.location.origin + window.location.pathname.replace('index.html', '');
      const url = baseUrl + 'index.html?action=track&' + params.toString();

      $('#genResultUrl').textContent = url;
      $('#genOpenLink').href = url;
      $('#genResult').classList.add('visible');

      // Generate QR
      try {
        const qr = new ChainTrackQR(url);
        $('#genQr').innerHTML = qr.createImgTag(5, 2);
        $('#genQrWrap').classList.add('visible');
      } catch (e) { console.warn('QR failed:', e); }

      // Save to history
      const config = window.BlockchainConfig[state.selectedChain];
      window.Store.saveTransaction({
        txHash, chain: state.selectedChain, chainName: config.name,
        amount: amount || '', from, to, note,
        status: 'pending', statusLabel: 'Pending',
      });

      $('#genResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('Tracking link generated & saved!', 'success');
    });

    $('#genCopy').addEventListener('click', () => copyText($('#genResultUrl').textContent, 'genCopy'));
    $('#genShare').addEventListener('click', () => shareLink($('#genResultUrl').textContent));
  }

  /* ===== Track View ===== */
  function setupTrackForm() {
    $('#trackBtn').addEventListener('click', () => {
      const txHash = $('#trackTxHash').value.trim();
      if (!txHash) { showToast('Enter a transaction hash', 'error'); return; }
      startTracking(txHash, state.selectedChain, $('#trackAmount').value.trim(), $('#trackFrom').value.trim(), $('#trackTo').value.trim(), $('#trackNote').value.trim());
    });
  }

  function handleDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'track' || params.get('tx')) {
      const chain = params.get('chain') || 'ethereum';
      const tx = params.get('tx') || '';
      const amount = params.get('amount') || '';
      const from = params.get('from') || '';
      const to = params.get('to') || '';
      const note = params.get('note') || '';
      if (tx) {
        state.selectedChain = chain;
        switchView('track');
        $('#trackTxHash').value = tx;
        if (amount) $('#trackAmount').value = amount;
        if (from) $('#trackFrom').value = from;
        if (to) $('#trackTo').value = to;
        if (note) $('#trackNote').value = note;
        startTracking(tx, chain, amount, from, to, note);
      }
    } else if (action === 'history') {
      switchView('history');
    } else if (action === 'generate') {
      switchView('generate');
    }
  }

  function startTracking(txHash, chain, userAmount, userFrom, userTo, note) {
    if (state.trackTimer) clearInterval(state.trackTimer);
    state.auditLog = [];
    state.lastTrackStatus = null;
    $('#trackLoading').classList.remove('hidden');
    $('#trackError').classList.add('hidden');
    $('#trackContent').classList.add('hidden');
    switchView('track');
    const config = window.BlockchainConfig[chain];
    // Render static info immediately
    $('#trackTxHashVal').textContent = window.shortenAddress(txHash);
    $('#trackTxHashVal').title = txHash;
    $('#trackNetworkVal').textContent = config.name;
    $('#trackExplorerName').textContent = config.explorerName;
    $('#trackExplorerLink').href = config.explorerUrl + txHash;
    if (userAmount) $('#trackAmountVal').textContent = userAmount + ' ' + config.symbol;
    if (userFrom) { $('#trackFromAddr').textContent = window.shortenAddress(userFrom); $('#trackFromAddr').title = userFrom; $('#trackFromLink').href = config.addressUrl + userFrom; $('#trackFromLink').style.display = 'inline'; }
    if (userTo) { $('#trackToAddr').textContent = window.shortenAddress(userTo); $('#trackToAddr').title = userTo; $('#trackToLink').href = config.addressUrl + userTo; $('#trackToLink').style.display = 'inline'; }
    if (note) { $('#trackNoteRow').classList.remove('hidden'); $('#trackNoteVal').textContent = note; }

    addAuditLog('Tracking started for ' + window.shortenAddress(txHash));
    fetchAndUpdate(txHash, chain, userAmount, userFrom, userTo, note);
    state.trackTimer = setInterval(() => fetchAndUpdate(txHash, chain, userAmount, userFrom, userTo, note), 15000);
  }

  async function fetchAndUpdate(txHash, chain, userAmount, userFrom, userTo, note) {
    try {
      const result = await window.fetchTransactionStatus(chain, txHash);
      updateTrackUI(result, txHash, chain, userAmount, userFrom, userTo, note);
      $('#trackLastUpdate').textContent = new Date().toLocaleTimeString();
      // Save updated status to history
      if (result.found) {
        const config = window.BlockchainConfig[chain];
        const si = window.getStatusInfo(result.status);
        window.Store.saveTransaction({
          txHash, chain, chainName: config.name,
          amount: userAmount || (result.value && result.value !== '0' ? parseFloat(result.value).toFixed(6) : ''),
          from: userFrom || result.from || '', to: userTo || result.to || '',
          note, status: result.status, statusLabel: si.label,
          blockNumber: result.blockNumber, confirmations: result.confirmations,
          sources: result.sources, auditLog: state.auditLog,
        });
      }
    } catch (e) {
      $('#trackLastUpdate').textContent = 'Error — retrying...';
    }
  }

  function updateTrackUI(result, txHash, chain, userAmount, userFrom, userTo, note) {
    $('#trackLoading').classList.add('hidden');
    $('#trackError').classList.add('hidden');

    if (!result.found) {
      $('#trackError').classList.remove('hidden');
      $('#trackErrorMsg').textContent = result.message;
      if (state.trackTimer) { clearInterval(state.trackTimer); state.trackTimer = null; }
      return;
    }

    $('#trackContent').classList.remove('hidden');
    const config = window.BlockchainConfig[chain];
    const si = window.getStatusInfo(result.status);

    // Audit log on status change
    if (state.lastTrackStatus !== result.status) {
      addAuditLog(`Status changed: ${state.lastTrackStatus || '—'} → ${result.status} (${si.label})`);
      state.lastTrackStatus = result.status;
      if (result.status === 'success') addAuditLog('✅ Transaction FULLY CONFIRMED — deposited & irreversible');
      if (result.status === 'failed') addAuditLog('❌ Transaction FAILED — funds NOT transferred');
    }

    // Status badge
    const badge = $('#trackStatusBadge');
    badge.className = 'tx-status-badge ' + si.class;
    $('#trackStatusText').textContent = si.label;

    // Verified badge (multi-source)
    if (result.sources && result.sources.length >= 1) {
      $('#trackVerified').classList.remove('hidden');
      $('#trackVerifiedSources').textContent = result.sources.length + ' source' + (result.sources.length > 1 ? 's' : '');
    }

    // Progress ring
    const ring = $('#trackProgressRing');
    ring.className = 'progress-ring ' + si.class;
    const revolving = (result.status === 'pending' || result.status === 'confirming');
    ring.classList.toggle('revolving', revolving);
    $('#trackDashedRing').style.display = revolving ? 'block' : 'none';
    const circ = 427;
    let pct = si.percent;
    if (result.status === 'confirming' && config.requiredConfirms) {
      pct = Math.min(95, Math.round(((result.confirmations || 0) / config.requiredConfirms) * 100));
    }
    $('#trackRingProgress').style.strokeDashoffset = circ - (pct / 100) * circ;
    $('#trackRingPercent').textContent = pct + '%';
    $('#trackRingLabel').textContent = si.label;

    $('#trackStatusMsg').textContent = result.message || '';
    if (result.estimatedTime && revolving) {
      $('#trackEta').textContent = '⏱ Est. ' + result.estimatedTime;
      $('#trackEta').classList.remove('hidden');
    } else { $('#trackEta').classList.add('hidden'); }

    // Wallet addresses
    if (result.from && result.from !== 'Unknown' && result.from !== 'Pending' && !userFrom) {
      $('#trackFromAddr').textContent = window.shortenAddress(result.from);
      $('#trackFromAddr').title = result.from;
      $('#trackFromLink').href = config.addressUrl + result.from;
      $('#trackFromLink').style.display = 'inline';
    }
    if (result.to && result.to !== 'Unknown' && result.to !== 'Pending' && !userTo) {
      $('#trackToAddr').textContent = window.shortenAddress(result.to);
      $('#trackToAddr').title = result.to;
      $('#trackToLink').href = config.addressUrl + result.to;
      $('#trackToLink').style.display = 'inline';
    }

    // Amount + USD
    if (result.value && result.value !== '0' && !userAmount) {
      const v = parseFloat(result.value);
      $('#trackAmountVal').textContent = (v < 1 ? v.toFixed(6) : v.toFixed(4)) + ' ' + config.symbol;
    }
    // Fetch USD price
    if (config.coingeckoId && (result.value || userAmount)) {
      window.getTokenPrice(config.coingeckoId).then(price => {
        if (price) {
          const amt = userAmount ? parseFloat(userAmount) : (result.value ? parseFloat(result.value) : 0);
          if (amt > 0) {
            $('#trackUsdVal').textContent = '≈ $' + (amt * price).toLocaleString(undefined, { maximumFractionDigits: 2 });
            $('#trackUsdVal').classList.remove('hidden');
          }
        }
      });
    }

    // Detail tiles
    $('#trackBlockVal').textContent = result.blockNumber ? '#' + result.blockNumber.toLocaleString() : 'Not mined';
    if (result.gasUsed) { $('#trackGasRow').classList.remove('hidden'); $('#trackGasVal').textContent = result.gasUsed.toLocaleString(); }
    else $('#trackGasRow').classList.add('hidden');
    if (result.gasPrice) { $('#trackGasPriceRow').classList.remove('hidden'); $('#trackGasPriceVal').textContent = result.gasPrice; }
    else $('#trackGasPriceRow').classList.add('hidden');
    if (result.txFee) { $('#trackTxFeeRow').classList.remove('hidden'); $('#trackTxFeeVal').textContent = result.txFee + ' ' + config.symbol; }
    else $('#trackTxFeeRow').classList.add('hidden');
    if (result.nonce !== null && result.nonce !== undefined) { $('#trackNonceRow').classList.remove('hidden'); $('#trackNonceVal').textContent = result.nonce; }
    else $('#trackNonceRow').classList.add('hidden');
    if (result.fee) { $('#trackFeeRow').classList.remove('hidden'); $('#trackFeeVal').textContent = result.fee; }
    else $('#trackFeeRow').classList.add('hidden');

    // Confirmations bar
    const req = config.requiredConfirms;
    const confs = result.confirmations || 0;
    if (result.status === 'pending') {
      $('#trackConfText').textContent = '0 / ' + req + ' (in mempool)';
      $('#trackConfFill').style.width = '0%';
    } else if (result.status === 'success' || result.status === 'confirming') {
      const dc = Math.min(confs, req);
      $('#trackConfText').textContent = dc + ' / ' + req;
      $('#trackConfFill').style.width = Math.min(100, (dc / req) * 100) + '%';
    } else {
      $('#trackConfText').textContent = '— (failed)';
      $('#trackConfFill').style.width = '0%';
    }

    // Timeline
    renderTimeline(result, config);

    // Audit log
    renderAuditLog();

    // Stop refreshing on terminal
    if ((result.status === 'success' || result.status === 'failed')) {
      if (state.trackTimer) { clearInterval(state.trackTimer); state.trackTimer = null; $('#trackRefreshInd').innerHTML = '✅ Finalized — live updates stopped.'; }
      // Send notification
      if ('Notification' in window && Notification.permission === 'granted' && state.lastTrackStatus === result.status) {
        new Notification('ChainTrack: Transaction ' + si.label, { body: result.message, icon: 'icons/icon-192.png' });
      }
    }
  }

  function renderTimeline(result, config) {
    const items = [];
    items.push({ icon: '📨', class: 'done', title: 'Transaction Submitted', time: 'Broadcast to ' + config.name + ' network' });
    if (result.status === 'pending') {
      items.push({ icon: '⏳', class: 'active', title: 'In Mempool — Pending', time: 'Waiting for validator/miner' });
    } else if (result.status !== 'unknown') {
      items.push({ icon: '✅', class: 'done', title: 'Picked up from Mempool', time: 'Included in a block' });
    }
    if (result.status === 'confirming') {
      items.push({ icon: '🔄', class: 'active', title: 'Confirming on Network', time: (result.confirmations || 0) + ' / ' + config.requiredConfirms + ' confirmations' });
    } else if (result.status === 'success' || result.status === 'failed') {
      items.push({ icon: '✅', class: 'done', title: 'Mined & Confirmed', time: 'Block #' + (result.blockNumber || '—') });
    }
    if (result.status === 'success') {
      items.push({ icon: '🎉', class: 'done', title: 'Deposited — Complete', time: 'Funds received & irreversible' });
    } else if (result.status === 'failed') {
      items.push({ icon: '❌', class: 'done', title: 'Transaction Failed', time: 'Funds were NOT transferred' });
    } else if (result.status === 'pending' || result.status === 'confirming') {
      items.push({ icon: '⏳', class: 'pending', title: 'Awaiting Final Confirmation', time: 'Once confirmed → deposited' });
    }
    $('#trackTimeline').innerHTML = items.map(i => `
      <div class="timeline-item"><div class="timeline-icon ${i.class}">${i.icon}</div>
      <div class="timeline-content"><div class="timeline-title">${i.title}</div><div class="timeline-time">${i.time}</div></div></div>
    `).join('');
  }

  function addAuditLog(text) {
    state.auditLog.push({ time: new Date().toISOString(), text });
  }
  function renderAuditLog() {
    if (state.auditLog.length === 0) { $('#trackAudit').classList.add('hidden'); return; }
    $('#trackAudit').classList.remove('hidden');
    $('#trackAuditLog').innerHTML = state.auditLog.slice().reverse().map(a => `
      <div class="audit-entry"><span class="audit-time">${new Date(a.time).toLocaleTimeString()}</span><span class="audit-text">${a.text}</span></div>
    `).join('');
  }

  /* ===== Proof Export ===== */
  window.exportProof = function () {
    const params = new URLSearchParams(window.location.search);
    const txHash = params.get('tx') || $('#trackTxHash').value.trim();
    const chain = params.get('chain') || state.selectedChain;
    if (!txHash) { showToast('No transaction loaded', 'error'); return; }
    const config = window.BlockchainConfig[chain];
    const html = buildProofHTML(txHash, chain, config);
    const w = window.open('', '_blank');
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 500);
  };

  window.copyProof = function () {
    const params = new URLSearchParams(window.location.search);
    const txHash = params.get('tx') || $('#trackTxHash').value.trim();
    const chain = params.get('chain') || state.selectedChain;
    const config = window.BlockchainConfig[chain];
    const result = state.currentTrackData;
    const text = buildProofText(txHash, chain, config, result);
    navigator.clipboard.writeText(text).then(() => showToast('Proof copied to clipboard!', 'success'));
  };

  window.shareProof = async function () {
    const url = window.location.href;
    const title = 'ChainTrack — Transaction Proof';
    if (navigator.share) {
      try { await navigator.share({ title, text: 'Track this blockchain transaction live:', url }); } catch (e) {}
    } else {
      copyText(url, null);
      showToast('Link copied — paste anywhere to share!', 'success');
    }
  };

  function buildProofText(txHash, chain, config, result) {
    let t = '═══════════════════════════════════\n';
    t += '  CHAINTRACK — TRANSACTION PROOF\n';
    t += '═══════════════════════════════════\n\n';
    t += 'Generated: ' + new Date().toISOString() + '\n';
    t += 'Network: ' + config.name + ' (' + config.symbol + ')\n';
    t += 'TX Hash: ' + txHash + '\n';
    t += 'Explorer: ' + config.explorerUrl + txHash + '\n';
    if (result) {
      t += 'Status: ' + window.getStatusInfo(result.status).label + '\n';
      if (result.from) t += 'From: ' + result.from + '\n';
      if (result.to) t += 'To: ' + result.to + '\n';
      if (result.value) t += 'Amount: ' + result.value + ' ' + config.symbol + '\n';
      if (result.blockNumber) t += 'Block: #' + result.blockNumber + '\n';
      if (result.confirmations) t += 'Confirmations: ' + result.confirmations + '/' + config.requiredConfirms + '\n';
      if (result.gasUsed) t += 'Gas Used: ' + result.gasUsed + '\n';
      if (result.sources) t += 'Verified by: ' + result.sources.join(', ') + '\n';
    }
    t += '\n--- AUDIT LOG ---\n';
    state.auditLog.forEach(a => t += '[' + a.time + '] ' + a.text + '\n');
    t += '\nVerify independently at: ' + config.explorerUrl + txHash + '\n';
    return t;
  }

  function buildProofHTML(txHash, chain, config) {
    const result = state.currentTrackData || {};
    const si = window.getStatusInfo(result.status || 'pending');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Transaction Proof — ${txHash.slice(0,16)}...</title>
    <style>
      body{font-family:Arial,sans-serif;max-width:680px;margin:40px auto;padding:20px;color:#1a1a2e;background:#fff;}
      .header{text-align:center;border-bottom:3px solid #3b82f6;padding-bottom:20px;margin-bottom:24px;}
      .header h1{color:#3b82f6;font-size:24px;margin:0 0 4px;}
      .header p{color:#666;font-size:13px;margin:0;}
      .stamp{display:inline-block;padding:10px 20px;border:3px solid ${si.color};color:${si.color};font-weight:bold;border-radius:8px;margin:16px 0;font-size:18px;}
      .detail{margin:8px 0;padding:10px;background:#f8fafc;border-radius:8px;font-size:14px;}
      .detail strong{display:inline-block;min-width:140px;color:#475569;}
      .detail span{font-family:Courier New,monospace;word-break:break-all;}
      .audit{margin-top:20px;}
      .audit h3{font-size:15px;border-bottom:1px solid #ddd;padding-bottom:6px;}
      .audit-entry{font-size:12px;padding:4px 0;border-bottom:1px solid #eee;font-family:Courier New,monospace;}
      .footer{margin-top:24px;text-align:center;font-size:11px;color:#999;border-top:1px solid #eee;padding-top:12px;}
      @media print{body{margin:10px;}}
    </style></head><body>
    <div class="header"><h1>🔗 ChainTrack Transaction Proof</h1><p>Indisputable blockchain transaction record</p></div>
    <div style="text-align:center"><div class="stamp">${si.icon} ${si.label.toUpperCase()}</div></div>
    <div class="detail"><strong>Generated:</strong> <span>${new Date().toISOString()}</span></div>
    <div class="detail"><strong>Network:</strong> <span>${config.name} (${config.symbol})</span></div>
    <div class="detail"><strong>Transaction Hash:</strong> <span>${txHash}</span></div>
    ${result.from ? `<div class="detail"><strong>From (Sender):</strong> <span>${result.from}</span></div>` : ''}
    ${result.to ? `<div class="detail"><strong>To (Receiver):</strong> <span>${result.to}</span></div>` : ''}
    ${result.value && result.value !== '0' ? `<div class="detail"><strong>Amount:</strong> <span>${result.value} ${config.symbol}</span></div>` : ''}
    ${result.blockNumber ? `<div class="detail"><strong>Block:</strong> <span>#${result.blockNumber}</span></div>` : ''}
    ${result.confirmations ? `<div class="detail"><strong>Confirmations:</strong> <span>${result.confirmations} / ${config.requiredConfirms}</span></div>` : ''}
    ${result.gasUsed ? `<div class="detail"><strong>Gas Used:</strong> <span>${result.gasUsed}</span></div>` : ''}
    ${result.sources && result.sources.length ? `<div class="detail"><strong>Verified By:</strong> <span>${result.sources.join(', ')}</span></div>` : ''}
    <div class="detail"><strong>Explorer Link:</strong> <span>${config.explorerUrl}${txHash}</span></div>
    <div class="audit"><h3>📋 Audit Log</h3>
    ${state.auditLog.map(a => `<div class="audit-entry">[${a.time}] ${a.text}</div>`).join('')}
    </div>
    <div class="footer">This proof was generated by ChainTrack on ${new Date().toLocaleString()}.<br>Verify independently at ${config.explorerUrl}${txHash}</div>
    </body></html>`;
  }

  /* ===== History View ===== */
  function renderHistory() {
    const txs = window.Store.getTransactions();
    const list = $('#txList');
    if (txs.length === 0) {
      list.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-title">No transactions yet</div><p>Generate a tracking link to save transactions here.</p></div>`;
      return;
    }
    list.innerHTML = txs.slice().reverse().map(t => {
      const si = window.getStatusInfo(t.status);
      const config = window.BlockchainConfig[t.chain];
      return `<div class="tx-list-item" onclick="window.openTrack('${t.txHash}','${t.chain}','${t.amount||''}','${t.from||''}','${t.to||''}','${(t.note||'').replace(/'/g,"\\'")}')">
        <div class="tx-icon ${t.status}">${si.icon}</div>
        <div class="tx-info">
          <div class="tx-chain">${config ? config.icon : ''} ${t.chainName || t.chain} <span style="color:${si.color};font-size:11px">${si.label}</span></div>
          <div class="tx-hash">${window.shortenAddress(t.txHash)}</div>
        </div>
        <div class="tx-amount">
          <div class="tx-amount-value">${t.amount || '—'}</div>
          <div class="tx-amount-status" style="color:${si.color}">${si.label}</div>
        </div>
      </div>`;
    }).join('');
  }

  window.openTrack = function (txHash, chain, amount, from, to, note) {
    state.selectedChain = chain;
    $('#trackTxHash').value = txHash;
    $('#trackAmount').value = amount;
    $('#trackFrom').value = from;
    $('#trackTo').value = to;
    $('#trackNote').value = note;
    startTracking(txHash, chain, amount, from, to, note);
  };

  window.deleteTx = function (txHash, chain) {
    if (confirm('Delete this transaction from history?')) {
      window.Store.deleteTransaction(txHash, chain);
      renderHistory();
      showToast('Deleted', 'success');
    }
  };

  /* ===== Address Book ===== */
  function renderAddressBook() {
    const book = window.Store.getAddressBook();
    const list = $('#addrList');
    if (book.length === 0) {
      list.innerHTML = `<div class="empty-state"><div class="empty-icon">📇</div><div class="empty-title">No saved addresses</div><p>Add frequently used wallets for quick access.</p></div>`;
      return;
    }
    list.innerHTML = book.map(a => {
      const config = window.BlockchainConfig[a.chain];
      return `<div class="tx-list-item">
        <div class="tx-icon" style="background:rgba(59,130,246,0.15)">${config ? config.icon : '🔗'}</div>
        <div class="tx-info">
          <div class="tx-chain">${a.label}</div>
          <div class="tx-hash">${window.shortenAddress(a.address)}</div>
        </div>
        <div class="tx-amount">
          <button class="action-btn" style="min-width:60px;padding:6px 10px" onclick="copyAddr('${a.address}')">📋</button>
          <button class="action-btn" style="min-width:60px;padding:6px 10px;margin-top:4px" onclick="window.Store.deleteAddress('${a.address}','${a.chain}');window.chaintrackSwitchView('addresses');">🗑️</button>
        </div>
      </div>`;
    }).join('');
  }
  window.copyAddr = function (addr) { copyText(addr, null); showToast('Address copied!', 'success'); };

  window.saveAddress = function () {
    const label = $('#addrLabel').value.trim();
    const address = $('#addrAddress').value.trim();
    const chain = state.selectedChain;
    if (!label || !address) { showToast('Enter label and address', 'error'); return; }
    window.Store.saveAddress({ label, address, chain });
    $('#addrLabel').value = ''; $('#addrAddress').value = '';
    renderAddressBook();
    showToast('Address saved!', 'success');
  };

  /* ===== Settings ===== */
  function setupSettings() {
    $('#settingsTheme').addEventListener('click', toggleTheme);
    $('#settingsNotif').addEventListener('click', () => {
      if ('Notification' in window) {
        Notification.requestPermission().then(p => {
          showToast(p === 'granted' ? 'Notifications enabled!' : 'Notifications not enabled', p === 'granted' ? 'success' : 'error');
        });
      }
    });
    $('#settingsClearData').addEventListener('click', () => {
      if (confirm('Clear ALL saved transactions and addresses? This cannot be undone.')) {
        localStorage.removeItem('chaintrack_txs');
        localStorage.removeItem('chaintrack_addressbook');
        showToast('All data cleared', 'success');
        renderHistory(); renderAddressBook();
      }
    });
    $('#settingsExport').addEventListener('click', () => {
      const data = { transactions: window.Store.getTransactions(), addresses: window.Store.getAddressBook(), exportedAt: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'chaintrack-export.json'; a.click();
      URL.revokeObjectURL(url);
      showToast('Data exported!', 'success');
    });
  }

  /* ===== Helpers ===== */
  function copyText(text, btnId) {
    navigator.clipboard.writeText(text).then(() => {
      if (btnId) { const b = $('#' + btnId); b.textContent = '✓ Copied!'; b.classList.add('copied'); setTimeout(() => { b.textContent = '📋 Copy'; b.classList.remove('copied'); }, 2000); }
      showToast('Copied!', 'success');
    });
  }
  async function shareLink(url) {
    if (navigator.share) {
      try { await navigator.share({ title: 'ChainTrack — Track my transaction', text: 'Track this blockchain transaction live:', url }); } catch (e) {}
    } else {
      copyText(url, null); showToast('Link copied — paste anywhere to share!', 'success');
    }
  }
  function showToast(msg, type) {
    const t = $('#toast');
    t.textContent = (type === 'success' ? '✅ ' : type === 'error' ? '⚠️ ' : '') + msg;
    t.style.borderColor = type === 'error' ? 'var(--accent-red)' : 'var(--accent-green)';
    t.classList.add('visible');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('visible'), 2500);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
