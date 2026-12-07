const ADDRESS = 'stray.ddns.net:4449';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------------- nav: wide → capsule ---------------- */
const nav = $('#nav');
const onScroll = () => nav.classList.toggle('is-compact', scrollY > 140);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* ---------------- hero: the shaped two-colour halftone ---------------- */
const hero = $('.hero'), cv = $('#heroDots'), ctx = cv.getContext('2d');
const title = $('#heroTitle'), pocket = $('#heroPocket');
let W = 0, H = 0, dpr = 1, shape = null, stacked = false;
const pointer = { x: -1e4, y: -1e4, k: 0 };

function shapePath() {
  const R = Math.min(40, W / 8);
  if (stacked) { const p = new Path2D(); p.roundRect(0, 0, W, H, 32); return p; }
  const hb = hero.getBoundingClientRect(), tb = title.getBoundingClientRect(), pb = pocket.getBoundingClientRect();
  const hw = Math.min(W - 3 * R, tb.right - hb.left), hh = Math.min(H - 3 * R, tb.bottom - hb.top);
  const sw = Math.min(W - hw - 3 * R, hb.right - pb.left), sh = Math.min(H - hh - 3 * R, hb.bottom - pb.top);
  const r = R;
  return new Path2D(
    `M${hw + r},0 H${W - r} A${r},${r} 0 0 1 ${W},${r} V${H - sh - r} A${r},${r} 0 0 1 ${W - r},${H - sh}` +
    ` H${W - sw + r} A${r},${r} 0 0 0 ${W - sw},${H - sh + r} V${H - r} A${r},${r} 0 0 1 ${W - sw - r},${H}` +
    ` H${r} A${r},${r} 0 0 1 0,${H - r} V${hh + r} A${r},${r} 0 0 1 ${r},${hh}` +
    ` H${hw - r} A${r},${r} 0 0 0 ${hw},${hh - r} V${r} A${r},${r} 0 0 1 ${hw + r},0 Z`);
}
function size() {
  stacked = getComputedStyle(cv).position !== 'absolute';
  const b = cv.getBoundingClientRect();
  dpr = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  shape = shapePath();
  draw(performance.now());
}
const STEP = 12;
function draw(t) {
  if (!shape) return;
  const s = t / 1000 * (reduce ? 0 : 0.35);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.clip(shape);
  ctx.fillStyle = '#524ae9'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fc5000'; ctx.beginPath();
  const sx = 1328 / Math.max(W, 1); // keep the wave scale steady across widths
  for (let y = STEP / 2; y < H; y += STEP) {
    for (let x = STEP / 2; x < W; x += STEP) {
      const X = x * sx, Y = y * sx;
      let v = Math.sin(X / 140 + Y / 90 + s) * 0.5 + Math.sin(X / 260 - Y / 60 + 1.3 - s * 0.7) * 0.35 + Math.cos((X + Y) / 330 + s * 0.4) * 0.3;
      const dx = x - pointer.x, dy = y - pointer.y, d2 = dx * dx + dy * dy;
      if (d2 < 40000) v += (1 - d2 / 40000) * 0.9 * pointer.k;
      const r = Math.max(0, Math.min(6, (v + 0.35) * 4.2));
      if (r > 0.4) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); }
    }
  }
  ctx.fill(); ctx.restore();
}
let heroVisible = true;
new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }).observe(hero);
cv.addEventListener('pointermove', (e) => { const b = cv.getBoundingClientRect(); pointer.x = e.clientX - b.left; pointer.y = e.clientY - b.top; pointer.k = 1; });
cv.addEventListener('pointerleave', () => { pointer.k = 0; });
(function loop(t) { if (heroVisible && !document.hidden && !reduce) draw(t); requestAnimationFrame(loop); })(0);
addEventListener('resize', size);
(document.fonts ? document.fonts.ready : Promise.resolve()).then(size);
size();

/* ---------------- gray printed atmosphere behind later chapters ---------------- */
(function atmosphere() {
  const c = document.createElement('canvas'), w = 2400, h = 1500; c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = 'rgba(7,6,7,0.06)';
  for (let y = 12; y < h; y += 24) for (let x = 12; x < w; x += 24) {
    const env = Math.max(0, 1 - Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)));
    const r = (3 + 8 * (0.5 + 0.5 * Math.sin(x / 210 + Math.cos(y / 170) * 1.6))) * env;
    if (r > 0.8) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  }
  const url = `url(${c.toDataURL('image/png')})`;
  $$('.halftone-bg').forEach((el) => { el.style.backgroundImage = url; el.style.backgroundSize = '2400px auto'; });
})();

/* ---------------- isometric black machinery ---------------- */
function iso(cubes, { s = 40, pad = 1.2 } = {}) {
  const c30 = Math.cos(Math.PI / 6), P = (x, y, z) => [(x - y) * c30 * s, (x + y) * 0.5 * s - z * s];
  cubes.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]) || a[2] - b[2]);
  let out = '', minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  const poly = (pts, fill, st = '#f7f6f2') => {
    const p = pts.map((q) => P(...q));
    p.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
    out += `<polygon points="${p.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')}" fill="${fill}" stroke="${st}"/>`;
  };
  for (const [x, y, z, dot, lit] of cubes) {
    const f = lit ? ['#f7f6f2', '#e3e0d8', '#c9c5bb'] : ['#1d1b1f', '#070607', '#121013'];
    poly([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], f[0], lit ? '#070607' : undefined);
    poly([[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], f[1], lit ? '#070607' : undefined);
    poly([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]], f[2], lit ? '#070607' : undefined);
    if (dot) { const [cx, cy] = P(x + 0.5, y + 0.5, z + 1); out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(s * 0.12).toFixed(1)}" fill="#f7f6f2"/>`; }
  }
  const m = s * pad;
  return { svg: out, vb: `${(minX - m).toFixed(0)} ${(minY - m).toFixed(0)} ${(maxX - minX + 2 * m).toFixed(0)} ${(maxY - minY + 2 * m).toFixed(0)}` };
}
function paint(id, cubes, opt) {
  const el = document.getElementById(id), { svg, vb } = iso(cubes, opt);
  el.setAttribute('viewBox', vb); el.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  el.innerHTML = `<g stroke-width="1" stroke-linejoin="round" vector-effect="non-scaling-stroke">${svg}</g>`;
}
// a voxel heart standing on a plinth
const HEART = ['.XX...XX.', 'XXXX.XXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'];
const heart = [];
for (let x = -1; x < 10; x++) for (let y = 0; y < 4; y++) heart.push([x, y, 0, (x + y) % 4 === 0]);
HEART.forEach((row, i) => [...row].forEach((ch, x) => { if (ch === 'X') heart.push([x, 1, HEART.length - i, false, true]); }));
paint('artHeart', heart, { s: 40, pad: 1.4 });
// a regiment of bots: columns of different heights, each with an eye
const army = [];
for (let x = 0; x < 7; x++) for (let y = 0; y < 7; y++) {
  const h = 1 + ((x * 3 + y * 5) % 3);
  for (let z = 0; z < h; z++) army.push([x * 1.5, y * 1.5, z, z === h - 1]);
}
paint('artArmy', army, { s: 34, pad: 1.2 });

/* ---------------- the burning heart note ----------------
   The bar burns from its right end: a jagged, flickering flame front (clip-path),
   a glowing char line, flame tongues, embers that crumble into falling flakes,
   rising smoke, and a countdown that rolls down to zero. Then it re-forms and loops. */
(function fuse() {
  const root = $('#fuse'); if (!root) return;
  const bar = $('.fuse__bar', root), fx = $('.fuse__fx', root), g = fx.getContext('2d'), num = $('.fuse__n', root);
  const BURN = 9, HOLD = 1.6; // seconds burning, seconds before it re-forms
  let cw = 0, ch = 0, ox = 0, oy = 0, bw = 0, bh = 0, dpr = 1;
  let t0 = performance.now(), last = t0, shown = 9, gone = false, visible = false;
  const parts = [];
  function measure() {
    dpr = Math.min(2, devicePixelRatio || 1);
    const fr = fx.getBoundingClientRect(), br = bar.getBoundingClientRect();
    cw = fr.width; ch = fr.height; ox = br.left - fr.left; oy = br.top - fr.top; bw = br.width; bh = br.height;
    fx.width = Math.round(cw * dpr); fx.height = Math.round(ch * dpr);
  }
  // flame front: x offset (in bar px, measured from the burnt side) for a given y
  const front = (y, t) => Math.sin(y * 0.33 + t * 7.1) * 3.2 + Math.sin(y * 0.91 - t * 11.3) * 2.2 + Math.sin(y * 2.3 + t * 17) * 1.3;
  function edgeX(p, y, t) { return bw * (1 - p) + 4 + front(y, t) * (p > 0.005 ? 1 : 0); }
  function setNum(n) {
    if (n === shown) return; shown = n;
    $$('i.out', num).forEach((o) => o.remove());
    $$('i', num).forEach((o) => { o.className = 'out'; o.addEventListener('animationend', () => o.remove(), { once: true }); });
    const i = document.createElement('i'); i.className = 'in'; i.textContent = n; num.appendChild(i);
  }
  function spawn(kind, x, y) {
    const r = Math.random;
    if (kind === 'flame') parts.push({ k: 0, x, y, vx: -0.15 + r() * 0.35, vy: -(0.7 + r() * 1.1), life: 0, max: 0.35 + r() * 0.4, s: 7 + r() * 9 });
    if (kind === 'flake') parts.push({ k: 1, x, y, vx: 0.25 + r() * 1.1, vy: -0.3 + r() * 0.6, life: 0, max: 0.9 + r() * 0.9, s: 1.5 + r() * 2.8, rot: r() * 6, vr: -0.2 + r() * 0.4 });
    if (kind === 'smoke') parts.push({ k: 2, x, y, vx: 0.1 + r() * 0.35, vy: -(0.35 + r() * 0.45), life: 0, max: 1.6 + r() * 1.2, s: 8 + r() * 8 });
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { t0 += now - last; last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000, p = Math.min(1, t / BURN);
    // countdown
    setNum(Math.max(0, Math.ceil(BURN - t)));
    // clip the bar along the jagged front
    if (p < 1) {
      const pts = ['0 0'];
      for (let y = 0; y <= bh; y += 4) pts.push(`${Math.max(0, edgeX(p, y, t)).toFixed(1)}px ${y}px`);
      pts.push(`0 ${bh}px`);
      bar.style.clipPath = `polygon(${pts.join(',')})`;
    } else if (!gone) { gone = true; bar.classList.add('is-gone'); }
    if (t > BURN + HOLD) { // re-form
      t0 = now; gone = false; bar.style.clipPath = 'none'; bar.classList.remove('is-gone'); shown = -1; setNum(9);
    }
    // emit
    if (p < 1 && t > 0.15) {
      for (let k = 0; k < 3; k++) { const y = Math.random() * bh; spawn('flame', ox + edgeX(p, y, t) - 2, oy + y); }
      if (Math.random() < 0.55) { const y = Math.random() * bh; spawn('flake', ox + edgeX(p, y, t) + 1, oy + y); }
      if (Math.random() < 0.22) spawn('smoke', ox + edgeX(p, 0, t) + 4, oy - 2);
    }
    // draw
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const k60 = dt * 60;
    // smoke under everything
    g.globalCompositeOperation = 'source-over';
    for (const q of parts) if (q.k === 2) {
      const a = q.life / q.max, r = q.s * (1 + a * 2.6);
      const grd = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      grd.addColorStop(0, `rgba(54,46,44,${(0.22 * (1 - a)).toFixed(3)})`); grd.addColorStop(1, 'rgba(54,46,44,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(q.x, q.y, r, 0, 6.2832); g.fill();
    }
    // char line + glow along the front
    if (p > 0.005 && p < 1) {
      g.beginPath();
      for (let y = 0; y <= bh; y += 3) { const x = ox + edgeX(p, y, t); y ? g.lineTo(x, oy + y) : g.moveTo(x, oy); }
      g.strokeStyle = 'rgba(40,14,4,0.9)'; g.lineWidth = 6; g.stroke();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,90,20,0.35)'; g.lineWidth = 10; g.stroke();
      g.strokeStyle = `rgba(255,${(200 + Math.random() * 40) | 0},120,0.95)`; g.lineWidth = 2; g.stroke();
    }
    // flames (additive)
    g.globalCompositeOperation = 'lighter';
    for (const q of parts) if (q.k === 0) {
      const a = q.life / q.max, r = q.s * (1 - a * 0.7);
      const grd = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      grd.addColorStop(0, `rgba(255,${(230 - a * 120) | 0},${(140 - a * 120) | 0},${(0.75 * (1 - a)).toFixed(3)})`);
      grd.addColorStop(0.5, `rgba(255,${(110 - a * 60) | 0},20,${(0.35 * (1 - a)).toFixed(3)})`);
      grd.addColorStop(1, 'rgba(255,40,0,0)');
      g.fillStyle = grd; g.beginPath(); g.ellipse(q.x, q.y, r * 0.7, r, 0, 0, 6.2832); g.fill();
    }
    // flakes: glowing embers that cool into dark ash
    for (const q of parts) if (q.k === 1) {
      const a = q.life / q.max;
      g.globalCompositeOperation = a < 0.35 ? 'lighter' : 'source-over';
      g.fillStyle = a < 0.35 ? `rgba(255,${(150 - a * 200) | 0},40,${(1 - a).toFixed(2)})` : `rgba(28,22,20,${(1 - a).toFixed(2)})`;
      g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.fillRect(-q.s / 2, -q.s / 3, q.s, q.s * 0.66); g.restore();
    }
    g.globalCompositeOperation = 'source-over';
    // step
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.life += dt;
      if (q.life >= q.max) { parts.splice(i, 1); continue; }
      if (q.k === 1) { q.vy += 0.09 * k60; q.rot += q.vr * k60; }
      if (q.k === 0) q.vy *= 1 - 0.02 * k60;
      q.x += q.vx * k60; q.y += q.vy * k60;
    }
  }
  if (reduce) return; // static bar for reduced motion
  new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible) { measure(); if (!was) { t0 = performance.now(); last = t0; gone = false; bar.classList.remove('is-gone'); } } }).observe(root);
  addEventListener('resize', measure);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(measure);
  measure(); requestAnimationFrame(frame);
})();

/* ---------------- category narrative ---------------- */
const STORIES = [
  { text: 'Players on <b>Java Edition</b> and <b>Minecraft Education</b> stand in the same place at the same time. Java players paste one address. Education players tap a four-picture join code, which this page reads live from the server.', marks: ['Any Java version', 'Education', 'Fabric mods OK'] },
  { text: 'stray is <b>one world that moves on its own</b>. When the owner opens it, it comes home to their game and stays open to you. When they close it, the server takes over within a minute. Same address, every time. <b>Nothing has ever been wiped.</b>', marks: ['Auto hand-off', 'About 60 seconds', 'Never reset'] },
  { text: 'Staff wear their title in chat, in the tab list and over their heads, so you always know who runs the place. <b>[OWNER] Mint</b> built it. <b>[Admin] Tony</b> keeps it fair.', marks: ['OWNER · Mint', 'Admin · Tony'] },
  { text: 'A stack of performance mods keeps the server and your frame rate smooth, <b>even in a hundred-bot brawl</b>. Lighting runs off the main thread. Dropped items and XP orbs merge, and are cleared every five minutes with a ten-second warning.', marks: ['Off-thread lighting', 'Item merge', '5-min cleanup'] },
];
const storyText = $('#storyText'), storyMarks = $('#storyMarks');
function showCat(i) {
  $$('.cat').forEach((b, k) => { b.classList.toggle('is-on', k === i); b.setAttribute('aria-selected', k === i); });
  storyText.innerHTML = STORIES[i].text;
  storyMarks.innerHTML = STORIES[i].marks.map((m) => `<span>${m}</span>`).join('');
  storyText.classList.remove('swap'); void storyText.offsetWidth; storyText.classList.add('swap');
}
$$('.cat').forEach((b) => b.addEventListener('click', () => showCat(+b.dataset.cat)));
$('.cats__list').addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const cur = $$('.cat').findIndex((b) => b.classList.contains('is-on'));
  const n = (cur + (e.key === 'ArrowDown' ? 1 : -1) + STORIES.length) % STORIES.length;
  showCat(n); $$('.cat')[n].focus();
});
showCat(0);

/* ---------------- reveals ---------------- */
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
$$('.reveal').forEach((el) => {
  const sib = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
  el.style.transitionDelay = `${Math.min(sib.indexOf(el), 4) * 0.07}s`;
  io.observe(el);
});

/* ---------------- copy + toast ---------------- */
const toast = $('#toast');
let toastT;
function say(m) { toast.textContent = m; toast.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('is-on'), 2200); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  say(`Copied ${text}`);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-copy]'); if (b) copy(b.dataset.copy); });

/* ---------------- live status ---------------- */
async function status() {
  try {
    const s = await (await fetch(`https://api.mcsrvstat.us/3/${ADDRESS}`, { cache: 'no-store' })).json();
    const on = !!s.online, n = on ? s.players?.online ?? 0 : 0;
    $$('[data-dot]').forEach((d) => { d.classList.toggle('is-on', on); d.classList.toggle('is-off', !on); });
    $('[data-status-short]').textContent = on ? `${n} online` : 'Asleep';
    $('[data-status]').textContent = on ? 'Online' : 'Asleep';
    $('[data-players]').textContent = n;
    $('[data-max]').textContent = on ? s.players?.max ?? '–' : '–';
    const names = (s.players?.list || []).map((p) => p.name).slice(0, 8);
    $('[data-names]').textContent = names.length ? `In the world now: ${names.join(', ')}` : on ? 'Nobody in the world yet. Be the first.' : 'The world is asleep. It wakes within a minute of the owner leaving.';
  } catch { $('[data-status]').textContent = 'Unknown'; $('[data-status-short]').textContent = 'Status unknown'; }
}
status(); setInterval(status, 60000);

/* ---------------- Education join code (read from the PC by /api/edu) ---------------- */
const EMOJI = { agent: '🤖', alex: '👩', apple: '🍎', arrow: '🏹', balloon: '🎈', book: '📕', bucket: '🪣', cake: '🎂', carrot: '🥕', chicken: '🐔', cookie: '🍪',
  diamond: '💎', fish: '🐟', llama: '🦙', map: '🗺️', mail: '✉️', panda: '🐼', pickaxe: '⛏️', potion: '🧪', rail: '🛤️', sign: '🪧', steve: '🧑', sword: '🗡️', torch: '🔦', water: '💧' };
// Two places to look, in order: the little server when one is running (local dev), then
// edu.json in the repo, which the host PC rewrites every few minutes. The second one is
// what the published static site uses, so the site needs no server of its own.
const EDU_RAW = 'https://raw.githubusercontent.com/ringmkm2-ui/stray-site/main/edu.json';
let eduKey = '';
async function eduFetch() {
  for (const url of ['/api/edu', EDU_RAW]) {
    if (url === EDU_RAW && url.includes('REPO_OWNER')) continue;   // not published yet
    try {
      const r = await fetch(url + (url.startsWith('http') ? '?t=' + Date.now() : ''), { cache: 'no-store' });
      if (!r.ok) continue;
      const d = await r.json();
      if (Array.isArray(d.icons) && d.icons.length === 4) return d;
    } catch {}
  }
  return null;
}
async function edu() {
  const box = $('#eduCode'), note = $('#eduNote');
  try {
    const d = await eduFetch();
    if (!d) throw 0;
    if (d.icons.join() !== eduKey) {
      eduKey = d.icons.join();
      box.innerHTML = d.icons.map((n, i) => `<div class="code__tile" style="--i:${i}"><span class="ix">${i + 1}</span><span class="em" aria-hidden="true">${EMOJI[n.toLowerCase()] || '🟩'}</span><span class="nm">${n}</span></div>`).join('');
    }
    $('[data-edu-at]').textContent = d.at ? `Updated ${d.at}` : 'Live';
    note.innerHTML = d.url ? `Play → Join World → tap them in this order. Or open the <a href="${d.url}" target="_blank" rel="noopener">join link</a> on a device with Minecraft Education.` : 'Play → Join World → tap them in this order.';
  } catch { if (!eduKey) note.textContent = 'The join code shows up here while the world is open. Until then, ask Mint.'; }
}
edu(); setInterval(edu, 30000);

/* ---------------- the tour: load three.js only when it's near ---------------- */
const mapEl = $('#map');
if (mapEl) {
  const near = new IntersectionObserver(async (es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    near.disconnect();
    try { const m = await import('./world3d.js'); window.__tour = m.start(mapEl, { reduce }); }
    catch (err) { console.warn('tour fell back to static', err); mapEl.classList.add('is-static'); }
  }, { rootMargin: '800px 0px' });
  near.observe(mapEl);
}

/* ---------------- smooth scroll (Lenis), wheel only; touch stays native ---------------- */
if (!reduce) {
  import('https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.mjs').then(({ default: Lenis }) => {
    window.__lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: { offset: -96 } });
  }).catch(() => {});
}
