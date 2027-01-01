// util/embedding.js （智谱 AI 版本，无需本地模型）
const axios = require('axios');

const ZHIPU_API_KEY = process.env.ZHIPU_API_KEY;
const ZHIPU_EMBEDDING_URL = 'https://open.bigmodel.cn/api/paas/v4/embeddings';

async function getZhipuEmbedding(input) {
  if (!ZHIPU_API_KEY) {
    throw new Error('❌ 请在 .env 文件中设置 ZHIPU_API_KEY');
  }
  const isArray = Array.isArray(input);
  const texts = isArray ? input : [input];
  const response = await axios.post(
    ZHIPU_EMBEDDING_URL,
    { model: 'embedding-2', input: texts },
    { headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ZHIPU_API_KEY}` } }
  );
  const embeddings = response.data.data.map(item => item.embedding);
  return isArray ? embeddings : embeddings[0];
}

async function getEmbedding(text) { return getZhipuEmbedding(text); }
async function getEmbeddings(texts) { return getZhipuEmbedding(texts); }

module.exports = { getEmbedding, getEmbeddings };