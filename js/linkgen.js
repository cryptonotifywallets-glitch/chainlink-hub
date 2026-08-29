/* ============================================================
   Universal Wallet Link Generator — Application Logic
   Implements: EIP-681, Solana Pay, BIP-21, TON, TronLink,
               Litecoin, Venmo, Cash App, PayPal
   ============================================================ */

/* ----------------------------------------------------------
   CHAIN DEFINITIONS
   Each chain has: id, name, emoji, color, nativeToken, decimals,
   tokens[], addressPlaceholder, and a generator function.
   ---------------------------------------------------------- */

const CHAINS = {

  /* ===== EVM / Ethereum-compatible (EIP-681) ===== */
  ethereum: {
    name: 'Ethereum', emoji: '🟦', color: '#627eea',
    scheme: 'ethereum', chainId: 1, native: 'ETH', nativeDecimals: 18,
    addressPlaceholder: '0x... or vitalik.eth (ENS)',
    tokens: [
      { symbol: 'ETH',  name: 'Ether',     address: null, decimals: 18 },
      { symbol: 'USDC', name: 'USD Coin',  address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
      { symbol: 'USDT', name: 'Tether',    address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
      { symbol: 'DAI',  name: 'Dai',       address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
      { symbol: 'WBTC', name: 'Wrapped BTC', address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', decimals: 8 },
      { symbol: 'LINK', name: 'Chainlink', address: '0x514910771AF9Ca656af840dff83E8264EcF986CA', decimals: 18 },
    ],
    type: 'evm',
  },
  polygon: {
    name: 'Polygon', emoji: '🟪', color: '#8247e5',
    scheme: 'ethereum', chainId: 137, native: 'MATIC', nativeDecimals: 18,
    addressPlaceholder: '0x... (Polygon address)',
    tokens: [
      { symbol: 'MATIC', name: 'Polygon',   address: null, decimals: 18 },
      { symbol: 'USDC',  name: 'USD Coin',  address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6 },
      { symbol: 'USDT',  name: 'Tether',    address: '0xc2132D05D31c914a87C6611C10748AEb04B8e2E5', decimals: 6 },
      { symbol: 'DAI',   name: 'Dai',       address: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', decimals: 18 },
    ],
    type: 'evm',
  },
  bsc: {
    name: 'BNB Chain', emoji: '🟡', color: '#f0b90b',
    scheme: 'ethereum', chainId: 56, native: 'BNB', nativeDecimals: 18,
    addressPlaceholder: '0x... (BSC address)',
    tokens: [
      { symbol: 'BNB',  name: 'BNB',       address: null, decimals: 18 },
      { symbol: 'USDT', name: 'Tether',    address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
      { symbol: 'USDC', name: 'USD Coin',  address: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', decimals: 18 },
      { symbol: 'BUSD', name: 'Binance USD', address: '0xe9e7CEA3DedcA5984780Bafc599bD69ACd087D56', decimals: 18 },
    ],
    type: 'evm',
  },
  arbitrum: {
    name: 'Arbitrum', emoji: '🔷', color: '#28a0f0',
    scheme: 'ethereum', chainId: 42161, native: 'ETH', nativeDecimals: 18,
    addressPlaceholder: '0x... (Arbitrum address)',
    tokens: [
      { symbol: 'ETH',  name: 'Ether',     address: null, decimals: 18 },
      { symbol: 'USDC', name: 'USD Coin',  address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
      { symbol: 'USDT', name: 'Tether',    address: '0xFd086bC7CD5C481DCC9C85bE478A1C0b69FCbb9B', decimals: 6 },
      { symbol: 'ARB',  name: 'Arbitrum',  address: '0x912CE59144191C1204E64559FE8253a0e49E6548', decimals: 18 },
    ],
    type: 'evm',
  },
  optimism: {
    name: 'Optimism', emoji: '🔵', color: '#ff0420',
    scheme: 'ethereum', chainId: 10, native: 'ETH', nativeDecimals: 18,
    addressPlaceholder: '0x... (Optimism address)',
    tokens: [
      { symbol: 'ETH',  name: 'Ether',     address: null, decimals: 18 },
      { symbol: 'USDC', name: 'USD Coin',  address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
      { symbol: 'USDT', name: 'Tether',    address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58558', decimals: 6 },
      { symbol: 'OP',   name: 'Optimism',  address: '0x4200000000000000000000000000000000000042', decimals: 18 },
    ],
    type: 'evm',
  },
  base: {
    name: 'Base', emoji: '🟦', color: '#0052ff',
    scheme: 'ethereum', chainId: 8453, native: 'ETH', nativeDecimals: 18,
    addressPlaceholder: '0x... (Base address)',
    tokens: [
      { symbol: 'ETH',  name: 'Ether',     address: null, decimals: 18 },
      { symbol: 'USDC', name: 'USD Coin',  address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
      { symbol: 'DAI',  name: 'Dai',       address: '0x50c5725949A6EC0A9806752f6584f9A1f92f6c32', decimals: 18 },
    ],
    type: 'evm',
  },
  avalanche: {
    name: 'Avalanche', emoji: '🔺', color: '#e84142',
    scheme: 'ethereum', chainId: 43114, native: 'AVAX', nativeDecimals: 18,
    addressPlaceholder: '0x... (Avalanche C-Chain address)',
    tokens: [
      { symbol: 'AVAX', name: 'Avalanche', address: null, decimals: 18 },
      { symbol: 'USDC', name: 'USD Coin',  address: '0xB97EF9Ef8734C71904D8002F14b6F54447675842', decimals: 6 },
      { symbol: 'USDT', name: 'Tether',    address: '0x9702230A8Ea53601f5cD2dc00fDBc4d4CdC6d197', decimals: 6 },
    ],
    type: 'evm',
  },

  /* ===== Solana (Solana Pay) ===== */
  solana: {
    name: 'Solana', emoji: '◎', color: '#14f195',
    scheme: 'solana', native: 'SOL', nativeDecimals: 9,
    addressPlaceholder: 'Base58 public key (e.g. 7xKXt...)',
    tokens: [
      { symbol: 'SOL',   name: 'Solana',    mint: null, decimals: 9 },
      { symbol: 'USDC',  name: 'USD Coin',  mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6 },
      { symbol: 'USDT',  name: 'Tether',    mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkYqMcEMLiZw6FQ2K', decimals: 6 },
    ],
    type: 'solana',
  },

  /* ===== Bitcoin (BIP-21) ===== */
  bitcoin: {
    name: 'Bitcoin', emoji: '₿', color: '#f7931a',
    scheme: 'bitcoin', native: 'BTC', nativeDecimals: 8,
    addressPlaceholder: 'bc1q... or 1... or 3...',
    tokens: [{ symbol: 'BTC', name: 'Bitcoin', decimals: 8 }],
    type: 'bitcoin',
  },

  /* ===== Litecoin (BIP-21 style) ===== */
  litecoin: {
    name: 'Litecoin', emoji: 'Ł', color: '#345d9d',
    scheme: 'litecoin', native: 'LTC', nativeDecimals: 8,
    addressPlaceholder: 'ltc1... or L... or M...',
    tokens: [{ symbol: 'LTC', name: 'Litecoin', decimals: 8 }],
    type: 'bitcoin',
  },

  /* ===== TON ===== */
  ton: {
    name: 'TON', emoji: '💎', color: '#0098ea',
    scheme: 'ton', native: 'TON', nativeDecimals: 9,
    addressPlaceholder: 'UQ... or EQ... (TON address)',
    tokens: [
      { symbol: 'TON',  name: 'Toncoin',   jetton: null, decimals: 9 },
      { symbol: 'USDT', name: 'Tether USD', jetton: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs', decimals: 6 },
    ],
    type: 'ton',
  },

  /* ===== Tron ===== */
  tron: {
    name: 'Tron', emoji: '🔺', color: '#ff060a',
    scheme: 'tron', native: 'TRX', nativeDecimals: 6,
    addressPlaceholder: 'T... (Base58 Tron address)',
    tokens: [
      { symbol: 'TRX',  name: 'Tron',       contract: null, decimals: 6 },
      { symbol: 'USDT', name: 'Tether USD', contract: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', decimals: 6 },
      { symbol: 'USDC', name: 'USD Coin',   contract: 'TEkxiTehnzSmSe2XqrBj4w32RUNEG66qz1', decimals: 6 },
    ],
    type: 'tron',
  },

  /* ===== Payment Apps ===== */
  venmo: {
    name: 'Venmo', emoji: '💚', color: '#3d95ce',
    addressPlaceholder: '@username (Venmo handle)',
    tokens: [{ symbol: 'USD', name: 'US Dollar', decimals: 2 }],
    type: 'venmo',
  },
  cashapp: {
    name: 'Cash App', emoji: '💵', color: '#00d632',
    addressPlaceholder: '$cashtag (Cash App tag)',
    tokens: [{ symbol: 'USD', name: 'US Dollar', decimals: 2 }],
    type: 'cashapp',
  },
  paypal: {
    name: 'PayPal', emoji: '💳', color: '#0070ba',
    addressPlaceholder: 'email@example.com or @username',
    tokens: [{ symbol: 'USD', name: 'US Dollar', decimals: 2 }],
    type: 'paypal',
  },
};

/* ----------------------------------------------------------
   STATE
   ---------------------------------------------------------- */
let currentChain = 'ethereum';
let currentToken = null;   // selected token object
let lastGeneratedLink = '';   // the clickable shareable receiver URL
let lastRawDeepLink = '';     // the raw deep-link URI (ethereum:, solana:, etc.)
let qrInstance = null;

/* ----------------------------------------------------------
   INIT
   ---------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  renderChainPills();
  populateBatchChainSelect();
  selectChain('ethereum');
  renderSavedLinks();
  updateEmbed();

  // NOTE: Service worker registration and the beforeinstallprompt
  // handler are managed centrally by hub.js for the unified PWA,
  // so they are intentionally NOT registered here to avoid duplicates.
});

/* ---- PWA Install Banner ---- */
function showInstallBanner(deferredPrompt) {
  // Avoid duplicate banners
  if (document.getElementById('installBanner')) return;
  if (sessionStorage.getItem('wla-install-dismissed')) return;

  const banner = document.createElement('div');
  banner.id = 'installBanner';
  banner.style.cssText = `
    position: fixed; bottom: 80px; right: 20px; z-index: 1000;
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 14px; padding: 16px 20px; max-width: 320px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.4); display: flex; gap: 12px; align-items: center;
    animation: authFadeIn 0.3s ease;
  `;
  banner.innerHTML = `
    <span style="font-size:28px;">📲</span>
    <div style="flex:1;">
      <div style="font-weight:700;font-size:14px;color:var(--text-primary);">Add to Home Screen</div>
      <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">Install this app for quick access</div>
    </div>
    <button id="installBtn" style="background:var(--gradient-crypto);color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:13px;">Install</button>
    <button id="installDismiss" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:18px;">×</button>
  `;
  document.body.appendChild(banner);

  document.getElementById('installBtn').onclick = async () => {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      showToast('✅ App installed!');
    }
    banner.remove();
    deferredPrompt = null;
  };

  document.getElementById('installDismiss').onclick = () => {
    banner.remove();
    sessionStorage.setItem('wla-install-dismissed', '1');
  };
}

/* ----------------------------------------------------------
   CHAIN PILLS RENDERING
   ---------------------------------------------------------- */
function renderChainPills() {
  const container = document.getElementById('chainPills');
  container.innerHTML = '';
  Object.entries(CHAINS).forEach(([id, chain]) => {
    const pill = document.createElement('div');
    pill.className = 'chain-pill';
    pill.dataset.chain = id;
    pill.style.setProperty('--chain-color', chain.color);
    pill.innerHTML = `<span class="chain-emoji">${chain.emoji}</span> ${chain.name}`;
    pill.onclick = () => selectChain(id);
    container.appendChild(pill);
  });
}

function selectChain(chainId) {
  currentChain = chainId;
  const chain = CHAINS[chainId];

  // Update pill active states
  document.querySelectorAll('.chain-pill').forEach(p => {
    p.classList.toggle('active', p.dataset.chain === chainId);
  });

  renderDynamicForm(chainId);
  generateLink();
}

/* ----------------------------------------------------------
   DYNAMIC FORM RENDERING (per chain type)
   ---------------------------------------------------------- */
function renderDynamicForm(chainId) {
  const chain = CHAINS[chainId];
  const container = document.getElementById('dynamicForm');
  const common = document.getElementById('commonFields');

  let html = '';

  // Address field (always present)
  html += `
    <div class="form-group">
      <label class="form-label">Recipient Address / Handle</label>
      <input type="text" class="form-input" id="inputAddress"
        placeholder="${chain.addressPlaceholder}"
        oninput="generateLink()" spellcheck="false" autocomplete="off">
    </div>
  `;

  // Token selector (for multi-token chains)
  if (chain.tokens.length > 1) {
    html += `
      <div class="form-group">
        <div class="token-row">
          <div>
            <label class="form-label">Token / Asset</label>
            <select class="form-select" id="inputToken" onchange="onTokenChange()">
              ${chain.tokens.map((t, i) =>
                `<option value="${i}">${t.symbol} — ${t.name}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label class="form-label">Amount</label>
            <input type="text" class="form-input" id="inputAmount"
              placeholder="e.g. 1.5" oninput="generateLink()" inputmode="decimal">
          </div>
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="form-group">
        <label class="form-label">Amount <span class="label-hint">(${chain.tokens[0].symbol})</span></label>
        <input type="text" class="form-input" id="inputAmount"
          placeholder="e.g. 0.5" oninput="generateLink()" inputmode="decimal">
      </div>
    `;
  }

  // EVM-specific: gas limit option
  if (chain.type === 'evm') {
    html += `
      <div class="form-group">
        <label class="form-label">Gas Limit <span class="label-hint">(optional, advanced)</span></label>
        <input type="text" class="form-input" id="inputGas"
          placeholder="Leave empty for auto" oninput="generateLink()" inputmode="numeric">
      </div>
    `;
  }

  // TON-specific: expiry option
  if (chain.type === 'ton') {
    html += `
      <div class="form-group">
        <label class="form-label">Expiry <span class="label-hint">(optional — seconds from now)</span></label>
        <input type="text" class="form-input" id="inputExpiry"
          placeholder="e.g. 3600 (1 hour)" oninput="generateLink()" inputmode="numeric">
      </div>
    `;
  }

  container.innerHTML = html;

  // Set initial token
  currentToken = chain.tokens[0];

  // Show/hide common fields — payment apps use label differently
  if (chain.type === 'venmo' || chain.type === 'cashapp' || chain.type === 'paypal') {
    common.style.display = 'none';
  } else {
    common.style.display = 'block';
  }

  // Add subtle fade-in
  container.classList.add('fade-in');
  setTimeout(() => container.classList.remove('fade-in'), 400);
}

function onTokenChange() {
  const select = document.getElementById('inputToken');
  const chain = CHAINS[currentChain];
  currentToken = chain.tokens[parseInt(select.value)];
  generateLink();
}

/* ----------------------------------------------------------
   LINK GENERATORS — one per chain type
   All follow official specifications
   ---------------------------------------------------------- */

function generateLink() {
  const chain = CHAINS[currentChain];
  const address = (document.getElementById('inputAddress')?.value || '').trim();
  const amount = (document.getElementById('inputAmount')?.value || '').trim();
  const label = (document.getElementById('inputLabel')?.value || '').trim();
  const message = (document.getElementById('inputMessage')?.value || '').trim();
  const gas = (document.getElementById('inputGas')?.value || '').trim();
  const expiry = (document.getElementById('inputExpiry')?.value || '').trim();

  if (!address) {
    setOutput('', true);
    return;
  }

  let link = '';

  switch (chain.type) {
    case 'evm':    link = genEVM(chain, address, amount, label, message, gas); break;
    case 'solana': link = genSolana(chain, address, amount, label, message); break;
    case 'bitcoin':link = genBitcoin(chain, address, amount, label, message); break;
    case 'ton':    link = genTON(chain, address, amount, message, expiry); break;
    case 'tron':   link = genTron(chain, address, amount, message); break;
    case 'venmo':  link = genVenmo(address, amount, message); break;
    case 'cashapp':link = genCashApp(address, amount, message); break;
    case 'paypal': link = genPayPal(address, amount, message); break;
  }

  setOutput(link, false);
}

/* --- EVM (EIP-681) ---
   Native:  ethereum:0xAddr@chainId?value=<wei>&gas=<gasLimit>
   ERC-20:  ethereum:0xTokenContract@chainId/transfer?address=0xRecipient&uint256=<atomic>
*/
function genEVM(chain, address, amount, label, message, gas) {
  const token = currentToken || chain.tokens[0];

  // Convert human amount to atomic units (wei)
  let atomicValue = '';
  if (amount) {
    atomicValue = toAtomicUnits(amount, token.decimals);
  }

  let link;

  if (token.address === null) {
    // Native token payment
    link = `${chain.scheme}:${address}@${chain.chainId}`;
    if (atomicValue) link += `?value=${atomicValue}`;
    if (gas) {
      link += (link.includes('?') ? '&' : '?') + `gas=${gas}`;
    }
  } else {
    // ERC-20 token transfer
    link = `${chain.scheme}:${token.address}@${chain.chainId}/transfer?address=${address}`;
    if (atomicValue) link += `&uint256=${atomicValue}`;
  }

  return link;
}

/* --- Solana (Solana Pay) ---
   solana:<recipient>?amount=<amount>&spl-token=<mint>&label=<label>&message=<message>&memo=<memo>
*/
function genSolana(chain, address, amount, label, message) {
  const token = currentToken || chain.tokens[0];
  const params = [];

  if (amount) params.push(`amount=${encodeURIComponent(amount)}`);
  if (token.mint) params.push(`spl-token=${token.mint}`);
  if (label) params.push(`label=${encodeURIComponent(label)}`);
  if (message) params.push(`message=${encodeURIComponent(message)}`);
  if (message) params.push(`memo=${encodeURIComponent(message)}`);

  return `solana:${address}${params.length ? '?' + params.join('&') : ''}`;
}

/* --- Bitcoin / Litecoin (BIP-21) ---
   bitcoin:<address>?amount=<btc>&label=<label>&message=<message>
*/
function genBitcoin(chain, address, amount, label, message) {
  const params = [];
  if (amount) params.push(`amount=${encodeURIComponent(amount)}`);
  if (label) params.push(`label=${encodeURIComponent(label)}`);
  if (message) params.push(`message=${encodeURIComponent(message)}`);

  return `${chain.scheme}:${address}${params.length ? '?' + params.join('&') : ''}`;
}

/* --- TON ---
   ton://transfer/<address>?amount=<nanograms>&text=<text>&jetton=<jetton>&exp=<expiry>
*/
function genTON(chain, address, amount, message, expiry) {
  const token = currentToken || chain.tokens[0];
  const params = [];

  if (amount) {
    params.push(`amount=${toAtomicUnits(amount, token.decimals)}`);
  }
  if (message) params.push(`text=${encodeURIComponent(message)}`);
  if (token.jetton) params.push(`jetton=${token.jetton}`);
  if (expiry) {
    const expTs = Math.floor(Date.now() / 1000) + parseInt(expiry);
    params.push(`exp=${expTs}`);
  }

  return `ton://transfer/${address}${params.length ? '?' + params.join('&') : ''}`;
}

/* --- Tron (TronLink Deep Link) ---
   tronlinkoutside://pull.activity?param=<URL-encoded JSON>
   For simple payments we also provide a tron: URI as fallback.
*/
function genTron(chain, address, amount, message) {
  const token = currentToken || chain.tokens[0];
  const actionId = uuidv4();

  const param = {
    protocol: 'TronLink',
    version: '1.0',
    action: 'transfer',
    actionId,
    url: 'https://wallet-link-generator.local',
    to: address,
    amount: amount || '',
    memo: message || '',
    tokenId: token.contract ? '' : '0',
    contract: token.contract || '',
  };

  const json = JSON.stringify(param);
  return `tronlinkoutside://pull.activity?param=${encodeURIComponent(json)}`;
}

/* --- Venmo ---
   venmo://paycharge?txn=charge&recipients=<handle>&amount=<amt>&note=<note>
   Also a web fallback: https://venmo.com/<handle>
*/
function genVenmo(handle, amount, note) {
  handle = handle.startsWith('@') ? handle : '@' + handle;
  const params = [`txn=charge`, `recipients=${encodeURIComponent(handle)}`];
  if (amount) params.push(`amount=${encodeURIComponent(amount)}`);
  if (note) params.push(`note=${encodeURIComponent(note)}`);
  return `venmo://paycharge?${params.join('&')}`;
}

/* --- Cash App ---
   https://cash.app/$<cashtag>/<amount>?note=<note>
*/
function genCashApp(cashtag, amount, note) {
  cashtag = cashtag.startsWith('$') ? cashtag.substring(1) : cashtag;
  let link = `https://cash.app/$${cashtag}`;
  if (amount) link += `/${encodeURIComponent(amount)}`;
  const params = [];
  if (note) params.push(`note=${encodeURIComponent(note)}`);
  if (params.length) link += `?${params.join('&')}`;
  return link;
}

/* --- PayPal ---
   https://www.paypal.com/paypalme/<username>/<amount>
   or invoice-style: paypal://...
*/
function genPayPal(username, amount, note) {
  username = username.startsWith('@') ? username.substring(1) : username;
  let link = `https://www.paypal.com/paypalme/${encodeURIComponent(username)}`;
  if (amount) link += `/${encodeURIComponent(amount)}`;
  return link;
}

/* ----------------------------------------------------------
   HELPERS
   ---------------------------------------------------------- */

// Convert a human-readable amount to atomic units
// e.g. 1.5 ETH with 18 decimals → "1500000000000000000"
function toAtomicUnits(amount, decimals) {
  try {
    const num = parseFloat(amount);
    if (isNaN(num)) return '';
    // Use BigInt-safe string math
    const [whole, frac = ''] = amount.toString().split('.');
    const fracPadded = (frac + '0'.repeat(decimals)).substring(0, decimals);
    // Remove leading zeros from whole part but keep at least "0"
    const wholeClean = whole.replace(/^0+/, '') || '0';
    const result = wholeClean + fracPadded;
    // Remove trailing zeros only if there's a fractional part specified
    return result.replace(/^0+(?=\d)/, '');
  } catch (e) {
    return '';
  }
}

// Generate UUID v4
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

/* ----------------------------------------------------------
   OUTPUT & QR
   ---------------------------------------------------------- */

/* ---- Build a receiver.html-compatible payment config from the
   currently selected chain/token and form inputs (Single Link mode).
   This lets us wrap ANY raw deep link (ethereum:, solana:, bitcoin:,
   ton://, tronlinkoutside://, venmo://) into a clickable https://
   receiver.html#... URL that works everywhere — email, SMS, chat,
   social media — with no pre-tracking step required. ---- */
function buildPaymentConfigFromCurrent(chainId, address, amount, label, message) {
  const chain = CHAINS[chainId];
  const token = currentToken || chain.tokens[0];
  let tokenObj = null;

  if (chain.type === 'evm') {
    if (token && token.address) {
      tokenObj = { address: token.address, decimals: token.decimals, symbol: token.symbol };
    }
  } else if (chain.type === 'solana') {
    if (token && token.mint) {
      tokenObj = { address: token.mint, decimals: token.decimals, symbol: token.symbol };
    }
  } else if (chain.type === 'ton') {
    if (token && token.jetton) {
      tokenObj = { address: token.jetton, decimals: token.decimals, symbol: token.symbol };
    }
  } else if (chain.type === 'tron') {
    if (token && token.contract) {
      tokenObj = { address: token.contract, decimals: token.decimals, symbol: token.symbol };
    }
  }

  const payment = {
    scheme: chain.scheme,
    chainId: chain.chainId,
    chainName: chain.name,
    chainEmoji: chain.emoji,
    address: address,
    amount: amount,
    message: message || '',
    label: label || '',
    native: chain.native,
    nativeDecimals: chain.nativeDecimals,
    tokenSymbol: token ? token.symbol : chain.native,
    token: tokenObj,
    // For non-EVM chains that use mint/jetton/contract instead of `address`
    tokenMint: (chain.type === 'solana' && token && token.mint) ? token.mint : null,
    tokenJetton: (chain.type === 'ton' && token && token.jetton) ? token.jetton : null,
    tokenContract: (chain.type === 'tron' && token && token.contract) ? token.contract : null,
  };

  // Payment apps (Venmo/CashApp/PayPal) use the handle as the "address"
  // and receiver.html handles them via their scheme-specific branches.
  if (chain.type === 'venmo') { payment.scheme = 'venmo'; }
  if (chain.type === 'cashapp') { payment.scheme = 'cashapp'; }
  if (chain.type === 'paypal') { payment.scheme = 'paypal'; }

  const branding = {
    title: label ? (label + ' — Payment') : (chain.name + ' Payment Request'),
    description: 'Scan the QR code or tap the button to pay with your wallet.',
    submitButtonText: 'Proceed to Payment',
    logoUrl: '',
    accentColor: chain.color,
    formTitle: 'Your Information',
  };

  return {
    id: 'sl_' + Date.now(),
    version: 1,
    createdAt: new Date().toISOString(),
    payment,
    branding,
    fields: [],            // No form fields in Single/Batch mode → immediate payment
    delivery: { web3formsKey: '', webhookUrl: '' },
  };
}

/* ---- Encode a config object into a receiver.html#... shareable URL ---- */
function encodeReceiverUrl(config) {
  const json = JSON.stringify(config);
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const baseUrl = window.location.href.replace(/\/(index\.html)?(#.*)?$/, '/');
  return `${baseUrl}receiver.html#${b64}`;
}

/* ---- Convert a raw deep link + context into a clickable receiver URL ---- */
function wrapDeepLinkAsSmartLink(chainId, address, amount, label, message) {
  try {
    const config = buildPaymentConfigFromCurrent(chainId, address, amount, label, message);
    return encodeReceiverUrl(config);
  } catch (e) {
    console.error('wrapDeepLinkAsSmartLink failed:', e);
    return null;
  }
}

function setOutput(link, isEmpty) {
  const outBox = document.getElementById('outputLink');
  const qrDiv = document.getElementById('qrDisplay');

  if (isEmpty || !link) {
    lastGeneratedLink = '';
    lastRawDeepLink = '';
    outBox.textContent = 'Your generated wallet link will appear here…';
    outBox.classList.add('empty');
    qrDiv.innerHTML = `<div class="qr-placeholder"><span class="qr-icon">🔳</span>Your QR code will appear here<br><small>Fill in the payment details →</small></div>`;
    const rawToggle = document.getElementById('rawLinkRow');
    if (rawToggle) rawToggle.style.display = 'none';
    return;
  }

  // Keep the raw deep link for the "advanced" expander
  lastRawDeepLink = link;

  // Determine whether this is already a real https:// URL (Cash App / PayPal)
  // — those are clickable everywhere on their own, so use them directly.
  // Everything else (ethereum:, solana:, bitcoin:, ton://, tronlinkoutside://,
  // venmo://, litecoin:) gets wrapped into a receiver.html#... URL.
  let shareableLink = link;
  if (!/^https?:\/\//i.test(link)) {
    const wrapped = wrapDeepLinkAsSmartLink(
      currentChain,
      document.getElementById('inputAddress')?.value.trim() || '',
      document.getElementById('inputAmount')?.value.trim() || '',
      document.getElementById('inputLabel')?.value.trim() || '',
      document.getElementById('inputMessage')?.value.trim() || ''
    );
    if (wrapped) shareableLink = wrapped;
  }

  lastGeneratedLink = shareableLink;

  outBox.textContent = shareableLink;
  outBox.classList.remove('empty');

  // Generate QR from the SHAREABLE link (so scanning also opens receiver page)
  qrDiv.innerHTML = '';
  try {
    qrInstance = new QRCode(qrDiv, {
      text: shareableLink,
      width: 240,
      height: 240,
      colorDark: '#0a0e1a',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M,
    });
  } catch (e) {
    qrDiv.innerHTML = '<div class="qr-placeholder">QR generation error</div>';
  }

  // Show the raw deep link expander if it differs from the shareable link
  const rawToggle = document.getElementById('rawLinkRow');
  if (rawToggle) {
    if (lastRawDeepLink && lastRawDeepLink !== shareableLink) {
      rawToggle.style.display = '';
      const rawBox = document.getElementById('rawLinkBox');
      if (rawBox) rawBox.textContent = lastRawDeepLink;
    } else {
      rawToggle.style.display = 'none';
    }
  }
}

/* ----------------------------------------------------------
   ACTIONS: Copy, Download QR, Open, Share
   ---------------------------------------------------------- */
function copyLink() {
  if (!lastGeneratedLink) { showToast('Nothing to copy yet', true); return; }
  navigator.clipboard.writeText(lastGeneratedLink).then(() => {
    showToast('✅ Link copied to clipboard!');
  }).catch(() => {
    showToast('Failed to copy', true);
  });
}

function downloadQR() {
  const img = document.querySelector('#qrDisplay img');
  const canvas = document.querySelector('#qrDisplay canvas');
  if (!img && !canvas) { showToast('No QR to download', true); return; }

  let dataUrl;
  if (canvas) {
    dataUrl = canvas.toDataURL('image/png');
  } else {
    dataUrl = img.src;
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `wallet-qr-${currentChain}-${Date.now()}.png`;
  a.click();
  showToast('✅ QR downloaded!');
}

function openLink() {
  if (!lastGeneratedLink) { showToast('No link to open', true); return; }
  window.open(lastGeneratedLink, '_blank');
}

/* ---- Raw deep-link expander (advanced users) ---- */
function toggleRawLink() {
  const box = document.getElementById('rawLinkBox');
  const btn = document.getElementById('rawLinkToggleBtn');
  if (!box) return;
  const isShown = box.style.display !== 'none';
  box.style.display = isShown ? 'none' : 'block';
  if (btn) btn.textContent = isShown ? 'Show raw wallet link' : 'Hide raw wallet link';
}

function copyRawLink() {
  if (!lastRawDeepLink) { showToast('No raw link available', true); return; }
  navigator.clipboard.writeText(lastRawDeepLink).then(() => {
    showToast('✅ Raw wallet link copied!');
  }).catch(() => {
    showToast('Failed to copy', true);
  });
}

function shareLink() {
  if (!lastGeneratedLink) { showToast('No link to share', true); return; }

  if (navigator.share) {
    navigator.share({
      title: 'Crypto Payment Link',
      text: 'Pay me via this wallet link:',
      url: lastGeneratedLink,
    }).catch(() => {});
  } else {
    copyLink();
    showToast('✅ Link copied! Paste into any app to share.');
  }
}

/* ----------------------------------------------------------
   TOAST
   ---------------------------------------------------------- */
function showToast(msg, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = 'toast show' + (isError ? ' error' : '');
  setTimeout(() => { toast.className = 'toast'; }, 3000);
}

/* ----------------------------------------------------------
   MODE SWITCHING
   ---------------------------------------------------------- */
function switchMode(mode) {
  document.querySelectorAll('.mode-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.mode === mode);
  });

  const sections = {
    single: 'mode-single',
    batch: 'mode-batch',
    smart: 'mode-smart',
    embed: 'mode-embed',
    saved: 'mode-saved',
  };

  Object.entries(sections).forEach(([m, id]) => {
    const el = document.getElementById(id);
    if (m === mode) {
      el.style.display = (mode === 'single') ? 'block' : 'block';
      el.classList.add('active');
    } else {
      el.style.display = 'none';
      el.classList.remove('active');
    }
  });

  if (mode === 'saved') renderSavedLinks();
  if (mode === 'embed') updateEmbed();
  if (mode === 'smart') { initSmartLinks(); updateSmartPreview(); }
}

/* ----------------------------------------------------------
   BATCH GENERATOR
   ---------------------------------------------------------- */
function populateBatchChainSelect() {
  const select = document.getElementById('batchChain');
  select.innerHTML = '';
  Object.entries(CHAINS).forEach(([id, chain]) => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = `${chain.emoji} ${chain.name}`;
    select.appendChild(opt);
  });
}

function updateBatchPlaceholder() {
  const chainId = document.getElementById('batchChain').value;
  const chain = CHAINS[chainId];
  const ta = document.getElementById('batchInput');
  if (chain.tokens.length > 1) {
    ta.placeholder = `${chain.tokens[0].symbol}: address, amount, label\naddress2, amount2, label2\naddress3, amount3, label3`;
  } else {
    ta.placeholder = `address, amount, label\naddress2, amount2, label2\naddress3, amount3, label3`;
  }
}

let batchResults = [];

function generateBatch() {
  const chainId = document.getElementById('batchChain').value;
  const chain = CHAINS[chainId];
  const input = document.getElementById('batchInput').value.trim();

  if (!input) { showToast('Please enter some data', true); return; }

  const lines = input.split('\n').filter(l => l.trim());
  batchResults = [];

  lines.forEach((line, idx) => {
    const parts = line.split(',').map(p => p.trim());
    const address = parts[0];
    const amount = parts[1] || '';
    const label = parts[2] || `Payment ${idx + 1}`;

    if (!address) return;

    // Temporarily set values and generate
    const savedChain = currentChain;
    const savedToken = currentToken;
    currentChain = chainId;
    currentToken = chain.tokens[0];

    let link = '';
    switch (chain.type) {
      case 'evm':    link = genEVM(chain, address, amount, label, '', ''); break;
      case 'solana': link = genSolana(chain, address, amount, label, ''); break;
      case 'bitcoin':link = genBitcoin(chain, address, amount, label, ''); break;
      case 'ton':    link = genTON(chain, address, amount, label, ''); break;
      case 'tron':   link = genTron(chain, address, amount, label); break;
      case 'venmo':  link = genVenmo(address, amount, label); break;
      case 'cashapp':link = genCashApp(address, amount, label); break;
      case 'paypal': link = genPayPal(address, amount, label); break;
    }

    // Wrap raw deep links into clickable receiver.html URLs (unless already https://)
    let shareable = link;
    if (link && !/^https?:\/\//i.test(link)) {
      const savedToken = currentToken;
      currentToken = chain.tokens[0];
      const wrapped = wrapDeepLinkAsSmartLink(chainId, address, amount, label, '');
      currentToken = savedToken;
      if (wrapped) shareable = wrapped;
    }

    batchResults.push({ chain: chain.name, address, amount, label, link: shareable, rawLink: link });

    currentChain = savedChain;
    currentToken = savedToken;
  });

  renderBatchResults();
  showToast(`✅ Generated ${batchResults.length} links!`);
}

function renderBatchResults() {
  const container = document.getElementById('batchResults');

  if (batchResults.length === 0) {
    container.innerHTML = '<div class="batch-empty">Generated links will appear here after you click "Generate Links"</div>';
    return;
  }

  let html = `
    <table class="batch-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Chain</th>
          <th>Address</th>
          <th>Amount</th>
          <th>Label</th>
          <th>Link</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
  `;

  batchResults.forEach((r, i) => {
    html += `
      <tr>
        <td>${i + 1}</td>
        <td>${r.chain}</td>
        <td style="font-family:var(--font-mono);font-size:11px;">${r.address}</td>
        <td>${r.amount || '—'}</td>
        <td>${r.label}</td>
        <td class="batch-link-cell">${r.link}</td>
        <td>
          <div class="btn-row">
            <button class="icon-btn" onclick="copyBatchLink(${i})" title="Copy">📋</button>
            <button class="icon-btn" onclick="window.open('${r.link}','_blank')" title="Open">↗️</button>
          </div>
        </td>
      </tr>
    `;
  });

  html += '</tbody></table>';
  container.innerHTML = html;
}

function copyBatchLink(idx) {
  navigator.clipboard.writeText(batchResults[idx].link).then(() => {
    showToast('✅ Link copied!');
  });
}

function exportBatchCSV() {
  if (batchResults.length === 0) { showToast('No links to export', true); return; }
  let csv = 'Chain,Address,Amount,Label,Link\n';
  batchResults.forEach(r => {
    csv += `"${r.chain}","${r.address}","${r.amount}","${r.label}","${r.link}"\n`;
  });
  downloadFile(csv, 'wallet-links.csv', 'text/csv');
  showToast('✅ CSV exported!');
}

function exportBatchJSON() {
  if (batchResults.length === 0) { showToast('No links to export', true); return; }
  downloadFile(JSON.stringify(batchResults, null, 2), 'wallet-links.json', 'application/json');
  showToast('✅ JSON exported!');
}

function clearBatch() {
  document.getElementById('batchInput').value = '';
  batchResults = [];
  renderBatchResults();
  showToast('Cleared!');
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ----------------------------------------------------------
   EMBED BUTTON GENERATOR
   ---------------------------------------------------------- */
function updateEmbed() {
  const text = document.getElementById('embedBtnText').value || 'Pay with Crypto';
  const style = document.getElementById('embedBtnStyle').value;
  const link = document.getElementById('embedLink').value || '#';
  const icon = document.getElementById('embedIcon').value;

  const styles = {
    'gradient-orange': 'background:linear-gradient(135deg,#ff9d3d,#ff5ca8);color:#fff;box-shadow:0 4px 16px rgba(255,92,168,.3);',
    'gradient-blue':   'background:linear-gradient(135deg,#4f8cff,#9d6bff);color:#fff;box-shadow:0 4px 16px rgba(79,140,255,.3);',
    'gradient-green':  'background:linear-gradient(135deg,#2ee6a6,#3dd6ff);color:#00251a;box-shadow:0 4px 16px rgba(46,230,166,.3);',
    'solid-dark':      'background:#0a0e1a;color:#e8edf7;border:1px solid #243056;',
    'solid-light':     'background:#fff;color:#0a0e1a;border:1px solid #e0e0e0;',
    'outline':         'background:transparent;color:#4f8cff;border:2px solid #4f8cff;',
  };

  const btnStyle = styles[style] || styles['gradient-orange'];
  const iconHtml = icon ? `${icon} ` : '';

  const htmlCode = `<a href="${link}" style="display:inline-flex;align-items:center;gap:8px;padding:14px 28px;border-radius:12px;font-family:sans-serif;font-size:16px;font-weight:700;text-decoration:none;${btnStyle}transition:transform .2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">${iconHtml}${text}</a>`;

  // Preview
  document.getElementById('embedPreview').innerHTML = htmlCode;

  // Code box (escaped for display)
  document.getElementById('embedCodeBox').textContent = htmlCode;
}

function copyEmbedCode() {
  const code = document.getElementById('embedCodeBox').textContent;
  if (!code || code.includes('Your embed code')) { showToast('Nothing to copy', true); return; }
  navigator.clipboard.writeText(code).then(() => {
    showToast('✅ Embed code copied!');
  });
}

function useLastGeneratedLink() {
  if (!lastGeneratedLink) { showToast('Generate a link first in Single Link mode', true); return; }
  document.getElementById('embedLink').value = lastGeneratedLink;
  updateEmbed();
  showToast('✅ Linked to last generated link!');
}

/* ----------------------------------------------------------
   SAVED LINKS (localStorage)
   ---------------------------------------------------------- */
const STORAGE_KEY = 'wallet-links-saved';

function getSavedLinks() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch (e) { return []; }
}

function saveCurrentLink() {
  if (!lastGeneratedLink) { showToast('No link to save', true); return; }

  const chain = CHAINS[currentChain];
  const address = document.getElementById('inputAddress')?.value || '';
  const amount = document.getElementById('inputAmount')?.value || '';
  const label = document.getElementById('inputLabel')?.value || chain.name + ' payment';

  const saved = getSavedLinks();
  saved.unshift({
    id: Date.now(),
    chain: chain.name,
    emoji: chain.emoji,
    address,
    amount,
    label,
    link: lastGeneratedLink,        // clickable shareable receiver URL
    rawLink: lastRawDeepLink || '', // raw deep link (for advanced users)
    date: new Date().toISOString(),
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  showToast('✅ Link saved!');
  renderSavedLinks();
}

function renderSavedLinks() {
  const saved = getSavedLinks();
  const container = document.getElementById('savedList');

  if (saved.length === 0) {
    container.innerHTML = '<div class="batch-empty">No saved links yet. Generate a link and click "Save This Link" to store it here.</div>';
    return;
  }

  container.innerHTML = saved.map(s => `
    <div class="saved-item">
      <div class="saved-item-info">
        <div class="saved-item-title">${s.emoji} ${s.label || s.chain} — ${s.amount || 'flexible'}</div>
        <div class="saved-item-link">${s.link}</div>
      </div>
      <div class="saved-item-actions">
        <button class="icon-btn" onclick="copySavedLink(${s.id})" title="Copy">📋</button>
        <button class="icon-btn" onclick="openSavedLink(${s.id})" title="Open">↗️</button>
        <button class="icon-btn danger" onclick="deleteSavedLink(${s.id})" title="Delete">🗑️</button>
      </div>
    </div>
  `).join('');
}

function copySavedLink(id) {
  const s = getSavedLinks().find(x => x.id === id);
  if (s) {
    navigator.clipboard.writeText(s.link).then(() => showToast('✅ Copied!'));
  }
}

function openSavedLink(id) {
  const s = getSavedLinks().find(x => x.id === id);
  if (s) window.open(s.link, '_blank');
}

function deleteSavedLink(id) {
  const saved = getSavedLinks().filter(x => x.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  renderSavedLinks();
  showToast('Deleted!');
}

function exportAllSavedJSON() {
  const saved = getSavedLinks();
  if (saved.length === 0) { showToast('No saved links', true); return; }
  downloadFile(JSON.stringify(saved, null, 2), 'saved-wallet-links.json', 'application/json');
  showToast('✅ Exported!');
}

function clearAllSaved() {
  if (confirm('Delete all saved links? This cannot be undone.')) {
    localStorage.removeItem(STORAGE_KEY);
    renderSavedLinks();
    showToast('All saved links cleared!');
  }
}

/* ============================================================
   SMART LINKS — Form Builder + Receiver Info Collection
   Lets creators configure required fields that receivers
   must submit. Generates a link that encodes the config in
   the URL hash. The receiver.html page decodes it and shows
   the form + wallet payment.
   ============================================================ */

/* ---- Field type library ---- */
const FIELD_TYPES = [
  { type: 'legal-name',  icon: '👤', label: 'Full Legal Name',  needsOptions: false },
  { type: 'first-name',  icon: '🧑', label: 'First Name',        needsOptions: false },
  { type: 'last-name',   icon: '👨', label: 'Last Name',         needsOptions: false },
  { type: 'email',       icon: '📧', label: 'Email',             needsOptions: false },
  { type: 'phone',       icon: '📱', label: 'Mobile Number',     needsOptions: false },
  { type: 'address',     icon: '🏠', label: 'Street Address',    needsOptions: false },
  { type: 'city',        icon: '🏙️', label: 'City',              needsOptions: false },
  { type: 'state',       icon: '🗺️', label: 'State / Province',  needsOptions: false },
  { type: 'zip',         icon: '📮', label: 'Postal / ZIP',      needsOptions: false },
  { type: 'country',     icon: '🌍', label: 'Country',           needsOptions: false },
  { type: 'date',        icon: '📅', label: 'Date',              needsOptions: false },
  { type: 'number',      icon: '🔢', label: 'Number',            needsOptions: false },
  { type: 'text',        icon: '✏️', label: 'Custom Text',       needsOptions: false },
  { type: 'textarea',    icon: '📝', label: 'Long Text',         needsOptions: false },
  { type: 'dropdown',    icon: '下拉', label: 'Dropdown',         needsOptions: true  },
  { type: 'radio',       icon: '🔘', label: 'Multiple Choice',   needsOptions: true  },
  { type: 'checkbox',    icon: '☑️', label: 'Checkbox',          needsOptions: true  },
];

const ACCENT_COLORS = ['#4f8cff', '#9d6bff', '#2ee6a6', '#ff9d3d', '#ff5ca8', '#3dd6ff', '#ffd23d', '#ff5c5c'];

/* ---- Smart link state ---- */
let smartFields = [];
let smartSelectedAccent = '#4f8cff';
let smartInitialized = false;
let smartQrInstance = null;

/* ---- Initialize smart links mode ---- */
function initSmartLinks() {
  if (smartInitialized) {
    renderFieldPalette();
    renderAccentPicker();
    renderSubmissions();
    return;
  }
  smartInitialized = true;

  // Populate chain select
  const chainSelect = document.getElementById('smartChain');
  chainSelect.innerHTML = Object.entries(CHAINS).map(([id, c]) =>
    `<option value="${id}">${c.emoji} ${c.name}</option>`
  ).join('');

  // Populate token select for default chain
  onSmartChainChange();

  // Render field palette
  renderFieldPalette();

  // Render accent picker
  renderAccentPicker();

  // Render submissions
  renderSubmissions();

  // Pre-add a legal name field as example
  addField('legal-name');
}

function renderFieldPalette() {
  const palette = document.getElementById('fieldPalette');
  palette.innerHTML = FIELD_TYPES.map(ft =>
    `<button class="field-type-btn" onclick="addField('${ft.type}')">
      <span class="ft-icon">${ft.icon}</span> ${ft.label}
    </button>`
  ).join('');
}

function renderAccentPicker() {
  const picker = document.getElementById('accentPicker');
  picker.innerHTML = ACCENT_COLORS.map(c =>
    `<div class="accent-swatch ${c === smartSelectedAccent ? 'selected' : ''}"
          style="background:${c};" onclick="selectAccent('${c}')" title="${c}"></div>`
  ).join('');
}

function selectAccent(color) {
  smartSelectedAccent = color;
  renderAccentPicker();
  updateSmartPreview();
}

/* ---- Chain change handler for smart mode ---- */
function onSmartChainChange() {
  const chainId = document.getElementById('smartChain').value;
  const chain = CHAINS[chainId];
  const tokenSelect = document.getElementById('smartToken');
  tokenSelect.innerHTML = chain.tokens.map((t, i) =>
    `<option value="${i}">${t.symbol} — ${t.name}</option>`
  ).join('');
  // Update address placeholder
  document.getElementById('smartAddress').placeholder = chain.addressPlaceholder;
  updateSmartPreview();
}

/* ---- Field management ---- */
function addField(type) {
  const ft = FIELD_TYPES.find(f => f.type === type);
  if (!ft) return;

  const field = {
    id: 'f_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    type: type,
    label: ft.label,
    placeholder: '',
    hint: '',
    required: true,
    options: ft.needsOptions ? ['Option 1', 'Option 2'] : null,
  };

  smartFields.push(field);
  renderFieldList();
  updateSmartPreview();

  // Scroll to the new field
  setTimeout(() => {
    const el = document.getElementById('field_item_' + field.id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 100);
}

function removeField(fieldId) {
  smartFields = smartFields.filter(f => f.id !== fieldId);
  renderFieldList();
  updateSmartPreview();
}

function moveField(fieldId, direction) {
  const idx = smartFields.findIndex(f => f.id === fieldId);
  if (idx === -1) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= smartFields.length) return;
  [smartFields[idx], smartFields[newIdx]] = [smartFields[newIdx], smartFields[idx]];
  renderFieldList();
  updateSmartPreview();
}

function updateFieldProp(fieldId, prop, value) {
  const field = smartFields.find(f => f.id === fieldId);
  if (!field) return;
  if (prop === 'required') {
    field.required = value.checked;
  } else if (prop === 'options') {
    field.options = value.split('\n').map(s => s.trim()).filter(s => s);
  } else {
    field[prop] = value;
  }
  // For required badge, update the header
  if (prop === 'required') {
    const badge = document.querySelector(`#field_item_${fieldId} .req-badge`);
    if (badge) badge.style.display = field.required ? '' : 'none';
  }
  updateSmartPreview();
}

function renderFieldList() {
  const container = document.getElementById('fieldList');
  if (smartFields.length === 0) {
    container.innerHTML = `
      <div class="empty-state" id="emptyFields">
        <div class="icon">📋</div>
        No fields yet. Add fields above to collect receiver information.
      </div>`;
    return;
  }

  container.innerHTML = smartFields.map((f, i) => {
    const ft = FIELD_TYPES.find(t => t.type === f.type);
    const optionsHtml = ft && ft.needsOptions ? `
      <div class="field-edit-full">
        <label class="form-label" style="font-size:12px;">Options (one per line)</label>
        <textarea class="field-options-input" rows="3"
          oninput="updateFieldProp('${f.id}','options',this.value)">${(f.options || []).join('\n')}</textarea>
      </div>
    ` : '';

    return `
      <div class="field-item" id="field_item_${f.id}">
        <div class="field-item-header">
          <div class="field-item-label">
            <span class="ft-icon">${ft ? ft.icon : '📝'}</span>
            <span>${escSmart(f.label)}</span>
            ${f.required ? '<span class="req-badge">Required</span>' : ''}
          </div>
          <div class="field-item-controls">
            <button onclick="moveField('${f.id}',-1)" title="Move up">↑</button>
            <button onclick="moveField('${f.id}',1)" title="Move down">↓</button>
            <button class="delete-btn" onclick="removeField('${f.id}')" title="Delete">✕</button>
          </div>
        </div>
        <div class="field-item-edit">
          <div class="field-edit-row">
            <input type="text" placeholder="Field label" value="${escSmart(f.label)}"
              oninput="updateFieldProp('${f.id}','label',this.value)">
            <input type="text" placeholder="Placeholder text" value="${escSmart(f.placeholder)}"
              oninput="updateFieldProp('${f.id}','placeholder',this.value)">
          </div>
          ${optionsHtml}
          <div class="field-edit-row">
            <input type="text" placeholder="Hint text (optional)" value="${escSmart(f.hint)}"
              oninput="updateFieldProp('${f.id}','hint',this.value)">
            <label class="field-req-toggle">
              <input type="checkbox" ${f.required ? 'checked' : ''}
                onchange="updateFieldProp('${f.id}','required',this)">
              Required field
            </label>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function escSmart(s) {
  return String(s || '').replace(/&/g,'&').replace(/"/g,'"').replace(/</g,'<').replace(/>/g,'>');
}

/* ---- Generate the smart link config and URL ---- */
function buildSmartConfig() {
  const chainId = document.getElementById('smartChain').value;
  const chain = CHAINS[chainId];
  const tokenIdx = parseInt(document.getElementById('smartToken').value) || 0;
  const token = chain.tokens[tokenIdx];

  const payment = {
    scheme: chain.scheme,
    chainId: chain.chainId,
    chainName: chain.name,
    chainEmoji: chain.emoji,
    address: document.getElementById('smartAddress').value.trim(),
    amount: document.getElementById('smartAmount').value.trim(),
    message: document.getElementById('smartMessage').value.trim(),
    native: chain.native,
    nativeDecimals: chain.nativeDecimals,
    tokenSymbol: token.symbol,
    token: token.address ? { address: token.address, decimals: token.decimals, symbol: token.symbol } : null,
  };

  const branding = {
    title: document.getElementById('smartTitle').value || 'Payment Request',
    description: document.getElementById('smartDesc').value || 'Please complete this form to process your payment.',
    submitButtonText: document.getElementById('smartSubmitText').value || 'Submit & Proceed to Payment',
    logoUrl: document.getElementById('smartLogo').value.trim(),
    accentColor: smartSelectedAccent,
    formTitle: 'Your Information',
  };

  const delivery = {
    web3formsKey: document.getElementById('smartWeb3forms').value.trim(),
    webhookUrl: document.getElementById('smartWebhook').value.trim(),
  };

  return {
    id: 'sl_' + Date.now(),
    version: 1,
    createdAt: new Date().toISOString(),
    payment,
    branding,
    fields: smartFields.map(f => ({
      type: f.type,
      label: f.label,
      placeholder: f.placeholder,
      hint: f.hint,
      required: f.required,
      options: f.options,
    })),
    delivery,
  };
}

function generateSmartLink() {
  const config = buildSmartConfig();
  const json = JSON.stringify(config);
  // Base64url encode
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Determine receiver page URL (same directory as index.html)
  const baseUrl = window.location.href.replace(/\/(index\.html)?(#.*)?$/, '/');
  return `${baseUrl}receiver.html#${b64}`;
}

let lastSmartLink = '';

/* ---- Update the live preview ---- */
function updateSmartPreview() {
  const config = buildSmartConfig();

  // Check if we have enough to generate a link
  const hasAddress = config.payment.address && config.payment.address.length > 5;

  // Generate link
  if (hasAddress || smartFields.length > 0) {
    lastSmartLink = generateSmartLink();
    document.getElementById('smartLinkOutput').textContent = lastSmartLink;
    document.getElementById('smartLinkOutput').style.color = 'var(--accent-green)';

    // Generate QR
    generateSmartQR(lastSmartLink);
  } else {
    lastSmartLink = '';
    document.getElementById('smartLinkOutput').textContent = 'Fill in the builder to generate your smart link…';
    document.getElementById('smartLinkOutput').style.color = 'var(--text-muted)';
    document.getElementById('smartQrBox').innerHTML = '<span style="color:#999;font-size:13px;">QR appears here →</span>';
  }

  // Update mini preview
  updateMiniPreview(config);
}

function generateSmartQR(link) {
  const box = document.getElementById('smartQrBox');
  if (!link || typeof QRCode === 'undefined') return;
  box.innerHTML = '';
  try {
    smartQrInstance = new QRCode(box, {
      text: link,
      width: 200,
      height: 200,
      correctLevel: QRCode.CorrectLevel.M,
    });
  } catch (e) {
    console.error('QR generation error:', e);
  }
}

function updateMiniPreview(config) {
  const preview = document.getElementById('smartMiniPreview');
  const branding = config.branding;
  const pay = config.payment;
  const accent = branding.accentColor || '#4f8cff';

  // Payment summary in mini preview
  let paySummary = '';
  if (pay.address) {
    paySummary = `
      <div style="background:var(--bg-primary);border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;">
          <span style="color:var(--text-secondary);">Amount</span>
          <span style="font-weight:700;">${pay.amount || 'Flexible'} ${escSmart(pay.tokenSymbol || '')}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;">
          <span style="color:var(--text-secondary);">Network</span>
          <span style="font-weight:600;">${pay.chainEmoji || ''} ${escSmart(pay.chainName || '')}</span>
        </div>
      </div>
    `;
  }

  let fieldsHtml = '';
  if (smartFields.length === 0) {
    fieldsHtml = '<div style="color:var(--text-muted);font-size:13px;padding:12px 0;">No fields added yet.</div>';
  } else {
    fieldsHtml = smartFields.map(f => {
      const ft = FIELD_TYPES.find(t => t.type === f.type);
      const label = f.label || (ft ? ft.label : 'Field');
      const req = f.required ? ' <span class="req">*</span>' : '';
      return `
        <div class="mini-field">
          <div class="mini-field-label">${escSmart(label)}${req}</div>
          <div class="mini-field-input">${f.placeholder || 'Enter ' + label.toLowerCase() + '…'}</div>
        </div>
      `;
    }).join('');
  }

  preview.innerHTML = `
    <div class="mini-preview-title" style="border-left:4px solid ${accent};padding-left:10px;">${escSmart(branding.title)}</div>
    <div class="mini-preview-desc">${escSmart(branding.description)}</div>
    ${paySummary}
    ${fieldsHtml}
    <div style="margin-top:12px;">
      <div style="padding:12px;text-align:center;background:${accent};color:#fff;border-radius:8px;font-weight:700;font-size:13px;">
        ${escSmart(branding.submitButtonText)}
      </div>
    </div>
  `;
}

/* ---- Smart link actions ---- */
function copySmartLink() {
  if (!lastSmartLink) { showToast('Build your smart link first', true); return; }
  navigator.clipboard.writeText(lastSmartLink).then(() => {
    showToast('✅ Smart link copied!');
  });
}

function openSmartLink() {
  if (!lastSmartLink) { showToast('Build your smart link first', true); return; }
  window.open(lastSmartLink, '_blank');
}

function downloadSmartQR() {
  const box = document.getElementById('smartQrBox');
  const img = box.querySelector('img') || box.querySelector('canvas');
  if (!img) { showToast('No QR to download', true); return; }
  let dataUrl;
  if (img.tagName === 'IMG') {
    dataUrl = img.src;
  } else {
    dataUrl = img.toDataURL('image/png');
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = 'smart-link-qr.png';
  a.click();
  showToast('✅ QR downloaded!');
}

/* ---- Smart sub-tabs ---- */
function smartSubTab(tab) {
  document.getElementById('smartTab-build').classList.toggle('active', tab === 'build');
  document.getElementById('smartTab-inbox').classList.toggle('active', tab === 'inbox');
  document.getElementById('smart-build').style.display = tab === 'build' ? '' : 'none';
  document.getElementById('smart-inbox').style.display = tab === 'inbox' ? '' : 'none';
  if (tab === 'inbox') renderSubmissions();
}

/* ---- Submissions storage ---- */
const SUBMISSIONS_KEY = 'smartlink-submissions';

function getSubmissions() {
  try {
    return JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || '[]');
  } catch (e) { return []; }
}

function renderSubmissions() {
  const subs = getSubmissions();
  const container = document.getElementById('submissionsList');

  if (subs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="icon">📭</div>
        No submissions yet. When someone fills out your smart link form, their data will appear here.
      </div>`;
    return;
  }

  // Sort by date descending
  subs.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));

  container.innerHTML = subs.map((s, i) => {
    const date = new Date(s.submittedAt).toLocaleString();
    const dataRows = Object.entries(s.data || {}).map(([k, v]) =>
      `<div class="submission-row"><span class="key">${escSmart(k)}</span><span class="val">${escSmart(v)}</span></div>`
    ).join('');

    const payInfo = s.payment ? `
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
        <div class="submission-row"><span class="key">Payment</span><span class="val">${escSmart(s.payment.amount || 'Flexible')} ${escSmart(s.payment.token || '')} on ${escSmart(s.payment.chain || '')}</span></div>
      </div>
    ` : '';

    return `
      <div class="submission-item">
        <div class="submission-header">
          <span style="font-weight:700;font-size:14px;">#${subs.length - i} — ${escSmart(s.linkTitle || 'Submission')}</span>
          <span class="submission-date">${escSmart(date)}</span>
        </div>
        <div class="submission-data">
          ${dataRows}
        </div>
        ${payInfo}
      </div>
    `;
  }).join('');
}

function exportSubmissionsCSV() {
  const subs = getSubmissions();
  if (subs.length === 0) { showToast('No submissions to export', true); return; }

  // Collect all unique field keys
  const allKeys = new Set();
  subs.forEach(s => Object.keys(s.data || {}).forEach(k => allKeys.add(k)));
  const keys = Array.from(allKeys);
  const headers = ['Date', 'Link Title', ...keys, 'Payment Chain', 'Payment Amount', 'Payment Token'];

  const rows = subs.map(s => {
    const date = new Date(s.submittedAt).toISOString();
    const vals = keys.map(k => csvEscape(s.data?.[k] || ''));
    const pay = s.payment || {};
    return [date, csvEscape(s.linkTitle || ''), ...vals, csvEscape(pay.chain || ''), csvEscape(pay.amount || ''), csvEscape(pay.token || '')].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  downloadFile(csv, 'smartlink-submissions.csv', 'text/csv');
  showToast('✅ CSV exported!');
}

function csvEscape(s) {
  s = String(s);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function exportSubmissionsJSON() {
  const subs = getSubmissions();
  if (subs.length === 0) { showToast('No submissions to export', true); return; }
  downloadFile(JSON.stringify(subs, null, 2), 'smartlink-submissions.json', 'application/json');
  showToast('✅ JSON exported!');
}

function clearSubmissions() {
  if (confirm('Delete all submissions? This cannot be undone.')) {
    localStorage.removeItem(SUBMISSIONS_KEY);
    renderSubmissions();
    showToast('All submissions cleared!');
  }
}
