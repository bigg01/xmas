// Gimpeli-Jagd – a panoramic shooting gallery: throw snowballs at plump winter bullfinches.
// The village is wider than the screen (pan with the mouse at the edge, arrow keys or a swipe);
// three depth layers scroll at different speeds and farther birds score more.
// 8 snowballs per load, 90 seconds, hidden bonus targets, and the Christchindli must not be hit.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 640, H = 360, WORLD = 1400, GROUND = 318;
const ROUND = 90, AMMO = 8, RELOAD = 0.75;
// depth layers: parallax factor, size scale, points
const LAYERS = [
    { f: 0.45, s: 0.42, pts: 25, y: [60, 150] },
    { f: 0.72, s: 0.68, pts: 15, y: [80, 200] },
    { f: 1.0, s: 1.0, pts: 5, y: [110, 250] },
];
const layerWidth = l => W + (WORLD - W) * LAYERS[l].f;

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const game = {
    state: 'title', time: ROUND, score: 0, cam: (WORLD - W) / 2, camV: 0,
    ammo: AMMO, reload: 0, birds: [], extras: [], puffs: [], pops: [], feathers: [],
    spawn: 0, t: 0, hits: 0, shots: 0, streak: 0, found: new Set(),
    best: store.get('gimpeli.best', 0),
    aim: { x: W / 2, y: H / 2, on: false }, keys: {},
};

// ---------------------------------------------------------------------------
function start() {
    Sound.unlock();
    Object.assign(game, {
        state: 'play', time: ROUND, score: 0, ammo: AMMO, reload: 0, birds: [], puffs: [], pops: [], feathers: [],
        spawn: 0.3, hits: 0, shots: 0, streak: 0, found: new Set(), nextSleigh: rand(18, 28), nextAngel: rand(25, 40), nextBalloon: rand(6, 12),
    });
    resetExtras();
    for (let i = 0; i < 5; i++) spawnBird(true);
    showOverlay(null);
    updateHud();
}

function resetExtras() {
    // static hidden targets (each gives points once per round)
    game.extras = [
        { id: 'clock', layer: 1, x: 590, y: 118, r: 11, pts: 40, text: 'Glogge! 🔔' },
        { id: 'hat', layer: 2, x: 1110, y: 262, r: 12, pts: 25, text: 'Hut ab! 🎩' },
        { id: 'star', layer: 0, x: 405, y: 52, r: 9, pts: 50, text: 'Stärn! ⭐' },
        { id: 'chimney', layer: 1, x: 215, y: 160, r: 9, pts: 30, text: 'Kaminfäger! 🧹' },
        { id: 'moon', layer: 0, x: 900, y: 40, r: 16, pts: 20, text: 'Mond! 🌙' },
    ];
}

function spawnBird(anywhere) {
    const r = Math.random();
    const layer = r < 0.3 ? 0 : r < 0.65 ? 1 : 2;
    const L = LAYERS[layer], lw = layerWidth(layer);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = (40 + Math.random() * 50 + (ROUND - game.time) * 0.6) * (0.6 + L.s * 0.6);
    game.birds.push({
        layer, dir, vx: speed * dir, x: anywhere ? rand(40, lw - 40) : dir > 0 ? -30 : lw + 30,
        y: rand(L.y[0], L.y[1]), base: 0, bob: rand(0, 6), bobA: rand(4, 14), flap: rand(0, 6), state: 'fly', vy: 0, spin: 0,
        kind: Math.random() < 0.12 ? 'fast' : 'normal',
    });
    const b = game.birds[game.birds.length - 1];
    b.base = b.y;
    if (b.kind === 'fast') b.vx *= 1.8;
}

// ---------------------------------------------------------------------------
function update(dt) {
    game.t += dt;
    game.pops = game.pops.filter(p => (p.t += dt) < 1);
    game.puffs = game.puffs.filter(p => (p.t += dt) < 0.45);
    game.feathers = game.feathers.filter(f => { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy = Math.min(40, f.vy + 60 * dt); f.vx *= 0.98; return f.t < 2; });
    // panning: mouse near the edge or arrow keys
    let pan = (game.keys.right ? 1 : 0) - (game.keys.left ? 1 : 0);
    if (game.aim.on && game.aim.mouse) { if (game.aim.x < 50) pan = -1 + game.aim.x / 50 - 0.2; else if (game.aim.x > W - 50) pan = 1 - (W - game.aim.x) / 50 + 0.2; }
    game.cam = Math.max(0, Math.min(WORLD - W, game.cam + pan * 520 * dt));
    if (game.state !== 'play') return;

    game.time -= dt;
    if (game.reload > 0 && (game.reload -= dt) <= 0) { game.ammo = AMMO; Sound.note(900, 0, 0.05, 0.06, 'square'); }
    // birds
    game.spawn -= dt;
    const want = 6 + Math.floor((ROUND - game.time) / 15);
    if (game.spawn <= 0 && game.birds.filter(b => b.state === 'fly').length < want) { spawnBird(false); game.spawn = rand(0.4, 1.1); }
    for (const b of game.birds) {
        b.flap += dt * (b.kind === 'fast' ? 22 : 14);
        if (b.state === 'fly') {
            b.x += b.vx * dt;
            b.y = b.base + Math.sin(game.t * 2 + b.bob) * b.bobA;
        } else {
            b.vy += 500 * dt;
            b.y += b.vy * dt;
            b.x += b.vx * 0.2 * dt;
            b.spin += dt * 9;
        }
    }
    game.birds = game.birds.filter(b => b.y < GROUND + 40 && b.x > -60 && b.x < layerWidth(b.layer) + 60);
    // the sleigh, the angel and gift balloons come now and then
    if ((game.nextSleigh -= dt) <= 0) { game.nextSleigh = rand(22, 32); addFlyer('sleigh', 0, 150, 70, 150, '🛷 Samichlaus-Schlitte!'); }
    if ((game.nextAngel -= dt) <= 0) { game.nextAngel = rand(20, 32); addFlyer('angel', 1, 70, rand(90, 170), -100, ''); }
    if ((game.nextBalloon -= dt) <= 0) { game.nextBalloon = rand(7, 13); addBalloon(); }
    for (const e of game.extras) {
        if (e.moving) {
            if (e.balloon) { e.y -= 22 * dt; e.x += Math.sin(game.t + e.bob) * 10 * dt; if (e.y < -40) e.gone = true; }
            else { e.x += e.vx * dt; e.y = e.baseY + Math.sin(game.t * 1.5) * 8; if (e.x < -100 || e.x > layerWidth(e.layer) + 100) e.gone = true; }
        }
        if (e.falling) { e.vy += 400 * dt; e.y += e.vy * dt; if (e.y > GROUND + 60) e.gone = true; }
    }
    game.extras = game.extras.filter(e => !e.gone);
    if (game.time <= 0) finish();
    updateHud();
}

function addFlyer(id, layer, speed, y, pts) {
    const dir = Math.random() < 0.5 ? 1 : -1, lw = layerWidth(layer);
    game.extras.push({ id, layer, x: dir > 0 ? -60 : lw + 60, y, baseY: y, vx: speed * dir, r: id === 'sleigh' ? 22 : 15, pts, moving: true, dir, text: id === 'sleigh' ? '🛷 Samichlaus-Schlitte!' : 'Oha, s Christchindli! 😇', once: true });
}

function addBalloon() {
    const layer = Math.random() < 0.5 ? 1 : 2;
    game.extras.push({ id: 'balloon', layer, x: rand(80, layerWidth(layer) - 80), y: GROUND + 30, r: 14, pts: 15, moving: true, balloon: true, bob: rand(0, 6), text: 'Gschänkli! 🎁', color: ['#e53935', '#43a047', '#1e88e5', '#fdd835'][Math.floor(Math.random() * 4)] });
}

// ---------------------------------------------------------------------------
// Throwing
// ---------------------------------------------------------------------------
const toScreen = (layer, x) => x - game.cam * LAYERS[layer].f;

function reload() {
    if (game.state !== 'play' || game.reload > 0 || game.ammo === AMMO) return;
    game.reload = RELOAD;
    Sound.noise(0.25, 0.12, 900);
}

function shoot(x, y) {
    if (game.state !== 'play') return;
    if (game.reload > 0) return;
    if (game.ammo <= 0) { Sound.note(160, 0, 0.06, 0.05, 'square'); reload(); return; }
    game.ammo--;
    game.shots++;
    Sound.noise(0.08, 0.08, 2500);
    game.puffs.push({ x, y, t: 0 });
    // nearest layer first: things in front cover things behind
    let hit = null;
    for (let l = 2; l >= 0 && !hit; l--) {
        const cand = [];
        for (const b of game.birds) {
            if (b.layer !== l || b.state !== 'fly') continue;
            const r = 20 * LAYERS[l].s + 4;
            if (Math.hypot(toScreen(l, b.x) - x, b.y - y) < r) cand.push({ type: 'bird', o: b });
        }
        for (const e of game.extras) {
            if (e.layer !== l || e.hit) continue;
            if (Math.hypot(toScreen(l, e.x) - x, e.y - y) < e.r + 3) cand.push({ type: 'extra', o: e });
        }
        if (cand.length) hit = cand[0];
    }
    if (!hit) { game.streak = 0; if (game.ammo === 0) setTimeout(() => game.ammo === 0 && game.state === 'play' && reload(), 250); return; }
    if (hit.type === 'bird') {
        const b = hit.o, L = LAYERS[b.layer];
        b.state = 'hit';
        b.vy = -120;
        game.streak++;
        const pts = (L.pts + (b.kind === 'fast' ? 10 : 0)) * (game.streak >= 5 ? 2 : 1);
        gain(pts, x, y, game.streak >= 5 ? `${pts} 🔥` : `+${pts}`);
        game.hits++;
        Sound.note(880, 0, 0.12, 0.08, 'triangle', 440);
        Sound.note(1320, 0.05, 0.06, 0.05, 'square');
        for (let i = 0; i < 6; i++) game.feathers.push({ x, y, vx: rand(-60, 60), vy: rand(-60, 10), t: 0, c: i % 2 ? '#e57373' : '#90a4ae', layer: b.layer });
        vibrate(10);
    } else {
        const e = hit.o;
        if (e.id === 'angel') {
            e.hit = true; e.falling = false; e.moving = true;
            gain(-100, x, y, '-100 Oha! 😇');
            Sound.sad();
            vibrate(60);
            game.streak = 0;
            return;
        }
        e.hit = true;
        if (e.id === 'balloon' || e.id === 'sleigh' || e.id === 'hat') { e.falling = true; e.vy = -60; e.moving = false; }
        gain(e.pts, x, y, `+${e.pts} ${e.text}`);
        game.found.add(e.id);
        e.id === 'clock' ? Sound.bell(523, 0, 0.6, 0.1) : Sound.chime();
    }
}

function gain(pts, x, y, text) {
    game.score = Math.max(0, game.score + pts);
    game.pops.push({ x, y, text, t: 0, bad: pts < 0 });
    updateHud();
}

function finish() {
    game.state = 'over';
    game.time = 0;
    const record = game.score > game.best;
    if (record) { game.best = game.score; store.set('gimpeli.best', game.score); }
    const acc = game.shots ? Math.round(game.hits / game.shots * 100) : 0;
    $('overTitle').textContent = record ? 'Neue Rekord! 🏆' : 'Zit um! ⏰';
    $('overScore').textContent = `${fmt(game.score)} Pünkt`;
    $('overText').textContent = `${game.hits} Gimpel troffe · ${acc}% Träffer · ${game.found.size} Bonus-Ziil gfunde`;
    Kit.Scores.show($('overScores'), 'gimpeli-jagd', game.score, game.hits);
    Sound.jingle();
    showOverlay($('overOverlay'));
    updateHud();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 6); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

// pre-rendered layers (each as wide as its parallax range)
const layerCache = [];
function layerImage(l) {
    if (layerCache[l]) return layerCache[l];
    const c = document.createElement('canvas');
    const lw = Math.ceil(layerWidth(l));
    c.width = lw; c.height = H;
    const g = c.getContext('2d');
    let seed = 7 + l * 13;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (l === 0) {
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0b1538'); sky.addColorStop(0.6, '#24407a'); sky.addColorStop(1, '#5a74ad');
        g.fillStyle = sky; g.fillRect(0, 0, lw, H);
        g.fillStyle = '#fffbe6';
        for (let i = 0; i < 160; i++) { g.globalAlpha = 0.3 + r() * 0.7; g.fillRect(r() * lw, r() * 170, 1.4, 1.4); }
        g.globalAlpha = 1;
        g.fillStyle = '#fff9c4'; g.beginPath(); g.arc(900, 40, 16, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,249,196,0.15)'; g.beginPath(); g.arc(900, 40, 30, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd54f'; g.font = '16px serif'; g.textAlign = 'center'; g.fillText('⭐', 405, 58);
        // mountains
        g.fillStyle = '#3d5a8f';
        g.beginPath(); g.moveTo(0, 250);
        for (let x = 0; x <= lw; x += 60) g.lineTo(x, 170 + Math.sin(x * 0.011) * 40 + Math.sin(x * 0.027) * 18);
        g.lineTo(lw, H); g.lineTo(0, H); g.fill();
        g.fillStyle = '#eef4fb';
        for (let x = 0; x <= lw; x += 60) { const y = 170 + Math.sin(x * 0.011) * 40 + Math.sin(x * 0.027) * 18; g.beginPath(); g.moveTo(x - 18, y + 14); g.lineTo(x, y); g.lineTo(x + 18, y + 14); g.fill(); }
    } else if (l === 1) {
        // village with church
        g.fillStyle = '#dfe9f5'; g.fillRect(0, 250, lw, H - 250);
        const cols = ['#6d4c41', '#455a64', '#5d4037', '#37474f', '#795548'];
        for (let x = 20; x < lw; x += 95 + Math.floor(r() * 40)) {
            if (x > 540 && x < 650) continue;
            const w = 70 + r() * 30, h = 60 + r() * 50, top = 255 - h;
            g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, top, w, h);
            g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(x - 8, top); g.lineTo(x + w / 2, top - 30); g.lineTo(x + w + 8, top); g.fill();
            g.fillStyle = '#ffd54f';
            for (let yy = top + 12; yy < 240; yy += 22) for (let xx = x + 10; xx < x + w - 12; xx += 20) if (r() < 0.75) g.fillRect(xx, yy, 9, 11);
        }
        // church tower with clock
        g.fillStyle = '#8d6e63'; g.fillRect(565, 100, 50, 155);
        g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(560, 100); g.lineTo(590, 40); g.lineTo(620, 100); g.fill();
        g.fillStyle = '#fff8e1'; g.beginPath(); g.arc(590, 118, 11, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#3e2723'; g.lineWidth = 2; g.beginPath(); g.moveTo(590, 118); g.lineTo(590, 110); g.moveTo(590, 118); g.lineTo(596, 118); g.stroke();
        g.fillStyle = '#ffd54f'; g.fillRect(580, 150, 20, 26);
        // chimney with smoke on the first house
        g.fillStyle = '#4e342e'; g.fillRect(208, 155, 14, 22);
    } else {
        // front: snowy ground, fir trees, fence, snowman
        const gr = g.createLinearGradient(0, 270, 0, H);
        gr.addColorStop(0, '#f4f8ff'); gr.addColorStop(1, '#c8d8ec');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, 290);
        for (let x = 0; x <= lw; x += 40) g.lineTo(x, 288 + Math.sin(x * 0.02) * 6);
        g.lineTo(lw, H); g.lineTo(0, H); g.fill();
        for (let x = 30; x < lw; x += 140 + r() * 120) {
            if (Math.abs(x - 1110) < 60) continue;
            const s = 0.8 + r() * 0.6, base = 300;
            g.fillStyle = '#4e342e'; g.fillRect(x - 5 * s, base - 12 * s, 10 * s, 14 * s);
            for (let k = 0; k < 3; k++) {
                g.fillStyle = k % 2 ? '#1b5e20' : '#2e7d32';
                g.beginPath(); g.moveTo(x, base - 95 * s + k * 22 * s); g.lineTo(x - (26 + k * 9) * s, base - (45 - k * 14) * s); g.lineTo(x + (26 + k * 9) * s, base - (45 - k * 14) * s); g.fill();
                g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, base - 95 * s + k * 22 * s); g.lineTo(x - 10 * s, base - (82 - k * 22) * s); g.lineTo(x + 10 * s, base - (82 - k * 22) * s); g.fill();
            }
        }
        // snowman (its hat is a hidden target drawn separately)
        g.fillStyle = '#fff'; g.beginPath(); g.arc(1110, 300, 20, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(1110, 274, 14, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#212121'; g.beginPath(); g.arc(1106, 271, 1.8, 0, Math.PI * 2); g.arc(1114, 271, 1.8, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ff7043'; g.beginPath(); g.moveTo(1110, 275); g.lineTo(1122, 277); g.lineTo(1110, 279); g.fill();
        g.fillStyle = '#5d4037';
        for (let x = 0; x < lw; x += 26) g.fillRect(x, 300, 5, 28);
        g.fillRect(0, 306, lw, 4); g.fillRect(0, 318, lw, 4);
    }
    layerCache[l] = c;
    return c;
}

function drawBird(b) {
    const s = LAYERS[b.layer].s, x = toScreen(b.layer, b.x), y = b.y;
    if (x < -40 || x > W + 40) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * (b.dir > 0 ? 1 : -1), s);
    if (b.state === 'hit') ctx.rotate(b.spin);
    // body
    ctx.fillStyle = '#546e7a'; circle(-4, -6, 15);
    ctx.fillStyle = b.state === 'hit' ? '#ffffff' : '#ef5350'; ctx.beginPath(); ctx.ellipse(0, 3, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
    if (b.state === 'hit') { ctx.fillStyle = '#e3f2fd'; circle(-6, -8, 12); }
    // head with black cap
    ctx.fillStyle = b.state === 'hit' ? '#ffffff' : '#ef5350'; circle(13, -8, 10);
    ctx.fillStyle = '#212121'; ctx.beginPath(); ctx.arc(13, -10, 10, Math.PI * 0.95, Math.PI * 2.1); ctx.fill();
    ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.moveTo(21, -7); ctx.lineTo(28, -5); ctx.lineTo(21, -2); ctx.fill();
    if (b.state === 'hit') { ctx.strokeStyle = '#212121'; ctx.lineWidth = 1.6; for (const dx of [12, 17]) { ctx.beginPath(); ctx.moveTo(dx - 2, -9); ctx.lineTo(dx + 2, -5); ctx.moveTo(dx + 2, -9); ctx.lineTo(dx - 2, -5); ctx.stroke(); } }
    else { ctx.fillStyle = '#fff'; circle(16, -9, 3); ctx.fillStyle = '#000'; circle(17, -9, 1.6); }
    // scarf
    ctx.fillStyle = '#c62828'; ctx.fillRect(2, -2, 12, 5); ctx.fillStyle = '#fff'; ctx.fillRect(5, -2, 3, 5);
    ctx.fillStyle = '#c62828'; ctx.save(); ctx.translate(2, 1); ctx.rotate(0.6 + Math.sin(game.t * 8) * 0.3); ctx.fillRect(-12, -2, 12, 4); ctx.restore();
    // wing
    const flap = b.state === 'hit' ? 0.3 : Math.sin(b.flap) * 0.9;
    ctx.fillStyle = '#37474f';
    ctx.save(); ctx.translate(-4, -6); ctx.rotate(-0.4 + flap); ctx.beginPath(); ctx.ellipse(-9, 0, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-14, -1, 9, 2); ctx.restore();
    // tail
    ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-28, -6); ctx.lineTo(-27, 4); ctx.fill();
    ctx.restore();
    if (b.state === 'hit') {
        ctx.font = `${12 * s + 4}px serif`; ctx.textAlign = 'center';
        for (let i = 0; i < 3; i++) ctx.fillText('⭐', x + Math.cos(game.t * 6 + i * 2.1) * 16 * s, y - 20 * s + Math.sin(game.t * 6 + i * 2.1) * 5 * s);
    }
}

function drawExtra(e) {
    const x = toScreen(e.layer, e.x), y = e.y, s = LAYERS[e.layer].s;
    if (x < -80 || x > W + 80) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    switch (e.id) {
        case 'hat':
            if (e.hit && !e.falling) break;
            ctx.translate(x, y);
            if (e.hit) ctx.rotate(game.t * 8);
            ctx.fillStyle = '#212121'; ctx.fillRect(-12, 2, 24, 4); ctx.fillRect(-8, -14, 16, 17);
            ctx.fillStyle = '#c62828'; ctx.fillRect(-8, -2, 16, 3);
            break;
        case 'balloon':
            if (!e.hit) {
                ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y + 14 * s); ctx.lineTo(x, y + 34 * s); ctx.stroke();
                ctx.fillStyle = e.color; ctx.beginPath(); ctx.ellipse(x, y, 11 * s + 3, 14 * s + 3, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,0.5)'; circle(x - 4 * s, y - 5 * s, 3 * s + 1);
            }
            ctx.font = `${16 * s + 6}px serif`; ctx.fillText('🎁', x, y + (e.hit ? 0 : 40 * s));
            break;
        case 'sleigh':
            ctx.font = `${22}px serif`;
            ctx.translate(x, y);
            if (e.hit) ctx.rotate(game.t * 5);
            ctx.scale(e.dir > 0 ? -1 : 1, 1);
            ctx.fillText('🦌', -26, 0); ctx.fillText('🛷', 6, 0); ctx.fillText('🎅', 8, -10);
            break;
        case 'angel':
            ctx.font = `${30 * s + 8}px serif`;
            ctx.globalAlpha = e.hit ? 0.5 : 1;
            ctx.fillText('👼', x, y);
            if (!e.hit) { ctx.fillStyle = 'rgba(255,245,157,0.25)'; circle(x, y, 26 * s + 6); }
            break;
        case 'chimney':
            if (!e.hit) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 3; i++) circle(x + Math.sin(game.t + i) * 4, y - 10 - i * 9 - (game.t * 10 % 9), 4 + i * 1.5); }
            else { ctx.font = '16px serif'; ctx.fillText('🧹', x, y - 12); }
            break;
        case 'clock': case 'star': case 'moon':
            if (e.hit) { ctx.fillStyle = 'rgba(255,213,79,0.35)'; circle(x, y, e.r + 6 + Math.sin(game.t * 5) * 2); }
            break;
    }
    ctx.restore();
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    for (let l = 0; l < 3; l++) {
        ctx.drawImage(layerImage(l), -Math.round(game.cam * LAYERS[l].f), 0);
        for (const e of game.extras) if (e.layer === l) drawExtra(e);
        for (const b of game.birds) if (b.layer === l) drawBird(b);
        for (const f of game.feathers) if (f.layer === l) { ctx.globalAlpha = 1 - f.t / 2; ctx.fillStyle = f.c; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 4); ctx.fillRect(-3, -1, 6, 2); ctx.restore(); }
        ctx.globalAlpha = 1;
    }
    // falling snow in front
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 50; i++) circle(((i * 131 - game.cam * 1.2) % W + W) % W + Math.sin(game.t + i) * 6, (i * 71 + game.t * (18 + i % 7 * 6)) % H, 1 + (i % 3) * 0.5);
    for (const p of game.puffs) { const k = p.t / 0.45; ctx.fillStyle = `rgba(255,255,255,${1 - k})`; circle(p.x, p.y, 4 + k * 14); }
    for (const p of game.pops) {
        ctx.globalAlpha = 1 - p.t;
        ctx.font = '700 15px Fredoka, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.fillStyle = p.bad ? '#ff5252' : '#ffd54f';
        ctx.strokeText(p.text, p.x, p.y - 14 - p.t * 30); ctx.fillText(p.text, p.x, p.y - 14 - p.t * 30);
    }
    ctx.globalAlpha = 1;
    // pan arrows hint
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.font = '700 22px Fredoka, sans-serif'; ctx.textAlign = 'center';
    if (game.cam > 2) ctx.fillText('‹', 10, H / 2);
    if (game.cam < WORLD - W - 2) ctx.fillText('›', W - 10, H / 2);
    // ammo
    for (let i = 0; i < AMMO; i++) {
        const x = W - 22 - i * 17, y = H - 18;
        ctx.fillStyle = i < game.ammo ? '#ffffff' : 'rgba(255,255,255,0.18)'; circle(x, y, 6.5);
        if (i < game.ammo) { ctx.fillStyle = '#cfe3f7'; circle(x + 2, y + 2, 3); }
    }
    if (game.reload > 0) { ctx.fillStyle = '#fff'; ctx.font = '700 13px Fredoka, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('Nachelade…', W - 14, H - 34); }
    else if (game.state === 'play' && game.ammo === 0) { ctx.fillStyle = '#ffd54f'; ctx.font = '700 14px Fredoka, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('🔄 Nachelade!', W - 14, H - 34); }
    if (game.state === 'play' && game.time <= 10) { ctx.fillStyle = '#ff5252'; ctx.font = '700 30px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(game.time), W / 2, 40); }
    // crosshair (mouse only)
    if (game.aim.on && game.aim.mouse) {
        const { x, y } = game.aim;
        ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.moveTo(x - 17, y); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y); ctx.lineTo(x + 17, y); ctx.moveTo(x, y - 17); ctx.lineTo(x, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 17); ctx.stroke();
        ctx.fillStyle = '#ffd54f'; circle(x, y, 1.6);
    }
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudTime').textContent = Math.max(0, Math.ceil(game.time));
    $('hudBest').textContent = fmt(game.best);
}

// ---------------------------------------------------------------------------
// Input: mouse aims and pans at the edges; touch taps to throw and swipes to pan
// ---------------------------------------------------------------------------
function toVirtual(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
const touch = { id: null, x0: 0, cam0: 0, moved: false };
canvas.addEventListener('pointermove', e => {
    const p = toVirtual(e);
    if (e.pointerType === 'mouse') { Object.assign(game.aim, p, { on: true, mouse: true }); return; }
    if (touch.id !== e.pointerId) return;
    const dx = p.x - touch.x0;
    if (Math.abs(dx) > 10) touch.moved = true;
    if (touch.moved) game.cam = Math.max(0, Math.min(WORLD - W, touch.cam0 - dx * 1.4));
});
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') game.aim.on = false; });
canvas.addEventListener('pointerdown', e => {
    Sound.unlock();
    const p = toVirtual(e);
    if (e.pointerType === 'mouse') {
        if (e.button === 2) reload(); else if (e.button === 0) shoot(p.x, p.y);
        return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    Object.assign(touch, { id: e.pointerId, x0: p.x, cam0: game.cam, moved: false, y0: p.y });
});
canvas.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse' || touch.id !== e.pointerId) return;
    touch.id = null;
    if (touch.moved) return;
    // tapping the snowballs in the corner reloads
    if (touch.x0 > W - 160 && touch.y0 > H - 44) reload();
    else shoot(touch.x0, touch.y0);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' };
document.addEventListener('keydown', e => {
    const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (k) { game.keys[k] = true; e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'r' || e.key === 'R') { e.preventDefault(); if (game.state === 'play') reload(); else start(); }
});
document.addEventListener('keyup', e => { const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) game.keys[k] = false; });

$('playBtn').addEventListener('click', start);
$('againBtn').addEventListener('click', start);
if (Kit.isTouch()) { $('howDesk').hidden = true; $('howTouch').hidden = false; }

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
resetExtras();
for (let i = 0; i < 4; i++) spawnBird(true);
game.birds.forEach(b => { b.vx *= 0.5; });
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
