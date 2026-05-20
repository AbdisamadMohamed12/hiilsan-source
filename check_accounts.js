const { BankAccount } = require('./server/models');

async function check() {
  const accounts = await BankAccount.findAll();
  console.log('Current Bank Accounts:');
  accounts.forEach(a => {
    console.log(`- ID: ${a.id}, Name: ${a.name}, Bank: ${a.bank_name}, Balance: ${a.balance}`);
  });
  process.exit(0);
}

check();
