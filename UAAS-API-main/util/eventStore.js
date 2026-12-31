// util/eventStore.js
// 内存存储（仅用于演示，生产应使用持久化）
const events = [];

async function storeEvent(event) {
  events.push(event);
  // 可限制数量
  if (events.length > 10000) events.shift();
}

async function getUserEvents(userId, limit = 100) {
  return events.filter(e => e.user_id === userId).slice(-limit);
}

module.exports = { storeEvent, getUserEvents };