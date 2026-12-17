const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => /^https?:\/\//i.test(u) ? esc(u) : '#';
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => x.split('|').map(s => s.trim()));
const LABELS = {
  student: { projects: 'Projects', experience: 'Internships', education: 'Education', services: 'Achievements' },
  business: { projects: 'Our Work', experience: 'Company Journey', education: 'Certifications', services: 'Our Services' },
  professional: { projects: 'Projects', experience: 'Experience', education: 'Education', services: 'Services' }
};
const FONTS = { Inter: "'Inter'", Poppins: "'Poppins'", Playfair: "'Playfair Display'", Space: "'Space Grotesk'" };

// render(data, portfolioId?, 'static'?)  -> id makes the contact form live; 'static' removes the form (for downloads)
function render(d, id, mode) {
  const L = LABELS[d.type] || LABELS.professional, S = d.sections || {};
  const color = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#2563eb';
  const font = (FONTS[d.font] || FONTS.Inter) + ',system-ui,sans-serif';
  const nav = [];
  const sec = (k, title, body) => { nav.push([k, title]); return `<section id="pf-${k}"><h2>${esc(title)}</h2>${body}</section>`; };

  const sk = String(d.skills || '').split(',').map(s => s.trim()).filter(Boolean).map(s => { const [n, v] = s.split(':'); return { n: n.trim(), v: parseInt(v) }; });
  const skillsBody = `<div class="skills">${sk.map(s => s.v >= 0 && s.v <= 100
    ? `<div class="bar"><span>${esc(s.n)}<b>${s.v}%</b></span><i><u style="width:${s.v}%"></u></i></div>` : `<span class="chip">${esc(s.n)}</span>`).join('')}</div>`;

  const block = k => {
    const r = lines(d[k]); if (S[k] === false || !r.length) return '';
    if (k === 'experience' || k === 'education')
      return sec(k, L[k], `<div class="tl">${r.map(([a, b, c]) => `<div class="ti"><b>${esc(a)}</b>${c ? `<em>${esc(c)}</em>` : ''}<p>${esc(b)}</p></div>`).join('')}</div>`);
    return sec(k, L[k], `<div class="grid">${r.map(([a, b, c]) => `<div class="card"><h3>${esc(a)}</h3><p>${esc(b)}</p>${c ? (k === 'projects' ? `<a href="${safeUrl(c)}" target="_blank" rel="noopener">View project →</a>` : `<p>${esc(c)}</p>`) : ''}</div>`).join('')}</div>`);
  };

  const info = [d.email && `<div>✉ ${esc(d.email)}</div>`, d.phone && `<div>☎ ${esc(d.phone)}</div>`, d.location && `<div>📍 ${esc(d.location)}</div>`,
    d.link && `<div>🔗 <a href="${safeUrl(d.link)}" target="_blank" rel="noopener">${esc(d.link.replace(/^https?:\/\//, ''))}</a></div>`].filter(Boolean).join('');
  const form = mode === 'static' ? '' : `<form class="cf" ${id ? `data-id="${esc(id)}"` : ''}><input name="name" placeholder="Your name" required><input name="email" type="email" placeholder="Your email" required><textarea name="message" rows="4" placeholder="Your message" required></textarea><button class="btn">Send message</button><p class="fm"></p></form>`;

  const nProj = lines(d.projects).length, nExp = lines(d.experience).length;
  const stats = (nProj || sk.length || nExp) ? `<div class="stats"><div><b>${nProj}</b>${esc(L.projects)}</div><div><b>${sk.length}</b>Skills</div><div><b>${nExp}</b>${esc(L.experience)}</div></div>` : '';
  const about = d.about ? sec('about', 'About', `<p class="about">${esc(d.about)}</p>${stats}`) : '';
  const skills = sk.length ? sec('skills', 'Skills', skillsBody) : '';
  const contact = S.contact === false ? '' : sec('contact', 'Get in touch', `<div class="cwrap"><div class="cinfo">${info || '<div>Contact details</div>'}</div>${form}</div>`);
  const cta = `<div class="cta"><a class="btn" href="#pf-contact">Contact me</a>${d.link ? `<a class="btn ghost" href="${safeUrl(d.link)}" target="_blank" rel="noopener">My profile</a>` : ''}</div>`;
  const photo = d.photo ? `<img class="ph" src="${safeUrl(d.photo)}" alt="">` : '';
  const cls = `pf ${esc(d.layout || 'modern')} ${d.dark ? 'dark' : ''}`, style = `--c:${color};--f:${font}`;

  if (d.layout === 'split') {
    const side = `<aside>${photo}<h1>${esc(d.name) || 'Your Name'}</h1><p class="role">${esc(d.title)}</p>${info ? `<div class="cinfo">${info}</div>` : ''}${sk.length ? `<h2>Skills</h2>${skillsBody}` : ''}</aside>`;
    const main = `<main>${about}${block('services')}${block('projects')}${block('experience')}${block('education')}${contact}</main>`;
    return `<div class="${cls}" style="${style}">${side}${main}</div>`;
  }
  const hero = `<header class="hero">${photo}<h1>${esc(d.name) || 'Your Name'}</h1><p class="role">${esc(d.title)}</p>${cta}</header>`;
  const body = about + skills + block('services') + block('projects') + block('experience') + block('education') + contact;
  const bar = `<nav><b>${esc(d.name) || 'Portfolio'}</b><div>${nav.map(([k, t]) => `<a href="#pf-${k}">${esc(t)}</a>`).join('')}</div></nav>`;
  return `<div class="${cls}" style="${style}">${bar}${hero}<main>${body}</main><footer>© ${new Date().getFullYear()} ${esc(d.name)}</footer></div>`;
}
