const { DatabaseSync } = require('node:sqlite');
function openStore(database) {
  const db = new DatabaseSync(database);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 2) { db.close(); throw new Error('Database schema is newer than this application.'); }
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
  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    memoryId INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    data BLOB NOT NULL,
    thumbnail BLOB NOT NULL
  );
  CREATE INDEX IF NOT EXISTS photos_by_memory ON photos(memoryId,position,id);
  PRAGMA user_version=2;`);
  const photoList = id => db.prepare('SELECT id,width,height FROM photos WHERE memoryId=? ORDER BY position,id').all(id)
    .map(photo => ({...photo, url:'/api/photos/'+photo.id, thumbnailUrl:'/api/photos/'+photo.id+'/thumbnail'}));
  const decorate = item => item ? {...item, photos:photoList(item.id)} : item;
  function insertPhotos(id, photos, offset = 0) {
    const insert = db.prepare('INSERT INTO photos(memoryId,position,width,height,data,thumbnail) VALUES (?,?,?,?,?,?)');
    photos.forEach((photo, i) => insert.run(id,offset+i,photo.width,photo.height,photo.data,photo.thumbnail));
  }
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch(error) { if (db.isTransaction) db.exec('ROLLBACK'); throw error; }
  }
  return {
    limitDemo() { db.exec("PRAGMA max_page_count=1280"); },
    list({q = '', category = '', limit = 50, offset = 0} = {}) {
      const where = `WHERE instr(lower(title || ' ' || notes), lower(?)) > 0 AND (? = '' OR category = ?)`;
      const params = [q, category, category];
      const total = db.prepare(`SELECT count(*) AS count FROM memories ${where}`).get(...params).count;
      const items = db.prepare(`SELECT * FROM memories ${where} ORDER BY happenedOn DESC,id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
      return {items:items.map(decorate), total, limit, offset};
    },
    get(id) { return decorate(db.prepare('SELECT * FROM memories WHERE id=?').get(id)); },
    photo(id, thumbnail = false) {
      return db.prepare(`SELECT ${thumbnail ? 'thumbnail' : 'data'} AS data FROM photos WHERE id=?`).get(id);
    },
    create({title, happenedOn, category, notes}, photos = []) {
      return transaction(() => {
        const result = db.prepare('INSERT INTO memories(title,happenedOn,category,notes) VALUES (?,?,?,?)').run(title, happenedOn, category, notes);
        const id = Number(result.lastInsertRowid);
        insertPhotos(id,photos);
        return this.get(id);
      });
    },
    update(id, version, {title, happenedOn, category, notes}, keepPhotoIds = null, photos = []) {
      // Compare-and-swap in ONE statement prevents a read-then-write race.
      return transaction(() => {
        const result = db.prepare(`UPDATE memories SET title=?,happenedOn=?,category=?,notes=?,version=version+1 WHERE id=? AND version=?`).run(title,happenedOn,category,notes,id,version);
        if (!result.changes) return null;
        const existing = photoList(id);
        const retained = keepPhotoIds === null ? existing.map(photo=>photo.id) : keepPhotoIds;
        for (const photo of existing) {
          if (!retained.includes(photo.id)) db.prepare('DELETE FROM photos WHERE id=? AND memoryId=?').run(photo.id,id);
        }
        retained.forEach((photoId,index)=>db.prepare('UPDATE photos SET position=? WHERE id=? AND memoryId=?').run(index,photoId,id));
        insertPhotos(id, photos, retained.length);
        return this.get(id);
      });
    },
    remove(id, version) {
      return db.prepare('DELETE FROM memories WHERE id=? AND version=?').run(id,version).changes;
    },
    close() { db.close(); },
  };
}
module.exports = { openStore };

