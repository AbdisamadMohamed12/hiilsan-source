require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { sequelize } = require('./models');
const routes = require('./routes');
const app = express();
const PORT = process.env.PORT || 5000;

// Security
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:3000'], credentials: true }));

// Rate limiter for auth
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many login attempts' });
app.use('/api/auth/login', authLimiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// API routes
app.use('/api', routes);

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '..', 'client', 'dist')));
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'client', 'dist', 'index.html')));
}

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Internal server error' });
});

// Safe migration: add missing columns without dropping/recreating tables
const runMigrations = async () => {
  const addColumnIfMissing = async (table, column, type, defaultValue = null) => {
    try {
      const [cols] = await sequelize.query(`PRAGMA table_info(${table})`);
      const exists = cols.some(c => c.name === column);
      if (!exists) {
        const defaultClause = defaultValue !== null ? ` DEFAULT ${defaultValue}` : '';
        await sequelize.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}${defaultClause}`);
        console.log(`  ✅ Added ${table}.${column}`);
      }
    } catch (e) {
      // Table may not exist yet, sync will create it
    }
  };

  console.log('🔄 Running migrations...');
  await addColumnIfMissing('sales', 'bank_account_id', 'INTEGER');
  await addColumnIfMissing('purchases', 'bank_account_id', 'INTEGER');
  await addColumnIfMissing('payments', 'bank_account_id', 'INTEGER');
  await addColumnIfMissing('bank_transactions', 'user_id', 'INTEGER');
  await addColumnIfMissing('bank_transactions', 'balance_after', 'DECIMAL(14,2)', 0);
  await addColumnIfMissing('expenses', 'bank_account_id', 'INTEGER');
  await addColumnIfMissing('other_incomes', 'bank_account_id', 'INTEGER');
  await addColumnIfMissing('employee_payments', 'expense_id', 'INTEGER');
  await addColumnIfMissing('products', 'tax_id', 'INTEGER');
  await addColumnIfMissing('products', 'is_taxable', 'INTEGER', 1);
  await addColumnIfMissing('sales', 'tax_allocated', 'DECIMAL(12,2)', 0);

  // Normalize legacy/invalid product statuses so UI filtering works.
  try {
    await sequelize.query(
      "UPDATE products SET status = 'active' WHERE status IS NULL OR lower(status) NOT IN ('active','inactive')"
    );
  } catch (e) {
    // Ignore if table doesn't exist yet.
  }
  try {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS Taxes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(255) NOT NULL UNIQUE,
        rate DECIMAL(5,2) NOT NULL DEFAULT 0,
        country VARCHAR(255) DEFAULT 'Somalia',
        region VARCHAR(255),
        status TEXT NOT NULL DEFAULT 'active',
        createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
  } catch (e) {
    // sync can still create this table from Sequelize model
  }
  console.log('✅ Migrations complete');
};

// Start server
const start = async () => {
  try {
    await runMigrations();
    await sequelize.sync({ alter: false });
    console.log('✅ Database synced');
    app.listen(PORT, () => {
      console.log(`🚀 Hiilsan Inventory Server running on http://localhost:${PORT}`);
      console.log(`📡 API available at http://localhost:${PORT}/api`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
  }
};

start();
