const db = require('./server/config/database');
(async () => {
  const [cols] = await db.query("PRAGMA table_info(other_incomes)");
  console.log('other_incomes columns:', cols.map(c => c.name).join(', '));
  const [cols2] = await db.query("PRAGMA table_info(expenses)");
  console.log('expenses columns:', cols2.map(c => c.name).join(', '));
})();
