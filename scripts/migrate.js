const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const sequelize = require('../config/database');
const migrationService = require('../services/migrationService');

async function main() {
  try {
    await sequelize.authenticate();
    await migrationService.runPendingMigrations(sequelize);
    console.log('Migrations completed successfully.');
  } catch (error) {
    console.error('Migration run failed:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close().catch(() => {});
  }
}

main();
