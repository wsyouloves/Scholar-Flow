const { getDb, saveDb } = require('../database/connection');

async function reportEvent(ctx, next) {
  const { event_name, meeting_id, journal_id, keyword, timestamp } = ctx.request.body;
  const userId = ctx.state.user ? ctx.state.user.id : null;

  if (!event_name) {
    ctx.errMsg = 'event_name 不能为空';
    return next();
  }

  const itemType = meeting_id ? 'meeting' : (journal_id ? 'journal' : null);
  const itemId = meeting_id || journal_id || null;

  const db = await getDb();
  db.run(
    "INSERT INTO events (user_id, event_type, item_type, item_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      userId,
      event_name,
      itemType,
      itemId,
      JSON.stringify({ keyword, ...ctx.request.body }),
      timestamp ? new Date(timestamp).toISOString() : new Date().toISOString()
    ]
  );
  saveDb();

  ctx.result = { success: true };
  return next();
}

module.exports = { reportEvent };
