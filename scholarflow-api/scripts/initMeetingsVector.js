// scripts/initMeetingsVector.js

require('dotenv').config();   // 👈 加上这一行
const meetings = require('../util/meetingsData');
const { batchIndex } = require('../util/vectorStore');

(async () => {
  await batchIndex(meetings);
  console.log('Vector indexing completed');
  process.exit(0);
})();