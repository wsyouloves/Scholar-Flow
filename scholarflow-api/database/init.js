const { createTables } = require('./schema');
const { seedData } = require('./seed');

async function initDatabase() {
  await createTables();
  await seedData();
  console.log('Database initialized successfully');
}

module.exports = { initDatabase };
