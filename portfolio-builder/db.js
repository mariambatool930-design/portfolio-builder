const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Add your Neon PostgreSQL connection string to the hosting environment.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      salt TEXT NOT NULL,
      hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS portfolios (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      data JSONB NOT NULL,
      updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS messages (
      id BIGSERIAL PRIMARY KEY,
      pid TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      date TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS portfolios_owner_idx ON portfolios(owner);
    CREATE INDEX IF NOT EXISTS messages_pid_idx ON messages(pid);
  `);
}

async function createUser(email, name, salt, hash) {
  await pool.query(
    'INSERT INTO users(email, name, salt, hash) VALUES($1, $2, $3, $4)',
    [email, name, salt, hash]
  );
}

async function getUser(email) {
  const { rows } = await pool.query(
    'SELECT email, name, salt, hash FROM users WHERE email = $1',
    [email]
  );
  return rows[0] || null;
}

async function createSession(token, email) {
  await pool.query('INSERT INTO sessions(token, email) VALUES($1, $2)', [token, email]);
}

async function getSession(token) {
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT email FROM sessions
     WHERE token = $1 AND created_at > NOW() - INTERVAL '7 days'`,
    [token]
  );
  return rows[0]?.email || null;
}

async function insertPortfolio(id, owner, data) {
  await pool.query(
    `INSERT INTO portfolios(id, owner, name, type, data)
     VALUES($1, $2, $3, $4, $5::jsonb)`,
    [id, owner, data.name, data.type, JSON.stringify(data)]
  );
}

async function updatePortfolio(id, data) {
  await pool.query(
    `UPDATE portfolios
     SET name = $2, type = $3, data = $4::jsonb, updated = NOW()
     WHERE id = $1`,
    [id, data.name, data.type, JSON.stringify(data)]
  );
}

async function getPortfolio(id) {
  const { rows } = await pool.query(
    'SELECT id, owner, name, type, views, data, updated FROM portfolios WHERE id = $1',
    [id]
  );
  const p = rows[0];
  if (!p) return null;
  return { ...p, data: typeof p.data === 'string' ? JSON.parse(p.data) : p.data };
}

async function deletePortfolio(id) {
  await pool.query('DELETE FROM portfolios WHERE id = $1', [id]);
}

async function countByOwner(owner) {
  const { rows } = await pool.query(
    'SELECT COUNT(*)::int AS count FROM portfolios WHERE owner = $1',
    [owner]
  );
  return rows[0].count;
}

async function listByOwner(owner) {
  const { rows } = await pool.query(
    `SELECT id, name, type, views, updated
     FROM portfolios WHERE owner = $1 ORDER BY updated DESC`,
    [owner]
  );
  return rows;
}

async function addView(id) {
  await pool.query('UPDATE portfolios SET views = views + 1 WHERE id = $1', [id]);
}

async function addMessage(pid, name, email, message) {
  await pool.query(
    'INSERT INTO messages(pid, name, email, message) VALUES($1, $2, $3, $4)',
    [pid, name, email, message]
  );
}

async function messagesByOwner(owner) {
  const { rows } = await pool.query(
    `SELECT m.id, m.pid, m.name, m.email, m.message, m.date
     FROM messages m
     INNER JOIN portfolios p ON p.id = m.pid
     WHERE p.owner = $1
     ORDER BY m.date DESC`,
    [owner]
  );
  return rows;
}

async function close() {
  await pool.end();
}

module.exports = {
  init, close, createUser, getUser, createSession, getSession,
  insertPortfolio, updatePortfolio, getPortfolio, deletePortfolio,
  countByOwner, listByOwner, addView, addMessage, messagesByOwner
};
