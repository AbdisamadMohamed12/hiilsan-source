const { Op } = require('sequelize');
const { Sale, SaleItem, Product, Customer, Payment, StockMovement, BankAccount, BankTransaction, CashTransaction, Account, Tax, Setting, Return, ReturnItem, CreditNote, sequelize } = require('../models');
const { logAction } = require('../utils/audit');
const { recordFinancialImpact } = require('../utils/finance');

const today = () => new Date().toISOString().split('T')[0];
const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;

const adjustTaxPayable = async (deltaAmount, transaction) => {
  const delta = roundMoney(deltaAmount);
  if (Math.abs(delta) < 0.00001) return;

  let taxPayable = await Account.findOne({ where: { code: '2010' }, transaction });
  if (!taxPayable) {
    taxPayable = await Account.create({
      code: '2010',
      name: 'Tax Payable',
      type: 'liability',
      balance: 0,
      is_system: true,
      status: true,
    }, { transaction });
  }

  const current = roundMoney(toNumber(taxPayable.balance));
  const next = roundMoney(current + delta);
  await taxPayable.update({ balance: Math.max(0, next) }, { transaction });
};

const upsertSetting = async (key, value, transaction) => {
  const existing = await Setting.findOne({ where: { key }, transaction });
  if (existing) {
    await existing.update({ value: String(value) }, { transaction });
    return existing;
  }
  return Setting.create({ key, value: String(value), group: 'tax' }, { transaction });
};

const ensureTaxBankAccount = async (transaction) => {
  const setting = await Setting.findOne({ where: { key: 'tax_bank_account_id' }, transaction });
  if (setting?.value) {
    const existingBySetting = await BankAccount.findByPk(Number(setting.value), { transaction });
    if (existingBySetting) return existingBySetting;
  }

  let taxBank = await BankAccount.findOne({
    where: {
      [Op.or]: [{ name: 'Tax Account' }, { bank_name: 'Tax Account' }],
    },
    transaction,
  });

  if (!taxBank) {
    taxBank = await BankAccount.create({
      name: 'Tax Account',
      bank_name: 'Tax Account',
      account_number: `TAX-${Date.now().toString().slice(-6)}`,
      balance: 0,
      status: 'active',
    }, { transaction });
  }

  await upsertSetting('tax_bank_account_id', taxBank.id, transaction);
  return taxBank;
};

const reserveTaxToTaxBank = async ({
  sale,
  amountPaid,
  method,
  sourceBankAccountId,
  userId,
  transaction,
}) => {
  const paid = Math.max(0, roundMoney(amountPaid));
  const total = Math.max(0, roundMoney(toNumber(sale.total)));
  const saleTax = Math.max(0, roundMoney(toNumber(sale.tax)));
  const alreadyAllocated = Math.max(0, roundMoney(toNumber(sale.tax_allocated)));
  if (paid <= 0 || total <= 0 || saleTax <= 0) return 0;

  const proportional = roundMoney((paid / total) * saleTax);
  const remaining = Math.max(0, roundMoney(saleTax - alreadyAllocated));
  const taxToReserve = Math.max(0, Math.min(proportional, remaining));
  if (taxToReserve <= 0) return 0;

  const taxBank = await ensureTaxBankAccount(transaction);

  if (method === 'bank' && sourceBankAccountId) {
    await recordFinancialImpact({
      method: 'bank',
      amount: taxToReserve,
      bank_account_id: sourceBankAccountId,
      description: `Tax reserved for ${sale.invoice_no}`,
      reference: sale.invoice_no,
      transactionType: 'out',
      category: 'tax_reserve',
      user_id: userId,
    }, { transaction });
  } else {
    await recordFinancialImpact({
      method: 'cash',
      amount: taxToReserve,
      bank_account_id: null,
      description: `Tax reserved for ${sale.invoice_no}`,
      reference: sale.invoice_no,
      transactionType: 'out',
      category: 'tax_reserve',
      user_id: userId,
    }, { transaction });
  }

  await recordFinancialImpact({
    method: 'bank',
    amount: taxToReserve,
    bank_account_id: taxBank.id,
    description: `Tax reserved for ${sale.invoice_no}`,
    reference: sale.invoice_no,
    transactionType: 'in',
    category: 'tax_reserve',
    user_id: userId,
  }, { transaction });

  return taxToReserve;
};

const releaseReservedTaxFromTaxBank = async ({
  sale,
  amountToRelease,
  userId,
  transaction,
}) => {
  const amount = Math.max(0, roundMoney(amountToRelease));
  if (amount <= 0) return 0;

  const taxBank = await ensureTaxBankAccount(transaction);
  const taxBankBalance = toNumber(taxBank.balance);
  const release = Math.min(amount, Math.max(0, roundMoney(taxBankBalance)));
  if (release <= 0) return 0;

  await recordFinancialImpact({
    method: 'bank',
    amount: release,
    bank_account_id: taxBank.id,
    description: `Tax reserve release for ${sale.invoice_no}`,
    reference: sale.invoice_no,
    transactionType: 'out',
    category: 'tax_reserve',
    user_id: userId,
  }, { transaction });

  await recordFinancialImpact({
    method: 'cash',
    amount: release,
    description: `Tax reserve release for ${sale.invoice_no}`,
    reference: sale.invoice_no,
    transactionType: 'in',
    category: 'tax_reserve',
    user_id: userId,
  }, { transaction });

  return release;
};

exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, customer_id, status, payment_status, from, to, user_id, has_customer } = req.query;
    const where = {};
    if (search) where[Op.or] = [{ invoice_no: { [Op.like]: `%${search}%` } }];
    if (customer_id) where.customer_id = customer_id;
    if (has_customer === 'true') where.customer_id = { [Op.ne]: null };
    if (status) where.status = status;
    if (payment_status) where.payment_status = payment_status;
    if (user_id) where.user_id = user_id;
    if (from || to) {
      where.sale_date = {};
      if (from) where.sale_date[Op.gte] = from;
      if (to) where.sale_date[Op.lte] = to;
    }
    const { count, rows } = await Sale.findAndCountAll({
      where, include: [
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'phone'] },
        { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'sku'] }] },
      ],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['created_at', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getOne = async (req, res) => {
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [
        { model: Customer, as: 'customer' },
        { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product' }] },
      ],
    });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    res.json(sale);
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.create = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { customer_id, items, discount = 0, discount_type = 'fixed', tax_rate = 0, paid = 0, payment_method = 'cash', bank_account_id, notes } = req.body;
    const customerId = customer_id ? parseInt(customer_id, 10) : null;

    if (!items || !items.length) {
      await t.rollback();
      return res.status(400).json({ message: 'At least one item required' });
    }
    if (!customerId) {
      await t.rollback();
      return res.status(400).json({ message: 'Customer is required' });
    }
    const customer = await Customer.findByPk(customerId, { transaction: t });
    if (!customer) {
      await t.rollback();
      return res.status(404).json({ message: 'Customer not found' });
    }

    // Calculate totals
    let subtotal = 0;
    let itemTaxTotal = 0;
    const saleItems = [];
    for (const item of items) {
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${item.product_id} not found` }); }
      const itemQty = Math.trunc(toNumber(item.qty));
      if (itemQty <= 0) { await t.rollback(); return res.status(400).json({ message: `Invalid quantity for ${product.name}` }); }
      if (toNumber(product.stock_qty) < itemQty) { await t.rollback(); return res.status(400).json({ message: `Insufficient stock for ${product.name}. Available: ${product.stock_qty}` }); }
      const unitPrice = roundMoney(item.price ?? product.selling_price);
      const itemDiscount = roundMoney(item.discount || 0);
      const itemTotal = roundMoney(unitPrice * itemQty);
      const taxableLine = Math.max(0, itemTotal - itemDiscount);

      let itemTax = roundMoney(item.tax ?? 0);
      if (item.tax === undefined || item.tax === null || item.tax === '') {
        if (product.is_taxable === false) {
          itemTax = 0;
        } else if (product.tax_id) {
          const taxRule = await Tax.findByPk(product.tax_id, { transaction: t });
          const taxRate = toNumber(taxRule?.rate, 0);
          itemTax = roundMoney(taxableLine * (taxRate / 100));
        } else {
          itemTax = 0;
        }
      }

      subtotal += taxableLine;
      itemTaxTotal += itemTax;
      saleItems.push({
        product_id: product.id, product_name: product.name, qty: itemQty,
        price: unitPrice, cost_price: roundMoney(product.purchase_price),
        discount: itemDiscount, tax: itemTax, total: roundMoney(taxableLine + itemTax),
      });
    }

    const discountValue = Math.max(0, toNumber(discount));
    const taxRateValue = Math.max(0, toNumber(tax_rate));
    const paidValue = Math.max(0, toNumber(paid));
    const discountAmount = roundMoney(discount_type === 'percentage' ? subtotal * (discountValue / 100) : discountValue);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const proratedItemTax = subtotal > 0 ? roundMoney(itemTaxTotal * (taxableBase / subtotal)) : 0;
    const invoiceLevelTax = itemTaxTotal > 0 ? 0 : roundMoney(taxableBase * (taxRateValue / 100));
    const taxAmount = roundMoney(proratedItemTax + invoiceLevelTax);
    const total = roundMoney(taxableBase + taxAmount);
    const appliedPaid = Math.min(paidValue, total);
    const due = roundMoney(total - appliedPaid);
    const paymentStatus = due <= 0 ? 'paid' : appliedPaid > 0 ? 'partial' : 'unpaid';

    // Generate invoice number
    const lastSale = await Sale.findOne({ order: [['id', 'DESC']], transaction: t });
    const invoiceNo = 'INV-' + String((lastSale?.id || 0) + 1).padStart(6, '0');

    const sale = await Sale.create({
      invoice_no: invoiceNo, customer_id: customerId, user_id: req.user.id,
      subtotal: roundMoney(subtotal), discount: discountAmount, discount_type, tax: taxAmount, tax_rate: taxRateValue,
      tax_allocated: 0,
      total, paid: appliedPaid, due: Math.max(0, due), payment_method, bank_account_id, payment_status: paymentStatus,
      status: 'completed', notes, sale_date: today(),
    }, { transaction: t });

    if (taxAmount > 0) {
      await adjustTaxPayable(taxAmount, t);
    }

    // Create sale items and update stock
    for (const item of saleItems) {
      await SaleItem.create({ ...item, sale_id: sale.id }, { transaction: t });
      const product = await Product.findByPk(item.product_id, { transaction: t });
      const newStock = toNumber(product.stock_qty) - item.qty;
      await product.update({ stock_qty: newStock }, { transaction: t });
      await StockMovement.create({
        product_id: item.product_id,
        type: 'sale',
        qty_in: 0,
        qty_out: item.qty,
        balance: newStock,
        reference: invoiceNo,
        user_id: req.user.id,
        notes: `Sale ${invoiceNo}`,
        date: today(),
      }, { transaction: t });
    }

    // Record payment
    if (appliedPaid > 0) {
      await Payment.create({
        payable_type: 'sale', payable_id: sale.id, amount: appliedPaid,
        method: payment_method, bank_account_id, reference: invoiceNo, date: today(), user_id: req.user.id,
      }, { transaction: t });

      await recordFinancialImpact({
        method: payment_method,
        amount: appliedPaid,
        bank_account_id,
        description: `Sale ${invoiceNo}`,
        reference: invoiceNo,
        transactionType: 'in',
        category: 'sales',
        user_id: req.user.id,
      }, { transaction: t });

      const reservedTax = await reserveTaxToTaxBank({
        sale,
        amountPaid: appliedPaid,
        method: payment_method,
        sourceBankAccountId: bank_account_id ? Number(bank_account_id) : null,
        userId: req.user.id,
        transaction: t,
      });
      if (reservedTax > 0) {
        await sale.update({
          tax_allocated: roundMoney(toNumber(sale.tax_allocated) + reservedTax),
        }, { transaction: t });
      }
    }

    // Update customer balance
    if (customerId && due > 0) {
      await Customer.update(
        { balance: sequelize.literal(`balance + ${due}`) },
        { where: { id: customerId }, transaction: t }
      );
    }

    await t.commit();
    await logAction(req.user.id, 'create', 'Sale', sale.id, null, { invoice_no: invoiceNo, total }, req);
    const result = await Sale.findByPk(sale.id, {
      include: [{ model: Customer, as: 'customer' }, { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product' }] }],
    });
    res.status(201).json({ message: 'Sale completed', sale: result });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.returnSale = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const returnReasonRaw = String(req.body.return_reason || '').trim();
    const returnReason = returnReasonRaw || 'Unspecified reason';
    const sale = await Sale.findByPk(req.params.id, { include: [{ model: SaleItem, as: 'items' }], transaction: t });
    if (!sale) { await t.rollback(); return res.status(404).json({ message: 'Sale not found' }); }
    if (sale.status === 'returned') { await t.rollback(); return res.status(400).json({ message: 'Sale already returned' }); }

    const returnAction = String(req.body.return_action || 'apply_to_invoice').toLowerCase();
    const refundMethod = String(req.body.refund_method || 'cash').toLowerCase();
    const bankAccountId = req.body.bank_account_id ? Number(req.body.bank_account_id) : null;

    const requestedItems = Array.isArray(req.body.items) && req.body.items.length
      ? req.body.items
      : sale.items.map(item => ({ sale_item_id: item.id, product_id: item.product_id, qty: item.qty }));

    let returnTotal = 0;
    const returnedItems = [];
    for (const requestItem of requestedItems) {
      const saleItem = sale.items.find(item =>
        Number(item.id) === Number(requestItem.sale_item_id || requestItem.id) ||
        Number(item.product_id) === Number(requestItem.product_id)
      );
      if (!saleItem) { await t.rollback(); return res.status(400).json({ message: 'Return item does not belong to this sale' }); }
      const returnQty = Math.trunc(toNumber(requestItem.qty || requestItem.returnQty));
      if (returnQty <= 0) { await t.rollback(); return res.status(400).json({ message: 'Return quantity must be greater than zero' }); }
      if (returnQty > toNumber(saleItem.qty)) { await t.rollback(); return res.status(400).json({ message: `Cannot return more than sold quantity for ${saleItem.product_name}` }); }

      const product = await Product.findByPk(saleItem.product_id, { transaction: t });
      if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${saleItem.product_id} not found` }); }
      const newStock = toNumber(product.stock_qty) + returnQty;
      await product.update({ stock_qty: newStock }, { transaction: t });

      await StockMovement.create({
        product_id: saleItem.product_id,
        type: 'sale_return',
        qty_in: returnQty,
        qty_out: 0,
        balance: newStock,
        reference: sale.invoice_no,
        user_id: req.user.id,
        notes: `Sales return ${sale.invoice_no} (${returnReason})`,
        date: today(),
      }, { transaction: t });

      const lineTotal = toNumber(saleItem.total);
      const lineQty = toNumber(saleItem.qty);
      const lineReduction = roundMoney((lineTotal / lineQty) * returnQty);
      returnTotal += lineReduction;
      await saleItem.update({
        qty: lineQty - returnQty,
        total: Math.max(0, roundMoney(lineTotal - lineReduction)),
      }, { transaction: t });

      returnedItems.push({
        sale_item_id: saleItem.id,
        product_id: saleItem.product_id,
        product_name: saleItem.product_name,
        qty: returnQty,
        price: saleItem.price,
        discount: saleItem.discount || 0,
        tax: saleItem.tax || 0,
        total: lineReduction,
      });
    }

    const oldDue = toNumber(sale.due);
    const oldPaid = toNumber(sale.paid);
    const oldTotal = Math.max(0, roundMoney(toNumber(sale.total)));
    const oldTax = Math.max(0, roundMoney(toNumber(sale.tax)));
    const oldAllocated = Math.max(0, roundMoney(toNumber(sale.tax_allocated)));
    const reductionRatio = oldTotal > 0 ? Math.min(1, returnTotal / oldTotal) : 0;
    const taxReduction = roundMoney(oldTax * reductionRatio);
    const newTax = Math.max(0, roundMoney(oldTax - taxReduction));
    const allocatedReduction = roundMoney(oldAllocated * reductionRatio);
    const newAllocated = Math.max(0, roundMoney(oldAllocated - allocatedReduction));
    const newTotal = Math.max(0, roundMoney(oldTotal - returnTotal));
    const newPaid = Math.min(oldPaid, newTotal);
    const newDue = Math.max(0, roundMoney(newTotal - newPaid));
    const arReduction = Math.max(0, roundMoney(oldDue - newDue));
    const refundAmount = returnAction === 'refund' ? Math.max(0, roundMoney(returnTotal)) : 0;

    const refundReference = returnAction === 'refund'
      ? `REFUND-${sale.invoice_no}`
      : sale.invoice_no;

    if (returnAction === 'refund' && refundMethod === 'bank' && !bankAccountId) {
      await t.rollback();
      return res.status(400).json({ message: 'Bank account is required for refund via bank' });
    }

    if (refundAmount > 0 && returnAction === 'refund') {
      await recordFinancialImpact({
        method: refundMethod === 'bank' ? 'bank' : 'cash',
        amount: refundAmount,
        bank_account_id: refundMethod === 'bank' ? bankAccountId : null,
        description: `Refund for sales return ${sale.invoice_no}`,
        reference: refundReference,
        user_id: req.user.id,
        transactionType: 'out',
      }, { transaction: t });
    }

    if (sale.customer_id && arReduction > 0) {
      await Customer.update(
        { balance: sequelize.literal(`MAX(balance - ${arReduction}, 0)`) },
        { where: { id: sale.customer_id }, transaction: t }
      );
    }

    const remainingItems = await SaleItem.findAll({ where: { sale_id: sale.id }, transaction: t });
    const remainingQty = remainingItems.reduce((sum, item) => sum + toNumber(item.qty), 0);
    await sale.update({
      subtotal: Math.max(0, roundMoney(toNumber(sale.subtotal) - returnTotal)),
      tax: newTax,
      tax_allocated: newAllocated,
      total: newTotal,
      paid: newPaid,
      due: newDue,
      payment_status: newDue <= 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid',
      status: remainingQty <= 0 ? 'returned' : 'completed',
      notes: `${sale.notes ? `${sale.notes}\n` : ''}[${today()}] Return processed: ${returnReason} (${returnAction})`,
    }, { transaction: t });

    if (taxReduction > 0) {
      await adjustTaxPayable(-taxReduction, t);
    }
    if (allocatedReduction > 0) {
      await releaseReservedTaxFromTaxBank({
        sale,
        amountToRelease: allocatedReduction,
        userId: req.user.id,
        transaction: t,
      });
    }

    // Persist Return record and items
    try {
      const returnNo = `RET-${sale.invoice_no}-${Date.now().toString().slice(-6)}`;
      const createdReturn = await Return.create({
        return_no: returnNo,
        sale_id: sale.id,
        customer_id: sale.customer_id,
        user_id: req.user.id,
        subtotal: Math.max(0, roundMoney(returnTotal)),
        total: Math.max(0, roundMoney(returnTotal)),
        return_date: today(),
        resolution: returnAction === 'store_credit' ? 'credit' : (returnAction === 'refund' ? 'refund' : 'apply'),
        status: 'approved',
        reason: returnReason,
        notes: `Processed via API: ${returnAction}`,
      }, { transaction: t });

      for (const it of returnedItems) {
        await ReturnItem.create({
          return_id: createdReturn.id,
          sale_item_id: it.sale_item_id,
          product_id: it.product_id,
          product_name: it.product_name,
          qty: it.qty,
          price: it.price,
          discount: it.discount,
          tax: it.tax,
          total: it.total,
        }, { transaction: t });
      }

      // If store credit requested, create a credit note
      if (returnAction === 'store_credit') {
        const creditAmount = Math.max(0, roundMoney(returnTotal));
        const creditRef = `CR-${sale.invoice_no}-${Date.now().toString().slice(-6)}`;
        await CreditNote.create({
          customer_id: sale.customer_id,
          reference: creditRef,
          amount: creditAmount,
          balance: creditAmount,
          status: creditAmount > 0 ? 'open' : 'closed',
          date: today(),
          notes: `Credit from return ${createdReturn.return_no}`,
          user_id: req.user.id,
        }, { transaction: t });
      }

      // If apply to other invoices requested
      if (returnAction === 'apply_to_invoice' && Array.isArray(req.body.apply_invoices) && req.body.apply_invoices.length) {
        let remaining = Math.max(0, roundMoney(returnTotal));
        for (const invId of req.body.apply_invoices) {
          if (remaining <= 0) break;
          const targetSale = await Sale.findByPk(invId, { transaction: t });
          if (!targetSale) continue;
          const invDue = roundMoney(toNumber(targetSale.due));
          if (invDue <= 0) continue;
          const applyAmt = Math.min(invDue, remaining);
          targetSale.paid = roundMoney(toNumber(targetSale.paid) + applyAmt);
          targetSale.due = Math.max(0, roundMoney(toNumber(targetSale.total) - toNumber(targetSale.paid)));
          targetSale.payment_status = targetSale.due <= 0 ? 'paid' : targetSale.paid > 0 ? 'partial' : 'unpaid';
          await targetSale.save({ transaction: t });
          await Payment.create({
            payable_type: 'sale', payable_id: targetSale.id, amount: applyAmt,
            method: 'credit', bank_account_id: null, reference: `APPLY-RET-${sale.invoice_no}`, date: today(), user_id: req.user.id,
          }, { transaction: t });
          remaining = roundMoney(remaining - applyAmt);
        }
        if (remaining > 0) {
          // leftover becomes a credit note
          const creditRef2 = `CR-${sale.invoice_no}-${Date.now().toString().slice(-6)}`;
          await CreditNote.create({
            customer_id: sale.customer_id,
            reference: creditRef2,
            amount: remaining,
            balance: remaining,
            status: 'open',
            date: today(),
            notes: `Leftover credit from return ${returnNo}`,
            user_id: req.user.id,
          }, { transaction: t });
        }
      }
    } catch (persistErr) {
      // non-fatal: log and continue — returns still succeed
      console.error('Failed to persist return record:', persistErr.message);
    }

    await t.commit();
    await logAction(req.user.id, 'return', 'Sale', sale.id, null, { returnTotal, returnReason, returnAction, status: sale.status }, req);
    const result = await Sale.findByPk(sale.id, {
      include: [{ model: Customer, as: 'customer' }, { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product' }] }],
    });
    res.json({ message: 'Sale return processed', sale: result, return_total: roundMoney(returnTotal), return_reason: returnReason, return_action: returnAction, refund_amount: refundAmount });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.addPayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { amount, method = 'cash', reference, notes, bank_account_id } = req.body;
    const sale = await Sale.findByPk(req.params.id, { transaction: t });
    if (!sale) { await t.rollback(); return res.status(404).json({ message: 'Sale not found' }); }
    if (sale.due <= 0) { await t.rollback(); return res.status(400).json({ message: 'No amount due' }); }
    const requestedAmount = toNumber(amount);
    if (requestedAmount <= 0) { await t.rollback(); return res.status(400).json({ message: 'Payment amount must be greater than zero' }); }
    const payAmount = Math.min(requestedAmount, toNumber(sale.due));
    sale.paid = roundMoney(toNumber(sale.paid) + payAmount);
    sale.due = Math.max(0, roundMoney(toNumber(sale.total) - toNumber(sale.paid)));
    sale.payment_status = sale.due <= 0 ? 'paid' : sale.paid > 0 ? 'partial' : 'unpaid';
    await sale.save({ transaction: t });

    await Payment.create({
      payable_type: 'sale', payable_id: sale.id, amount: payAmount,
      method, bank_account_id, reference, date: today(), user_id: req.user.id, notes,
    }, { transaction: t });

    // Record financial impact
    await recordFinancialImpact({
      method,
      amount: payAmount,
      bank_account_id,
      description: `Payment for Sale ${sale.invoice_no}`,
      reference: reference || sale.invoice_no,
      transactionType: 'in',
      category: 'sales',
      user_id: req.user.id,
    }, { transaction: t });

    const reservedTax = await reserveTaxToTaxBank({
      sale,
      amountPaid: payAmount,
      method,
      sourceBankAccountId: bank_account_id ? Number(bank_account_id) : null,
      userId: req.user.id,
      transaction: t,
    });
    if (reservedTax > 0) {
      await sale.update({
        tax_allocated: roundMoney(toNumber(sale.tax_allocated) + reservedTax),
      }, { transaction: t });
    }

    if (sale.customer_id) {
      await Customer.update(
        { balance: sequelize.literal(`MAX(balance - ${payAmount}, 0)`) },
        { where: { id: sale.customer_id }, transaction: t }
      );
    }

    await t.commit();
    res.json({ message: 'Payment recorded', sale });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.update = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { customer_id, items, discount = 0, discount_type = 'fixed', tax_rate = 0, notes } = req.body;
    const customerId = customer_id ? parseInt(customer_id, 10) : null;
    if (!items || !items.length) {
      await t.rollback();
      return res.status(400).json({ message: 'At least one item required' });
    }
    if (!customerId) {
      await t.rollback();
      return res.status(400).json({ message: 'Customer is required' });
    }

    const sale = await Sale.findByPk(req.params.id, {
      include: [{ model: SaleItem, as: 'items' }],
      transaction: t,
    });
    if (!sale) {
      await t.rollback();
      return res.status(404).json({ message: 'Sale not found' });
    }
    if (sale.status === 'returned' || sale.status === 'cancelled') {
      await t.rollback();
      return res.status(400).json({ message: 'Returned/cancelled sales cannot be edited' });
    }

    const customer = await Customer.findByPk(customerId, { transaction: t });
    if (!customer) {
      await t.rollback();
      return res.status(404).json({ message: 'Customer not found' });
    }

    const oldQtyByProduct = {};
    for (const oldItem of sale.items) {
      oldQtyByProduct[oldItem.product_id] = (oldQtyByProduct[oldItem.product_id] || 0) + Math.trunc(toNumber(oldItem.qty));
    }

    const newQtyByProduct = {};
    const parsedItems = [];
    let subtotal = 0;
    let itemTaxTotal = 0;
    for (const item of items) {
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) {
        await t.rollback();
        return res.status(404).json({ message: `Product ${item.product_id} not found` });
      }
      const itemQty = Math.trunc(toNumber(item.qty));
      if (itemQty <= 0) {
        await t.rollback();
        return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
      }

      newQtyByProduct[product.id] = (newQtyByProduct[product.id] || 0) + itemQty;

      const unitPrice = roundMoney(item.price ?? product.selling_price);
      const itemDiscount = roundMoney(item.discount || 0);
      const itemTotal = roundMoney(unitPrice * itemQty);
      const taxableLine = Math.max(0, itemTotal - itemDiscount);
      let itemTax = roundMoney(item.tax ?? 0);
      if (item.tax === undefined || item.tax === null || item.tax === '') {
        if (product.is_taxable === false) {
          itemTax = 0;
        } else if (product.tax_id) {
          const taxRule = await Tax.findByPk(product.tax_id, { transaction: t });
          const taxRate = toNumber(taxRule?.rate, 0);
          itemTax = roundMoney(taxableLine * (taxRate / 100));
        } else {
          itemTax = 0;
        }
      }
      subtotal += taxableLine;
      itemTaxTotal += itemTax;
      parsedItems.push({
        product_id: product.id,
        product_name: product.name,
        qty: itemQty,
        price: unitPrice,
        cost_price: roundMoney(product.purchase_price),
        discount: itemDiscount,
        tax: itemTax,
        total: roundMoney(taxableLine + itemTax),
      });
    }

    const productIds = Array.from(new Set([...Object.keys(oldQtyByProduct), ...Object.keys(newQtyByProduct)].map(Number)));
    for (const productId of productIds) {
      const oldQty = oldQtyByProduct[productId] || 0;
      const newQty = newQtyByProduct[productId] || 0;
      const delta = newQty - oldQty; // extra quantity to deduct from stock
      if (delta === 0) continue;

      const product = await Product.findByPk(productId, { transaction: t });
      if (!product) {
        await t.rollback();
        return res.status(404).json({ message: `Product ${productId} not found` });
      }

      const currentStock = toNumber(product.stock_qty);
      if (delta > 0 && currentStock < delta) {
        await t.rollback();
        return res.status(400).json({ message: `Insufficient stock for ${product.name}. Available: ${currentStock}` });
      }

      const newStock = currentStock - delta;
      await product.update({ stock_qty: newStock }, { transaction: t });
      await StockMovement.create({
        product_id: productId,
        type: 'adjustment',
        qty_in: delta < 0 ? Math.abs(delta) : 0,
        qty_out: delta > 0 ? delta : 0,
        balance: newStock,
        reference: sale.invoice_no,
        user_id: req.user.id,
        notes: `Sale edit adjustment ${sale.invoice_no}`,
        date: today(),
      }, { transaction: t });
    }

    const discountValue = Math.max(0, toNumber(discount));
    const taxRateValue = Math.max(0, toNumber(tax_rate));
    const discountAmount = roundMoney(discount_type === 'percentage' ? subtotal * (discountValue / 100) : discountValue);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const proratedItemTax = subtotal > 0 ? roundMoney(itemTaxTotal * (taxableBase / subtotal)) : 0;
    const invoiceLevelTax = itemTaxTotal > 0 ? 0 : roundMoney(taxableBase * (taxRateValue / 100));
    const taxAmount = roundMoney(proratedItemTax + invoiceLevelTax);
    const total = roundMoney(taxableBase + taxAmount);

    const existingPaid = roundMoney(toNumber(sale.paid));
    const oldTax = roundMoney(toNumber(sale.tax));
    const oldAllocated = roundMoney(toNumber(sale.tax_allocated));
    if (total < existingPaid) {
      await t.rollback();
      return res.status(400).json({ message: `Total cannot be less than already paid amount (${existingPaid})` });
    }

    const newDue = roundMoney(Math.max(0, total - existingPaid));
    const oldDue = roundMoney(toNumber(sale.due));

    // Reverse old due from old customer and apply new due to new customer
    if (sale.customer_id && oldDue > 0) {
      await Customer.update(
        { balance: sequelize.literal(`MAX(balance - ${oldDue}, 0)`) },
        { where: { id: sale.customer_id }, transaction: t }
      );
    }
    if (customerId && newDue > 0) {
      await Customer.update(
        { balance: sequelize.literal(`balance + ${newDue}`) },
        { where: { id: customerId }, transaction: t }
      );
    }

    await SaleItem.destroy({ where: { sale_id: sale.id }, transaction: t });
    for (const item of parsedItems) {
      await SaleItem.create({ ...item, sale_id: sale.id }, { transaction: t });
    }

    await sale.update({
      customer_id: customerId,
      subtotal: roundMoney(subtotal),
      discount: discountAmount,
      discount_type,
      tax: taxAmount,
      tax_rate: taxRateValue,
      total,
      due: newDue,
      payment_status: newDue <= 0 ? 'paid' : existingPaid > 0 ? 'partial' : 'unpaid',
      notes,
    }, { transaction: t });

    const taxDelta = roundMoney(taxAmount - oldTax);
    if (Math.abs(taxDelta) > 0.00001) {
      await adjustTaxPayable(taxDelta, t);
    }

    const targetAllocated = Math.min(
      Math.max(0, roundMoney((total > 0 ? (existingPaid / total) * taxAmount : 0))),
      Math.max(0, roundMoney(taxAmount))
    );
    if (oldAllocated > targetAllocated) {
      const releaseAmount = roundMoney(oldAllocated - targetAllocated);
      await releaseReservedTaxFromTaxBank({
        sale,
        amountToRelease: releaseAmount,
        userId: req.user.id,
        transaction: t,
      });
      await sale.update({ tax_allocated: targetAllocated }, { transaction: t });
    } else if (targetAllocated > oldAllocated) {
      const reserveAmount = roundMoney(targetAllocated - oldAllocated);
      // For edited invoices we reserve extra into tax account from cash pool.
      await recordFinancialImpact({
        method: 'cash',
        amount: reserveAmount,
        description: `Tax reserved for edited ${sale.invoice_no}`,
        reference: sale.invoice_no,
        transactionType: 'out',
        category: 'tax_reserve',
        user_id: req.user.id,
      }, { transaction: t });
      const taxBank = await ensureTaxBankAccount(t);
      await recordFinancialImpact({
        method: 'bank',
        amount: reserveAmount,
        bank_account_id: taxBank.id,
        description: `Tax reserved for edited ${sale.invoice_no}`,
        reference: sale.invoice_no,
        transactionType: 'in',
        category: 'tax_reserve',
        user_id: req.user.id,
      }, { transaction: t });
      await sale.update({ tax_allocated: targetAllocated }, { transaction: t });
    }

    await t.commit();
    await logAction(req.user.id, 'update', 'Sale', sale.id, null, { invoice_no: sale.invoice_no, total }, req);
    const result = await Sale.findByPk(sale.id, {
      include: [{ model: Customer, as: 'customer' }, { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product' }] }],
    });
    res.json({ message: 'Sale updated', sale: result });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.remove = async (req, res) => {
  const t = await sequelize.transaction();
  let committed = false;
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [{ model: SaleItem, as: 'items' }],
      transaction: t,
    });
    if (!sale) {
      await t.rollback();
      return res.status(404).json({ message: 'Sale not found' });
    }
    if (sale.status === 'returned') {
      await t.rollback();
      return res.status(400).json({ message: 'Returned sale cannot be deleted' });
    }

    // Restore stock
    for (const item of sale.items) {
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) continue;
      const newStock = toNumber(product.stock_qty) + Math.trunc(toNumber(item.qty));
      await product.update({ stock_qty: newStock }, { transaction: t });
      await StockMovement.create({
        product_id: item.product_id,
        type: 'adjustment',
        qty_in: Math.trunc(toNumber(item.qty)),
        qty_out: 0,
        balance: newStock,
        reference: sale.invoice_no,
        user_id: req.user.id,
        notes: `Sale deleted adjustment ${sale.invoice_no}`,
        date: today(),
      }, { transaction: t });
    }

    // Reverse customer balance due
    const dueAmount = Math.max(0, roundMoney(toNumber(sale.due)));
    if (sale.customer_id && dueAmount > 0) {
      await Customer.update(
        { balance: sequelize.literal(`MAX(balance - ${dueAmount}, 0)`) },
        { where: { id: sale.customer_id }, transaction: t }
      );
    }

    const taxAmount = Math.max(0, roundMoney(toNumber(sale.tax)));
    if (taxAmount > 0) {
      await adjustTaxPayable(-taxAmount, t);
    }
    const allocatedTax = Math.max(0, roundMoney(toNumber(sale.tax_allocated)));
    if (allocatedTax > 0) {
      await releaseReservedTaxFromTaxBank({
        sale,
        amountToRelease: allocatedTax,
        userId: req.user.id,
        transaction: t,
      });
    }

    // Reverse recorded payments from cash/bank and delete payment records
    const paymentRows = await Payment.findAll({
      where: { payable_type: 'sale', payable_id: sale.id },
      transaction: t,
    });
    for (const payment of paymentRows) {
      const reverseAmount = roundMoney(toNumber(payment.amount));
      try {
        await recordFinancialImpact({
          method: payment.method,
          amount: reverseAmount,
          bank_account_id: payment.bank_account_id,
          description: `Reversal of deleted sale ${sale.invoice_no}`,
          reference: payment.reference || sale.invoice_no,
          transactionType: 'out',
          category: 'sales',
          user_id: req.user.id,
        }, { transaction: t });
      } catch (reverseError) {
        // Force reverse for correction workflow when current balance is lower than historical received amount.
        if (reverseError.message && reverseError.message.toLowerCase().includes('insufficient bank balance') && payment.bank_account_id) {
          const bankId = Number(payment.bank_account_id);
          await BankAccount.update(
            { balance: sequelize.literal(`balance - ${reverseAmount}`) },
            { where: { id: bankId }, transaction: t }
          );
          const updatedBank = await BankAccount.findByPk(bankId, { transaction: t });
          await BankTransaction.create({
            bank_account_id: bankId,
            type: 'withdrawal',
            amount: reverseAmount,
            balance_after: parseFloat(updatedBank?.balance || 0),
            description: `Forced reversal of deleted sale ${sale.invoice_no}`,
            reference: payment.reference || sale.invoice_no,
            date: today(),
          }, { transaction: t });
          const bankCoA = await Account.findOne({ where: { code: '1010' }, transaction: t });
          if (bankCoA) {
            await Account.update(
              { balance: sequelize.literal(`balance - ${reverseAmount}`) },
              { where: { id: bankCoA.id }, transaction: t }
            );
          }
        } else {
          throw reverseError;
        }
      }
    }
    await Payment.destroy({ where: { payable_type: 'sale', payable_id: sale.id }, transaction: t });

    await SaleItem.destroy({ where: { sale_id: sale.id }, transaction: t });
    await sale.destroy({ transaction: t });

    await t.commit();
    committed = true;
    try {
      await logAction(req.user.id, 'delete', 'Sale', sale.id, { invoice_no: sale.invoice_no }, null, req);
    } catch (logError) {
      console.error('Audit log failed for sale delete:', logError.message);
    }
    res.json({ message: 'Sale deleted successfully' });
  } catch (error) {
    if (!committed) await t.rollback();
    if (error.message && error.message.toLowerCase().includes('insufficient bank balance')) {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
