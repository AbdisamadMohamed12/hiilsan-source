const http = require('http');

function request(method, path, data, token) {
  return new Promise((resolve, reject) => {
    const body = data ? JSON.stringify(data) : '';
    const opts = {
      hostname: 'localhost', port: 5000, path, method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (body) opts.headers['Content-Length'] = Buffer.byteLength(body);
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    const req = http.request(opts, (resp) => {
      let result = '';
      resp.on('data', c => result += c);
      resp.on('end', () => {
        try { resolve({ status: resp.statusCode, data: JSON.parse(result) }); }
        catch(e) { resolve({ status: resp.statusCode, data: result }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

(async () => {
  try {
    const login = await request('POST', '/api/auth/login', { email: 'admin@hiilsan.com', password: 'password123' });
    const token = login.data.token;
    console.log('✅ Logged in\n');

    // Get initial bank balance
    const b0 = await request('GET', '/api/bank-accounts', null, token);
    const bank1 = b0.data.data.find(a => a.id === 1);
    console.log(`📊 INITIAL: ${bank1.name} = $${bank1.balance}`);

    // Test 1: Expense - should DECREASE bank
    console.log('\n--- TEST 1: Expense ---');
    const exp = await request('POST', '/api/expenses', {
      expense_category_id: 1,
      amount: 25,
      description: 'Test office supply',
      date: '2026-04-29',
      bank_account_id: 1,
      status: 'approved'
    }, token);
    console.log(`Expense (status ${exp.status}): ${exp.data.message || JSON.stringify(exp.data).slice(0, 100)}`);
    
    const b1 = await request('GET', '/api/bank-accounts', null, token);
    const bank1After = b1.data.data.find(a => a.id === 1);
    console.log(`Bank after expense: $${bank1After.balance} (should be -$25)`);

    // Test 2: Other Income - should INCREASE bank
    console.log('\n--- TEST 2: Other Income ---');
    const inc = await request('POST', '/api/other-income', {
      description: 'Consultation fee',
      amount: 100,
      category: 'Service Income',
      date: '2026-04-29',
      bank_account_id: 1
    }, token);
    console.log(`Other Income (status ${inc.status}): ${JSON.stringify(inc.data).slice(0, 100)}`);
    
    const b2 = await request('GET', '/api/bank-accounts', null, token);
    const bank1After2 = b2.data.data.find(a => a.id === 1);
    console.log(`Bank after income: $${bank1After2.balance} (should be +$100)`);

    // Test 3: Accounts Summary
    console.log('\n--- TEST 3: Chart of Accounts Summary ---');
    const summary = await request('GET', '/api/accounts/summary', null, token);
    if (summary.status === 200) {
      console.log(`Assets: $${summary.data.assets?.total} (${summary.data.assets?.accounts?.length} accounts)`);
      console.log(`Liabilities: $${summary.data.liabilities?.total} (${summary.data.liabilities?.accounts?.length} accounts)`);
      console.log(`Equity: $${summary.data.equity?.total} (${summary.data.equity?.accounts?.length} accounts)`);
    } else {
      console.log(`Summary failed (${summary.status}):`, JSON.stringify(summary.data).slice(0, 200));
    }

    // Test 4: Journal Entries - fetch accounts
    console.log('\n--- TEST 4: Accounts list for Journal Entries ---');
    const accts = await request('GET', '/api/accounts', null, token);
    if (accts.status === 200) {
      const list = accts.data.data || accts.data || [];
      console.log(`Accounts: ${list.length} found`);
      list.slice(0, 3).forEach(a => console.log(`  ${a.code} - ${a.name}: $${a.balance}`));
    }

    // Test 5: Journal Entries - fetch
    console.log('\n--- TEST 5: Journal Entries ---');
    const journals = await request('GET', '/api/journal-entries', null, token);
    console.log(`Entries (status ${journals.status}): ${journals.data.data?.length || 0} entries`);

    console.log('\n✅ All tests complete!');
  } catch (e) {
    console.error('Error:', e.message);
  }
})();
