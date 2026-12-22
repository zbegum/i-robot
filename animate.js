/* Everything on screen is a function of time: draw(t). Tweak the numbers below. */
// Loading: small random letters fill the middle, only those inside the title survive, then it turns solid.
const INTRO = {
  appear: [0.2, 1.5],         // random letters pop in
  clear: [1.7, 2.8],          // letters outside the title vanish
  solid: [2.9, 4.0],          // title letters fill in, one by one
  change: 0.13,               // seconds before a random letter becomes another one
  length: 4.0,                // eyes start following as soon as the title is solid
};
// Then this repeats: one calm blink, later a double blink. Only the eye named here blinks (O1 or O2).
const BLINKING_EYE = 'O2';
const ACT = { length: 10, blinks: [2.2, 6.4, 6.95] };
const BLINK = { close: .13, hold: .09, open: .24, slit: 1.5 };   // slit = what stays open, in points
// Eyes follow the cursor: how far the openings may shift (points) and how lazily they get there (seconds).
const FOLLOW = { x: 6, y: 4.5, lag: .18 };
const SIZE = 900;             // bigger number = smaller title (the title is 186 wide)
const WHITE = '#ffffff', BG = TYPE.bg;
const ORDER = ['I', 'comma', 'R', 'O1', 'B', 'O2', 'T'];

const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

const span = pts => Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0]));
function flatten(d) {
  const out = []; let cur, p;
  for (const [, c, args] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const n = (args.match(/-?\d+\.?\d*/g) || []).map(Number);
    if (c === 'M') { p = [n[0], n[1]]; cur = [p]; out.push(cur); }
    if (c === 'L') for (let i = 0; i < n.length; i += 2) {
      const a = p; p = [n[i], n[i + 1]];
      for (let j = 1; j <= 12; j++) cur.push([a[0] + (p[0] - a[0]) * j / 12, a[1] + (p[1] - a[1]) * j / 12]);
    }
    if (c === 'C') for (let i = 0; i < n.length; i += 6) {
      const a = p; p = [n[i + 4], n[i + 5]];
      for (let j = 1; j <= 24; j++) { const t = j / 24, u = 1 - t; cur.push([0, 1].map(q => u * u * u * a[q] + 3 * u * u * t * n[i + q] + 3 * u * t * t * n[i + 2 + q] + t * t * t * p[q])); }
    }
  }
  return out.filter(q => q.length > 2);
}

const box = ([x0, y0, x1, y1]) => ({ x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
const polygon = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
const G = {};
for (const [k, p] of Object.entries(TYPE.title)) G[k] = { path: new Path2D(p.d), ...box(p.b) };
for (const k of ['O1', 'O2']) {
  const [outer, hole] = flatten(TYPE.title[k].d).sort((a, b) => span(b) - span(a));
  G[k].outer = polygon(outer); G[k].hole = polygon(hole);
}
const all = ORDER.map(k => G[k]);
const TITLE = box([Math.min(...all.map(b => b.x0)), Math.min(...all.map(b => b.y0)), Math.max(...all.map(b => b.x1)), Math.max(...all.map(b => b.y1))]);

// Random letters are drawn with the letters of the back-cover text.
const LETTERS = TYPE.blurb.map(q => ({ path: new Path2D(q.d), ...box(q.b) })).filter(q => q.h > 5);
const CELLS = [], CW = 4.3, CH = 5.6, PAD = 12;
for (let y = TITLE.y0 - PAD, r = 0; y < TITLE.y1 + PAD; y += CH, r++)
  for (let x = TITLE.x0 - PAD, c = 0; x < TITLE.x1 + PAD; x += CW, c++) CELLS.push({ x: x + CW / 2, y: y + CH / 2, r, c });

let extra = [];               // blinks triggered by hand

// 0 = open, 1 = shut
function shutter(d) {
  const { close, hold, open } = BLINK;
  if (d <= 0 || d >= close + hold + open) return 0;
  if (d < close) return ease(d / close);
  if (d < close + hold) return 1;
  return 1 - ease((d - close - hold) / open);
}

const look = { O1: { x: 0, y: 0 }, O2: { x: 0, y: 0 } };   // where each opening is now
let following = true;                                       // the cursor icon switches this
let cursor = null;                                          // in page pixels, null = away
function follow(dt) {
  const k = scale(canvas.width, canvas.height), r = canvas.width / innerWidth;
  for (const name of ['O1', 'O2']) {
    const o = G[name], at = look[name]; let x = 0, y = 0;
    if (cursor && following) {
      const dx = (cursor.x * r - canvas.width / 2) / k + TITLE.cx - o.cx, dy = (cursor.y * r - canvas.height / 2) / k + TITLE.cy - o.cy;
      const far = Math.hypot(dx, dy) + 45;      // close to the eye = small shift, far away = full shift
      x = FOLLOW.x * dx / far; y = FOLLOW.y * dy / far;
    }
    const step = 1 - Math.exp(-dt / FOLLOW.lag);
    at.x += (x - at.x) * step; at.y += (y - at.y) * step;
    if (!(cursor && following) && Math.hypot(at.x, at.y) < .01) at.x = at.y = 0;
  }
}

// The O itself never moves: its opening shifts to look around, and closes to a thin slit to blink.
function eye(k, shut) {
  const o = G[k], { x, y } = look[k];
  if (!shut && !x && !y) { ctx.fill(o.path); if (k === 'O2') ctx.fill(G.slash.path); return; }
  const half = 19 * (1 - shut) + BLINK.slit / 2 * shut;
  ctx.save();
  ctx.fill(o.outer); ctx.clip(o.outer);
  ctx.translate(x, y);
  ctx.beginPath(); ctx.rect(o.x0, o.cy - half, o.w, half * 2); ctx.clip();
  ctx.fillStyle = BG; ctx.fill(o.hole);
  if (k === 'O2' && shut < 1) { ctx.fillStyle = WHITE; ctx.globalAlpha = 1 - shut ** 14; ctx.fill(G.slash.path); }
  ctx.restore();
}

function title(shut) {
  ctx.fillStyle = WHITE;
  for (const k of ORDER) k === 'O1' || k === 'O2' ? eye(k, k === BLINKING_EYE ? shut : 0) : ctx.fill(G[k].path);
}

function letters(t, alpha, area) {
  const base = ctx.globalAlpha;
  for (const { x, y, r, c } of CELLS) {
    if (area && (x < area.x0 - CW || x > area.x1 + CW || y < area.y0 - CH || y > area.y1 + CH)) continue;
    const a = alpha(hash(r, c)); if (a <= 0) continue;
    const q = LETTERS[Math.floor(hash(r, c, Math.floor(t / INTRO.change + hash(c, r))) * LETTERS.length)];
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(.68, .68); ctx.translate(-q.cx, -q.cy); ctx.fill(q.path); ctx.restore();
  }
  ctx.globalAlpha = base;
}

function intro(t) {
  const part = ([a, b]) => clamp((t - a) / (b - a)), seen = part(INTRO.appear), gone = part(INTRO.clear), solid = part(INTRO.solid);
  ctx.fillStyle = WHITE;
  if (gone < 1) letters(t, h => h < seen && 1 - h > gone * 1.02 ? .42 : 0);
  if (gone <= 0) return;
  ORDER.forEach((k, i) => {
    const done = ease((solid - hash(i + 3) * .6) / .4);
    const shapes = k === 'O2' ? [G.O2.path, G.slash.path] : [G[k].path];
    if (done < 1) for (const s of shapes) { ctx.save(); ctx.clip(s); letters(t, () => ease(gone), G[k]); ctx.restore(); }
    ctx.globalAlpha = done; for (const s of shapes) ctx.fill(s); ctx.globalAlpha = 1;
  });
}

let zoom = 1;
const scale = (w, h) => zoom * Math.min(w / Math.min(SIZE, Math.max(330, SIZE * w / h / 1.7)), h / 200);

function draw(t) {
  const w = canvas.width, h = canvas.height, k = scale(w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
  ctx.setTransform(k, 0, 0, k, w / 2 - TITLE.cx * k, h / 2 - TITLE.cy * k);
  if (t < INTRO.length) return intro(t);
  const T = (t - INTRO.length) % ACT.length;
  title(Math.max(...ACT.blinks.map(b => shutter(T - b)), ...extra.map(b => shutter(t - b))));
}

/* playback */
const params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let start = performance.now();
const now = () => (performance.now() - start) / 1000;
if (params.has('export')) {
  // Videos and the preview image get the page's caption drawn in, at the same relative size.
  const lines = document.getElementById('caption').innerHTML.split('<br>');
  const label = (w, h) => {
    const u = h / 720; ctx.setTransform(u, 0, 0, u, 0, 0);
    ctx.font = "13px 'Bai Jamjuree', sans-serif"; ctx.fillStyle = '#a3a5a3'; ctx.textBaseline = 'alphabetic';
    lines.forEach((s, i) => ctx.fillText(s, 24, 720 - 27 - (lines.length - 1 - i) * 19.5));
  };
  window.frame = (t, w, h, z = 1) => { zoom = z; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } draw(t); label(w, h); return canvas.toDataURL('image/png'); };
} else {
  const resize = () => { const d = devicePixelRatio || 1; canvas.width = innerWidth * d; canvas.height = innerHeight * d; if (still) draw(INTRO.length); };
  addEventListener('resize', resize); resize();
  let last = now();
  const loop = () => { const t = now(); if (t > INTRO.length) follow(clamp(t - last, 0, .1)); last = t; draw(t); requestAnimationFrame(loop); };
  for (const type of ['pointermove', 'pointerover']) addEventListener(type, e => { cursor = { x: e.clientX, y: e.clientY }; });
  document.documentElement.addEventListener('pointerleave', () => { cursor = null; });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') cursor = null; });
  if (!still) loop();
  const blink = () => { if (!still && now() > INTRO.length) extra.push(now()); };
  canvas.onclick = blink;
  const toggle = document.getElementById('follow');
  toggle.onclick = () => {
    following = !following;
    toggle.setAttribute('aria-pressed', following);
    toggle.title = following ? 'Stop following the cursor' : 'Follow the cursor again';
  };
  const status = document.getElementById('shared'); let clear;
  const say = text => { status.textContent = text; clearTimeout(clear); clear = setTimeout(() => { status.textContent = ''; }, 2500); };
  document.getElementById('share').onclick = async () => {
    const url = document.querySelector('meta[property="og:url"]').content;
    if (navigator.share) {
      try { return await navigator.share({ title: 'I, ROBOT', text: 'I, ROBOT by Zeynep Begüm Kara', url }); }
      catch (e) { if (e.name === 'AbortError') return; }      // closed the menu: nothing to do
    }
    try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say(url); }
  };
  document.getElementById('replay').onclick = () => { start = performance.now(); extra = []; for (const e of Object.values(look)) e.x = e.y = 0; };
  addEventListener('keydown', e => { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); blink(); } });
}
