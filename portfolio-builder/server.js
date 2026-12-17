require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- Security helpers ---------- */
const hits = new Map();

const limit = (n, ms = 60000) => (req, res, next) => {
  const key = req.ip + req.path;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < ms);
  if (recent.length >= n) {
    return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
  }
  recent.push(now);
  hits.set(key, recent);
  next();
};

const hashPw = (password, salt) =>
  crypto.scryptSync(password, salt, 32).toString('hex');

const asyncRoute = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const auth = asyncRoute(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const email = await db.getSession(token);
  if (!email) return res.status(401).json({ error: 'Please login first' });
  req.email = email;
  next();
});

const newSession = async email => {
  const token = crypto.randomBytes(24).toString('hex');
  await db.createSession(token, email);
  return token;
};

/* ---------- Auth ---------- */
app.post('/api/register', limit(10), asyncRoute(async (req, res) => {
  const { name, email, password } = req.body || {};
  const e = String(email || '').toLowerCase().trim();

  if (!name || String(name).trim().length < 2) {
    return res.status(400).json({ error: 'Enter your name' });
  }
  if (!/^\S+@\S+\.\S+$/.test(e)) {
    return res.status(400).json({ error: 'Enter a valid email' });
  }
  if (String(password || '').length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  if (await db.getUser(e)) {
    return res.status(409).json({ error: 'Email already registered. Please login.' });
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const cleanName = String(name).trim().slice(0, 60);
  const hash = hashPw(String(password), salt);

  try {
    await db.createUser(e, cleanName, salt, hash);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Email already registered. Please login.' });
    }
    throw err;
  }

  res.json({ token: await newSession(e), name: cleanName });
}));

app.post('/api/login', limit(10), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const user = await db.getUser(String(body.email || '').toLowerCase().trim());
  const suppliedHash = user ? hashPw(String(body.password || ''), user.salt) : '';
  const valid = !!user &&
    Buffer.byteLength(suppliedHash) === Buffer.byteLength(user.hash) &&
    crypto.timingSafeEqual(Buffer.from(suppliedHash), Buffer.from(user.hash));

  if (!valid) return res.status(401).json({ error: 'Wrong email or password' });

  res.json({ token: await newSession(user.email), name: user.name });
}));

/* ---------- Portfolio data validation ---------- */
const TYPES = ['student', 'business', 'professional'];
const LAYOUTS = ['modern', 'minimal', 'split'];
const FONTS = ['Inter', 'Poppins', 'Playfair', 'Space'];

function clean(body) {
  if (!body || typeof body.name !== 'string' || !body.name.trim()) return null;
  const s = (value, max = 3000) => String(value == null ? '' : value).slice(0, max);

  const data = {
    type: TYPES.includes(body.type) ? body.type : 'professional',
    layout: LAYOUTS.includes(body.layout) ? body.layout : 'modern',
    font: FONTS.includes(body.font) ? body.font : 'Inter',
    color: /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : '#2563eb',
    dark: !!body.dark,
    sections: {}
  };

  ['name', 'title', 'photo', 'email', 'phone', 'location', 'link']
    .forEach(key => data[key] = s(body[key], 200));
  ['about', 'skills', 'projects', 'experience', 'education', 'services']
    .forEach(key => data[key] = s(body[key]));

  ['projects', 'experience', 'education', 'services', 'contact']
    .forEach(key => data.sections[key] = !(body.sections && body.sections[key] === false));

  return data;
}

/* ---------- Portfolios (owner only) ---------- */
app.get('/api/me/portfolios', auth, asyncRoute(async (req, res) => {
  res.json(await db.listByOwner(req.email));
}));

app.post('/api/portfolios', auth, asyncRoute(async (req, res) => {
  const data = clean(req.body);
  if (!data) return res.status(400).json({ error: 'Name is required' });
  if (await db.countByOwner(req.email) >= 20) {
    return res.status(400).json({ error: 'Maximum 20 portfolios' });
  }

  const id = crypto.randomBytes(4).toString('hex');
  await db.insertPortfolio(id, req.email, data);
  res.json({ id });
}));

app.put('/api/portfolios/:id', auth, asyncRoute(async (req, res) => {
  const portfolio = await db.getPortfolio(req.params.id);
  const data = clean(req.body);

  if (!portfolio || portfolio.owner !== req.email) {
    return res.status(404).json({ error: 'Portfolio not found' });
  }
  if (!data) return res.status(400).json({ error: 'Name is required' });

  await db.updatePortfolio(req.params.id, data);
  res.json({ id: req.params.id });
}));

app.delete('/api/portfolios/:id', auth, asyncRoute(async (req, res) => {
  const portfolio = await db.getPortfolio(req.params.id);
  if (!portfolio || portfolio.owner !== req.email) {
    return res.status(404).json({ error: 'Portfolio not found' });
  }

  await db.deletePortfolio(req.params.id);
  res.json({ ok: true });
}));

app.get('/api/messages', auth, asyncRoute(async (req, res) => {
  res.json(await db.messagesByOwner(req.email));
}));

/* ---------- Public ---------- */
app.get('/api/portfolios/:id', asyncRoute(async (req, res) => {
  const portfolio = await db.getPortfolio(req.params.id);
  portfolio ? res.json(portfolio.data) : res.status(404).json({ error: 'Portfolio not found' });
}));

app.post('/api/portfolios/:id/view', limit(30), asyncRoute(async (req, res) => {
  const portfolio = await db.getPortfolio(req.params.id);
  if (!portfolio) return res.status(404).json({ error: 'Portfolio not found' });
  await db.addView(req.params.id);
  res.json({ ok: true });
}));

app.post('/api/portfolios/:id/contact', limit(5), asyncRoute(async (req, res) => {
  const portfolio = await db.getPortfolio(req.params.id);
  const { name, email, message } = req.body || {};

  if (!portfolio) return res.status(404).json({ error: 'Portfolio not found' });
  if (!name || !/^\S+@\S+\.\S+$/.test(String(email)) ||
      String(message || '').trim().length < 3) {
    return res.status(400).json({ error: 'Please fill all fields correctly' });
  }

  await db.addMessage(
    req.params.id,
    String(name).slice(0, 80),
    String(email).slice(0, 120),
    String(message).slice(0, 1500)
  );
  res.json({ ok: true });
}));

app.get('/p/:id', (req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'view.html'))
);

/* ---------- Error handler ---------- */
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Server error. Please try again.' });
});

/* ---------- Start ---------- */
const PORT = process.env.PORT || 3000;

db.init()
  .then(() => {
    app.listen(PORT, () => console.log(`PortfolioPro running on port ${PORT}`));
  })
  .catch(err => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
