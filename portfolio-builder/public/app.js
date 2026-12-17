const $ = id => document.getElementById(id);
const F = ['type', 'layout', 'font', 'color', 'name', 'title', 'about', 'photo', 'email', 'phone', 'location', 'link', 'skills', 'projects', 'experience', 'education', 'services'];
const SEC = ['projects', 'experience', 'education', 'services', 'contact'];
const COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#16a34a', '#0d9488', '#0f172a'];
let token = localStorage.getItem('pftoken'), user = localStorage.getItem('pfuser'), pid = localStorage.getItem('pfid'), mode = 'login';

const toast = (t, bad) => { const e = $('toast'); e.textContent = t; e.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 3500); };
async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && token) logout(true);
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

/* ---------- Auth ---------- */
function swAuth() {
  mode = mode === 'login' ? 'register' : 'login';
  $('nameRow').hidden = mode === 'login'; $('a_btn').textContent = mode === 'login' ? 'Login' : 'Create account';
  $('a_sw').innerHTML = mode === 'login' ? 'New here? <a onclick="swAuth()">Create account</a>' : 'Already have an account? <a onclick="swAuth()">Login</a>';
}
async function doAuth() {
  try {
    const j = await api('/api/' + mode, 'POST', { name: $('a_name').value, email: $('a_email').value, password: $('a_pass').value });
    token = j.token; user = j.name; localStorage.setItem('pftoken', token); localStorage.setItem('pfuser', user); boot();
  } catch (e) { toast(e.message, 1); }
}
function logout(expired) {
  token = null; pid = null; ['pftoken', 'pfuser', 'pfid'].forEach(k => localStorage.removeItem(k)); boot();
  if (expired) toast('Session expired. Please login again.', 1);
}
function boot() { $('auth').hidden = !!token; $('app').hidden = !token; if (token) { $('who').textContent = '👤 ' + user; init(); } }

/* ---------- Builder ---------- */
const collect = () => { const d = { dark: $('dark').checked, sections: {} }; F.forEach(k => d[k] = $(k).value); SEC.forEach(k => d.sections[k] = $('s_' + k).checked); return d; };
function fill(d) { F.forEach(k => { if (d[k] != null) $(k).value = d[k]; }); $('dark').checked = !!d.dark; SEC.forEach(k => $('s_' + k).checked = !d.sections || d.sections[k] !== false); draw(); }
function draw() { $('preview').innerHTML = render(collect()); localStorage.setItem('pfdraft', JSON.stringify(collect())); }
const dev = m => $('stage').classList.toggle('mob', !!m);
function showLink() { $('linkbar').innerHTML = pid ? `🔗 <a href="/p/${pid}" target="_blank">${location.origin}/p/${pid}</a> <button class="ghost" style="padding:3px 10px" onclick="navigator.clipboard.writeText('${location.origin}/p/${pid}');toast('Link copied!')">Copy</button>` : ''; }

async function save() {
  try {
    const j = await api('/api/portfolios' + (pid ? '/' + pid : ''), pid ? 'PUT' : 'POST', collect());
    pid = j.id; localStorage.setItem('pfid', pid); showLink(); toast('✅ Saved & published!');
  } catch (e) { if (pid && /not found/i.test(e.message)) { pid = null; return save(); } toast(e.message, 1); }
}
function newP() { pid = null; localStorage.removeItem('pfid'); showLink(); sample(); toast('New portfolio started'); }

async function download() {
  const css = await (await fetch('/style.css')).text();
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc($('name').value)}</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Poppins:wght@400;600&family=Playfair+Display:wght@400;700&family=Space+Grotesk:wght@400;600&display=swap" rel="stylesheet"><style>${css}</style></head><body>${render(collect(), null, 'static')}</body></html>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = 'portfolio.html'; a.click();
}

/* ---------- Dashboard & messages ---------- */
const openM = h => { $('mbody').innerHTML = h; $('modal').hidden = false; }, closeM = () => $('modal').hidden = true;
async function dash() {
  try {
    const l = await api('/api/me/portfolios');
    openM('<h2>My Portfolios</h2>' + (l.length ? l.map(p => `<div class="row"><div><b>${esc(p.name)}</b><br><small>${esc(p.type)} · 👁 ${p.views} views · ✉ ${p.messages} messages</small></div>
      <div><button onclick="editP('${p.id}')">Edit</button> <a class="b" href="/p/${p.id}" target="_blank">View</a> <button class="red" onclick="delP('${p.id}')">Delete</button></div></div>`).join('') : '<p>No portfolios yet. Build one and press Save!</p>'));
  } catch (e) { toast(e.message, 1); }
}
async function editP(id) { try { fill(await api('/api/portfolios/' + id)); pid = id; localStorage.setItem('pfid', id); showLink(); closeM(); toast('Portfolio loaded'); } catch (e) { toast(e.message, 1); } }
async function delP(id) { if (!confirm('Delete this portfolio permanently?')) return; await api('/api/portfolios/' + id, 'DELETE'); if (pid === id) newP(); dash(); }
async function msgs() {
  try {
    const l = await api('/api/messages');
    openM('<h2>Messages</h2>' + (l.length ? l.map(m => `<div class="msg"><b>${esc(m.name)}</b> &lt;${esc(m.email)}&gt; <small>${new Date(m.date).toLocaleString()}</small><p style="margin:6px 0 0">${esc(m.message)}</p></div>`).join('') : '<p>No messages yet. Visitors can contact you from your public portfolio.</p>'));
  } catch (e) { toast(e.message, 1); }
}

/* ---------- Samples ---------- */
const SAMPLES = {
  student: { type: 'student', name: 'Ayesha Khan', title: 'BS Computer Science Student', about: 'Passionate web developer who loves building clean, useful apps and learning new technologies.', skills: 'HTML:90, CSS:85, JavaScript:80, Python:70, Git:75', projects: 'Portfolio Builder | Full-stack website with Node.js | https://github.com\nTodo App | JavaScript mini project | https://github.com\nWeather App | API based project | https://github.com', experience: 'Web Development Intern | ABC Software | 2025', education: 'BS Computer Science | XYZ University | 2022-2026\nIntermediate (Pre-Eng) | ABC College | 2020-2022', services: 'Dean\'s Honor List | Top 5% of class | 2024', email: 'ayesha@email.com', location: 'Lahore, Pakistan' },
  business: { type: 'business', name: 'BrightEdge Studio', title: 'Digital solutions for growing brands', about: 'We design websites, brands and marketing campaigns that bring real results for small and medium businesses.', skills: 'Web Design:95, SEO:85, Branding:90, Marketing:80', services: 'Web Development | Fast, modern, responsive websites\nBranding | Logos and complete identity\nSEO & Ads | Rank higher and get more customers', projects: 'Cafe Rebrand | Complete visual identity | https://example.com\nOnline Store | E-commerce for a clothing brand | https://example.com', experience: 'Studio Founded | Started in a small office | 2019\n100+ Clients | Crossed milestone | 2024', education: 'ISO 9001 | Quality certified | 2023', email: 'hello@brightedge.com', phone: '+92 300 0000000', location: 'Karachi, Pakistan' },
  professional: { type: 'professional', name: 'Ali Raza', title: 'Senior Full-Stack Developer', about: '5+ years of experience building scalable web applications for startups and enterprises.', skills: 'Node.js:92, React:90, MongoDB:80, AWS:70, Docker:65', services: 'Web Apps | End-to-end development\nAPI Design | Secure REST and GraphQL APIs', projects: 'E-Commerce Platform | 50k monthly users | https://example.com\nChat Application | Real-time messaging | https://example.com', experience: 'Senior Developer | TechCorp | 2021 - Now\nDeveloper | StartupX | 2019 - 2021', education: 'BS Software Engineering | NUST | 2015-2019', email: 'ali@email.com', link: 'https://linkedin.com' }
};
function sample() { fill({ ...SAMPLES[$('type').value], layout: $('layout').value, font: $('font').value, color: $('color').value, dark: $('dark').checked }); }

/* ---------- Init ---------- */
let ready = false;
function init() {
  if (ready) { showLink(); return; } ready = true;
  $('sw').innerHTML = COLORS.map(c => `<i style="background:${c}" data-c="${c}"></i>`).join('');
  $('sw').onclick = e => { if (e.target.dataset.c) { $('color').value = e.target.dataset.c; draw(); } };
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    ['c', 'd', 's'].forEach(t => $('tab_' + t).classList.toggle('on', t === b.dataset.t));
  });
  document.querySelectorAll('.panel input,.panel select,.panel textarea').forEach(e => e.addEventListener('input', draw));
  $('preview').addEventListener('submit', e => { e.preventDefault(); toast('Contact form works on your published portfolio'); });
  const draft = localStorage.getItem('pfdraft'); draft ? fill(JSON.parse(draft)) : sample(); showLink();
}
boot();
