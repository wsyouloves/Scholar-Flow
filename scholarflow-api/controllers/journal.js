const { searchJournals } = require('../util/vectorStoreJournals');
const { getRequestToken } = require('../util/util');
const { getDb } = require('../database/connection');
const path = require('path');
const SCHOOL_CODE = require('../util/config')('SCHOOL_CODE');
const servicePath = `${path.resolve(__dirname, '../services')}/${SCHOOL_CODE}`;
const services = require(servicePath);

// LLM 生成推荐理由（Phase 2 可选）
let chatUtil = null;
try {
  chatUtil = require('../util/chat');
} catch(e) {
  chatUtil = { callGLM4Flash: async () => '根据你的课程推荐' };
}

// 获取所有期刊列表（从数据库读取）
async function getJournalsList(ctx, next) {
  const db = await getDb();
  const results = db.exec(
    "SELECT id, title, short_title, ccf_level, category, keywords, description, introduction, official_url, publisher, impact_factor, deadline_note FROM journals"
  );

  const journals = [];
  if (results.length > 0) {
    for (const row of results[0].values) {
      journals.push({
        id: row[0],
        title: row[1],
        shortTitle: row[2],
        ccfLevel: row[3],
        ccfLevelCode: (row[3] || '').slice(-1),
        category: row[4],
        keywords: JSON.parse(row[5] || '[]'),
        description: row[6] || '',
        introduction: row[7] || '',
        officialUrl: row[8] || '',
        publisher: row[9] || '',
        impactFactor: row[10] || '',
        ddlNote: row[11] || '',
        ddlTimestamp: null,  // journals don't typically have specific deadlines
      });
    }
  }

  ctx.result = journals;
  return next();
}

// ========== Phase 1: 基于课表的基础推荐 ==========
async function getRecommendByCourses(ctx, next) {
  const cookie = getRequestToken(ctx);
  let courses = [];

  try {
    courses = await services.getCourseList(cookie);
  } catch (err) {
    if (ctx.request.headers.isTest) {
      courses = require('../util/testData').courses;
    } else {
      ctx.errMsg = '获取课表失败：' + err.message;
      return next();
    }
  }

  const courseNames = courses.map(c => c.name);
  if (courseNames.length === 0) {
    ctx.result = [];
    return next();
  }

  const queryText = courseNames.join(' ');
  const matches = await searchJournals(queryText, 10);

  const recommendations = matches.map(m => ({
    id: m.id,
    title: m.metadata.title,
    shortTitle: m.metadata.shortTitle,
    ccfLevel: m.metadata.ccfLevel,
    category: m.metadata.category,
    publisher: m.metadata.publisher,
    impactFactor: m.metadata.impactFactor,
    score: m.distance,
  }));

  ctx.result = recommendations;
  return next();
}

// ========== Phase 2: 个性化推荐 + 理由生成 ==========
async function getPersonalizedRecommend(ctx, next) {
  const userId = ctx.state.user ? ctx.state.user.id : null;
  let courses = [];
  try {
    const cookie = getRequestToken(ctx);
    courses = await services.getCourseList(cookie);
  } catch (err) {
    if (ctx.request.headers.isTest) {
      courses = require('../util/testData').courses;
    } else {
      ctx.result = [];
      return next();
    }
  }

  const courseNames = courses.map(c => c.name);
  if (courseNames.length === 0) {
    ctx.result = [];
    return next();
  }

  const queryText = courseNames.join(' ');
  let candidates = await searchJournals(queryText, 20);

  // 2. 获取用户行为 from database
  const db = await getDb();
  let events = [];
  if (userId) {
    const eventResults = db.exec(
      "SELECT event_type, item_id FROM events WHERE user_id = ? AND item_type = 'journal' ORDER BY created_at DESC LIMIT 200",
      [userId]
    );
    if (eventResults.length > 0) {
      events = eventResults[0].values.map(row => ({ event_name: row[0], journal_id: row[1] }));
    }
  }

  const journalResults = db.exec("SELECT id, ccf_level, category FROM journals");
  const journalsMap = new Map();
  if (journalResults.length > 0) {
    for (const row of journalResults[0].values) {
      journalsMap.set(row[0], { ccfLevel: row[1], category: row[2] });
    }
  }

  const pref = { ccf: { A: 0, B: 0, C: 0, N: 0 }, cat: {} };
  for (const ev of events) {
    if ((ev.event_name === 'click_journal' || ev.event_name === 'collect_journal') && ev.journal_id) {
      const journal = journalsMap.get(Number(ev.journal_id));
      if (journal) {
        const level = (journal.ccfLevel || '').slice(-1) || 'N';
        pref.ccf[level] = (pref.ccf[level] || 0) + 1;
        pref.cat[journal.category] = (pref.cat[journal.category] || 0) + 1;
      }
    }
  }

  // 3. 个性化加权排序
  candidates = candidates.map(c => {
    let boost = 0;
    const level = (c.metadata.ccfLevel || '').slice(-1);
    if (pref.ccf[level] > 2) boost += 0.2;
    if (pref.cat[c.metadata.category] > 1) boost += 0.1;
    return { ...c, score: c.distance - boost };
  });
  candidates.sort((a, b) => a.score - b.score);
  const top5 = candidates.slice(0, 5);

  // 4. 生成推荐理由
  const withReasons = [];
  for (const rec of top5) {
    let reason = '';
    try {
      const prompt = `用户课程：${courseNames.join('、')}。期刊"${rec.metadata.title}"属于${rec.metadata.category}领域，影响因子${rec.metadata.impactFactor}。请用一句中文说明为什么推荐这个期刊，不超过20字。`;
      reason = await chatUtil.callGLM4Flash(prompt, { temperature: 0.5 });
    } catch(e) {
      reason = `与你学习的「${courseNames.slice(0, 2).join('」、「')}」相关`;
    }
    withReasons.push({
      id: rec.id,
      title: rec.metadata.title,
      shortTitle: rec.metadata.shortTitle,
      ccfLevel: rec.metadata.ccfLevel,
      ccfLevelCode: (rec.metadata.ccfLevel || '').slice(-1),
      category: rec.metadata.category,
      publisher: rec.metadata.publisher,
      impactFactor: rec.metadata.impactFactor,
      reason,
    });
  }

  ctx.result = withReasons;
  return next();
}

module.exports = {
  getJournalsList,
  getRecommendByCourses,
  getPersonalizedRecommend,
};
