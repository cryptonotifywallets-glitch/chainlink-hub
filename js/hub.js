/* ============================================================
   ChainLink Hub — Shell Controller
   Coordinates the two independent modules:
     1. Wallet Link Generator (linkgen)
     2. Transaction Tracker (ChainTrack / tracker)

   Responsibilities:
     - Module switching (hub tabs)
     - Unified service-worker registration (single, idempotent)
     - window.initApp hook called by auth.js showApp() after login
     - Deep-link routing (?action=track / ?tx=  -> tracker module)
     - Shared install-prompt coordination
     - Guard against double initialization
   ============================================================ */

(function () {
  'use strict';

  /* ---------- State ---------- */
  var HubState = {
    currentModule: 'linkgen',     // active module id
    appInitialized: false,        // has initApp() run yet?
    swRegistered: false,          // has the SW been registered?
    deferredPrompt: null          // beforeinstallprompt event
  };

  /* ---------- Tiny helpers (private) ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ============================================================
     MODULE SWITCHING
     ============================================================ */
  window.switchHubModule = function (module) {
    if (!module) return;
    HubState.currentModule = module;

    // Toggle tab buttons
    $all('.hub-tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.getAttribute('data-module') === module);
    });

    // Toggle module containers
    $all('.hub-module').forEach(function (mod) {
      mod.classList.toggle('active', mod.id === ('module-' + module));
    });

    // Module-specific post-activation hooks
    if (module === 'tracker' && typeof window.chaintrackSwitchView === 'function') {
      // Ensure the tracker is on a valid view; do not force a view change
      // (the tracker manages its own internal view state)
    }

    // Persist the last-active module so a refresh restores it
    try { sessionStorage.setItem('hub-active-module', module); } catch (e) {}

    // Scroll to top of the newly-shown module for a clean transition
    var target = document.getElementById('module-' + module);
    if (target) target.scrollTop = 0;
    window.scrollTo(0, 0);
  };

  /* ============================================================
     UNIFIED SERVICE WORKER (registered once for the whole PWA)
     ============================================================ */
  function registerServiceWorker() {
    if (HubState.swRegistered) return;
    if (!('serviceWorker' in navigator)) return;
    HubState.swRegistered = true;
    navigator.serviceWorker.register('sw.js')
      .then(function (reg) {
        console.log('[Hub] Service Worker registered:', reg.scope);
      })
      .catch(function (err) {
        console.warn('[Hub] Service Worker registration failed:', err);
      });
  }

  /* ============================================================
     SHARED INSTALL PROMPT
     Both modules listen for beforeinstallprompt; we capture it
     centrally and wire up the tracker's existing banner (which
     lives in index.html). The linkgen banner auto-skips if an
     #installBanner element already exists, so there is no
     duplication.
     ============================================================ */
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    HubState.deferredPrompt = e;

    var banner = document.getElementById('installBanner');
    if (banner) {
      banner.classList.add('visible');
      var btn = document.getElementById('installBtn');
      if (btn && !btn.dataset.hubWired) {
        btn.dataset.hubWired = '1';
        btn.addEventListener('click', async function () {
          if (HubState.deferredPrompt) {
            HubState.deferredPrompt.prompt();
            await HubState.deferredPrompt.userChoice;
            HubState.deferredPrompt = null;
            banner.classList.remove('visible');
          }
        });
      }
      var dismiss = document.getElementById('installDismiss');
      if (dismiss && !dismiss.dataset.hubWired) {
        dismiss.dataset.hubWired = '1';
        dismiss.addEventListener('click', function () {
          banner.classList.remove('visible');
        });
      }
    }
  });

  window.addEventListener('appinstalled', function () {
    HubState.deferredPrompt = null;
    var banner = document.getElementById('installBanner');
    if (banner) banner.classList.remove('visible');
    console.log('[Hub] PWA installed');
  });

  /* ============================================================
     window.initApp — called by auth.js showApp() after login.
     Initializes BOTH modules in their correct order and
     re-applies deep-link routing now that the UI is visible.
     ============================================================ */
  window.initApp = function () {
    if (HubState.appInitialized) return;
    HubState.appInitialized = true;

    // 1) Register the shared service worker once.
    registerServiceWorker();

    // 2) Initialize the Wallet Link Generator module.
    //    linkgen.js uses global functions; guard each call.
    try {
      if (typeof window.renderChainPills === 'function') window.renderChainPills();
      if (typeof window.populateBatchChainSelect === 'function') window.populateBatchChainSelect();
      if (typeof window.selectChain === 'function') window.selectChain('ethereum');
      if (typeof window.renderSavedLinks === 'function') window.renderSavedLinks();
      if (typeof window.updateEmbed === 'function') window.updateEmbed();
    } catch (e) {
      console.warn('[Hub] Linkgen init error:', e);
    }

    // 3) Initialize the Transaction Tracker module.
    //    tracker.js is an IIFE that already ran init() on
    //    DOMContentLoaded, but that happened behind the auth
    //    screen. We re-run its setup-safe pieces via the exposed
    //    switchView so the tracker is in a known good state.
    try {
      if (typeof window.chaintrackSwitchView === 'function') {
        window.chaintrackSwitchView('generate');
      }
    } catch (e) {
      console.warn('[Hub] Tracker init error:', e);
    }

    // 4) Deep-link routing — decide which module to show first.
    applyDeepLinkRouting();

    // 5) If no deep link requested, restore last-active module.
    if (!hasTrackerDeepLink()) {
      var saved = null;
      try { saved = sessionStorage.getItem('hub-active-module'); } catch (e) {}
      if (saved === 'tracker' || saved === 'linkgen') {
        window.switchHubModule(saved);
      } else {
        window.switchHubModule('linkgen');
      }
    }
  };

  /* ============================================================
     DEEP-LINK ROUTING
     Tracker deep links use:  ?action=track&chain=...&tx=...
     Also accepts a bare ?tx=... parameter.
     If present, switch to the tracker module and (re)trigger its
     deep-link handler so the tx auto-loads.
     ============================================================ */
  function hasTrackerDeepLink() {
    var params = new URLSearchParams(window.location.search);
    return params.get('action') === 'track' || params.get('action') === 'history' ||
           params.get('action') === 'generate' || !!params.get('tx');
  }

  function applyDeepLinkRouting() {
    if (!hasTrackerDeepLink()) return;
    // Switch to the tracker module first
    window.switchHubModule('tracker');
    // Re-trigger the tracker's own deep-link handler if exposed.
    // tracker.js exposes chaintrackSwitchView; the actual deep-link
    // parse happens inside its init()'s handleDeepLink(). Since init
    // already ran (DOMContentLoaded), we re-run routing by switching
    // to the track view and re-applying the URL params to the form.
    try {
      var params = new URLSearchParams(window.location.search);
      var tx = params.get('tx') || '';
      var chain = params.get('chain') || 'ethereum';
      var amount = params.get('amount') || '';
      var fromW = params.get('from') || '';
      var toW = params.get('to') || '';
      var note = params.get('note') || '';
      if (tx && typeof window.chaintrackSwitchView === 'function') {
        window.chaintrackSwitchView('track');
        var trackInput = document.getElementById('trackTxHash');
        if (trackInput) trackInput.value = tx;
        var amt = document.getElementById('trackAmount'); if (amt && amount) amt.value = amount;
        var f  = document.getElementById('trackFrom');    if (f  && fromW) f.value = fromW;
        var t  = document.getElementById('trackTo');      if (t  && toW) t.value = toW;
        var n  = document.getElementById('trackNote');    if (n  && note) n.value = note;
        // Trigger live tracking via the exposed openTrack if available
        if (typeof window.openTrack === 'function') {
          window.openTrack(tx, chain, amount, fromW, toW, note);
        }
      } else if (params.get('action') === 'history' && typeof window.chaintrackSwitchView === 'function') {
        window.chaintrackSwitchView('history');
      } else if (params.get('action') === 'generate' && typeof window.chaintrackSwitchView === 'function') {
        window.chaintrackSwitchView('generate');
      }
    } catch (e) {
      console.warn('[Hub] Deep-link routing error:', e);
    }
  }

  /* ============================================================
     KEYBOARD: number keys 1/2 switch modules (desktop convenience)
     ============================================================ */
  document.addEventListener('keydown', function (e) {
    // Only when the app content is visible (post-auth)
    var app = document.getElementById('appContent');
    if (!app || app.style.display === 'none') return;
    // Ignore if user is typing in an input/textarea
    var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === '1') window.switchHubModule('linkgen');
    else if (e.key === '2') window.switchHubModule('tracker');
  });

  /* ============================================================
     EARLY SW REGISTRATION
     Register the service worker as early as possible (even before
     auth) so offline caching kicks in immediately. This is safe
     because register() is idempotent.
     ============================================================ */
  registerServiceWorker();

  console.log('[Hub] hub.js loaded — awaiting auth / initApp()');
})();
