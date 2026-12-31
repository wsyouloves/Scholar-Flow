// services/pushService.js
const axios = require('axios');

async function sendSubscribeMessage(openid, templateId, data) {
  const accessToken = await getAccessToken(); // 需实现获取 access_token 函数
  const url = `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${accessToken}`;
  const body = {
    touser: openid,
    template_id: templateId,
    data,
  };
  const res = await axios.post(url, body);
  return res.data;
}

// 定时任务（可使用 node-cron）
async function checkUpcomingDeadlines() {
  // 获取所有用户的收藏列表（需要存储用户收藏与 openid 的关系）
  // 比较 ddlTimestamp 与当前时间，若在 3 天内则推送
}