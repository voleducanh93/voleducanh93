import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const cfg = JSON.parse(await fs.readFile('profile/config.json', 'utf8'));
let data, sample = false;
try { data = JSON.parse(await fs.readFile('profile/data/github.json', 'utf8')); }
catch (e) {
  if (e.code !== 'ENOENT') throw e;
  sample = true;
  const days = [];
  for (let i = 364; i >= 0; i--) {
    const date = new Date(Date.UTC(2026, 11, 27) - i * 864e5).toISOString().slice(0, 10);
    const n = (i * 7919 + 13) % 17;
    days.push({ date, count: i > 100 && i < 116 ? 3 + (n % 5) : n > 9 ? n - 9 : 0 });
  }
  data = { commits: 240, prs: 18, issues: 7, stars: 5, repos: 14, days,
    total: days.reduce((a, d) => a + d.count, 0),
    languages: { Java: 55, 'C#': 25, JavaScript: 12, HTML: 5, CSS: 3 }, projects: [] };
}

const font = await fs.readFile('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
const vnFont = await fs.readFile('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-vietnamese-400-normal.woff2');

const THEMES = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A',
    sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    face: ['#FADAD5', '#F7C6BF', '#F3A59D', '#F08A80', '#E1141A', '#B90F15', '#6E060A'] },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B',
    sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    face: ['#35090C', '#4F0C10', '#7C0F14', '#B11218', '#E8252B', '#FF6D70', '#FFC0C0'] },
};

// Recolour: every shade keeps its lightness and takes the hue of the chosen accent.
const HUES = { red: null, blue: 215, green: 135, purple: 265 };
if (!(cfg.accent in HUES)) throw new Error(`accent must be one of: ${Object.keys(HUES).join(', ')}`);
function recolour(hex, hue) {
  const [R, G, B] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  const sat = hue === 135 ? s * .72 : s * .92;
  const f = n => { const k = (n + hue / 30) % 12; return Math.round(255 * (l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
if (HUES[cfg.accent] !== null) for (const theme of Object.values(THEMES)) for (const [key, v] of Object.entries(theme))
  theme[key] = Array.isArray(v) ? v.map(x => recolour(x, HUES[cfg.accent])) : recolour(v, HUES[cfg.accent]);

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cut = (s, n) => [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s;
const r = (x, y, w, h, fill, extra = '') => `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${w}" height="${h}" rx="${Math.min(w, h) * 0.22}" fill="${fill}" ${extra}/>`;
const anim = (cls, delay) => `class="${cls}" style="animation-delay:${delay.toFixed(2)}s"`;
const t = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`;

// The hidden phase is short, so cards stay readable most of the 12 s loop.
const CSS = `
.pop,.drop,.flip{animation:12s infinite both;transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}
@keyframes pop{0%{opacity:0;transform:scale(.2)}5%,92%{opacity:1;transform:scale(1)}97%,100%{opacity:0;transform:scale(.2)}}
@keyframes drop{0%{opacity:0;transform:translateY(-40px)}6%,92%{opacity:1;transform:translateY(0)}97%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleY(0)}6%,92%{opacity:1;transform:scaleY(1)}97%,100%{opacity:0;transform:scaleY(0)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

async function card(w, h, c, body, { label = false } = {}) {
  if (label && sample) body += t(w - 24, 30, 'Sample data', 15, c.sub, 'text-anchor="end"');
  const chars = [...body.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join('')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]));
  let faces = '';
  if (chars) for (const [fam, buf] of [['J', font], ['V', vnFont]]) {
    const sub = await subsetFont(buf, chars, { targetFormat: 'woff2' });
    faces += `@font-face{font-family:${fam};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="J,V,monospace"><style>${faces}${CSS}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>${body}</svg>`;
}

// ---- photo ----
const { crop, mask, file } = cfg.photo;
const meta = await sharp(file).rotate().toBuffer({ resolveWithObject: true });
const box = { left: crop.left, top: crop.top, width: crop.size, height: crop.size };
const face = await sharp(meta.data).extract(box).greyscale().sharpen({ sigma: 5, m1: 2, m2: 2 }).toBuffer();
const lum = await sharp(face).resize(40, 40).extractChannel(0).raw().toBuffer();
let alpha = null;
if (mask?.length) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${meta.info.width}" height="${meta.info.height}"><rect width="100%" height="100%" fill="#000"/><polygon points="${mask.join(' ')}" fill="#fff"/></svg>`;
  const full = await sharp(Buffer.from(svg)).png().toBuffer();
  alpha = await sharp(full).extract(box).resize(40, 40).extractChannel(0).raw().toBuffer();
}
const inside = i => !alpha || alpha[i] > 200;
// Even out side lighting: brighten the shaded half a little, dim the lit half.
for (let i = 0; i < lum.length; i++) lum[i] = Math.max(0, Math.min(255, lum[i] + (i % 40 - 19.5) * (cfg.photo.balance ?? 0)));
const sorted = [...lum].filter((_, i) => inside(i)).sort((a, b) => a - b);
const lo = sorted[Math.floor(sorted.length * .02)], hi = sorted[Math.floor(sorted.length * .98)];
const tone = v => Math.max(0, Math.min(1, (v - lo) / (hi - lo))) ** 1.05;

// ---- pixel font 5x7 ----
const GLYPHS = {
 A:'01110 10001 10001 11111 10001 10001 10001',B:'11110 10001 10001 11110 10001 10001 11110',C:'01110 10001 10000 10000 10000 10001 01110',
 D:'11110 10001 10001 10001 10001 10001 11110',E:'11111 10000 10000 11110 10000 10000 11111',F:'11111 10000 10000 11110 10000 10000 10000',
 G:'01110 10001 10000 10111 10001 10001 01110',H:'10001 10001 10001 11111 10001 10001 10001',I:'11111 00100 00100 00100 00100 00100 11111',
 J:'00111 00010 00010 00010 00010 10010 01100',K:'10001 10010 10100 11000 10100 10010 10001',L:'10000 10000 10000 10000 10000 10000 11111',
 M:'10001 11011 10101 10101 10001 10001 10001',N:'10001 11001 10101 10011 10001 10001 10001',O:'01110 10001 10001 10001 10001 10001 01110',
 P:'11110 10001 10001 11110 10000 10000 10000',Q:'01110 10001 10001 10001 10101 10010 01101',R:'11110 10001 10001 11110 10100 10010 10001',
 S:'01111 10000 10000 01110 00001 00001 11110',T:'11111 00100 00100 00100 00100 00100 00100',U:'10001 10001 10001 10001 10001 10001 01110',
 V:'10001 10001 10001 10001 10001 01010 00100',W:'10001 10001 10001 10101 10101 10101 01010',X:'10001 10001 01010 00100 01010 10001 10001',
 Y:'10001 10001 01010 00100 00100 00100 00100',Z:'11111 00001 00010 00100 01000 10000 11111',' ':'000 000 000 000 000 000 000' };

function header(c, dark) {
  let b = '';
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const i = y * 40 + x;
    let fill = c.sq[0];
    if (inside(i)) fill = c.face[Math.round((dark ? tone(lum[i]) : 1 - tone(lum[i])) * 6)];
    b += r(30 + x * 9, 30 + y * 9, 8, 8, fill, anim('pop', (x + y) * .012));
  }
  const letters = [...cfg.name.toUpperCase()].map(ch => (GLYPHS[ch] ?? GLYPHS[' ']).split(' '));
  const cols = letters.reduce((a, g) => a + g[0].length + 1, -1);
  const gcols = cols + 2, step = Math.min(20, Math.floor(810 / gcols)), size = step - 3;
  const x0 = 430 + (820 - gcols * step) / 2, y0 = 60;
  const on = new Set();
  let cx = 1;
  for (const g of letters) {
    g.forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') on.add(`${cx + x},${y + 1}`); }));
    cx += g[0].length + 1;
  }
  for (let y = 0; y < 9; y++) for (let x = 0; x < gcols; x++) {
    const n = (x * 31 + y * 17 + x * y) % 11;
    b += r(x0 + x * step, y0 + y * step, size, size, n > 8 ? c.sq[1] : c.sq[0]);
    if (on.has(`${x},${y}`)) b += r(x0 + x * step, y0 + y * step, size, size, c.sq[3], anim('pop', .4 + x * .03));
  }
  const ty = y0 + 9 * step + 55;
  b += t(840, ty, cfg.role, 26, c.text, 'text-anchor="middle"') + t(840, ty + 40, cfg.location, 20, c.sub, 'text-anchor="middle"');
  return card(1280, 420, c, b);
}

function about(c) {
  const h = 90 + cfg.about.length * 54;
  let b = t(36, 46, '$ git log --graph', 22, c.sub);
  cfg.about.forEach((a, i) => {
    const y = 96 + i * 54, d = i * .35;
    const hash = crypto.createHash('sha1').update(a.message).digest('hex').slice(0, 7);
    if (i < cfg.about.length - 1) b += `<g ${anim('flip', d + .2)}>${r(45, y + 4, 4, 38, c.sq[2])}</g>`;
    b += `<g ${anim('pop', d)}>${r(38, y - 16, 18, 18, c.sq[3])}</g><g ${anim('flip', d)}>`
      + t(80, y, hash, 20, c.sq[3]) + t(184, y, (i === 0 ? '(HEAD -> main) ' : '') + cut(a.message, i ? 68 : 54), 20, c.text)
      + t(1244, y, a.date, 17, c.sub, 'text-anchor="end"') + '</g>';
  });
  return card(1280, h, c, b);
}

const SLUGS = { java: 'siOpenjdk', 'spring boot': 'siSpringboot', '.net': 'siDotnet', html: 'siHtml5', css: 'siCss', javascript: 'siJavascript', react: 'siReact', facebook: 'siFacebook', github: 'siGithub', email: 'siGmail', instagram: 'siInstagram' };
function logo(name, x, y, s, fill) {
  const icon = icons[SLUGS[name.toLowerCase()]];
  if (icon) return `<path transform="translate(${x} ${y}) scale(${s / 24})" fill="${fill}" d="${icon.path}"/>`;
  const short = { 'c#': 'C#', wpf: 'WPF', 'sql server': 'SQL', linkedin: 'in' }[name.toLowerCase()] ?? name.slice(0, 2);
  return t(x + s / 2, y + s * .7, short, s * (short.length > 2 ? .48 : .65), fill, 'text-anchor="middle"');
}

function stack(c) {
  const rows = Math.ceil(cfg.stack.length / 8);
  let b = '';
  cfg.stack.forEach((name, i) => {
    const inRow = Math.min(8, cfg.stack.length - Math.floor(i / 8) * 8);
    const x = (1280 - (inRow * 152 - 12)) / 2 + (i % 8) * 152, y = 20 + Math.floor(i / 8) * 152;
    b += `<g ${anim('flip', i * .12)}>${r(x, y, 140, 140, c.sq[0])}${logo(name, x + 44, y + 28, 52, c.sq[3])}${t(x + 70, y + 114, name, 17, c.text, 'text-anchor="middle"')}</g>`;
  });
  return card(1280, 28 + rows * 152, c, b);
}

function stats(c) {
  let b = t(28, 36, 'Stats', 24, c.text);
  const items = [['Commits', data.commits], ['PRs', data.prs], ['Issues', data.issues], ['Stars', data.stars], ['Repos', data.repos]];
  const max = Math.log1p(Math.max(1, ...items.map(i => i[1])));
  items.forEach(([label, v], i) => {
    const x = 46 + i * 112, n = v ? Math.max(1, Math.round(Math.log1p(v) / max * 9)) : 0;
    for (let k = 0; k < n; k++) b += r(x, 300 - k * 24, 90, 20, c.sq[1 + Math.min(3, Math.floor(k / 2.5))], anim('drop', i * .2 + k * .08));
    b += t(x + 45, 320 - n * 24 - 8, v, 24, c.text, 'text-anchor="middle"') + t(x + 45, 350, label, 17, c.sub, 'text-anchor="middle"');
  });
  return card(630, 370, c, b, { label: true });
}

function languages(c) {
  let b = t(28, 36, 'Languages', 24, c.text);
  const all = Object.entries(data.languages).sort((a, z) => z[1] - a[1]);
  const top = all.slice(0, 5);
  const rest = all.slice(5).reduce((a, l) => a + l[1], 0);
  if (rest) top.push(['Other', rest]);
  const sum = top.reduce((a, l) => a + l[1], 0);
  if (!sum) return card(630, 370, c, b + t(315, 200, 'No public code yet', 20, c.sub, 'text-anchor="middle"'), { label: true });
  const pct = top.map(l => l[1] / sum * 100), n = pct.map(Math.floor);
  pct.map((p, i) => [p - n[i], i]).sort((a, z) => z[0] - a[0]).slice(0, 100 - n.reduce((a, v) => a + v, 0)).forEach(([, i]) => n[i]++);
  const colours = [c.sq[4], c.sq[3], c.sq[2], c.sq[1], c.sub, c.border];
  let k = 0;
  n.forEach((count, i) => { for (let j = 0; j < count; j++, k++) b += r(28 + (k % 10) * 29, 60 + Math.floor(k / 10) * 29, 25, 25, colours[i], anim('pop', k * .022)); });
  top.forEach(([name], i) => {
    const y = 80 + i * 44;
    b += r(344, y - 14, 16, 16, colours[i]) + t(370, y, cut(name, 13), 18, c.text) + t(602, y, `${pct[i].toFixed(0)}%`, 18, c.sub, 'text-anchor="end"');
  });
  return card(630, 370, c, b, { label: true });
}

function streaks() {
  let best = { len: 0, end: -1 }, run = 0;
  data.days.forEach((d, i) => { run = d.count ? run + 1 : 0; if (run > best.len) best = { len: run, end: i }; });
  let i = data.days.length - 1, cur = 0;
  if (!data.days[i]?.count) i--; // today may not be over yet
  const end = i;
  while (i >= 0 && data.days[i].count) { cur++; i--; }
  const span = (a, z) => z < a ? '—' : `${data.days[a].date} → ${data.days[z].date}`;
  return { best, cur, bestSpan: span(best.end - best.len + 1, best.end), curSpan: span(end - cur + 1, end) };
}

function streak(c) {
  let b = t(28, 40, 'Contribution streak', 24, c.text);
  const s = streaks(), max = Math.max(1, ...data.days.map(d => d.count));
  const off = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
  data.days.forEach((d, i) => {
    const x = 28 + Math.floor((i + off) / 7) * 16.5, y = 90 + ((i + off) % 7) * 16.5;
    const level = d.count ? Math.max(1, Math.ceil(d.count / max * 4)) : 0;
    b += r(x, y, 13, 13, c.sq[level]);
    const k = i - (s.best.end - s.best.len + 1);
    if (s.best.len && k >= 0 && i <= s.best.end) b += r(x, y, 13, 13, c.sq[4], `stroke="${c.text}" stroke-width="1.5" ${anim('pop', k * Math.min(.25, 4 / s.best.len))}`);
  });
  [['Total, last year', data.total, ''], ['Current streak', `${s.cur} days`, s.curSpan], ['Longest streak', `${s.best.len} days`, s.bestSpan]].forEach(([l, v, sub], i) => {
    const y = 68 + i * 70;
    b += t(940, y, l, 15, c.sub) + t(940, y + 28, v, 26, c.text) + (sub ? t(940, y + 46, sub, 13, c.sub) : '');
  });
  return card(1280, 280, c, b, { label: true });
}

const heading = c => card(1280, 70, c, r(32, 26, 18, 18, c.sq[3]) + t(64, 43, 'Projects', 26, c.text));

function project(c, p) {
  const words = (p.description || 'No description yet').split(/\s+/);
  const lines = [''];
  for (const w of words) {
    const l = lines.at(-1);
    if (l && (l + ' ' + w).length > 52) lines.push(w); else lines[lines.length - 1] = l ? `${l} ${w}` : w;
  }
  let b = r(28, 30, 16, 16, c.sq[3], anim('pop', 0)) + t(56, 46, cut(p.name, 36), 24, c.text);
  lines.slice(0, 2).forEach((l, i) => { b += t(28, 88 + i * 28, cut(i === 1 && lines.length > 2 ? l + '…' : l, 52), 17, c.sub); });
  if (p.language) b += r(28, 164, 14, 14, c.sq[2], anim('pop', .2)) + t(50, 177, p.language, 16, c.text);
  b += t(602, 177, cut((p.tags ?? []).map(x => '#' + x).join(' '), 36), 14, c.sub, 'text-anchor="end"');
  return card(630, 200, c, b);
}

const link = (c, l, i) => card(300, 80, c, `<g ${anim('pop', i * .2)}>${logo(l.label, 60, 24, 32, c.sq[3])}</g>` + t(108, 48, l.label, 22, c.text));

function footer(c) {
  let b = t(36, 46, '$ git push origin main', 22, c.text);
  for (let i = 0; i < 60; i++) b += r(36 + i * 20.2, 66, 16, 16, c.sq[0]) + r(36 + i * 20.2, 66, 16, 16, c.sq[1 + Math.floor(i / 15)], anim('pop', i * .05));
  b += `<g ${anim('pop', 3.2)}>${t(36, 120, 'Everything up-to-date', 20, c.sub)}</g>`;
  return card(1280, 144, c, b);
}

// ---- write ----
await fs.rm('profile/cards', { recursive: true, force: true });
await fs.mkdir('profile/cards', { recursive: true });
// A version tag from the file contents, so a changed card gets a new URL and no cache can show the old one.
const versions = {};
async function save(name, fn) {
  for (const [mode, c] of Object.entries(THEMES)) {
    const svg = await fn(c, mode === 'dark');
    versions[`${name}-${mode}`] = crypto.createHash('sha1').update(svg).digest('hex').slice(0, 8);
    await fs.writeFile(`profile/cards/${name}-${mode}.svg`, svg);
  }
}
const pic = (name, alt, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg?v=${versions[`${name}-dark`]}"><img src="profile/cards/${name}-light.svg?v=${versions[`${name}-light`]}" width="${width}" alt="${esc(alt)}"></picture>`;
const a = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const rows = [];
await save('header', header); rows.push(pic('header', `${cfg.name}, ${cfg.role}`, '100%'));
await save('about', about); rows.push(pic('about', 'About: ' + cfg.about.map(x => x.message).join('; '), '100%'));
await save('stack', stack); rows.push(pic('stack', 'Stack: ' + cfg.stack.join(', '), '100%'));
await save('stats', stats); await save('languages', languages);
rows.push(pic('stats', 'GitHub statistics', '49%') + ' ' + pic('languages', 'Languages used', '49%'));
await save('streak', streak); rows.push(pic('streak', 'Contribution streak', '100%'));
const projects = (cfg.projects.length ? cfg.projects : data.projects).slice(0, 4);
if (projects.length) {
  await save('projects', heading); rows.push(pic('projects', 'Projects', '100%'));
  const cells = [];
  for (const [i, p] of projects.entries()) { await save(`project-${i}`, c => project(c, p)); cells.push(a(p.url, pic(`project-${i}`, `${p.name}: ${p.description}`, '49%'))); }
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2).join(' '));
}
const buttons = [];
for (const [i, l] of cfg.links.entries()) { await save(`link-${i}`, c => link(c, l, i)); buttons.push(a(l.url, pic(`link-${i}`, l.label, '23%'))); }
rows.push(buttons.join(' '));
await save('footer', footer); rows.push(pic('footer', 'git push origin main: Everything up-to-date', '100%'));
await fs.writeFile('README.md', rows.map(x => `<p align="center">${x}</p>`).join('\n') + '\n');

const page = mode => `<div style="background:${mode === 'dark' ? '#0d1117' : '#fff'};padding:24px"><div style="max-width:846px;margin:auto">${rows.map(x => `<p align="center">${x.replace(/<source[^>]*>/g, '').replace(/-light\.svg\?v=\w+/g, `-${mode}.svg`)}</p>`).join('')}</div></div>`;
await fs.writeFile('preview.html', `<!doctype html><meta charset="utf-8"><title>Preview</title><body style="margin:0">${page('dark')}${page('light')}`);
console.log(`Rendered ${sample ? 'with sample data' : 'with GitHub data'}`);
