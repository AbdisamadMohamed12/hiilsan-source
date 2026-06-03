const models = require('./server/models');
(async () => {
  try {
    const bank = await models.BankAccount.findOne({ where: { status: 'active' } });
    const product = await models.Product.findOne();
    const customer = await models.Customer.findOne();
    if (!bank || !product || !customer) {
      console.error('missing data', { bank: !!bank, product: !!product, customer: !!customer});
      process.exit(1);
    }
    const sale = await models.Sale.create({
      customer_id: customer.id,
      user_id: 1,
      sale_date: '2026-06-02',
      subtotal: 100,
      discount: 0,
      discount_type: 'fixed',
      tax: 0,
      tax_rate: 0,
      tax_allocated: 0,
      total: 100,
      paid: 100,
      due: 0,
      payment_method: 'bank',
      bank_account_id: bank.id,
      payment_status: 'paid',
      status: 'completed',
      invoice_no: 'TEST-RETURN-' + Date.now(),
    });
    await models.SaleItem.create({
      sale_id: sale.id,
      product_id: product.id,
      product_name: product.name,
      qty: 1,
      price: 100,
      cost_price: product.purchase_price || 0,
      discount: 0,
      tax: 0,
      total: 100,
    });
    await models.Payment.create({
      payable_type: 'sale',
      payable_id: sale.id,
      amount: 100,
      method: 'bank',
      bank_account_id: bank.id,
      reference: sale.invoice_no,
      date: '2026-06-02',
      user_id: 1,
    });
    const before = await models.BankAccount.findByPk(bank.id);
    console.log('before balance', before.balance);
    const saleController = require('./server/controllers/saleController');
    const fakeReq = {
      params: { id: sale.id },
      body: {
        items: [{ sale_item_id: 1, product_id: product.id, qty: 1 }],
        return_reason: 'Test refund',
        return_action: 'refund',
        refund_method: 'bank',
        bank_account_id: bank.id,
      },
      user: { id: 1 },
    };
    const fakeRes = {
      json: (data) => { console.log('response', JSON.stringify(data, null, 2)); },
      status: (code) => ({ json: (data) => { console.log('status', code, data); } }),
    };
    await saleController.returnSale(fakeReq, fakeRes);
    const after = await models.BankAccount.findByPk(bank.id);
    console.log('after balance', after.balance);
    const txns = await models.BankTransaction.findAll({ where: { reference: sale.invoice_no }, order: [['id', 'ASC']] });
    console.log(txns.map(t => ({ id: t.id, type: t.type, amount: t.amount, description: t.description, balance_after: t.balance_after, reference: t.reference })));    
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
