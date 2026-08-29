# ChainLink Hub 🔗

A universal crypto wallet link generator, smart payment link builder, and live blockchain transaction tracker — all in one installable PWA.

## Features

### 💳 Wallet Link Generator (Single & Batch)
Generate standards-compliant payment deep links for **12+ chains**:
- **EVM**: Ethereum, Polygon, BNB Chain, Arbitrum, Optimism, Base, Avalanche (EIP-681)
- **Solana** (Solana Pay)
- **Bitcoin & Litecoin** (BIP-21)
- **TON**, **Tron** (TronLink)
- **Venmo**, **Cash App**, **PayPal**

### 🔗 Smart Links (Form Builder)
Build custom branded payment landing pages that collect receiver information (legal name, email, mobile, custom fields) *before* payment. Submissions are delivered via Web3Forms email, webhooks, or a built-in local inbox.

### 📊 Transaction Tracker (ChainTrack)
Paste any transaction hash to track live status across multiple blockchains — with real-time confirmations, USD value, multi-source verification, audit logs, and printable proof exports.

## Shareable Links — How They Work

Every link generated is a **clickable `https://` URL** that works anywhere — email, SMS, chat, social media. No pre-tracking step required.

The link opens a **receiver landing page** (`receiver.html`) that:
1. Decodes the payment configuration from the URL hash
2. Displays a branded payment summary with QR code
3. Optionally collects receiver info via a form
4. Launches the recipient's wallet app via a deep link

Advanced users can still access the raw wallet deep link (`ethereum:`, `solana:`, `bitcoin:`, etc.) via the "Show raw wallet link" expander.

## Deployment

This is a fully static site — deploy to any static host:

### GitHub Pages
1. Push this repository to GitHub
2. Go to **Settings → Pages**
3. Set source to **Deploy from a branch → `main` / root**
4. Your site will be live at `https://<username>.github.io/<repo>/`

The `.nojekyll` file ensures GitHub Pages serves all files (including `js/` and `css/`) without Jekyll processing.

### Other hosts
Works on Netlify, Vercel, Cloudflare Pages, or any static file server. No build step required.

## Tech Stack
- Vanilla HTML/CSS/JS (no frameworks, no build step)
- Installable PWA with service worker & manifest
- Local-first: all data stored in the browser (localStorage)
- Free public RPC endpoints & CoinGecko price API (no API keys needed)

## Project Structure
```
├── index.html          # Main app (generator + smart links + tracker)
├── receiver.html       # Smart link receiver / payment landing page
├── manifest.json       # PWA manifest
├── sw.js               # Service worker
├── css/                # Stylesheets
├── js/                 # Application logic
│   ├── linkgen.js      # Link generation + smart links
│   ├── tracker.js      # Transaction tracker controller
│   ├── api.js          # Blockchain RPC API layer
│   ├── auth.js         # PIN/biometric authentication
│   ├── hub.js          # PWA shell / navigation
│   └── qr.js           # QR code helper
└── icons/              # PWA icons & favicons
```

## License
MIT
