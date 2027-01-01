const { getDb, saveDb } = require('./connection');
const meetingsData = require('../util/meetingsData');
const journalsData = require('../util/journalsData');

async function seedData() {
  const db = await getDb();

  const meetingCount = db.exec("SELECT COUNT(*) as cnt FROM meetings")[0]?.values[0][0] || 0;
  if (meetingCount === 0) {
    const stmt = db.prepare(`
      INSERT INTO meetings (id, title, ccf_level, category, keywords, description, introduction, official_url, location, deadline, deadline_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const m of meetingsData) {
      stmt.run([
        m.id,
        m.title,
        m.ccfLevel,
        m.category,
        JSON.stringify(m.keywords || []),
        m.description || '',
        m.introduction || '',
        m.officialUrl || '',
        m.location || '',
        m.ddlTimestamp ? new Date(m.ddlTimestamp).toISOString() : null,
        m.deadlineNote || ''
      ]);
    }
    stmt.free();
    console.log(`Seeded ${meetingsData.length} meetings`);
  }

  const journalCount = db.exec("SELECT COUNT(*) as cnt FROM journals")[0]?.values[0][0] || 0;
  if (journalCount === 0) {
    const stmt = db.prepare(`
      INSERT INTO journals (id, title, short_title, ccf_level, category, keywords, description, introduction, official_url, publisher, impact_factor, deadline_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const j of journalsData) {
      stmt.run([
        j.id,
        j.title,
        j.shortTitle || '',
        j.ccfLevel,
        j.category,
        JSON.stringify(j.keywords || []),
        j.description || '',
        j.introduction || '',
        j.officialUrl || '',
        j.publisher || '',
        String(j.impactFactor || ''),
        j.ddlNote || ''
      ]);
    }
    stmt.free();
    console.log(`Seeded ${journalsData.length} journals`);
  }

  saveDb();
}

module.exports = { seedData };
