// scripts/initJournalsVector.js
require('dotenv').config();
const { batchIndexJournals } = require('../util/vectorStoreJournals');

// 引入期刊数据
const journalsData = require('../util/journalsData');

(async () => {
  try {
    await batchIndexJournals(journalsData);
    console.log('期刊向量索引完成');
  } catch (err) {
    console.error('期刊向量索引失败:', err);
  }
  process.exit(0);
})();