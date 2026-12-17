const express = require('express'), path = require('path'), crypto = require('crypto'), db = require('./db');
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- Security helpers ---------- */
const hits = new Map();
const limit = (n, ms = 60000) => (req, res, next) => {
  const k = req.ip + req.path, now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < ms);
  if (a.length >= n) return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
  a.push(now); hits.set(k, a); next();
};
const hashPw = (p, salt) => crypto.scryptSync(p, salt, 32).toString('hex');
const auth = (req, res, next) => {
  const t = (req.headers.authorization || '').replace('Bearer ', ''), email = db.getSession(t);
  if (!email) return res.status(401).json({ error: 'Please login first' });
  req.email = email; next();
};
const newSession = email => { const t = crypto.randomBytes(24).toString('hex'); db.createSession(t, email); return t; };

/* ---------- Auth ---------- */
app.post('/api/register', limit(10), (req, res) => {
  const { name, email, password } = req.body || {}, e = String(email || '').toLowerCase().trim();
  if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'Enter your name' });
  if (!/^\S+@\S+\.\S+$/.test(e)) return res.status(400).json({ error: 'Enter a valid email' });
  if (String(password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (db.getUser(e)) return res.status(409).json({ error: 'Email already registered. Please login.' });
  const salt = crypto.randomBytes(16).toString('hex'), n = String(name).trim().slice(0, 60);
  db.createUser(e, n, salt, hashPw(String(password), salt));
  res.json({ token: newSession(e), name: n });
});
app.post('/api/login', limit(10), (req, res) => {
  const b = req.body || {}, u = db.getUser(String(b.email || '').toLowerCase().trim());
  if (!u || !crypto.timingSafeEqual(Buffer.from(hashPw(String(b.password || ''), u.salt)), Buffer.from(u.hash)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: newSession(u.email), name: u.name });
});

/* ---------- Portfolio data validation ---------- */
const TYPES = ['student', 'business', 'professional'], LAYOUTS = ['modern', 'minimal', 'split'], FONTS = ['Inter', 'Poppins', 'Playfair', 'Space'];
function clean(b) {
  if (!b || typeof b.name !== 'string' || !b.name.trim()) return null;
  const s = (v, n = 3000) => String(v == null ? '' : v).slice(0, n);
  const o = { type: TYPES.includes(b.type) ? b.type : 'professional', layout: LAYOUTS.includes(b.layout) ? b.layout : 'modern',
    font: FONTS.includes(b.font) ? b.font : 'Inter', color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#2563eb', dark: !!b.dark, sections: {} };
  ['name', 'title', 'photo', 'email', 'phone', 'location', 'link'].forEach(k => o[k] = s(b[k], 200));
  ['about', 'skills', 'projects', 'experience', 'education', 'services'].forEach(k => o[k] = s(b[k]));
  ['projects', 'experience', 'education', 'services', 'contact'].forEach(k => o.sections[k] = !(b.sections && b.sections[k] === false));
  return o;
}

/* ---------- Portfolios (owner only) ---------- */
app.get('/api/me/portfolios', auth, (req, res) => res.json(db.listByOwner(req.email)));
app.post('/api/portfolios', auth, (req, res) => {
  const data = clean(req.body);
  if (!data) return res.status(400).json({ error: 'Name is required' });
  if (db.countByOwner(req.email) >= 20) return res.status(400).json({ error: 'Maximum 20 portfolios' });
  const id = crypto.randomBytes(4).toString('hex');
  db.insertPortfolio(id, req.email, data); res.json({ id });
});
app.put('/api/portfolios/:id', auth, (req, res) => {
  const p = db.getPortfolio(req.params.id), data = clean(req.body);
  if (!p || p.owner !== req.email) return res.status(404).json({ error: 'Portfolio not found' });
  if (!data) return res.status(400).json({ error: 'Name is required' });
  db.updatePortfolio(req.params.id, data); res.json({ id: req.params.id });
});
app.delete('/api/portfolios/:id', auth, (req, res) => {
  const p = db.getPortfolio(req.params.id);
  if (!p || p.owner !== req.email) return res.status(404).json({ error: 'Portfolio not found' });
  db.deletePortfolio(req.params.id); res.json({ ok: true });
});
app.get('/api/messages', auth, (req, res) => res.json(db.messagesByOwner(req.email)));

/* ---------- Public ---------- */
app.get('/api/portfolios/:id', (req, res) => {
  const p = db.getPortfolio(req.params.id);
  p ? res.json(p.data) : res.status(404).json({ error: 'Portfolio not found' });
});
app.post('/api/portfolios/:id/view', limit(30), (req, res) => { db.addView(req.params.id); res.json({ ok: true }); });
app.post('/api/portfolios/:id/contact', limit(5), (req, res) => {
  const p = db.getPortfolio(req.params.id), { name, email, message } = req.body || {};
  if (!p) return res.status(404).json({ error: 'Portfolio not found' });
  if (!name || !/^\S+@\S+\.\S+$/.test(String(email)) || String(message || '').trim().length < 3) return res.status(400).json({ error: 'Please fill all fields correctly' });
  db.addMessage(req.params.id, String(name).slice(0, 80), String(email).slice(0, 120), String(message).slice(0, 1500));
  res.json({ ok: true });
});
app.get('/p/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'view.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`PortfolioPro running on port ${PORT}`));
