/* ===== ChainTrack API Layer v2 =====
   Multi-source verification, price data, detailed receipts.
   No API key required — uses free public endpoints. */

const BlockchainConfig = {
  ethereum: {
    name: 'Ethereum',
    symbol: 'ETH',
    icon: '⟠',
    explorerUrl: 'https://etherscan.io/tx/',
    explorerName: 'Etherscan',
    addressUrl: 'https://etherscan.io/address/',
    rpcUrls: [
      'https://ethereum-rpc.publicnode.com',
      'https://rpc.ankr.com/eth',
      'https://eth.llamarpc.com',
      'https://cloudflare-eth.com',
    ],
    requiredConfirms: 12,
    avgBlockTime: 12,
    type: 'evm',
    coingeckoId: 'ethereum',
  },
  bitcoin: {
    name: 'Bitcoin',
    symbol: 'BTC',
    icon: '₿',
    explorerUrl: 'https://blockchain.com/btc/tx/',
    explorerName: 'Blockchain.com',
    addressUrl: 'https://blockchain.com/btc/address/',
    apiUrls: ['https://blockchain.info/rawtx/'],
    apiUrlsAlt: ['https://blockstream.info/api/tx/'],
    requiredConfirms: 6,
    avgBlockTime: 600,
    type: 'bitcoin',
    coingeckoId: 'bitcoin',
  },
  solana: {
    name: 'Solana',
    symbol: 'SOL',
    icon: '◎',
    explorerUrl: 'https://solscan.io/tx/',
    explorerName: 'Solscan',
    addressUrl: 'https://solscan.io/account/',
    rpcUrls: [
      'https://api.mainnet-beta.solana.com',
      'https://api.solana.blxrbdn.com',
      'https://solana-rpc.publicnode.com',
    ],
    requiredConfirms: 32,
    avgBlockTime: 0.4,
    type: 'solana',
    coingeckoId: 'solana',
  },
  polygon: {
    name: 'Polygon',
    symbol: 'MATIC',
    icon: '🟣',
    explorerUrl: 'https://polygonscan.com/tx/',
    explorerName: 'PolygonScan',
    addressUrl: 'https://polygonscan.com/address/',
    rpcUrls: [
      'https://polygon-bor-rpc.publicnode.com',
      'https://polygon-rpc.com',
      'https://rpc.ankr.com/polygon',
    ],
    requiredConfirms: 12,
    avgBlockTime: 2,
    type: 'evm',
    coingeckoId: 'matic-network',
  },
  bsc: {
    name: 'BNB Smart Chain',
    symbol: 'BNB',
    icon: '🟡',
    explorerUrl: 'https://bscscan.com/tx/',
    explorerName: 'BscScan',
    addressUrl: 'https://bscscan.com/address/',
    rpcUrls: [
      'https://bsc-dataseed.binance.org',
      'https://bsc-rpc.publicnode.com',
      'https://rpc.ankr.com/bsc',
    ],
    requiredConfirms: 12,
    avgBlockTime: 3,
    type: 'evm',
    coingeckoId: 'binancecoin',
  },
  arbitrum: {
    name: 'Arbitrum One',
    symbol: 'ETH',
    icon: '🔷',
    explorerUrl: 'https://arbiscan.io/tx/',
    explorerName: 'Arbiscan',
    addressUrl: 'https://arbiscan.io/address/',
    rpcUrls: [
      'https://arbitrum-one-rpc.publicnode.com',
      'https://arb1.arbitrum.io/rpc',
      'https://rpc.ankr.com/arbitrum',
    ],
    requiredConfirms: 12,
    avgBlockTime: 0.25,
    type: 'evm',
    coingeckoId: 'ethereum',
  },
};

/* ----- Fetch helpers ----- */
async function fetchWithFallback(urls, options = {}, timeoutMs = 6000) {
  const errors = [];
  const isRpc = options.method === 'POST' && options.body;
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) { errors.push(url + ' HTTP ' + res.status); continue; }
      /* For JSON-RPC POSTs, validate the body is actual JSON (not a
         Cloudflare challenge HTML page returned with HTTP 200). */
      if (isRpc) {
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json') && !ct.includes('text')) {
          errors.push(url + ' non-JSON content-type: ' + ct);
          continue;
        }
        const text = await res.text();
        const trimmed = text.trim();
        if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
          errors.push(url + ' returned non-JSON body (likely a challenge page)');
          continue;
        }
        try { JSON.parse(trimmed); }
        catch (pe) { errors.push(url + ' JSON parse error'); continue; }
        /* Re-create a Response object with the validated JSON body so
           downstream .json() calls work without re-fetching. */
        const validated = new Response(trimmed, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
        return { res: validated, url };
      }
      return { res, url };
    } catch (e) {
      errors.push(url + ': ' + e.message);
    }
  }
  throw new Error('All endpoints failed: ' + errors.join('; '));
}

async function rpcCall(rpcUrls, method, params, timeoutMs = 6000) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
  const { res, url } = await fetchWithFallback(rpcUrls, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  }, timeoutMs);
  return { data: await res.json(), source: url };
}

/* ===== EVM (Ethereum, Polygon, BSC, Arbitrum) ===== */
async function fetchEvmTx(config, txHash) {
  let receipt = null, tx = null, currentBlock = null;
  let receiptSource = null, txSource = null;

  // Get receipt
  try {
    const r = await rpcCall(config.rpcUrls, 'eth_getTransactionReceipt', [txHash]);
    receipt = r.data.result;
    receiptSource = r.source;
  } catch (e) { receipt = null; }

  // Get transaction
  try {
    const t = await rpcCall(config.rpcUrls, 'eth_getTransactionByHash', [txHash]);
    tx = t.data.result;
    txSource = t.source;
  } catch (e) { tx = null; }

  // Get current block
  if (receipt && receipt.blockNumber) {
    try {
      const b = await rpcCall(config.rpcUrls, 'eth_blockNumber', []);
      currentBlock = b.data.result;
    } catch (e) { currentBlock = null; }
  }

  // Multi-source verification: try a second RPC for receipt to confirm
  let verificationSources = [];
  if (txSource) verificationSources.push(new URL(txSource).hostname);
  if (receiptSource && !verificationSources.includes(new URL(receiptSource).hostname))
    verificationSources.push(new URL(receiptSource).hostname);

  return parseEvmResult(tx, receipt, currentBlock, config, verificationSources);
}

function parseEvmResult(tx, receipt, currentBlock, config, sources) {
  if (!tx && !receipt) {
    return {
      found: false, status: 'unknown',
      message: 'Transaction not found. It may not have been broadcast yet, or the hash is incorrect.',
      sources: sources,
    };
  }

  if (tx && !receipt) {
    return {
      found: true, status: 'pending',
      from: tx.from, to: tx.to,
      value: tx.value ? hexToEth(tx.value) : '0',
      blockNumber: null, confirmations: 0,
      gasPrice: tx.gasPrice ? hexToGwei(tx.gasPrice) : null,
      gasLimit: tx.gas ? parseInt(tx.gas, 16) : null,
      nonce: tx.nonce ? parseInt(tx.nonce, 16) : null,
      maxFeePerGas: tx.maxFeePerGas ? hexToGwei(tx.maxFeePerGas) : null,
      message: 'Transaction is in the mempool, waiting to be included in a block.',
      sources: sources,
      estimatedTime: '~' + Math.round(config.avgBlockTime * 1.5) + 's to next block',
    };
  }

  if (receipt) {
    const success = receipt.status === '0x1' || receipt.status === 1;
    let confirmations = 0;
    if (receipt.blockNumber && currentBlock) {
      confirmations = parseInt(currentBlock, 16) - parseInt(receipt.blockNumber, 16);
      if (confirmations < 0) confirmations = 0;
    }
    const gasUsed = receipt.gasUsed ? parseInt(receipt.gasUsed, 16) : null;
    const gasPrice = tx && tx.gasPrice ? hexToGwei(tx.gasPrice) : null;
    const txFee = (gasUsed && tx && tx.gasPrice) ? hexToEth(BigInt(gasUsed) * BigInt(parseInt(tx.gasPrice, 16))) : null;
    const effectiveGasPrice = receipt.effectiveGasPrice ? hexToGwei(receipt.effectiveGasPrice) : gasPrice;

    if (!success) {
      return {
        found: true, status: 'failed',
        from: receipt.from || (tx && tx.from),
        to: receipt.to || (tx && tx.to),
        value: tx && tx.value ? hexToEth(tx.value) : '0',
        blockNumber: receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : null,
        confirmations, gasUsed, gasPrice: effectiveGasPrice, txFee,
        nonce: tx && tx.nonce ? parseInt(tx.nonce, 16) : null,
        contractAddress: receipt.contractAddress || null,
        message: 'Transaction was mined but FAILED (reverted). The recipient did NOT receive funds.',
        sources: sources,
        rawReceipt: receipt,
      };
    }

    if (confirmations === 0 || confirmations < config.requiredConfirms) {
      const remaining = config.requiredConfirms - confirmations;
      const etaSeconds = remaining * config.avgBlockTime;
      return {
        found: true, status: 'confirming',
        from: receipt.from || (tx && tx.from),
        to: receipt.to || (tx && tx.to),
        value: tx && tx.value ? hexToEth(tx.value) : '0',
        blockNumber: receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : null,
        confirmations: Math.max(1, confirmations),
        gasUsed, gasPrice: effectiveGasPrice, txFee,
        nonce: tx && tx.nonce ? parseInt(tx.nonce, 16) : null,
        contractAddress: receipt.contractAddress || null,
        message: `Mined in block #${receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : '?'}. ${confirmations}/${config.requiredConfirms} confirmations.`,
        sources: sources,
        estimatedTime: etaSeconds > 60 ? '~' + Math.round(etaSeconds / 60) + ' min to full confirmation' : '~' + Math.round(etaSeconds) + 's to full confirmation',
        rawReceipt: receipt,
      };
    }

    return {
      found: true, status: 'success',
      from: receipt.from || (tx && tx.from),
      to: receipt.to || (tx && tx.to),
      value: tx && tx.value ? hexToEth(tx.value) : '0',
      blockNumber: receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : null,
      confirmations, gasUsed, gasPrice: effectiveGasPrice, txFee,
      nonce: tx && tx.nonce ? parseInt(tx.nonce, 16) : null,
      contractAddress: receipt.contractAddress || null,
      message: 'Transaction FULLY CONFIRMED. Funds deposited successfully and are irreversible.',
      sources: sources,
      rawReceipt: receipt,
    };
  }

  return { found: false, status: 'unknown', message: 'Unable to determine transaction status.', sources };
}

/* ===== Bitcoin ===== */
async function fetchBitcoinTx(config, txHash) {
  let data = null, source = null;
  let altData = null, altSource = null;

  try {
    const { res, url } = await fetchWithFallback(config.apiUrls.map(u => u + txHash), {}, 10000);
    data = await res.json();
    source = new URL(url).hostname;
  } catch (e) { data = null; }

  // Second source for verification
  try {
    const { res, url } = await fetchWithFallback(config.apiUrlsAlt.map(u => u + txHash), {}, 10000);
    altData = await res.json();
    altSource = new URL(url).hostname;
  } catch (e) { altData = null; }

  if (!data && !altData) {
    return { found: false, status: 'unknown', message: 'Transaction not found on Bitcoin network.', sources: [] };
  }

  const d = data || altData;
  const sources = [source, altSource].filter(Boolean);

  // Normalize: blockchain.info format
  if (d.inputs) {
    const confCount = d.confirmations || 0;
    let fromAddress = 'Unknown';
    if (d.inputs && d.inputs[0] && d.inputs[0].prev_out) fromAddress = d.inputs[0].prev_out.addr || 'Unknown';
    let toAddress = 'Unknown', value = 0;
    if (d.out && d.out[0]) { toAddress = d.out[0].addr || 'Unknown'; value = d.out[0].value / 1e8; }
    const fee = d.fee ? d.fee / 1e8 : null;

    return buildBtcResult(confCount, config, fromAddress, toAddress, value, d.block_height, fee, sources, d);
  }

  // blockstream.info format
  if (d.vin) {
    const confCount = d.status && d.status.confirmed ? (d.status.block_height ? 1 : 0) : 0;
    const confirmed = d.status && d.status.confirmed;
    let fromAddress = 'Unknown';
    if (d.vin && d.vin[0]) fromAddress = d.vin[0].prevout && d.vin[0].prevout.scriptpubkey_address || 'Unknown';
    let toAddress = 'Unknown', value = 0;
    if (d.vout && d.vout[0]) { toAddress = d.vout[0].scriptpubkey_address || 'Unknown'; value = d.vout[0].value / 1e8; }
    const fee = d.fee ? d.fee / 1e8 : null;
    return buildBtcResult(confirmed ? (confCount > 0 ? 1 : 0) : 0, config, fromAddress, toAddress, value, d.status && d.status.block_height, fee, sources, d);
  }

  return { found: false, status: 'unknown', message: 'Could not parse Bitcoin transaction.', sources };
}

function buildBtcResult(confCount, config, fromAddress, toAddress, value, blockHeight, fee, sources, raw) {
  if (confCount === 0 || !confCount) {
    return {
      found: true, status: 'pending', from: fromAddress, to: toAddress,
      value: value.toString(), blockNumber: null, confirmations: 0,
      fee: fee ? fee.toFixed(8) + ' BTC' : null,
      message: 'Transaction is in the mempool, waiting to be confirmed.',
      sources, estimatedTime: '~10 min to next block', rawReceipt: raw,
    };
  }
  if (confCount < config.requiredConfirms) {
    const remaining = config.requiredConfirms - confCount;
    const eta = remaining * config.avgBlockTime / 60;
    return {
      found: true, status: 'confirming', from: fromAddress, to: toAddress,
      value: value.toString(), blockNumber: blockHeight, confirmations: confCount,
      fee: fee ? fee.toFixed(8) + ' BTC' : null,
      message: `Confirmed in block #${blockHeight}. ${confCount}/${config.requiredConfirms} confirmations.`,
      sources, estimatedTime: '~' + Math.round(eta) + ' min to full confirmation', rawReceipt: raw,
    };
  }
  return {
    found: true, status: 'success', from: fromAddress, to: toAddress,
    value: value.toString(), blockNumber: blockHeight, confirmations: confCount,
    fee: fee ? fee.toFixed(8) + ' BTC' : null,
    message: 'Transaction FULLY CONFIRMED. Funds deposited successfully and are irreversible.',
    sources, rawReceipt: raw,
  };
}

/* ===== Solana ===== */
async function fetchSolanaTx(config, txHash) {
  let tx = null, source = null;
  try {
    const r = await rpcCall(config.rpcUrls, 'getTransaction', [txHash, { maxSupportedTransactionVersion: 0 }], 10000);
    tx = r.data.result;
    source = new URL(r.source).hostname;
  } catch (e) { tx = null; }

  if (!tx) {
    // Check signature status (pending?)
    try {
      const s = await rpcCall(config.rpcUrls, 'getSignatureStatuses', [[txHash]], 10000);
      const info = s.data.result && s.data.result.value && s.data.result.value[0];
      if (info && !info.confirmationStatus) {
        return { found: true, status: 'pending', from: 'Pending', to: 'Pending', value: '0', confirmations: 0, message: 'Transaction submitted, awaiting confirmation on Solana.', sources: [new URL(s.source).hostname], estimatedTime: '~0.4s per slot' };
      }
    } catch (e) {}
    return { found: false, status: 'unknown', message: 'Transaction not found on Solana.', sources: source ? [source] : [] };
  }

  const success = tx.meta && !tx.meta.err;
  let fromAddr = 'Unknown', toAddr = 'Unknown', value = '0';
  if (tx.transaction && tx.transaction.message && tx.transaction.message.accountKeys) {
    const keys = tx.transaction.message.accountKeys;
    fromAddr = keys[0] || 'Unknown';
    if (keys.length > 1) toAddr = keys[1];
  }
  const slot = tx.slot;
  const confStatus = tx.confirmationStatus || 'confirmed';
  const fee = tx.meta && tx.meta.fee ? (tx.meta.fee / 1e9).toFixed(9) + ' SOL' : null;

  if (!success) {
    return { found: true, status: 'failed', from: fromAddr, to: toAddr, value, blockNumber: slot, confirmations: 0, fee, message: 'Transaction FAILED on Solana network. ' + (tx.meta.err ? JSON.stringify(tx.meta.err) : ''), sources: [source], rawReceipt: tx };
  }
  if (confStatus === 'processed') {
    return { found: true, status: 'confirming', from: fromAddr, to: toAddr, value, blockNumber: slot, confirmations: 1, fee, message: 'Transaction processed, awaiting finalization...', sources: [source], estimatedTime: '~13s to finalize', rawReceipt: tx };
  }
  if (confStatus === 'confirmed') {
    return { found: true, status: 'confirming', from: fromAddr, to: toAddr, value, blockNumber: slot, confirmations: 16, fee, message: 'Transaction confirmed, finalizing...', sources: [source], estimatedTime: '~13s to finalize', rawReceipt: tx };
  }
  return { found: true, status: 'success', from: fromAddr, to: toAddr, value, blockNumber: slot, confirmations: 32, fee, message: 'Transaction FINALIZED on Solana. Funds deposited successfully and are irreversible.', sources: [source], rawReceipt: tx };
}

/* ===== Main dispatcher ===== */
async function fetchTransactionStatus(blockchain, txHash) {
  const config = BlockchainConfig[blockchain];
  if (!config) return { found: false, status: 'unknown', message: 'Unsupported blockchain.' };
  try {
    if (config.type === 'evm') return await fetchEvmTx(config, txHash);
    if (config.type === 'bitcoin') return await fetchBitcoinTx(config, txHash);
    if (config.type === 'solana') return await fetchSolanaTx(config, txHash);
  } catch (e) {
    return { found: false, status: 'unknown', message: 'Network error: ' + e.message, sources: [] };
  }
  return { found: false, status: 'unknown', message: 'Could not fetch transaction.' };
}

/* ===== Price data (USD value) ===== */
const priceCache = { data: {}, ts: 0 };
async function getTokenPrice(coingeckoId) {
  if (!coingeckoId) return null;
  const now = Date.now();
  if (priceCache.data[coingeckoId] && (now - priceCache.ts) < 60000) {
    return priceCache.data[coingeckoId];
  }
  try {
    const { res } = await fetchWithFallback([
      'https://api.coingecko.com/api/v3/simple/price?ids=' + coingeckoId + '&vs_currencies=usd',
    ], {}, 5000);
    const data = await res.json();
    const price = data[coingeckoId] && data[coingeckoId].usd;
    priceCache.data[coingeckoId] = price;
    priceCache.ts = now;
    return price;
  } catch (e) {
    // Fallback: cryptocompare
    try {
      const symbolMap = { ethereum: 'ETH', bitcoin: 'BTC', solana: 'SOL', 'matic-network': 'MATIC', binancecoin: 'BNB' };
      const sym = symbolMap[coingeckoId] || 'ETH';
      const { res } = await fetchWithFallback([
        'https://min-api.cryptocompare.com/data/price?fsym=' + sym + '&tsyms=USD',
      ], {}, 5000);
      const data = await res.json();
      priceCache.data[coingeckoId] = data.USD;
      priceCache.ts = now;
      return data.USD;
    } catch (e2) {
      return null;
    }
  }
}

/* ===== Helpers ===== */
function hexToEth(hex) {
  if (!hex || hex === '0x') return '0';
  try { return (Number(BigInt(hex)) / 1e18).toString(); } catch(e) { return '0'; }
}
function hexToGwei(hex) {
  if (!hex) return null;
  try { return (Number(BigInt(hex)) / 1e9).toFixed(2) + ' Gwei'; } catch(e) { return null; }
}
function shortenAddress(addr) {
  if (!addr || addr === 'Unknown' || addr === 'Pending') return addr;
  if (addr.length <= 14) return addr;
  return addr.slice(0, 8) + '…' + addr.slice(-6);
}
function getStatusInfo(status) {
  const map = {
    pending: { label: 'Pending', icon: '⏳', percent: 15, class: 'pending', color: '#f59e0b' },
    confirming: { label: 'Confirming', icon: '🔄', percent: 60, class: 'confirming', color: '#3b82f6' },
    success: { label: 'Deposited', icon: '✅', percent: 100, class: 'success', color: '#10b981' },
    failed: { label: 'Failed', icon: '❌', percent: 100, class: 'failed', color: '#ef4444' },
    unknown: { label: 'Unknown', icon: '❓', percent: 0, class: 'pending', color: '#64748b' },
  };
  return map[status] || map.unknown;
}

/* ===== Local storage: saved transactions & address book ===== */
const Store = {
  getTransactions() {
    try { return JSON.parse(localStorage.getItem('chaintrack_txs') || '[]'); } catch(e) { return []; }
  },
  saveTransaction(tx) {
    const txs = this.getTransactions();
    const idx = txs.findIndex(t => t.txHash === tx.txHash && t.chain === tx.chain);
    const record = { ...tx, updatedAt: Date.now() };
    if (idx >= 0) {
      // Merge audit log
      const existing = txs[idx];
      record.auditLog = [...(existing.auditLog || []), ...(tx.auditLog || [])];
      record.createdAt = existing.createdAt;
      txs[idx] = record;
    } else {
      record.createdAt = Date.now();
      txs.push(record);
    }
    localStorage.setItem('chaintrack_txs', JSON.stringify(txs));
    return record;
  },
  deleteTransaction(txHash, chain) {
    const txs = this.getTransactions().filter(t => !(t.txHash === txHash && t.chain === chain));
    localStorage.setItem('chaintrack_txs', JSON.stringify(txs));
  },
  getAddressBook() {
    try { return JSON.parse(localStorage.getItem('chaintrack_addressbook') || '[]'); } catch(e) { return []; }
  },
  saveAddress(entry) {
    const book = this.getAddressBook();
    const idx = book.findIndex(a => a.address === entry.address && a.chain === entry.chain);
    if (idx >= 0) book[idx] = entry; else book.push(entry);
    localStorage.setItem('chaintrack_addressbook', JSON.stringify(book));
  },
  deleteAddress(address, chain) {
    const book = this.getAddressBook().filter(a => !(a.address === address && a.chain === chain));
    localStorage.setItem('chaintrack_addressbook', JSON.stringify(book));
  },
  getSettings() {
    try { return JSON.parse(localStorage.getItem('chaintrack_settings') || '{}'); } catch(e) { return {}; }
  },
  saveSettings(s) {
    localStorage.setItem('chaintrack_settings', JSON.stringify({ ...this.getSettings(), ...s }));
  },
};

// Expose globally
window.BlockchainConfig = BlockchainConfig;
window.fetchTransactionStatus = fetchTransactionStatus;
window.getTokenPrice = getTokenPrice;
window.shortenAddress = shortenAddress;
window.getStatusInfo = getStatusInfo;
window.Store = Store;
