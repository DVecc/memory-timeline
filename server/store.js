const { DatabaseSync } = require('node:sqlite');
function openStore(database) {
  const db = new DatabaseSync(database);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 1) { db.close(); throw new Error('Database schema is newer than this application.'); }
  db.exec(`CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
    happenedOn TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('Life','Creative','Travel','Milestone')),
    notes TEXT NOT NULL DEFAULT '' CHECK(length(notes) <= 2000),
    version INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX IF NOT EXISTS memories_by_date ON memories(happenedOn DESC,id DESC);
  PRAGMA user_version=1;`);
  return {
    list({q = '', category = '', limit = 50, offset = 0} = {}) {
      const where = `WHERE instr(lower(title || ' ' || notes), lower(?)) > 0 AND (? = '' OR category = ?)`;
      const params = [q, category, category];
      const total = db.prepare(`SELECT count(*) AS count FROM memories ${where}`).get(...params).count;
      const items = db.prepare(`SELECT * FROM memories ${where} ORDER BY happenedOn DESC,id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
      return {items, total, limit, offset};
    },
    get(id) { return db.prepare('SELECT * FROM memories WHERE id=?').get(id); },
    create({title, happenedOn, category, notes}) {
      const result = db.prepare('INSERT INTO memories(title,happenedOn,category,notes) VALUES (?,?,?,?)').run(title, happenedOn, category, notes);
      return this.get(Number(result.lastInsertRowid));
    },
    update(id, version, {title, happenedOn, category, notes}) {
      // Compare-and-swap in ONE statement prevents a read-then-write race.
      const result = db.prepare(`UPDATE memories SET title=?,happenedOn=?,category=?,notes=?,version=version+1 WHERE id=? AND version=?`).run(title,happenedOn,category,notes,id,version);
      return result.changes ? this.get(id) : null;
    },
    remove(id, version) {
      return db.prepare('DELETE FROM memories WHERE id=? AND version=?').run(id,version).changes;
    },
    close() { db.close(); },
  };
}
module.exports = { openStore };
