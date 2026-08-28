/* ============================================================
   auth.js — Authentication & Biometric Login
   Implements:
     - PIN-based authentication (fallback for all devices)
     - WebAuthn biometric authentication (Face ID / Touch ID / fingerprint)
     - Session management via sessionStorage
     - Account registration, login, logout, reset
   
   All credentials are stored locally on the device.
   Nothing is ever sent to a server.
   ============================================================ */

(function () {
  'use strict';

  /* ---- Storage keys ---- */
  const AUTH_KEY = 'wla-auth-data';       // stores hashed PIN + WebAuthn credential ID
  const SESSION_KEY = 'wla-auth-session'; // stores session token + expiry
  const SESSION_DURATION = 1000 * 60 * 60 * 24 * 7; // 7 days

  /* ---- Utility: hash a PIN using SubtleCrypto (SHA-256) ---- */
  async function hashPin(pin) {
    const enc = new TextEncoder();
    const data = enc.encode('wla-salt::' + pin);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /* ---- Utility: base64url encode/decode for WebAuthn ---- */
  function bufToB64url(buf) {
    const bytes = new Uint8Array(buf);
    let str = '';
    bytes.forEach((b) => (str += String.fromCharCode(b)));
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlToBuf(b64url) {
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  /* ---- Check if an account exists ---- */
  function getAuthData() {
    try {
      return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function hasAccount() {
    return getAuthData() !== null;
  }

  /* ---- Check if WebAuthn is available on this device ---- */
  function webAuthnAvailable() {
    return (
      typeof window !== 'undefined' &&
      window.PublicKeyCredential !== undefined &&
      typeof window.PublicKeyCredential !== 'undefined'
    );
  }

  function platformAuthenticatorAvailable() {
    if (!webAuthnAvailable()) return Promise.resolve(false);
    if (!PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
      return Promise.resolve(false);
    }
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  }

  /* ---- Session management ---- */
  function createSession() {
    const session = {
      token: bufToB64url(crypto.getRandomValues(new Uint8Array(32))),
      createdAt: Date.now(),
      expiresAt: Date.now() + SESSION_DURATION,
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function getSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (!s) return null;
      if (Date.now() > s.expiresAt) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return s;
    } catch (e) {
      return null;
    }
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  /* ---- Show/hide the auth screen vs app content ---- */
  function showAuthScreen() {
    const auth = document.getElementById('authScreen');
    const app = document.getElementById('appContent');
    if (auth) auth.style.display = 'flex';
    if (app) app.style.display = 'none';
    const fab = document.getElementById('logoutFab');
    if (fab) fab.style.display = 'none';
  }

  function showApp() {
    const auth = document.getElementById('authScreen');
    const app = document.getElementById('appContent');
    if (auth) auth.style.display = 'none';
    if (app) app.style.display = 'block';
    const fab = document.getElementById('logoutFab');
    if (fab) fab.style.display = 'flex';

    // Initialize the main app if it has an init function
    if (typeof window.initApp === 'function') {
      window.initApp();
    }
  }

  /* ---- Initialize auth UI on page load ---- */
  function initAuth() {
    // If already has a valid session, skip login
    if (getSession()) {
      showApp();
      return;
    }

    showAuthScreen();

    if (hasAccount()) {
      // Existing user — show login form
      document.getElementById('authRegisterForm').style.display = 'none';
      document.getElementById('authLoginForm').style.display = 'block';
      document.getElementById('authSubtitle').textContent = 'Welcome back — log in to continue';

      // Show/hide biometric button based on availability
      platformAuthenticatorAvailable().then((available) => {
        const bioBtn = document.getElementById('btnBiometricLogin');
        const data = getAuthData();
        if (bioBtn) {
          if (available && data && data.credentialId) {
            bioBtn.style.display = 'flex';
          } else {
            bioBtn.style.display = 'none';
          }
        }
      });
    } else {
      // New user — show registration form
      document.getElementById('authRegisterForm').style.display = 'block';
      document.getElementById('authLoginForm').style.display = 'none';
      document.getElementById('authSubtitle').textContent = 'Create your secure account to get started';

      // Check if biometrics are available and update checkbox label
      platformAuthenticatorAvailable().then((available) => {
        const cb = document.getElementById('regBiometric');
        const cbLabel = cb.parentElement;
        if (!available) {
          cb.checked = false;
          cb.disabled = true;
          cbLabel.style.opacity = '0.5';
          cbLabel.querySelector('span').textContent =
            'Biometric login not available on this device';
        }
      });
    }
  }

  /* ---- Registration: create account with PIN + optional biometric ---- */
  async function authRegister() {
    const pin = (document.getElementById('regPin').value || '').trim();
    const pinConfirm = (document.getElementById('regPinConfirm').value || '').trim();
    const wantBiometric = document.getElementById('regBiometric').checked;

    if (!pin || pin.length < 4) {
      showToast('PIN must be at least 4 digits', true);
      return;
    }
    if (!/^\d+$/.test(pin)) {
      showToast('PIN must contain only digits', true);
      return;
    }
    if (pin !== pinConfirm) {
      showToast('PINs do not match', true);
      return;
    }

    const pinHash = await hashPin(pin);
    const authData = {
      pinHash: pinHash,
      createdAt: new Date().toISOString(),
      credentialId: null,
    };

    // If biometric is requested and available, create a WebAuthn credential
    if (wantBiometric) {
      const available = await platformAuthenticatorAvailable();
      if (available && webAuthnAvailable()) {
        try {
          const challenge = crypto.getRandomValues(new Uint8Array(32));
          const userId = crypto.getRandomValues(new Uint8Array(16));

          const credential = await navigator.credentials.create({
            publicKey: {
              challenge: challenge,
              rp: {
                name: 'Wallet Link Generator',
              },
              user: {
                id: userId,
                name: 'user',
                displayName: 'Wallet Link User',
              },
              pubKeyCredParams: [
                { type: 'public-key', alg: -7 },   // ES256
                { type: 'public-key', alg: -257 }, // RS256
              ],
              authenticatorSelection: {
                authenticatorAttachment: 'platform',
                userVerification: 'required',
                residentKey: 'preferred',
              },
              timeout: 60000,
              attestation: 'none',
            },
          });

          authData.credentialId = bufToB64url(credential.rawId);
          showToast('✅ Biometric login enabled!');
        } catch (e) {
          console.warn('WebAuthn registration failed:', e);
          showToast('Biometric setup was skipped — PIN login still works', true);
          // Continue with PIN-only registration
        }
      } else {
        showToast('Biometrics not available — continuing with PIN only', true);
      }
    }

    localStorage.setItem(AUTH_KEY, JSON.stringify(authData));
    createSession();
    showToast('✅ Account created! Welcome.');
    showApp();
  }

  /* ---- Login with PIN ---- */
  async function authPinLogin() {
    const pin = (document.getElementById('loginPin').value || '').trim();
    if (!pin) {
      showToast('Please enter your PIN', true);
      return;
    }

    const data = getAuthData();
    if (!data) {
      showToast('No account found. Please create one.', true);
      return;
    }

    const pinHash = await hashPin(pin);
    if (pinHash === data.pinHash) {
      createSession();
      showToast('✅ Logged in!');
      document.getElementById('loginPin').value = '';
      showApp();
    } else {
      showToast('Incorrect PIN. Try again.', true);
    }
  }

  /* ---- Login with biometrics (WebAuthn) ---- */
  async function authBiometricLogin() {
    const data = getAuthData();
    if (!data || !data.credentialId) {
      showToast('Biometric login not set up. Use your PIN.', true);
      return;
    }

    if (!webAuthnAvailable()) {
      showToast('Biometrics not supported on this browser', true);
      return;
    }

    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const allowCredentials = [
        {
          type: 'public-key',
          id: b64urlToBuf(data.credentialId),
          transports: ['internal'],
        },
      ];

      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: challenge,
          allowCredentials: allowCredentials,
          userVerification: 'required',
          timeout: 60000,
        },
      });

      // If we got here, the biometric verification succeeded
      createSession();
      showToast('✅ Unlocked with biometrics!');
      showApp();
    } catch (e) {
      console.warn('Biometric login failed:', e);
      if (e.name === 'NotAllowedError') {
        showToast('Biometric verification was cancelled', true);
      } else {
        showToast('Biometric login failed. Use your PIN.', true);
      }
    }
  }

  /* ---- Logout ---- */
  function authLogout() {
    if (confirm('Log out? You will need to log in again to access your links.')) {
      clearSession();
      showToast('Logged out.');
      // Reload to reset the UI cleanly
      window.location.reload();
    }
  }

  /* ---- Show reset form ---- */
  function authShowReset() {
    document.getElementById('authLoginForm').style.display = 'none';
    document.getElementById('authResetForm').style.display = 'block';
  }

  function authBackToLogin() {
    document.getElementById('authResetForm').style.display = 'none';
    document.getElementById('authLoginForm').style.display = 'block';
  }

  /* ---- Reset: delete auth data so user can re-register ---- */
  function authConfirmReset() {
    localStorage.removeItem(AUTH_KEY);
    clearSession();
    showToast('Account reset. Create a new one.');
    // Show registration form
    document.getElementById('authResetForm').style.display = 'none';
    document.getElementById('authLoginForm').style.display = 'none';
    document.getElementById('authRegisterForm').style.display = 'block';
    document.getElementById('authSubtitle').textContent = 'Create your secure account to get started';
    // Reset biometric checkbox state
    platformAuthenticatorAvailable().then((available) => {
      const cb = document.getElementById('regBiometric');
      const cbLabel = cb.parentElement;
      if (available) {
        cb.checked = true;
        cb.disabled = false;
        cbLabel.style.opacity = '1';
        cbLabel.querySelector('span').textContent =
          'Enable biometric login (Face ID / Touch ID)';
      }
    });
  }

  /* ---- Expose functions globally ---- */
  window.authRegister = authRegister;
  window.authPinLogin = authPinLogin;
  window.authBiometricLogin = authBiometricLogin;
  window.authLogout = authLogout;
  window.authShowReset = authShowReset;
  window.authBackToLogin = authBackToLogin;
  window.authConfirmReset = authConfirmReset;
  window.initAuth = initAuth;
  window.getSession = getSession;

  /* ---- Auto-initialize on DOM ready ---- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuth);
  } else {
    initAuth();
  }
})();
