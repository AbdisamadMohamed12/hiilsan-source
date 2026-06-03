const fs = require('fs');
const path = require('path');

const dbFile = path.join(__dirname, '..', '..', 'database.sqlite');

try {
  if (fs.existsSync(dbFile)) {
    fs.unlinkSync(dbFile);
    console.log('✅ Removed existing database.sqlite');
  } else {
    console.log('ℹ️ database.sqlite not found, nothing to remove');
  }
} catch (error) {
  console.error('❌ Failed to remove database file:', error);
  process.exit(1);
}
