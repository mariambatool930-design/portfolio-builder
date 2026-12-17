// SQLite database layer (uses the SQLite engine built into Node.js 22.5+, no extra install needed)
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const db = new DatabaseSync(path.join(__dirname, 'portfolio.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  email      TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  salt       TEXT NOT NULL,
  hash       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  email      TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS portfolios (
  id      TEXT PRIMARY KEY,
  owner   TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  type    TEXT NOT NULL,
  views   INTEGER NOT NULL DEFAULT 0,
  data    TEXT NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  pid     TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  email   TEXT NOT NULL,
  message TEXT NOT NULL,
  date    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_portfolios_owner ON portfolios(owner);
CREATE INDEX IF NOT EXISTS idx_messages_pid ON messages(pid);
`);

const SESSION_MS = 7 * 24 * 60 * 60 * 1000; // sessions expire after 7 days
const q = {
  addUser: db.prepare('INSERT INTO users (email,name,salt,hash,created_at) VALUES (?,?,?,?,?)'),
  getUser: db.prepare('SELECT * FROM users WHERE email = ?'),
  addSession: db.prepare('INSERT INTO sessions (token,email,created_at) VALUES (?,?,?)'),
  getSession: db.prepare('SELECT email, created_at FROM sessions WHERE token = ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  addPf: db.prepare('INSERT INTO portfolios (id,owner,name,type,views,data,updated) VALUES (?,?,?,?,0,?,?)'),
  updPf: db.prepare('UPDATE portfolios SET name=?, type=?, data=?, updated=? WHERE id=?'),
  getPf: db.prepare('SELECT * FROM portfolios WHERE id = ?'),
  delPf: db.prepare('DELETE FROM portfolios WHERE id = ?'),
  countPf: db.prepare('SELECT COUNT(*) AS n FROM portfolios WHERE owner = ?'),
  listPf: db.prepare(`SELECT p.id, p.name, p.type, p.views, p.updated,
      (SELECT COUNT(*) FROM messages m WHERE m.pid = p.id) AS messages
      FROM portfolios p WHERE p.owner = ? ORDER BY p.updated DESC`),
  view: db.prepare('UPDATE portfolios SET views = views + 1 WHERE id = ?'),
  addMsg: db.prepare('INSERT INTO messages (pid,name,email,message,date) VALUES (?,?,?,?,?)'),
  msgs: db.prepare(`SELECT m.name, m.email, m.message, m.date, p.name AS portfolio
      FROM messages m JOIN portfolios p ON p.id = m.pid WHERE p.owner = ? ORDER BY m.date DESC LIMIT 100`)
};

module.exports = {
  createUser: (email, name, salt, hash) => q.addUser.run(email, name, salt, hash, Date.now()),
  getUser: email => q.getUser.get(email),
  createSession: (token, email) => q.addSession.run(token, email, Date.now()),
  getSession(token) {
    const s = q.getSession.get(String(token));
    if (!s) return null;
    if (Date.now() - s.created_at > SESSION_MS) { q.delSession.run(token); return null; }
    return s.email;
  },
  insertPortfolio: (id, owner, d) => q.addPf.run(id, owner, d.name, d.type, JSON.stringify(d), Date.now()),
  updatePortfolio: (id, d) => q.updPf.run(d.name, d.type, JSON.stringify(d), Date.now(), id),
  getPortfolio(id) { const r = q.getPf.get(id); return r && { ...r, data: JSON.parse(r.data) }; },
  deletePortfolio: id => q.delPf.run(id),
  countByOwner: owner => q.countPf.get(owner).n,
  listByOwner: owner => q.listPf.all(owner),
  addView: id => q.view.run(id),
  addMessage: (pid, name, email, message) => q.addMsg.run(pid, name, email, message, Date.now()),
  messagesByOwner: owner => q.msgs.all(owner)
};
