'use strict';
/* 存档：优先用 Node 自带的 SQLite（node:sqlite，Node 22.13+），没有就退回 JSON 文件。
 * 两种都是零依赖，不需要 npm install。 */
const fs = require('node:fs');
const path = require('node:path');

function openSqlite(dir) {
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) { return null; }
  const db = new DatabaseSync(path.join(dir, 'game.db'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=3000;');
  db.exec('CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id))');
  const qAll = db.prepare('SELECT id, data FROM docs WHERE kind = ?');
  const qGet = db.prepare('SELECT data FROM docs WHERE kind = ? AND id = ?');
  const qPut = db.prepare('INSERT INTO docs (kind, id, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET data = excluded.data, updated = excluded.updated');
  const qDel = db.prepare('DELETE FROM docs WHERE kind = ? AND id = ?');
  return {
    type: 'sqlite',
    all(kind) { return qAll.all(kind).map(r => ({ id: r.id, data: JSON.parse(r.data) })); },
    get(kind, id) { const r = qGet.get(kind, id); return r ? JSON.parse(r.data) : null; },
    put(kind, id, obj) { qPut.run(kind, id, JSON.stringify(obj), Date.now()); },
    del(kind, id) { qDel.run(kind, id); },
    close() { try { db.close(); } catch (e) { /* */ } },
  };
}

function openJson(dir) {
  const safe = s => String(s).replace(/[^\w.-]/g, '_');
  const kdir = kind => { const d = path.join(dir, safe(kind)); fs.mkdirSync(d, { recursive: true }); return d; };
  return {
    type: 'json',
    all(kind) {
      const d = kdir(kind);
      return fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => {
        try { return { id: f.slice(0, -5), data: JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) }; } catch (e) { return null; }
      }).filter(Boolean);
    },
    get(kind, id) { try { return JSON.parse(fs.readFileSync(path.join(kdir(kind), safe(id) + '.json'), 'utf8')); } catch (e) { return null; } },
    put(kind, id, obj) {
      const f = path.join(kdir(kind), safe(id) + '.json');
      fs.writeFileSync(f + '.tmp', JSON.stringify(obj));
      fs.renameSync(f + '.tmp', f); // 先写临时文件再改名，断电也不会写坏
    },
    del(kind, id) { try { fs.unlinkSync(path.join(kdir(kind), safe(id) + '.json')); } catch (e) { /* */ } },
    close() {},
  };
}

function openStore(dir, prefer) {
  fs.mkdirSync(dir, { recursive: true });
  if (prefer !== 'json') { const s = openSqlite(dir); if (s) return s; }
  return openJson(dir);
}

module.exports = { openStore };
