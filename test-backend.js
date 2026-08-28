/* Quick E2E backend test for ChainLink Hub tracking API */
const BASE = 'http://localhost:3001';
let pass = 0, fail = 0;
function chk(name, cond, extra) {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name} ${extra||''}`); }
}
async function j(method, path, body, headers) {
  const opt = { method, headers: headers || {} };
  if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(BASE + path, opt);
  let data = null; try { data = await r.json(); } catch(e){}
  return { status: r.status, data };
}

(async () => {
  console.log('\n=== ChainLink Hub Backend Tests ===\n');

  // 1. login with wrong PIN
  let r = await j('POST', '/api/login', { pin: '0000' });
  chk('wrong PIN rejected (401)', r.status === 401);

  // 2. login with correct PIN
  r = await j('POST', '/api/login', { pin: '1234' });
  chk('correct PIN returns token', r.status === 200 && !!r.data.token);
  const tok = r.data.token;
  const H = { Authorization: 'Bearer ' + tok };

  // 3. /api/me with token
  r = await j('GET', '/api/me', null, H);
  chk('/api/me verifies token', r.status === 200 && r.data.admin === true);

  // 4. create tracking (no pin)
  r = await j('POST', '/api/trackings', {
    label: 'Test Payment', amount: '0.5', symbol: 'ETH', network: 'Ethereum',
    from_addr: '0xaaa', to_addr: '0xbbb', tx_hash: '0xccc', explorer: 'https://etherscan.io/tx/0xccc',
    memo: 'Order #1', status: 'pending'
  }, H);
  chk('create tracking returns token+url', r.status === 200 && !!r.data.token && !!r.data.url);
  const id = r.data.id, token = r.data.token, url = r.data.url;
  console.log('     url:', url);

  // 5. create tracking with PIN + expiry
  const future = Math.floor(Date.now()/1000) + 3600;
  r = await j('POST', '/api/trackings', {
    label: 'PIN Protected', amount: '1.0', symbol: 'BTC', network: 'Bitcoin',
    status: 'pending', pin: '4321', expires_at: future
  }, H);
  chk('create PIN+expiry tracking', r.status === 200 && r.data.has_pin === true && r.data.expires_at === future);
  const pinId = r.data.id, pinToken = r.data.token;

  // 6. list trackings
  r = await j('GET', '/api/trackings', null, H);
  chk('list trackings returns array', r.status === 200 && Array.isArray(r.data) && r.data.length === 2);
  chk('list includes view_count', typeof r.data[0].view_count === 'number');

  // 7. get single tracking
  r = await j('GET', '/api/trackings/' + id, null, H);
  chk('get single tracking with history', r.status === 200 && Array.isArray(r.data.history) && r.data.history.length >= 1);

  // 8. patch status (pending -> confirming)
  r = await j('PATCH', '/api/trackings/' + id, { status: 'confirming', note: '1 confirmation' }, H);
  chk('patch status confirming', r.status === 200 && r.data.status === 'confirming');

  // 9. patch invalid status
  r = await j('PATCH', '/api/trackings/' + id, { status: 'bogus' }, H);
  chk('invalid status rejected (400)', r.status === 400);

  // 10. patch status -> processing -> successful (history grows)
  await j('PATCH', '/api/trackings/' + id, { status: 'processing', note: 'sending' }, H);
  r = await j('PATCH', '/api/trackings/' + id, { status: 'successful', note: 'done' }, H);
  chk('patch status successful', r.data.status === 'successful');
  r = await j('GET', '/api/trackings/' + id, null, H);
  chk('history has 4 entries', r.data.history.length === 4);

  // 11. public GET /api/track/:token (no auth)
  r = await j('GET', '/api/track/' + token);
  chk('public track JSON no-auth', r.status === 200 && r.data.status === 'successful' && Array.isArray(r.data.history));

  // 12. public POST /api/track/:token/view — records a view
  r = await j('POST', '/api/track/' + token + '/view', {});
  chk('public view records (view_recorded true first time)', r.status === 200 && r.data.view_recorded === true);

  // 13. public view again immediately — de-duped
  r = await j('POST', '/api/track/' + token + '/view', {});
  chk('second view within 60s de-duped', r.data.view_recorded === false);

  // 14. list shows view_count=1
  r = await j('GET', '/api/trackings', null, H);
  const t1 = r.data.find(t => t.id === id);
  chk('view_count incremented to 1', t1 && t1.view_count === 1);

  // 15. PIN-protected: verify-pin wrong
  r = await j('POST', '/api/track/' + pinToken + '/verify-pin', { pin: '0000' });
  chk('PIN wrong rejected (401)', r.status === 401);

  // 16. PIN-protected: verify-pin correct
  r = await j('POST', '/api/track/' + pinToken + '/verify-pin', { pin: '4321' });
  chk('PIN correct returns data', r.status === 200 && r.data.valid === true && r.data.label === 'PIN Protected');

  // 17. public GET /track/:token HTML page
  r = await fetch(BASE + '/track/' + token);
  const html = await r.text();
  chk('public /track/:token returns HTML', r.status === 200 && html.includes('ChainLink Hub') && html.includes('successful'));

  // 18. GET /track/bogus -> not found page
  r = await fetch(BASE + '/track/bogustoken123');
  const html2 = await r.text();
  chk('bogus token -> not found page', html2.includes('Tracking Not Found'));

  // 19. static file serving (index.html)
  r = await fetch(BASE + '/');
  const idx = await r.text();
  chk('static index.html served', r.status === 200 && idx.includes('ChainLink Hub'));

  // 20. export
  r = await j('GET', '/api/trackings-export', null, H);
  chk('export returns array', r.status === 200 && Array.isArray(r.data));

  // 21. change PIN
  r = await j('POST', '/api/change-pin', { currentPin: '1234', newPin: '5678' }, H);
  chk('change PIN succeeds', r.status === 200 && r.data.ok === true);
  r = await j('POST', '/api/login', { pin: '5678' });
  chk('login with new PIN works', r.status === 200 && !!r.data.token);
  // revert
  await j('POST', '/api/change-pin', { currentPin: '5678', newPin: '1234' }, H);

  // 22. delete tracking
  r = await j('DELETE', '/api/trackings/' + pinId, null, H);
  chk('delete tracking ok', r.status === 200 && r.data.ok === true);
  r = await j('GET', '/api/trackings/' + pinId, null, H);
  chk('deleted tracking 404', r.status === 404);

  // 23. expired link: create with past expiry
  const past = Math.floor(Date.now()/1000) - 100;
  r = await j('POST', '/api/trackings', { label: 'Expired', status: 'pending', expires_at: past }, H);
  const expToken = r.data.token;
  r = await j('GET', '/api/track/' + expToken);
  chk('expired link returns expired:true', r.data.found === true && r.data.expired === true);

  console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
  process.exit(fail ? 1 : 0);
})();
