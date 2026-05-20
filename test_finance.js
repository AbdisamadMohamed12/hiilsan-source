const { BankAccount, sequelize } = require('./server/models');
const { recordFinancialImpact } = require('./server/utils/finance');

async function test() {
  console.log('--- START TEST ---');
  const accountId = 1; // Dahabshiil
  const amount = 500;
  
  const beforeAcc = await BankAccount.findByPk(accountId);
  console.log(`Balance BEFORE: ${beforeAcc.balance}`);

  const t = await sequelize.transaction();
  try {
    await recordFinancialImpact({
      method: 'bank',
      amount: amount,
      bank_account_id: accountId,
      description: 'Test Deposit',
      reference: 'TEST-001',
      transactionType: 'in'
    }, { transaction: t });
    
    await t.commit();
    console.log('Transaction COMMITTED');
  } catch (e) {
    await t.rollback();
    console.log('Transaction ROLLED BACK:', e.message);
  }

  const afterAcc = await BankAccount.findByPk(accountId);
  console.log(`Balance AFTER: ${afterAcc.balance}`);
  
  if (parseFloat(afterAcc.balance) === parseFloat(beforeAcc.balance) + amount) {
    console.log('SUCCESS: Balance updated correctly.');
  } else {
    console.log('FAILURE: Balance did not change as expected.');
  }
  
  process.exit(0);
}

test();
