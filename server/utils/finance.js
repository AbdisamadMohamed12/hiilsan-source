const { BankAccount, BankTransaction, CashTransaction, Account, sequelize } = require('../models');

/**
 * Records the financial impact of a payment (Bank account based)
 * Also auto-updates Chart of Accounts
 */
async function recordFinancialImpact(data, options = {}) {
  const { method, amount, bank_account_id, description, reference, user_id } = data;
  const date = data.date || new Date().toISOString().split('T')[0];
  const transactionType = data.transactionType || 'in'; 

  if (bank_account_id) {
    const accountId = Number(bank_account_id);
    const numAmount = parseFloat(amount);
    const sign = transactionType === 'in' ? '+' : '-';

    try {
      const bankAccount = await BankAccount.findByPk(accountId, options);
      if (!bankAccount) throw new Error('Bank account not found');
      if (transactionType === 'out' && parseFloat(bankAccount.balance || 0) < numAmount) {
        throw new Error(`Insufficient bank balance in ${bankAccount.name}`);
      }

      // Update bank account balance
      await BankAccount.update(
        { balance: sequelize.literal(`balance ${sign} ${numAmount}`) },
        { where: { id: accountId }, ...options }
      );

      // Record bank transaction
      await BankTransaction.create({
        bank_account_id: accountId,
        user_id: user_id || null,
        type: transactionType === 'in' ? 'deposit' : 'withdrawal',
        amount: numAmount,
        balance_after: transactionType === 'in'
          ? parseFloat(bankAccount.balance || 0) + numAmount
          : parseFloat(bankAccount.balance || 0) - numAmount,
        description,
        reference,
        date
      }, options);

      // Auto-update Chart of Accounts - Bank asset account (code 1010)
      try {
        const bankCoA = await Account.findOne({ where: { code: '1010' }, ...options });
        if (bankCoA) {
          // Bank is an asset account (debit-normal): deposits increase, withdrawals decrease
          await Account.update(
            { balance: sequelize.literal(`balance ${sign} ${numAmount}`) },
            { where: { id: bankCoA.id }, ...options }
          );
        }
      } catch (coaErr) {
        // Non-critical: don't fail the transaction if CoA update fails
      }
    } catch (err) {
      throw err;
    }
  } else {
    // Cash transaction
    const type = transactionType; 
    await CashTransaction.create({
      type,
      amount: parseFloat(amount),
      description,
      reference,
      date,
      category: data.category || 'general'
    }, options);

    // Auto-update Chart of Accounts - Cash asset account (code 1000)
    try {
      const sign = transactionType === 'in' ? '+' : '-';
      const numAmount = parseFloat(amount);
      const cashCoA = await Account.findOne({ where: { code: '1000' }, ...options });
      if (cashCoA) {
        await Account.update(
          { balance: sequelize.literal(`balance ${sign} ${numAmount}`) },
          { where: { id: cashCoA.id }, ...options }
        );
      }
    } catch (coaErr) {
      // Non-critical
    }
  }
}

module.exports = { recordFinancialImpact };
