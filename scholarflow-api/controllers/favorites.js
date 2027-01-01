const { getDb, saveDb } = require('../database/connection');

// GET /api/favorites — list user's favorites with full item data
async function getFavorites(ctx, next) {
  const userId = ctx.state.user.id;
  const db = await getDb();

  const favResults = db.exec(
    "SELECT id, item_type, item_id, created_at FROM favorites WHERE user_id = ? ORDER BY created_at DESC",
    [userId]
  );

  const favorites = [];
  if (favResults.length > 0) {
    for (const row of favResults[0].values) {
      const favId = row[0];
      const itemType = row[1];
      const itemId = row[2];
      const createdAt = row[3];

      let item = null;
      if (itemType === 'meeting') {
        const r = db.exec("SELECT title, ccf_level, category, keywords, description, introduction, official_url, location, deadline, deadline_note FROM meetings WHERE id = ?", [itemId]);
        if (r.length > 0 && r[0].values.length > 0) {
          const m = r[0].values[0];
          item = {
            title: m[0], ccfLevel: m[1], category: m[2],
            keywords: JSON.parse(m[3] || '[]'), description: m[4], introduction: m[5],
            officialUrl: m[6], location: m[7],
            ddlTimestamp: m[8] ? new Date(m[8]).getTime() : null,
            deadlineNote: m[9]
          };
        }
      } else if (itemType === 'journal') {
        const r = db.exec("SELECT title, short_title, ccf_level, category, keywords, description, introduction, official_url, publisher, impact_factor, deadline_note FROM journals WHERE id = ?", [itemId]);
        if (r.length > 0 && r[0].values.length > 0) {
          const j = r[0].values[0];
          item = {
            title: j[0], shortTitle: j[1], ccfLevel: j[2], category: j[3],
            keywords: JSON.parse(j[4] || '[]'), description: j[5], introduction: j[6],
            officialUrl: j[7], publisher: j[8], impactFactor: j[9], ddlNote: j[10]
          };
        }
      }

      if (item) {
        favorites.push({
          id: favId,
          item_type: itemType,
          item_id: itemId,
          created_at: createdAt,
          ...item
        });
      }
    }
  }

  ctx.result = favorites;
  return next();
}

// POST /api/favorites — add favorite { item_type, item_id }
async function addFavorite(ctx, next) {
  const userId = ctx.state.user.id;
  const { item_type, item_id } = ctx.request.body;

  if (!item_type || !item_id) {
    ctx.errMsg = 'item_type和item_id不能为空';
    return next();
  }

  if (!['meeting', 'journal'].includes(item_type)) {
    ctx.errMsg = 'item_type必须是meeting或journal';
    return next();
  }

  const db = await getDb();

  // Check if already exists
  const existing = db.exec(
    "SELECT id FROM favorites WHERE user_id = ? AND item_type = ? AND item_id = ?",
    [userId, item_type, item_id]
  );
  if (existing.length > 0 && existing[0].values.length > 0) {
    ctx.result = { id: existing[0].values[0][0], message: '已收藏' };
    return next();
  }

  db.run(
    "INSERT INTO favorites (user_id, item_type, item_id) VALUES (?, ?, ?)",
    [userId, item_type, item_id]
  );
  saveDb();

  const result = db.exec("SELECT last_insert_rowid()");
  const newId = result[0].values[0][0];
  ctx.result = { id: newId, message: '收藏成功' };
  return next();
}

// DELETE /api/favorites/:id — remove favorite by id
async function removeFavorite(ctx, next) {
  const userId = ctx.state.user.id;
  const favId = ctx.params.id;

  const db = await getDb();
  const existing = db.exec(
    "SELECT id FROM favorites WHERE id = ? AND user_id = ?",
    [favId, userId]
  );
  if (existing.length === 0 || existing[0].values.length === 0) {
    ctx.errMsg = '收藏记录不存在';
    return next();
  }

  db.run("DELETE FROM favorites WHERE id = ? AND user_id = ?", [favId, userId]);
  saveDb();

  ctx.result = { message: '已取消收藏' };
  return next();
}

// GET /api/favorites/check?ids=1,2,3&type=meeting
async function checkFavorites(ctx, next) {
  const userId = ctx.state.user.id;
  const { ids, type } = ctx.request.query;

  if (!ids) {
    ctx.result = [];
    return next();
  }

  const idList = String(ids).split(',').map(Number).filter(n => !isNaN(n));
  if (idList.length === 0) {
    ctx.result = [];
    return next();
  }

  const db = await getDb();
  const placeholders = idList.map(() => '?').join(',');

  let results;
  if (type) {
    results = db.exec(
      `SELECT item_id FROM favorites WHERE user_id = ? AND item_type = ? AND item_id IN (${placeholders})`,
      [userId, type, ...idList]
    );
  } else {
    results = db.exec(
      `SELECT item_id, item_type FROM favorites WHERE user_id = ? AND item_id IN (${placeholders})`,
      [userId, ...idList]
    );
  }

  const favoritedIds = [];
  if (results.length > 0) {
    for (const row of results[0].values) {
      favoritedIds.push(row[0]);
    }
  }

  ctx.result = favoritedIds;
  return next();
}

module.exports = { getFavorites, addFavorite, removeFavorite, checkFavorites };
