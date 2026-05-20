const { JournalEntry, JournalItem, Account } = require('../models');

/**
 * Automatically generates a balanced double-entry journal entry.
 * @param {Object} params
 * @param {Date|String} params.date
 * @param {String} params.reference
 * @param {String} params.description
 * @param {Array<{code: string, amount: number}>} params.debits
 * @param {Array<{code: string, amount: number}>} params.credits
 * @param {Number} params.userId
 * @param {Object} transaction - Sequelize transaction object
 */
exports.createAutoJournalEntry = async ({ date, reference, description, debits, credits, userId }, transaction) => {
  // Validate balance
  const totalDebit = debits.reduce((sum, d) => sum + parseFloat(d.amount || 0), 0);
  const totalCredit = credits.reduce((sum, c) => sum + parseFloat(c.amount || 0), 0);
  
  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new Error(`Journal entry not balanced. Debits: ${totalDebit}, Credits: ${totalCredit}`);
  }

  // Create the Entry
  const entry = await JournalEntry.create({
    date: date || new Date().toISOString().split('T')[0],
    reference: reference || 'AUTO',
    description: description || 'Automatic Entry',
    user_id: userId || null
  }, { transaction });

  // Process Debits
  for (const debit of debits) {
    if (parseFloat(debit.amount) <= 0) continue;
    const account = await Account.findOne({ where: { code: debit.code }, transaction });
    if (!account) throw new Error(`Account code ${debit.code} not found`);

    await JournalItem.create({
      journal_entry_id: entry.id,
      account_id: account.id,
      description: description || 'Automatic Debit',
      debit: parseFloat(debit.amount),
      credit: 0
    }, { transaction });

    // Update account balance (Debit increases Assets/Expenses, decreases Liabilities/Equity/Income)
    const isDebitNormal = ['asset', 'expense'].includes(account.type);
    const change = isDebitNormal ? parseFloat(debit.amount) : -parseFloat(debit.amount);
    account.balance = parseFloat(account.balance || 0) + change;
    await account.save({ transaction });
  }

  // Process Credits
  for (const credit of credits) {
    if (parseFloat(credit.amount) <= 0) continue;
    const account = await Account.findOne({ where: { code: credit.code }, transaction });
    if (!account) throw new Error(`Account code ${credit.code} not found`);

    await JournalItem.create({
      journal_entry_id: entry.id,
      account_id: account.id,
      description: description || 'Automatic Credit',
      debit: 0,
      credit: parseFloat(credit.amount)
    }, { transaction });

    // Update account balance (Credit increases Liabilities/Equity/Income, decreases Assets/Expenses)
    const isDebitNormal = ['asset', 'expense'].includes(account.type);
    const change = isDebitNormal ? -parseFloat(credit.amount) : parseFloat(credit.amount);
    account.balance = parseFloat(account.balance || 0) + change;
    await account.save({ transaction });
  }

  return entry;
};
