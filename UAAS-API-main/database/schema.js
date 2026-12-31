const { getDb } = require('./connection');

async function createTables() {
  const db = await getDb();

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      openid TEXT UNIQUE NOT NULL,
      unionid TEXT,
      nickname TEXT,
      avatar_url TEXT,
      school_id TEXT,
      student_id TEXT,
      created_at DATETIME DEFAULT (datetime('now', 'localtime')),
      updated_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      ccf_level TEXT DEFAULT 'None',
      category TEXT,
      keywords TEXT DEFAULT '[]',
      description TEXT DEFAULT '',
      introduction TEXT DEFAULT '',
      official_url TEXT DEFAULT '',
      location TEXT DEFAULT '',
      deadline DATETIME,
      deadline_note TEXT DEFAULT '',
      created_at DATETIME DEFAULT (datetime('now', 'localtime')),
      updated_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS journals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      short_title TEXT,
      ccf_level TEXT DEFAULT 'None',
      category TEXT,
      keywords TEXT DEFAULT '[]',
      description TEXT DEFAULT '',
      introduction TEXT DEFAULT '',
      official_url TEXT DEFAULT '',
      publisher TEXT DEFAULT '',
      impact_factor TEXT DEFAULT '',
      deadline_note TEXT DEFAULT '',
      created_at DATETIME DEFAULT (datetime('now', 'localtime')),
      updated_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_type TEXT NOT NULL CHECK(item_type IN ('meeting', 'journal')),
      item_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(user_id, item_type, item_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      event_type TEXT NOT NULL,
      item_type TEXT,
      item_id INTEGER,
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id);
  `);
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id);
  `);
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
  `);
}

module.exports = { createTables };
