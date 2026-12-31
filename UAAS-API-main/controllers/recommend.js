const { searchMeetings } = require('../util/vectorStore');
const { recommendWithAgents } = require('../services/agenticRecommend');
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

  console.log('🔍 获取到的课程名:', courseNames);  
  if (courseNames.length === 0) {
    ctx.result = [];
    return next();
  }

  const queryText = courseNames.join(' ');
  const matches = await searchMeetings(queryText, 10);

  const now = Date.now();
  const recommendations = matches
      .map(m => ({
      id: m.id,
      title: m.metadata.title,
      ccfLevel: m.metadata.ccfLevel,
      category: m.metadata.category,
      ddlTimestamp: m.metadata.ddlTimestamp,
      score: m.distance,
    }));
  // const recommendations = matches
  //   .filter(m => m.metadata.ddlTimestamp > now)
  //   .map(m => ({
  //     id: m.id,
  //     title: m.metadata.title,
  //     ccfLevel: m.metadata.ccfLevel,
  //     category: m.metadata.category,
  //     ddlTimestamp: m.metadata.ddlTimestamp,
  //     score: m.distance,
  //   }));

  ctx.result = recommendations;
  return next();
}

// ========== Phase 2: 个性化推荐 + 理由生成 ==========
async function getPersonalizedRecommend(ctx, next) {
  const userId = ctx.state.user ? ctx.state.user.id : null;
    const explicitQuery = typeof ctx.query?.q === 'string' ? ctx.query.q.trim().slice(0, 1000) : '';
    if (explicitQuery && /期刊|\bjournal[s]?\b/i.test(explicitQuery) && !/会议|\bconference[s]?\b/i.test(explicitQuery)) {
        ctx.throw(400, '当前智能接口仅支持会议检索，请使用期刊页面查询期刊');
    }
  let courses = [];
  try {
    const cookie = getRequestToken(ctx);
    courses = await services.getCourseList(cookie);
  } catch (err) {
    if (ctx.request.headers.isTest) {
      courses = require('../util/testData').courses;
        } else if (!explicitQuery) {
            ctx.result = [];
            return next();
        }
  }

  const courseNames = courses.map(c => c.name);
    if (courseNames.length === 0 && !explicitQuery) {
    ctx.result = [];
    return next();
  }

  // 1. 基础检索
    const queryText = explicitQuery || courseNames.join(' ');
    const now = Date.now();

  // 2. 获取用户行为（点击/收藏）from database
  const db = await getDb();
  let events = [];
  if (userId) {
    const eventResults = db.exec(
      "SELECT event_type, item_id FROM events WHERE user_id = ? AND item_type = 'meeting' ORDER BY created_at DESC LIMIT 200",
      [userId]
    );
    if (eventResults.length > 0) {
      events = eventResults[0].values.map(row => ({ event_name: row[0], meeting_id: row[1] }));
    }
  }

  // Load meetings map for preference calc
  const meetingResults = db.exec("SELECT id, ccf_level, category FROM meetings");
  const meetingsMap = new Map();
  if (meetingResults.length > 0) {
    for (const row of meetingResults[0].values) {
      meetingsMap.set(row[0], { ccfLevel: row[1], category: row[2] });
    }
  }

  const pref = { ccf: { A:0, B:0, C:0, N:0 }, cat: {} };
  for (const ev of events) {
    if ((ev.event_name === 'click_meeting' || ev.event_name === 'collect') && ev.meeting_id) {
      const meeting = meetingsMap.get(Number(ev.meeting_id));
      if (meeting) {
        const level = (meeting.ccfLevel || '').slice(-1) || 'N';
        pref.ccf[level] = (pref.ccf[level] || 0) + 1;
        pref.cat[meeting.category] = (pref.cat[meeting.category] || 0) + 1;
      }
    }
  }

    const agentResult = await recommendWithAgents({
        query: queryText,
        preference: pref,
        searchMeetings,
        chat: (prompt, options) => chatUtil.callGLM4Flash(prompt, options),
        intentSource: explicitQuery ? 'explicit' : 'course-profile',
        now,
    });
    console.log('[Multi-Agent]', JSON.stringify({
        intent: agentResult.intent,
        rounds: agentResult.rounds,
        trace: agentResult.trace,
        retrievalStats: agentResult.retrievalStats,
        historicalFallback: agentResult.historicalFallback,
        returned: agentResult.recommendations.length,
        reservedTokens: agentResult.reservedTokens,
        reportedTokens: agentResult.reportedTokens,
    }));
    ctx.result = agentResult.recommendations;
    return next();


}

// 获取所有会议列表（从数据库读取）
// 获取所有会议列表（从数据库读取）
async function getMeetingsList(ctx, next) {
  const db = await getDb();
  const results = db.exec(
    "SELECT id, title, ccf_level, category, keywords, description, introduction, official_url, location, deadline, deadline_note FROM meetings"
  );

  const meetings = [];
  if (results.length > 0) {
    for (const row of results[0].values) {
      // 1. 获取数据库里的原始时间字符串 (例如 "2026-11-18T11:59:00.000Z")
      let rawDeadline = row[9];
      let ddlTimestamp = null;

      if (rawDeadline) {
        // 2. 核心修复：去掉尾部的 'Z'（把 UTC 假装成北京时间），这样 Node 就会按本地时区(东八区)解析
        let cleanTimeStr = rawDeadline.replace('Z', ''); 
        
        // 3. 为了保险，如果后端服务器是 UTC 时区，我们手动拼上 +08:00 强制按北京时间解析
        if (!cleanTimeStr.includes('+')) {
           cleanTimeStr = cleanTimeStr + '+08:00';
        }
        
        // 4. 转换成正确的毫秒时间戳
        ddlTimestamp = new Date(cleanTimeStr).getTime();
      }

      meetings.push({
        id: row[0],
        title: row[1],
        ccfLevel: row[2],
        ccfLevelCode: (row[2] || '').slice(-1),
        category: row[3],
        keywords: JSON.parse(row[4] || '[]'),
        description: row[5] || '',
        introduction: row[6] || '',
        officialUrl: row[7] || '',
        location: row[8] || '',
        ddlTimestamp: ddlTimestamp, // 用我们修复后的时间戳
        deadlineNote: row[10] || '',
      });
    }
  }

  ctx.result = meetings;
  return next();
}

module.exports = {
  getRecommendByCourses,
  getPersonalizedRecommend,
  getMeetingsList,
};
