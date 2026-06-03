const { BankAccount, Sale, SaleItem, Payment, Product, Customer, StockMovement, BankTransaction, sequelize } = require('./server/models');
const saleController = require('./server/controllers/saleController');

async function runTest() {
  const invoiceNo = `TEST-REFUND-${Date.now()}`;
  let sale = null;
  let saleItem = null;
  let payment = null;
  let refundBank = null;
  let product = null;
  let customer = null;
  let initialProductQty = null;
  let initialRefundBalance = null;

  try {
    const banks = await BankAccount.findAll({ where: { status: 'active' }, order: [['id', 'ASC']] });
    if (banks.length < 2) {
      throw new Error('Need at least 2 active bank accounts in the database to run this test.');
    }

    const saleBank = banks[0];
    refundBank = banks[1];
    product = await Product.findOne();
    customer = await Customer.findOne();

    if (!product || !customer) {
      throw new Error('Missing product or customer seed data.');
    }

    initialProductQty = parseInt(product.stock_qty, 10);
    initialRefundBalance = parseFloat(refundBank.balance);

    sale = await Sale.create({
      invoice_no: invoiceNo,
      customer_id: customer.id,
      user_id: 1,
      sale_date: new Date().toISOString().split('T')[0],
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
      bank_account_id: saleBank.id,
      payment_status: 'paid',
      status: 'completed',
      notes: 'Test sale for refund flow',
    });

    saleItem = await SaleItem.create({
      sale_id: sale.id,
      product_id: product.id,
      product_name: product.name,
      qty: 1,
      price: 100,
      cost_price: parseFloat(product.purchase_price || 0),
      discount: 0,
      tax: 0,
      total: 100,
    });

    payment = await Payment.create({
      payable_type: 'sale',
      payable_id: sale.id,
      amount: 100,
      method: 'bank',
      bank_account_id: saleBank.id,
      reference: invoiceNo,
      date: new Date().toISOString().split('T')[0],
      user_id: 1,
    });

    const request = {
      params: { id: sale.id },
      body: {
        items: [{ sale_item_id: saleItem.id, product_id: product.id, qty: 1 }],
        return_reason: 'Test bank transfer refund',
        return_action: 'refund',
        refund_method: 'bank',
        bank_account_id: refundBank.id,
      },
      user: { id: 1 },
    };

    const response = {
      json(data) {
        return data;
      },
      status(code) {
        return {
          json(data) {
            throw new Error(`HTTP ${code}: ${JSON.stringify(data)}`);
          },
        };
      },
    };

    await saleController.returnSale(request, response);

    const updatedRefundBank = await BankAccount.findByPk(refundBank.id);
    const expectedBalance = initialRefundBalance - 100;
    if (parseFloat(updatedRefundBank.balance) !== expectedBalance) {
      throw new Error(`Bank balance did not reduce correctly. Expected ${expectedBalance}, got ${updatedRefundBank.balance}`);
    }

    const refundTransactions = await BankTransaction.findAll({
      where: { reference: `REFUND-${invoiceNo}`, bank_account_id: refundBank.id },
    });

    if (refundTransactions.length !== 1) {
      throw new Error(`Expected 1 refund transaction, found ${refundTransactions.length}`);
    }

    const txn = refundTransactions[0];
    if (txn.type !== 'withdrawal' || parseFloat(txn.amount) !== 100) {
      throw new Error(`Refund transaction invalid: ${JSON.stringify(txn.toJSON())}`);
    }

    console.log('✅ Refund return bank deduction test passed.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Refund return bank deduction test failed.');
    console.error(error);
    process.exit(1);
  } finally {
    try {
      if (refundBank && initialRefundBalance !== null) {
        await BankAccount.update(
          { balance: initialRefundBalance },
          { where: { id: refundBank.id } }
        );
      }

      if (sale) {
        await StockMovement.destroy({ where: { reference: invoiceNo, type: 'sale_return' } });
        await Payment.destroy({ where: { payable_type: 'sale', payable_id: sale.id } });
        await SaleItem.destroy({ where: { sale_id: sale.id } });
        await Sale.destroy({ where: { id: sale.id } });
      }

      if (saleItem && product && initialProductQty !== null) {
        await product.reload();
        await product.update({ stock_qty: initialProductQty });
      }

      await BankTransaction.destroy({ where: { reference: `REFUND-${invoiceNo}`, bank_account_id: refundBank ? refundBank.id : null } });
    } catch (cleanupError) {
      console.error('Cleanup error:', cleanupError);
    }
  }
}

runTest();
