// util/vectorStore.js
const { ChromaClient } = require('chromadb');
const { getEmbedding, getEmbeddings } = require('./embedding'); // 提前导入，避免重复 require

// 连接 Chroma 服务（已启动的 Docker 容器）
const client = new ChromaClient({ path: "http://localhost:8000" });

const COLLECTION_NAME = 'meetings';
let collection = null;

/**
 * 初始化集合（自动重试 3 次）
 */
async function initCollection(retries = 3) {
  if (collection) return collection;
  for (let i = 0; i < retries; i++) {
    try {
      collection = await client.getOrCreateCollection({
        name: COLLECTION_NAME,
        metadata: { "hnsw:space": "cosine" },
      });
      console.log('✅ Chroma 已连接，集合并就绪');
      return collection;
    } catch (err) {
      console.error(`连接 Chroma 失败 (尝试 ${i+1}/${retries}):`, err.message);
      if (i === retries - 1) throw err;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}

/**
 * 添加单个会议（一般用 batchIndex 批量添加）
 */
async function addMeeting(id, text, metadata) {
  const coll = await initCollection();
  const embedding = await getEmbedding(text);
  await coll.upsert({
    ids: [String(id)],
    embeddings: [embedding],
    metadatas: [metadata],
  });
}

/**
 * 根据查询文本搜索相似的会议
 * @param {string} queryText 用户课表拼接的文本
 * @param {number} nResults 返回结果数量
 * @returns {Promise<Array>} 包含 id, distance, metadata 的数组
 */
async function searchMeetings(queryText, nResults = 10, options = {}) {
  const coll = await initCollection();
  const queryEmbedding = await getEmbedding(queryText);
    const deadlineAfter = options && options.deadlineAfter;
  const results = await coll.query({
    queryEmbeddings: [queryEmbedding],
    nResults,
        ...(Number.isFinite(deadlineAfter) ? { where: { ddlTimestamp: { $gt: deadlineAfter } } } : {}),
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

/**
 * 批量导入会议数据（初始化时执行一次）
 * @param {Array} meetings 会议数组，每个对象需包含 id, title, category, keywords, ccfLevel, ddlTimestamp 等
 */
async function batchIndex(meetings) {
  if (!meetings || meetings.length === 0) {
    console.warn('⚠️ 没有会议数据需要索引');
    return;
  }

  const coll = await initCollection();
  const ids = [];
  const embeddings = [];
  const metadatas = [];
  const texts = [];

  for (const m of meetings) {
    // 构造用于 embedding 的文本（标题 + 类别 + 关键词）
    const keywordStr = (m.keywords || []).join(' ');
    const text = `${m.title} ${m.category} ${keywordStr}`.trim();
    texts.push(text);
    ids.push(String(m.id));
    metadatas.push({
      title: m.title,
      ccfLevel: m.ccfLevel,
      category: m.category,
      ddlTimestamp: Number(m.ddlTimestamp), // 确保是数字
    });
  }

  // 批量获取 embedding（一次 API 调用，节省时间和费用）
  const embList = await getEmbeddings(texts);
  for (let i = 0; i < ids.length; i++) {
    embeddings.push(embList[i]);
  }

  // 使用 upsert 覆盖或新增
  await coll.upsert({ ids, embeddings, metadatas });
  console.log(`✅ 成功索引 ${meetings.length} 个会议到 Chroma`);
}

module.exports = { initCollection, addMeeting, searchMeetings, batchIndex };
