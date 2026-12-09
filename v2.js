const ADDRESS = 'stray.ddns.net:4449';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const RP = (n) => `media/rp/${n}.png`;

/* ------------------------------------------------------------ copy + toast */
const toast = $('#toast');
let toastT;
function say(m) { toast.textContent = m; toast.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('is-on'), 2200); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  say(tr(`Copied ${text}`, `${text} をコピーしました`));
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-copy]'); if (b) copy(b.dataset.copy); });

/* ------------------------------------------------------------ blocks and items */
// a block is a real 3D cube; each face is a texture from the owner's resource packs
const TEX = { tnt: ['tnt_top', 'tnt_side'], lava: ['lava_still', 'lava_still'], cobble: ['cobblestone', 'cobblestone'], obsidian: ['obsidian', 'obsidian'],
  crying: ['crying_obsidian', 'crying_obsidian'], nether: ['netherrack', 'netherrack'] };
function cube(kind, cls = '') {
  const [top, side] = TEX[kind];
  const face = (f, t) => `<i class="f f--${f}${t === 'lava_still' ? ' is-lava' : ''}" style="background-image:url(${RP(t)})"></i>`;
  return `<span class="cube ${cls}">${face('top', top)}${face('s', side)}${face('e', side)}${face('n', side)}${face('w', side)}</span>`;
}
// a player head: the same cube, each face cut from the 64x64 skin (hat layer on top), skins from the pvp server
const SKIN_UV = { top: [8, 0, 40, 0], s: [8, 8, 40, 8], e: [16, 8, 48, 8], n: [24, 8, 56, 8], w: [0, 8, 32, 8] };
function head(name, cls = '') {
  const pos = (x, y) => `${(x / 56) * 100}% ${(y / 56) * 100}%`;
  const face = (f) => { const [x, y, hx, hy] = SKIN_UV[f]; return `<i class="f f--${f}" style="background-image:url(media/skin/${name}.png),url(media/skin/${name}.png);background-size:800% 800%;background-position:${pos(hx, hy)},${pos(x, y)}"></i>`; };
  return `<span class="cube ${cls}">${['top', 's', 'e', 'n', 'w'].map(face).join('')}</span>`;
}
const item = (n, cls = '') => `<img class="it ${cls}" src="${RP(n)}" alt="">`;
const thing = (t, cls) => (t.startsWith('cube:') ? cube(t.slice(5), cls) : t.startsWith('head:') ? head(t.slice(5), cls) : item(t, cls));

/* ------------------------------------------------------------ 1. hero themes */
const THEMES = [
  { word: 'GRIEFED', bg: '#17110e', ink: '#f3ede5', side: '#8f857c', text: '#f3ede5', acc: '#ff6a1a',
    kick: 'Lava tower · 溶岩塔', title: 'Lava meets<br>stone.', body: 'A tower griefed 2b2t style, then left to burn. Lava still runs down every side at Y 139.',
    spec: '719 · 139 · 420', kana: '荒らし', main: 'cube:lava', sides: ['cube:cobble', 'cube:nether'], float: ['fire_charge', 'cobblestone'],
    load: [['lava_bucket', 'Lava bucket'], ['cobblestone', 'Cobblestone'], ['fire_charge', 'Fire charge'], ['netherrack', 'Netherrack']] },
  { word: 'LIFESTEAL', bg: '#ece1cc', ink: '#6d6863', side: '#3a3633', text: '#231f1c', acc: '#c8102e',
    kick: 'Every fight · 命', title: 'One kill.<br>One heart.', body: 'Win a fight and one of their hearts becomes yours. Lose too many and you are out.',
    spec: '+1 per kill · −1 per death', kana: '命', main: 'heart', sides: ['golden_apple', 'totem_of_undying'], float: ['golden_apple', 'heart'],
    load: [['heart', 'Heart'], ['golden_apple', 'Golden apple'], ['totem_of_undying', 'Totem'], ['ender_pearl', 'Ender pearl']] },
  { word: 'ORBITAL', bg: '#c8d9e4', ink: '#4c606f', side: '#263642', text: '#15222c', acc: '#e2452c',
    kick: 'From the sky · 空爆', title: 'Rain from<br>orbit.', body: 'Orbital strike cannons are allowed. Build one, aim it at a base and drop a column of TNT from the sky.',
    spec: 'OSC · TNT · No warning', kana: '軌道爆撃', main: 'cube:tnt', sides: ['cube:obsidian', 'firework_rocket'], float: ['tnt_top', 'fire_charge'],
    load: [['tnt_side', 'TNT'], ['obsidian', 'Obsidian'], ['fire_charge', 'Fire charge'], ['firework_rocket', 'Firework']] },
  { word: 'ARMY', bg: '#6c0f17', ink: '#f6efe6', side: '#b2a597', text: '#fbf4ea', acc: '#ffd34d',
    kick: 'One command · 軍', title: 'A hundred<br>at your back.', body: 'One command raises bots that follow you, wear your armour and hit whatever you look at.',
    spec: '/function army:spawn_n', kana: '軍隊', main: 'head:tony', sides: ['head:ringgo', 'netherite_sword'], float: ['netherite_sword', 'bot_face'],
    load: [['bot_face', 'Bot'], ['netherite_sword', 'Netherite sword'], ['netherite_chestplate', 'Chestplate'], ['mace', 'Mace']] },
  { word: 'RAID', bg: '#ebd2db', ink: '#7d9c79', side: '#3c573a', text: '#20291f', acc: '#2f6b3a',
    kick: 'Trust no one · 裏切り', title: 'Steal first.<br>Never apologise.', body: 'Chests, hearts, alliances. Nothing is protected, so hide it or defend it.',
    spec: 'Grief · Raid · Betray', kana: '略奪', main: 'crossbow_standby', sides: ['ender_pearl', 'diamond'], float: ['diamond', 'ender_pearl'],
    load: [['crossbow_standby', 'Crossbow'], ['ender_pearl', 'Ender pearl'], ['diamond', 'Their diamonds'], ['end_crystal', 'End crystal']] },
  { word: 'FOREVER', bg: '#2b2a8c', ink: '#f6efe6', side: '#9895d2', text: '#f7f3ff', acc: '#ff7ab8',
    kick: 'One map · 永遠', title: 'The world<br>stays.', body: 'Never reset. Same map, same hearts and the same craters tomorrow.',
    spec: 'Java · Education · Day 19', kana: '永遠', main: 'cube:crying', sides: ['diamond', 'totem_of_undying'], float: ['end_crystal', 'diamond'],
    load: [['crying_obsidian', 'Crying obsidian'], ['diamond', 'Diamond'], ['totem_of_undying', 'Totem'], ['end_crystal', 'End crystal']] },
];

/* ------------------------------------------------------------ language: English by default, Japanese on request */
let lang = (() => { try { return localStorage.getItem('stray-lang') === 'ja' ? 'ja' : 'en'; } catch { return 'en'; } })();
const tr = (en, ja) => (lang === 'ja' ? ja : en);
const THEMES_JA = [
  { kick: '溶岩塔', title: '荒らされて、<br>燃やされた。', body: '2b2t みたいに荒らされたあと、溶岩を流されたまま放置された塔。いまも Y139 のてっぺんから溶岩が流れ続けている。', spec: '719 · 139 · 420', load: ['溶岩入りバケツ', '丸石', 'ファイヤーチャージ', 'ネザーラック'] },
  { kick: 'ライフスティール', title: '倒せば、<br>ハートを奪える。', body: '相手を倒すとハートが1つ増えて、倒されると1つ減る。なくなったら終わり。', spec: 'キル +1 ／ デス −1', load: ['ハート', '金のリンゴ', '不死のトーテム', 'エンダーパール'] },
  { kick: '軌道爆撃', title: '空から<br>TNT が降る。', body: '軌道爆撃砲（OSC）は使っていい。作って、拠点を狙って、上空から TNT をまとめて落とそう。', spec: 'OSC · TNT · 予告なし', load: ['TNT', '黒曜石', 'ファイヤーチャージ', 'ロケット花火'] },
  { kick: 'ボット軍団', title: '100体の<br>軍団を連れて。', body: 'コマンド1つでボットを呼べる。ついてきて、防具を着て、自分が見ている相手を攻撃してくれる。', spec: '/function army:spawn_n', load: ['ボット', 'ネザライトの剣', 'ネザライトのチェストプレート', 'メイス'] },
  { kick: '裏切りアリ', title: '盗んだ者<br>勝ち。', body: 'チェストもハートも同盟も、守ってくれるものは何もない。隠すか、自分で守るか。', spec: '荒らし · 襲撃 · 裏切り', load: ['クロスボウ', 'エンダーパール', '奪ったダイヤ', 'エンドクリスタル'] },
  { kick: 'リセットなし', title: 'ワールドは<br>ずっと残る。', body: 'マップのリセットはなし。建てたものも、ハートも、空いた穴も、明日もそのまま。', spec: 'Java版 · 教育版 · 19日目', load: ['泣く黒曜石', 'ダイヤモンド', '不死のトーテム', 'エンドクリスタル'] },
];

const hero = $('.hero');
const box = { words: $('[data-words]'), dish: $('[data-dish]'), copy: $('[data-copy-box]'), kana: $('[data-kana]'), load: $('[data-load]'), float: $('[data-float]'), dots: $('[data-dots]'), n: $('[data-n]') };
box.dots.innerHTML = THEMES.map((_, i) => `<button aria-label="Theme ${i + 1}" data-go="${i}"></button>`).join('');
// every layer of every theme is built once, then only classes change
box.words.innerHTML = THEMES.map((t) => `<h2 class="word" style="--len:${t.word.length};--ink:${t.ink};--side:${t.side}">${[...t.word].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h2>`).join('');
box.dish.innerHTML = THEMES.map((t) => `<div class="dish"><div class="dish__side dish__side--l">${thing(t.sides[0])}</div><div class="dish__side dish__side--r">${thing(t.sides[1])}</div><div class="dish__main">${thing(t.main, 'big')}</div></div>`).join('');
function renderHero() {
  const L = (t, i, k) => (lang === 'ja' ? THEMES_JA[i][k] : t[k]);
  box.copy.innerHTML = THEMES.map((t, i) => `<div class="cp"><span class="kick mono"><i></i>${L(t, i, 'kick')}</span><h3>${L(t, i, 'title')}</h3><p>${L(t, i, 'body')}</p><a class="pill pill--cream" href="#stops">${tr('Explore the world →', 'ワールドを見る →')}</a><span class="cp__spec mono">${L(t, i, 'spec')}</span></div>`).join('');
  box.load.innerHTML = THEMES.map((t, i) => `<li><span class="mono">${tr('Loadout', '持ち物')}</span>${t.load.map(([n, l], k) => `<div>${item(n)}<em>${lang === 'ja' ? THEMES_JA[i].load[k] : l}</em></div>`).join('')}</li>`).join('');
  if (at >= 0) for (const k of ['copy', 'load']) [...box[k].children].forEach((c, j) => c.classList.toggle('is-on', j === at));
}
box.kana.innerHTML = THEMES.map((t) => `<b>${t.kana}</b>`).join('');
let at = -1, timer;
renderHero();
box.float.innerHTML = THEMES.map((t) => `<div class="fl">${item(t.float[0], 'fl__a')}${item(t.float[1], 'fl__b')}</div>`).join('');

function go(i) {
  i = (i + THEMES.length) % THEMES.length;
  if (i === at) return;
  const t = THEMES[i];
  at = i;
  hero.style.setProperty('--bg', t.bg); hero.style.setProperty('--text', t.text); hero.style.setProperty('--acc', t.acc);
  document.documentElement.style.setProperty('--nav', t.text);
  hero.classList.toggle('is-light', ['#ece1cc', '#c8d9e4', '#ebd2db'].includes(t.bg));
  for (const k of ['words', 'dish', 'copy', 'kana', 'load', 'float']) [...box[k].children].forEach((c, j) => c.classList.toggle('is-on', j === i));
  [...box.dots.children].forEach((c, j) => c.classList.toggle('is-on', j === i));
  box.n.textContent = String(i + 1).padStart(2, '0');
  hero.style.setProperty('--turn', `${i * -60}deg`);
}
const auto = $('[data-auto]');
function arm() { clearInterval(timer); if (auto.checked && !reduce) timer = setInterval(() => go(at + 1), 3200); }
$('[data-prev]').onclick = () => { go(at - 1); arm(); };
$('[data-next]').onclick = () => { go(at + 1); arm(); };
box.dots.onclick = (e) => { const b = e.target.closest('[data-go]'); if (b) { go(+b.dataset.go); arm(); } };
auto.onchange = arm;
// drag sideways on the hero to travel
let dx = null;
hero.addEventListener('pointerdown', (e) => { if (!e.target.closest('a,button,label')) dx = e.clientX; });
addEventListener('pointerup', (e) => { if (dx === null) return; const d = e.clientX - dx; dx = null; if (Math.abs(d) > 50) { go(at + (d < 0 ? 1 : -1)); arm(); } });
if (reduce) auto.checked = false;
go(0); arm();
// the foreground items drift with the pointer
if (!reduce) hero.addEventListener('pointermove', (e) => {
  hero.style.setProperty('--px', (e.clientX / innerWidth - .5).toFixed(3));
  hero.style.setProperty('--py', (e.clientY / innerHeight - .5).toFixed(3));
});

/* ------------------------------------------------------------ 2. the strike */
// a cobblestone base on a 6x6 floor; scroll steps it through a strike
const iso = $('[data-iso]');
const cells = [];
const add = (x, y, z, kind, tag) => cells.push({ x, y, z, kind, tag });
for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) {
  const mid = x > 0 && x < 5 && y > 0 && y < 5;
  add(x, y, 0, 'cobble', mid ? 'hole' : '');
  if (mid) add(x, y, -1, 'nether', 'pit');
}
for (let x = 1; x < 5; x++) for (let y = 1; y < 5; y++) {
  const wall = x === 1 || x === 4 || y === 1 || y === 4;
  if (wall) { add(x, y, 1, 'cobble', 'base'); add(x, y, 2, 'cobble', 'base'); }
  if (x > 1 && x < 4 && y > 1 && y < 4) add(x, y, 1, 'obsidian', 'base');
}
[[2, 2], [3, 3], [2, 3], [3, 2]].forEach(([x, y], k) => add(x, y, 4 + (k >> 1), 'tnt', 'tnt'));
for (let x = 1; x < 5; x++) for (let y = 1; y < 5; y++) add(x, y, 0, 'lava', 'lava');
iso.innerHTML = cells.map((c) => cube(c.kind, `c--${c.tag || 'floor'}`).replace('class="cube', `style="--x:${c.x};--y:${c.y};--z:${c.z}" class="cube`)).join('');

const strike = $('.strike'), steps = $$('[data-steps] li');
let step = -1;
function strikeScroll() {
  const r = strike.getBoundingClientRect();
  const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
  const s = Math.min(3, Math.floor(p * 4.2));
  if (s === step) return;
  step = s;
  strike.dataset.step = s;
  steps.forEach((li, k) => { li.classList.toggle('is-on', k === s); li.classList.toggle('is-done', k < s); });
}

/* ------------------------------------------------------------ 3. the stops */
const STOPS = [
  { jp: '溶岩塔', ro: 'Lava tower', reg: 'The world', bg: '#c9dae5', bar: '#e2452c', ink: '#13212b', title: 'The lava tower',
    body: 'Griefed down to a cobblestone shell, then flooded with 21,450 blocks of lava. Still standing at Y 139.', tags: ['719 139 420', 'Cobble 48,958', 'Obsidian 558'], pic: 'media/tower-shot.jpg' },
  { jp: '空爆', ro: 'The strike', reg: 'Orbital', bg: '#7a1119', bar: '#ffd34d', ink: '#fff6ea', title: 'The strike',
    body: 'Cannons dropping TNT onto the tower, filmed from the ground on 7 December.', tags: ['OSC', 'TNT', 'Day 19'], pic: 'media/osc-shot.jpg' },
  { jp: '海岸', ro: 'The coast', reg: 'The edge', bg: '#ead1da', bar: '#2f6b3a', ink: '#20291f', title: 'The coast',
    body: 'Open sea all around the tower. Plenty of room to build somewhere nobody is looking.', tags: ['Sea', 'Sand', 'Room to hide'], pic: 'media/coast-shot.jpg' },
  { jp: '城', ro: 'The castle', reg: 'Built by hand', bg: '#d9dde6', bar: '#3b4a8c', ink: '#161b2c', title: 'The castle',
    body: 'Domes, spires and two stone guards at the gate, all on this map. Someone will want to bring a cannon.', tags: ['Spires', 'Statues', 'Not griefed. Yet.'], pic: 'media/castle-shot.jpg' },
  { jp: '洞窟街', ro: 'The cave town', reg: 'Underground', bg: '#1b1410', bar: '#e8a33a', ink: '#f6ecdd', title: 'The cave town',
    body: 'A whole town lit by lanterns inside a giant cave, with bridges, banners and a crowd of players on every level.', tags: ['Lanterns', 'Bridges', 'Full house'], pic: 'media/cave-shot.jpg' },
  { jp: '心臓', ro: 'Lifesteal', reg: 'Every fight', bg: '#ece1cc', bar: '#c8102e', ink: '#231f1c', title: 'Hearts',
    body: 'A kill moves a heart from them to you. Die and one goes the other way.', tags: ['+1 per kill', '−1 per death'], items: ['heart', 'golden_apple', 'totem_of_undying'] },
  { jp: '軍隊', ro: 'The army', reg: 'One command', bg: '#2b2a8c', bar: '#ff7ab8', ink: '#f7f3ff', title: 'The army',
    body: 'Bots that follow you, wear your armour and attack whatever you look at. Bring thirty. Bring a hundred.', tags: ['/function army:spawn_n', '{count:30}'], heads: ['tony', 'ringgo', 'go55', 'kouh', 'at', 'lingoeigo1'] },
];
const STOPS_JA = [
  { reg: 'ワールド', title: '溶岩塔', body: '丸石の外側だけ残して荒らされ、21,450 ブロック分の溶岩を流し込まれた塔。いまも Y139 の高さで立っている。', tags: ['719 139 420', '丸石 48,958', '黒曜石 558'] },
  { reg: '軌道爆撃', title: '空爆', body: '塔に TNT を落としているところを、12月7日に地上から撮影。', tags: ['OSC', 'TNT', '19日目'] },
  { reg: 'ワールドの端', title: '海岸', body: '塔のまわりは一面の海。誰にも見つからない場所に拠点を建てる余裕はいくらでもある。', tags: ['海', '砂浜', '隠れ家向き'] },
  { reg: '建築', title: 'お城', body: 'ドームや尖塔があって、門の前には石像が2体。全部このマップにある。そのうち誰かが砲台を持ってきそう。', tags: ['尖塔', '石像', '今のところ無事'] },
  { reg: '地下', title: '洞窟の街', body: '巨大な洞窟の中に、ランタンで照らされた街がまるごとある。橋や旗が並んでいて、どの階もプレイヤーでいっぱい。', tags: ['ランタン', '橋', '満員'] },
  { reg: 'ライフスティール', title: 'ハート', body: '倒せば相手のハートが1つ自分のものになる。倒されたら1つ持っていかれる。', tags: ['キル +1', 'デス −1'] },
  { reg: 'ボット軍団', title: '軍団', body: 'ついてきて、防具を着て、自分が見ている相手を攻撃するボット。30体でも100体でも呼べる。', tags: ['/function army:spawn_n', '{count:30}'] },
];
function renderDeck() { $('[data-deck]').innerHTML = STOPS.map((s0, i) => {
  const s = lang === 'ja' ? { ...s0, ...STOPS_JA[i] } : s0;
  const name = (x, k) => (lang === 'ja' ? STOPS_JA[k].title : x.ro);
  const prev = i ? name(STOPS[i - 1], i - 1) : tr('Start', 'スタート'), next = STOPS[i + 1] ? (lang === 'ja' ? name(STOPS[i + 1], i + 1) : STOPS[i + 1].ro + ' ' + STOPS[i + 1].jp) : tr('Join', '参加');
  const vis = s.pic ? `<img class="stop__pic" src="${s.pic}" alt="${s.title}" loading="lazy">`
    : s.heads ? `<div class="stop__heads">${s.heads.map((n, k) => `<figure style="--k:${k}">${head(n)}<figcaption class="mono">${n}</figcaption></figure>`).join('')}</div>`
    : `<div class="stop__items">${s.items.map((n, k) => item(n, 'k' + k)).join('')}</div>`;
  return `<article class="stop" style="--bg:${s.bg};--bar:${s.bar};--ink:${s.ink};--k:${i}">
    <header class="stop__ticket"><span class="mono">${prev}</span><div><b>${s.jp}</b><small class="mono">${s.ro}</small></div><span class="mono">${next} →</span>
      <i class="stop__bar mono">${String(i + 1).padStart(2, '0')} · ${s.reg}</i></header>
    <span class="stop__ghost" aria-hidden="true">${s.jp}</span>
    <div class="stop__copy"><span class="kick mono"><b>${String(i + 1).padStart(2, '0')} / ${String(STOPS.length).padStart(2, '0')}</b><i></i>${s.reg}</span><h3>${s.title}</h3><p>${s.body}</p>
      <ul class="mono">${s.tags.map((t) => `<li>${t}</li>`).join('')}</ul>
      <div class="stop__btns"><button class="pill pill--ink" data-copy="${ADDRESS}">${tr('Copy IP', 'IP をコピー')} ⧉</button><a class="pill pill--line" href="#join">${tr('Join →', '参加する →')}</a></div></div>
    <div class="stop__vis">${vis}</div>
  </article>`;
}).join(''); }
renderDeck();

/* ------------------------------------------------------------ 4. footage plays only on screen */
const vid = $('[data-vid]');
if (!reduce) new IntersectionObserver(([e]) => { e.isIntersecting ? vid.play().catch(() => {}) : vid.pause(); }, { threshold: .2 }).observe(vid);
$('[data-seats]').innerHTML = '<i></i>'.repeat(12);

/* ------------------------------------------------------------ 5. the table */
const table = $('.table'), tableTop = $('[data-table]'), count = $('[data-count]'), marks = $$('.mark', tableTop);
const TOTAL = 425134;
function tableScroll() {
  const r = table.getBoundingClientRect();
  const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
  table.style.setProperty('--p', p.toFixed(3));
  count.textContent = Math.round(TOTAL * clamp(p / .8)).toLocaleString('en');
  marks.forEach((m, k) => m.classList.toggle('is-on', p > .15 + k * .14));
}

/* ------------------------------------------------------------ nav goes solid off the hero */
const nav = $('[data-nav]');
function onScroll() { strikeScroll(); tableScroll(); nav.classList.toggle('is-solid', scrollY > innerHeight * .8); }
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();
if (reduce) { strike.dataset.step = 3; table.style.setProperty('--p', 1); count.textContent = TOTAL.toLocaleString('en'); marks.forEach((m) => m.classList.add('is-on')); }

/* ------------------------------------------------------------ live status */
async function status() {
  const live = $('[data-live]'), names = $('[data-names]'), seats = $$('[data-seats] i');
  try {
    const s = await (await fetch(`https://api.mcsrvstat.us/3/${ADDRESS}`, { cache: 'no-store' })).json();
    const on = !!s.online, n = on ? s.players?.online ?? 0 : 0;
    live.textContent = on ? tr(`● ${n} online now`, `● いま ${n} 人がオンライン`) : tr('○ Offline right now', '○ いまはオフライン');
    live.classList.toggle('is-on', on);
    seats.forEach((d, k) => d.classList.toggle('is-on', k < n));
    const list = (s.players?.list || []).map((p) => p.name).slice(0, 8);
    names.textContent = list.length ? tr(`In the world right now: ${list.join(', ')}.`, `今ワールドにいる人：${list.join('、')}`)
      : on ? tr('The world is open and empty. Be the first one in.', 'ワールドは開いていますが、まだ誰もいません。一番乗りしよう。')
      : tr('The world is closed right now. It opens when the host PC is on.', '今はワールドが閉じています。ホストの PC がついている間だけ開きます。');
  } catch { live.textContent = tr('Status unknown', '状態不明'); names.textContent = tr('Paste the address and see for yourself.', 'アドレスを貼って、入れるか試してみてください。'); }
}
status(); setInterval(status, 60000);

/* ------------------------------------------------------------ Education join code */
const EMOJI = { agent: '🤖', alex: '👩', apple: '🍎', arrow: '🏹', balloon: '🎈', book: '📕', bucket: '🪣', cake: '🎂', carrot: '🥕', chicken: '🐔', cookie: '🍪',
  diamond: '💎', fish: '🐟', llama: '🦙', map: '🗺️', mail: '✉️', panda: '🐼', pickaxe: '⛏️', potion: '🧪', rail: '🛤️', sign: '🪧', steve: '🧑', sword: '🗡️', torch: '🔦', water: '💧' };
// local server first, then edu.json in the repo (what the published static site reads)
const EDU_RAW = 'https://raw.githubusercontent.com/ringmkm2-ui/stray-site/main/edu.json';
let eduKey = '';
async function eduFetch() {
  for (const url of ['/api/edu', EDU_RAW]) {
    if (url === EDU_RAW && url.includes('REPO_OWNER')) continue;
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
  const code = $('#eduCode'), note = $('#eduNote');
  try {
    const d = await eduFetch();
    if (!d) throw 0;
    if (d.icons.join() !== eduKey) {
      eduKey = d.icons.join();
      code.innerHTML = d.icons.map((n, i) => `<div class="tile"><span class="mono">${i + 1}</span><b aria-hidden="true">${EMOJI[n.toLowerCase()] || '🟩'}</b><small>${n}</small></div>`).join('');
    }
    $('[data-edu-at]').textContent = d.at ? tr(`Updated ${d.at}`, `${d.at} 更新`) : tr('Live', 'ライブ');
    note.innerHTML = d.url ? tr(`Tap them in this order, or open the <a href="${d.url}" target="_blank" rel="noopener">join link</a> on a device with Minecraft Education.`,
      `この順番でタップするか、Minecraft Education が入った端末で<a href="${d.url}" target="_blank" rel="noopener">参加リンク</a>を開いてください。`) : tr('Tap them in this order.', 'この順番でタップしてください。');
  } catch { if (!eduKey) note.textContent = tr('The join code shows up here while the world is open. Until then, ask Mint.', 'ワールドが開いている間、ここに参加コードが出ます。それまでは Mint に聞いてください。'); }
}
edu(); setInterval(edu, 30000);

/* ------------------------------------------------------------ language switch */
// static text carries its Japanese in data-ja; the English stays in the HTML (the default)
const statics = $$('[data-ja]');
statics.forEach((el) => { el.dataset.en = el.innerHTML; });
function setLang(l, save) {
  lang = l;
  document.documentElement.lang = l;
  statics.forEach((el) => { el.innerHTML = l === 'ja' ? el.dataset.ja : el.dataset.en; });
  $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
  renderHero(); renderDeck(); status(); edu();
  if (save) try { localStorage.setItem('stray-lang', l); } catch {}
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b && b.dataset.lang !== lang) setLang(b.dataset.lang, true); });
if (lang === 'ja') setLang('ja'); else $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === 'en')));

/* ------------------------------------------------------------ smooth wheel scrolling */
if (!reduce) import('https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.mjs').then(({ default: Lenis }) => { new Lenis({ autoRaf: true, lerp: 0.1, anchors: true }); }).catch(() => {});
