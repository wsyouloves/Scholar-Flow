// util/vectorStoreJournals.js
const { ChromaClient } = require('chromadb');
const { getEmbedding, getEmbeddings } = require('./embedding');

const client = new ChromaClient({ host: "localhost", port: 8000 });
const COLLECTION_NAME = 'journals';
let collection = null;

async function initCollection() {
  if (collection) return collection;
  try {
    collection = await client.getOrCreateCollection({
      name: COLLECTION_NAME,
      metadata: { "hnsw:space": "cosine" },
    });
    console.log('✅ Chroma 期刊集合已就绪');
  } catch (err) {
    console.error('Chroma 连接失败:', err.message);
    throw err;
  }
  return collection;
}

// 搜索相关期刊
async function searchJournals(queryText, nResults = 10) {
  const coll = await initCollection();
  const queryEmbedding = await getEmbedding(queryText);
  const results = await coll.query({
    queryEmbeddings: [queryEmbedding],
    nResults,
  });
  
  const items = [];
  if (results.ids && results.ids[0]) {
    for (let i = 0; i < results.ids[0].length; i++) {
      items.push({
        id: parseInt(results.ids[0][i]),
        distance: results.distances[0][i],
        metadata: results.metadatas[0][i],
      });
    }
  }
  return items;
}

// 批量索引期刊
async function batchIndexJournals(journals) {
  if (!journals || journals.length === 0) {
    console.warn('⚠️ 没有期刊数据需要索引');
    return;
  }

  const coll = await initCollection();
  const ids = [];
  const embeddings = [];
  const metadatas = [];
  const texts = [];

  for (const j of journals) {
    const keywordStr = (j.keywords || []).join(' ');
    const text = `${j.title} ${j.shortTitle || ''} ${j.category} ${keywordStr}`;
    texts.push(text);
    ids.push(String(j.id));
    metadatas.push({
      title: j.title,
      shortTitle: j.shortTitle || '',
      ccfLevel: j.ccfLevel,
      category: j.category,
      publisher: j.publisher,
      impactFactor: j.impactFactor,
    });
  }

  const embList = await getEmbeddings(texts);
  for (let i = 0; i < ids.length; i++) {
    embeddings.push(embList[i]);
  }

  await coll.upsert({ ids, embeddings, metadatas });
  console.log(`✅ 成功索引 ${journals.length} 个期刊到 Chroma`);
}

module.exports = { initCollection, searchJournals, batchIndexJournals };