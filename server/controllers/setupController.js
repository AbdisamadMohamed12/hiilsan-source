const { Setting, Account, Customer, Supplier, Product, Category, Brand, JournalEntry, JournalItem, StockMovement, sequelize } = require('../models');

exports.getStatus = async (req, res) => {
  try {
    const status = await Setting.findOne({ where: { key: 'onboarding_completed' } });
    res.json({ completed: status?.value === 'true' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.initializeSystem = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { company, branch, finance, accounts, openingBalances, customers, suppliers, products, taxes } = req.body;

    // 1. Compile Settings payload
    const settingsToSave = [
      ...Object.keys(company).map(k => ({ key: `company_${k}`, value: String(company[k]), group: 'company' })),
      ...Object.keys(branch).map(k => ({ key: `branch_${k}`, value: String(branch[k]), group: 'branch' })),
      ...Object.keys(finance).map(k => ({ key: `finance_${k}`, value: String(finance[k]), group: 'finance' })),
      ...Object.keys(taxes).map(k => ({ key: `tax_${k}`, value: String(taxes[k]), group: 'tax' })),
      { key: 'onboarding_completed', value: 'true', group: 'system' }
    ];

    // Upsert Settings
    for (let s of settingsToSave) {
      const existing = await Setting.findOne({ where: { key: s.key }, transaction });
      if (existing) {
        await existing.update({ value: s.value }, { transaction });
      } else {
        await Setting.create(s, { transaction });
      }
    }

    // 2. Chart of Accounts Setup
    // First, clear any existing default accounts (if any)
    await Account.destroy({ where: {}, truncate: true, transaction });
    let createdAccounts = [];
    for (let act of accounts) {
      const acc = await Account.create({
        code: act.code,
        name: act.name,
        type: act.type,
        is_system: act.is_system || false,
        balance: 0 // Will be offset by journal
      }, { transaction });
      createdAccounts.push({ oldId: act.tempId, newId: acc.id, ...acc.toJSON() });
    }

    // Helper to find mapped account id
    const getAccId = (codeOrName) => {
      const f = createdAccounts.find(a => a.code === codeOrName || a.name === codeOrName);
      return f ? f.id : null;
    };

    // 3. Customers
    if (customers && customers.length > 0) {
      for (let c of customers) {
        await Customer.create({
          name: c.name,
          email: c.email,
          phone: c.phone,
          address: c.address,
          credit_limit: c.creditLimit || 0,
          balance: c.openingBalance || 0
        }, { transaction });
      }
    }

    // 4. Suppliers
    if (suppliers && suppliers.length > 0) {
      for (let s of suppliers) {
        await Supplier.create({
          name: s.name,
          email: s.email,
          phone: s.phone,
          address: s.address,
          balance: s.openingBalance || 0
        }, { transaction });
      }
    }

    // 5. Products & Opening Stock
    let totalComputedInventoryVal = 0;
    if (products && products.length > 0) {
      // Ensure default Category exists
      let defCat = await Category.findOne({ where: { name: 'General' }, transaction });
      if (!defCat) defCat = await Category.create({ name: 'General' }, { transaction });

      for (let p of products) {
        const rawOpeningStock = Number(p.openingStock || 0);
        const openingStock = Number.isFinite(rawOpeningStock) ? Math.max(0, Math.trunc(rawOpeningStock)) : 0;
        const prod = await Product.create({
          name: p.name,
          sku: p.sku || `PRD-${Math.floor(Math.random()*10000)}`,
          barcode: p.barcode,
          category_id: defCat.id,
          purchase_price: p.costPrice || 0,
          selling_price: p.sellingPrice || 0,
          stock_qty: openingStock,
          reorder_level: p.reorderLevel || 5,
        }, { transaction });

        if (openingStock > 0) {
          totalComputedInventoryVal += (openingStock * parseFloat(p.costPrice || 0));
          await StockMovement.create({
            product_id: prod.id,
            type: 'opening',
            qty_in: openingStock,
            qty_out: 0,
            balance: openingStock,
            reference: 'Opening Stock',
            notes: 'Initial Onboarding Entry',
            user_id: req.user.id,
            date: new Date().toISOString().split('T')[0],
          }, { transaction });
        }
      }
    }

    // 6. Generate Opening Balances Journal Entry
    // openingBalances object has { cash, bank, inventory (handled), ar, ap, equity, loans }
    const je = await JournalEntry.create({
      reference: 'OB-0001',
      description: 'System Opening Balances',
      user_id: req.user.id
    }, { transaction });

    let debitSum = 0;
    let creditSum = 0;
    const addJournalItem = async (accName, debit, credit) => {
      if(debit === 0 && credit === 0) return;
      const accId = getAccId(accName);
      if(!accId) return; // Silent skip if account not configured
      await JournalItem.create({
        journal_entry_id: je.id,
        account_id: accId,
        debit: debit,
        credit: credit,
        description: 'Opening Balance'
      }, { transaction });
      
      // Update account balance
      const account = await Account.findByPk(accId, { transaction });
      const currentBal = parseFloat(account.balance || 0);
      let newBal = currentBal;
      // Normal logic: Asssets/Expenses ^Debit, Liabilities/Equity/Income ^Credit
      if(['asset', 'expense'].includes(account.type)) {
        newBal += (debit - credit);
      } else {
        newBal += (credit - debit);
      }
      await account.update({ balance: newBal }, { transaction });
    };

    // Parse values safely
    const val = (x) => parseFloat(x || 0);
    
    // ASSETS (Debits)
    await addJournalItem('Cash in Hand', val(openingBalances.cash), 0);
    await addJournalItem('Bank Account', val(openingBalances.bank), 0);
    await addJournalItem('Inventory Asset', totalComputedInventoryVal, 0); // Override with securely calculated product value
    await addJournalItem('Accounts Receivable', val(openingBalances.ar), 0);
    
    // LIABILITIES & EQUITY (Credits)
    await addJournalItem('Accounts Payable', 0, val(openingBalances.ap));
    await addJournalItem('Loans Payable', 0, val(openingBalances.loans));
    
    // For Equity, we can auto-balance it if they didn't manually balance it perfectly,
    // but typically Opening Balance Equity is the plug account!
    // Total Debits - Total Liabilities = True Equity
    const totalAssets = val(openingBalances.cash) + val(openingBalances.bank) + totalComputedInventoryVal + val(openingBalances.ar);
    const totalLiab = val(openingBalances.ap) + val(openingBalances.loans);
    let ownerCapital = totalAssets - totalLiab;
    
    if(ownerCapital < 0) {
        // Technically a deficit
        await addJournalItem('Owner Capital', Math.abs(ownerCapital), 0);
    } else {
        await addJournalItem('Owner Capital', 0, ownerCapital);
    }

    await transaction.commit();
    res.json({ success: true, message: 'System initialization completed successfully.' });

  } catch (error) {
    await transaction.rollback();
    console.error(error);
    res.status(500).json({ message: 'Initialization failed', error: error.message });
  }
};
