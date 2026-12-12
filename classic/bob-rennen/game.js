// Bob-Rennen – a pseudo-3D ice channel seen from behind the bob.
// Start: tap fast (alternating left/right) to push. Then gravity speeds you up and curves push
// the bob outwards (centrifugal force grows with speed²); steer against it or scrape the wall and slow down.
// The road renderer projects track segments (curve accumulates per segment) from far to near.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const W = 480, H = 300;
const SEG = 100, DRAW = 140, ROADW = 800, CAM_H = 900, DEPTH = 0.84;
const MAXS = 3300, G = 950, DRAG = 0.95 / 10000, CF = 0.34, WALL = 0.9;
const PUSH_TIME = 3.2;
const TRACKS = [
    { name: 'Schneekanal', sections: [[60, 0, 0.6], [80, 2.5, 0.8], [40, 0, 0.9], [90, -3, 0.9], [60, 0, 1], [70, 3.5, 1], [50, -2, 1], [80, -4, 1.1], [60, 0, 1], [90, 3, 1.1], [50, 0, 1], [70, -3.5, 1.1], [80, 4, 1.1], [60, 0, 1], [70, -2.5, 0.9], [90, 0, 0.6]] },
    { name: 'Gletscherkanal', sections: [[50, 0, 0.7], [60, 3.5, 0.9], [60, -4.5, 1], [40, 0, 1.1], [70, 5, 1.1], [40, -3, 1.1], [70, -5.5, 1.2], [50, 0, 1.2], [60, 4.5, 1.2], [60, -4.5, 1.2], [80, 5.5, 1.2], [40, 0, 1.1], [70, -5, 1.2], [60, 3, 1.1], [70, 5.5, 1.2], [80, 0, 0.6]] },
];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };
const input = { left: false, right: false };

const game = {
    state: 'title',        // title | push | run | finish | over
    track: store.get('bob.track', 0),
    segs: [], len: 0, pos: 0, x: 0, speed: 0, time: 0, push: 0, lastFoot: '', pushCount: 0,
    splits: [], nextSplit: 0, scrape: 0, sparks: [], t: 0, bgX: 0, lean: 0, banner: '', bannerT: 0,
};

// ---------------------------------------------------------------------------
function buildTrack(i) {
    const segs = [];
    let seed = 11 + i * 17;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [baseLen, curve, slope] of TRACKS[i].sections) {
        const len = Math.round(baseLen * 1.4);
        for (let k = 0; k < len; k++) {
            const sprites = [];
            if (k % 6 === 0) sprites.push({ x: -1.7 - r() * 1.6, type: 'tree', s: 0.8 + r() * 0.5 }, { x: 1.7 + r() * 1.6, type: 'tree', s: 0.8 + r() * 0.5 });
            if (k % 23 === 11) sprites.push({ x: (r() < 0.5 ? -1 : 1) * 1.45, type: 'fans' });
            if (curve && k === 2) sprites.push({ x: curve > 0 ? -1.4 : 1.4, type: curve > 0 ? 'right' : 'left' });
            segs.push({ curve: curve * Math.sin(Math.PI * (k + 0.5) / len), slope, sprites, stripe: Math.floor(segs.length / 3) % 2 });
        }
    }
    // start and finish banners
    segs[8].sprites.push({ x: 0, type: 'start' });
    segs[segs.length - 30].sprites.push({ x: 0, type: 'finish' });
    game.segs = segs;
    game.len = segs.length * SEG;
    game.finishZ = (segs.length - 30) * SEG;
    game.best = store.get(`bob.best.${i}`, 0);
    updateHud();
}

function start() {
    Sound.unlock();
    buildTrack(game.track);
    Object.assign(game, { state: 'push', pos: 0, x: 0, speed: 0, time: 0, push: PUSH_TIME, lastFoot: '', pushCount: 0, splits: [], nextSplit: 1, scrape: 0, sparks: [], lean: 0, banner: 'Aaschiebe! 👟', bannerT: 1.5 });
    showOverlay(null);
}

function pushTap(foot) {
    if (game.state !== 'push') return;
    // alternating feet push best; the same foot twice still helps a little
    const alt = foot !== game.lastFoot || foot === 'any';
    game.lastFoot = foot;
    game.speed = Math.min(1250, game.speed + (alt ? 95 : 30) * (1 - game.speed / 1500));
    game.pushCount++;
    Sound.note(alt ? 300 : 220, 0, 0.04, 0.05, 'square');
}

// ---------------------------------------------------------------------------
function segAt(z) { return game.segs[Math.floor(z / SEG) % game.segs.length]; }

function update(dt) {
    game.t += dt;
    game.sparks = game.sparks.filter(s => { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 400 * dt; return s.t < 0.5; });
    if (game.bannerT > 0) game.bannerT -= dt;
    if (game.state === 'title' || game.state === 'over') return;
    const seg = segAt(game.pos);
    if (game.state === 'push') {
        game.push -= dt;
        game.time += dt;
        game.pos += game.speed * dt;
        game.speed = Math.max(0, game.speed - 60 * dt);
        if (game.push <= 0) { game.state = 'run'; game.banner = 'Ufsitze und los! 🛷'; game.bannerT = 1.2; Sound.note(784, 0, 0.2, 0.1, 'square'); }
        return;
    }
    const pct = game.speed / MAXS;
    if (game.state === 'run') {
        game.time += dt;
        const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        game.x += steer * dt * 1.7 * Math.min(1, pct + 0.35);
        game.lean += ((steer * 0.5 - seg.curve * pct * 0.12) - game.lean) * Math.min(1, dt * 6);
    } else {
        // finish: brake gently and roll to the middle
        game.speed = Math.max(300, game.speed - 900 * dt);
        game.x *= 1 - dt * 2;
        if (game.speed <= 300 && game.state === 'finish' && game.t - game.finishAt > 1.6) showResult();
    }
    game.x -= dt * pct * pct * seg.curve * CF;
    game.speed += (G * seg.slope - DRAG * game.speed * game.speed) * dt;
    if (Math.abs(game.x) > WALL) {
        game.x = Math.sign(game.x) * WALL;
        game.speed *= Math.exp(-1.6 * dt);
        game.scrape += dt;
        if (Math.random() < 0.6) game.sparks.push({ x: W / 2 + Math.sign(game.x) * 34, y: H - 28, vx: -Math.sign(game.x) * (40 + Math.random() * 120), vy: -80 - Math.random() * 120, t: 0 });
        if (Math.random() < 0.2) Sound.noise(0.06, 0.05, 3000);
        if (Math.random() < 0.05) vibrate(15);
    }
    game.speed = Math.max(0, Math.min(MAXS * 1.05, game.speed));
    game.pos += game.speed * dt;
    game.bgX += seg.curve * pct * dt * 30;
    // split times at every quarter
    if (game.state === 'run' && game.pos >= game.finishZ * game.nextSplit / 4 && game.nextSplit < 4) {
        game.splits.push(game.time);
        game.banner = `Zwüschezit ${game.nextSplit}: ${fmtTime(game.time)}`;
        game.bannerT = 1.4;
        game.nextSplit++;
        Sound.note(1046, 0, 0.1, 0.06, 'triangle');
    }
    if (game.state === 'run' && game.pos >= game.finishZ) {
        game.state = 'finish';
        game.finishAt = game.t;
        game.final = game.time;
        game.banner = `🏁 ${fmtTime(game.time)}`;
        game.bannerT = 3;
        Sound.jingle();
    }
    updateHud();
}

const fmtTime = t => t.toFixed(2).replace('.', ',') + ' s';

function showResult() {
    game.state = 'over';
    const score = Math.max(100, Math.round((95 - game.final) * 120 + game.pushCount * 5));
    const record = score > game.best;
    if (record) { game.best = score; store.set(`bob.best.${game.track}`, score); }
    $('overTitle').textContent = record ? 'Neue Rekord! 🏆' : 'Im Ziil! 🏁';
    $('overScore').textContent = `${fmtTime(game.final)} · ${fmt(score)} Pünkt`;
    $('overText').textContent = `${TRACKS[game.track].name} · ${game.scrape > 0.2 ? `${game.scrape.toFixed(1).replace('.', ',')} s a de Wand gschrammt` : 'fasch ohni Wand – super!'}`;
    Kit.Scores.show($('overScores'), 'bob-rennen', score, game.track + 1);
    showOverlay($('overOverlay'));
    updateHud();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 8); }
function quad(c, x1, y1, w1, x2, y2, w2) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(x1 - w1, y1); ctx.lineTo(x2 - w2, y2); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x1 + w1, y1); ctx.fill();
}

function drawSprite(sp, sx, sy, scale) {
    const k = scale * W / 2;      // pixels per world unit
    ctx.save();
    switch (sp.type) {
        case 'tree': {
            const h = 900 * sp.s * k, w = 380 * sp.s * k;
            if (h < 2) break;
            ctx.fillStyle = '#4e342e'; ctx.fillRect(sx - w * 0.08, sy - h * 0.18, w * 0.16, h * 0.18);
            for (let i = 0; i < 3; i++) {
                ctx.fillStyle = i % 2 ? '#1b5e20' : '#2e7d32';
                ctx.beginPath(); ctx.moveTo(sx, sy - h + i * h * 0.22); ctx.lineTo(sx - w * (0.32 + i * 0.1), sy - h * (0.45 - i * 0.12)); ctx.lineTo(sx + w * (0.32 + i * 0.1), sy - h * (0.45 - i * 0.12)); ctx.fill();
            }
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(sx, sy - h); ctx.lineTo(sx - w * 0.12, sy - h * 0.82); ctx.lineTo(sx + w * 0.12, sy - h * 0.82); ctx.fill();
            break;
        }
        case 'fans': {
            const f = 160 * k;
            if (f < 3) break;
            ctx.font = `${f}px serif`; ctx.textAlign = 'center';
            ctx.fillText('🙌', sx - f, sy - f * 0.2); ctx.fillText('🎉', sx, sy - f * 0.5 - Math.abs(Math.sin(game.t * 8)) * f * 0.2); ctx.fillText('🙌', sx + f, sy - f * 0.2);
            break;
        }
        case 'left': case 'right': {
            const s = 260 * k;
            if (s < 4) break;
            ctx.fillStyle = '#ffd54f'; ctx.fillRect(sx - s / 2, sy - s * 1.6, s, s * 0.8);
            ctx.fillStyle = '#4e342e'; ctx.fillRect(sx - s * 0.05, sy - s * 0.8, s * 0.1, s * 0.8);
            ctx.fillStyle = '#b71c1c'; ctx.font = `700 ${s * 0.7}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(sp.type === 'left' ? '◀◀' : '▶▶', sx, sy - s * 0.95);
            break;
        }
        case 'start': case 'finish': {
            const w = ROADW * 1.3 * k, h = 700 * k;
            ctx.fillStyle = '#5d4037'; ctx.fillRect(sx - w - 4 * k * 20, sy - h, 6 * k * 20, h); ctx.fillRect(sx + w - 2 * k * 20, sy - h, 6 * k * 20, h);
            ctx.fillStyle = sp.type === 'finish' ? '#212121' : '#c62828';
            ctx.fillRect(sx - w, sy - h, w * 2, h * 0.25);
            if (sp.type === 'finish') { ctx.fillStyle = '#fff'; const n = 12; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) ctx.fillRect(sx - w + i * w * 2 / n, sy - h + j * h * 0.125, w * 2 / n, h * 0.125); }
            else { ctx.fillStyle = '#fff'; ctx.font = `700 ${h * 0.18}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('START', sx, sy - h * 0.8); }
            break;
        }
    }
    ctx.restore();
}

function drawBob() {
    // same projection as the road at the bob's screen row, so the walls line up
    const sy = H - 30, sB = (sy - H * 0.5) / (CAM_H * H / 2);
    const sx = W / 2 + (game.x * ROADW - game.camX) * sB * W / 2;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(game.lean * 0.35 + (Math.abs(game.x) >= WALL ? Math.sin(game.t * 40) * 0.03 : 0));
    ctx.fillStyle = 'rgba(30,60,100,0.3)'; ctx.beginPath(); ctx.ellipse(0, 12, 40, 7, 0, 0, Math.PI * 2); ctx.fill();
    // runners
    ctx.fillStyle = '#90a4ae'; ctx.fillRect(-30, 6, 8, 8); ctx.fillRect(22, 6, 8, 8);
    // shell (seen from behind)
    const g = ctx.createLinearGradient(0, -30, 0, 12);
    g.addColorStop(0, '#ef5350'); g.addColorStop(1, '#b71c1c');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-34, 10); ctx.quadraticCurveTo(-36, -22, -18, -26); ctx.lineTo(18, -26); ctx.quadraticCurveTo(36, -22, 34, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-34, -4, 68, 5);
    ctx.fillStyle = '#ffd54f'; ctx.font = '700 11px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🎄 1', 0, 9);
    // riders' helmets
    const duck = game.state === 'run' ? 0 : 6;
    for (const [hx, c] of [[-10, '#1565c0'], [10, '#fdd835']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(hx, -30 - duck, 9, Math.PI, 0); ctx.fill(); ctx.fillRect(hx - 9, -30 - duck, 18, 5); }
    ctx.restore();
    if (game.state === 'push') {
        // runner pushing behind the bob
        const step = Math.sin(game.pushCount * 1.6) * 6;
        ctx.fillStyle = '#1565c0'; ctx.beginPath(); ctx.arc(sx, sy - 52, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(sx - 7, sy - 46, 14, 18);
        ctx.fillStyle = '#263238'; ctx.fillRect(sx - 7 + step, sy - 28, 5, 16); ctx.fillRect(sx + 2 - step, sy - 28, 5, 16);
    }
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    // sky and mountains (shift with the curves)
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
    sky.addColorStop(0, '#1a2f6b'); sky.addColorStop(1, '#8fb3e8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const horizon = H * 0.5;
    for (const [col, amp, par, base] of [['#6d8cc4', 50, 0.3, 0], ['#4a6aa8', 34, 0.6, 14]]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, horizon);
        for (let x = 0; x <= W; x += 8) { const wx = x + game.bgX * par * 10; ctx.lineTo(x, horizon - base - amp * (0.5 + 0.5 * Math.sin(wx * 0.013) * Math.cos(wx * 0.0071))); }
        ctx.lineTo(W, horizon); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
    }
    ctx.fillStyle = '#f4f8ff'; ctx.fillRect(0, horizon, W, H - horizon);
    if (!game.segs.length) return;

    const n0 = Math.floor(game.pos / SEG), frac = (game.pos % SEG) / SEG;
    game.camX = game.x * ROADW * 0.55;
    let x = 0, dx = -game.segs[n0 % game.segs.length].curve * frac;
    let maxY = H;
    const proj = [];
    for (let n = 0; n < DRAW; n++) {
        const seg = game.segs[(n0 + n) % game.segs.length];
        const z1 = (n - frac) * SEG + CAM_H * DEPTH, z2 = z1 + SEG;
        const s1 = DEPTH / z1, s2 = DEPTH / z2;
        const p1 = { x: W / 2 + (x - game.camX) * s1 * W / 2, y: horizon + CAM_H * s1 * H / 2, w: ROADW * s1 * W / 2 };
        x += dx; dx += seg.curve;
        const p2 = { x: W / 2 + (x - game.camX) * s2 * W / 2, y: horizon + CAM_H * s2 * H / 2, w: ROADW * s2 * W / 2 };
        proj.push({ seg, p1, p2, s: s1, clip: maxY });
        if (p2.y >= maxY || p1.y <= horizon) continue;
        maxY = p2.y;
        const fog = Math.min(1, n / DRAW);
        // channel walls, rims and ice
        quad(seg.stripe ? '#cfe0f2' : '#dbe8f6', p1.x, p1.y, p1.w * 1.32, p2.x, p2.y, p2.w * 1.32);
        quad(seg.stripe ? '#e53935' : '#ffffff', p1.x, p1.y, p1.w * 1.12, p2.x, p2.y, p2.w * 1.12);
        quad(seg.stripe ? '#9ec5e8' : '#a9cdee', p1.x, p1.y, p1.w * 1.06, p2.x, p2.y, p2.w * 1.06);
        quad(seg.stripe ? '#e3f2fd' : '#eaf5ff', p1.x, p1.y, p1.w, p2.x, p2.y, p2.w);
        if (n % 2 === 0) quad('rgba(144,202,249,0.35)', p1.x, p1.y, p1.w * 0.02, p2.x, p2.y, p2.w * 0.02);
        if (fog > 0.5) { ctx.fillStyle = `rgba(244,248,255,${(fog - 0.5) * 1.4})`; ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1); }
    }
    // sprites, far to near
    for (let i = proj.length - 1; i >= 0; i--) {
        const { seg, p1, s } = proj[i];
        if (p1.y > H + 40 || p1.y < horizon) continue;
        for (const sp of seg.sprites) drawSprite(sp, p1.x + sp.x * p1.w, p1.y, s);
    }
    drawBob();
    for (const s of game.sparks) { ctx.fillStyle = `rgba(227,242,253,${1 - s.t * 2})`; ctx.fillRect(s.x, s.y, 3, 3); }
    // speed lines
    if (game.speed > 2200) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + game.t; const r = 140 + ((game.t * 600 + i * 50) % 100); ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r, horizon + Math.sin(a) * r * 0.5); ctx.lineTo(W / 2 + Math.cos(a) * (r + 30), horizon + Math.sin(a) * (r + 30) * 0.5); ctx.stroke(); }
    }
    if (game.state === 'push') {
        ctx.fillStyle = 'rgba(8,16,40,0.7)'; ctx.fillRect(W / 2 - 90, 48, 180, 16);
        ctx.fillStyle = '#69f0ae'; ctx.fillRect(W / 2 - 88, 50, 176 * Math.min(1, game.speed / 1250), 12);
        ctx.fillStyle = '#fff'; ctx.font = '600 11px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`Schiebe! ${Math.ceil(game.push)}`, W / 2, 44);
    }
    if (game.bannerT > 0 && game.banner) {
        ctx.globalAlpha = Math.min(1, game.bannerT * 2);
        ctx.font = '700 24px Fredoka, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 5; ctx.strokeStyle = '#0d1b3e'; ctx.fillStyle = '#ffd54f';
        ctx.strokeText(game.banner, W / 2, 96); ctx.fillText(game.banner, W / 2, 96);
        ctx.globalAlpha = 1;
    }
    // progress bar
    if (game.state !== 'title') {
        ctx.fillStyle = 'rgba(8,16,40,0.5)'; ctx.fillRect(10, 10, 6, H - 60);
        ctx.fillStyle = '#ffd54f'; const p = Math.min(1, game.pos / game.finishZ); ctx.fillRect(10, 10 + (H - 60) * p - 3, 6, 6);
    }
}

function updateHud() {
    $('hudTime').textContent = (game.state === 'finish' || game.state === 'over' ? game.final : game.time).toFixed(2).replace('.', ',');
    $('hudSpeed').textContent = Math.round(game.speed / 25);
    $('hudBest').textContent = game.best ? fmt(game.best) : '–';
}

// ---------------------------------------------------------------------------
const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' };
document.addEventListener('keydown', e => {
    const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (k) { e.preventDefault(); if (!input[k]) pushTap(k); input[k] = true; }
    else if (e.key === ' ') { e.preventDefault(); if (game.state === 'push') pushTap('any'); else if (game.state === 'title' || game.state === 'over') start(); }
});
document.addEventListener('keyup', e => { const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) input[k] = false; });
Kit.bindControls(input, key => pushTap(key));
canvas.addEventListener('pointerdown', () => pushTap('any'));
if (Kit.isTouch()) $('hint').textContent = 'Aaschiebe: ◀ ▶ abwächsle tippe · Stüüre: ◀ ▶ hebe';

function renderChoices() { $('trackSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.track)); }
$('trackSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.track = Number(b.dataset.v);
    store.set('bob.track', game.track);
    renderChoices();
    buildTrack(game.track);
});
$('playBtn').addEventListener('click', start);
$('againBtn').addEventListener('click', start);
$('menuBtn').addEventListener('click', () => { game.state = 'title'; renderChoices(); showOverlay($('titleOverlay')); });

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
renderChoices();
buildTrack(game.track);
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
