// Stärne-Schlitte – the Christchindli's sleigh drifts through the winter night and breaks up ice chunks with snowballs.
// Rotate, thrust and shoot on a wrapping field; big chunks split into smaller ones. A coal balloon shoots back,
// gold chunks drop presents (shield or triple shot). Zauberstaub teleports the sleigh.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 480, H = 600;
const TURN = 4.2, THRUST = 270, DRAG = 0.55, MAX_V = 360;
const SHOT_V = 470, SHOT_LIFE = 0.85, SHOT_MAX = 6, FIRE_GAP = 0.17;
const SIZES = { 3: { r: 42, pts: 20, v: 45 }, 2: { r: 24, pts: 50, v: 75 }, 1: { r: 13, pts: 100, v: 110 } };
const EXTRA_LIFE = 10000;

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const input = { left: false, right: false, thrust: false, fire: false };
const game = {
    state: 'title',             // title | play | pause | over
    ship: null, shots: [], rocks: [], coal: [], balloon: null, gifts: [], particles: [], popups: [],
    score: 0, lives: 3, level: 1, nextLife: EXTRA_LIFE,
    fireT: 0, hyperT: 0, respawnT: 0, levelT: 0, balloonT: 12, shake: 0, time: 0, overT: 0,
    shield: 0, triple: 0,
    best: store.get('staerneSchlitte.best', 0),
    stars: Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: rand(0.4, 1.6), p: Math.random() * 6 })),
};

const wrap = o => { o.x = (o.x + W) % W; o.y = (o.y + H) % H; };
// shortest distance on the wrapping field
const dist2 = (a, b) => {
    let dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
    dx = Math.min(dx, W - dx); dy = Math.min(dy, H - dy);
    return dx * dx + dy * dy;
};

function makeRock(size, x, y, gold = false) {
    const a = Math.random() * Math.PI * 2;
    const v = SIZES[size].v * (1 + (game.level - 1) * 0.08) * rand(0.6, 1.2);
    const n = 9 + size * 2;
    return {
        size, x, y, r: SIZES[size].r, gold,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: Math.random() * 6, vr: rand(-1.2, 1.2),
        shape: Array.from({ length: n }, () => rand(0.72, 1.08)),
    };
}

function startLevel() {
    game.rocks = [];
    const n = Math.min(3 + game.level, 10);
    for (let i = 0; i < n; i++) {
        // spawn at the edges, away from the sleigh
        let x, y;
        do { x = Math.random() * W; y = Math.random() * H; } while (game.ship && dist2({ x, y }, game.ship) < 160 * 160);
        game.rocks.push(makeRock(3, x, y, i === 0 && game.level > 1 || Math.random() < 0.12));
    }
    game.levelT = 2;
    game.balloonT = Math.max(8, 18 - game.level * 1.5);
    popup(W / 2, H / 2 - 40, `Runde ${game.level}`, '#ffd54f', 1.6);
}

function newShip() { return { x: W / 2, y: H / 2, a: -Math.PI / 2, vx: 0, vy: 0, inv: 2.5, flame: 0 }; }

function newGame() {
    Sound.unlock();
    Object.assign(game, {
        shots: [], coal: [], balloon: null, gifts: [], particles: [], popups: [],
        score: 0, lives: 3, level: 1, nextLife: EXTRA_LIFE, fireT: 0, hyperT: 0, respawnT: 0, shield: 0, triple: 0, shake: 0,
    });
    game.gen = (game.gen || 0) + 1;
    game.ship = newShip();
    game.state = 'play';
    startLevel();
    showOverlay(null);
    updateHud();
}

function setPause(on) {
    if (on && game.state === 'play') { game.state = 'pause'; showOverlay($('pauseOverlay')); }
    else if (!on && game.state === 'pause') { game.state = 'play'; showOverlay(null); last = performance.now(); }
}

function addScore(n) {
    game.score += n;
    if (game.score >= game.nextLife) {
        game.nextLife += EXTRA_LIFE;
        game.lives++;
        popup(W / 2, 80, 'Es Läbe meh! ❤️', '#ff8a80', 1.5);
        Sound.chime([784, 988, 1175, 1568]);
    }
    updateHud();
}

// ---------------------------------------------------------------------------
function fire() {
    const s = game.ship;
    if (!s || game.fireT > 0 || game.shots.length >= SHOT_MAX + (game.triple > 0 ? 6 : 0)) return;
    game.fireT = FIRE_GAP;
    const spread = game.triple > 0 ? [-0.18, 0, 0.18] : [0];
    for (const da of spread) {
        const a = s.a + da;
        game.shots.push({ x: s.x + Math.cos(a) * 14, y: s.y + Math.sin(a) * 14, vx: Math.cos(a) * SHOT_V + s.vx, vy: Math.sin(a) * SHOT_V + s.vy, t: 0 });
    }
    Sound.note(880, 0, 0.06, 0.05, 'triangle', 520);
}

function hyper() {
    const s = game.ship;
    if (!s || game.hyperT > 0 || game.state !== 'play') return;
    burst(s.x, s.y, 18, '#e1bee7', 120);
    // find a spot that is not inside a chunk
    for (let i = 0; i < 20; i++) {
        s.x = rand(40, W - 40); s.y = rand(40, H - 40);
        if (game.rocks.every(r => dist2(r, s) > (r.r + 50) ** 2)) break;
    }
    s.vx = s.vy = 0;
    s.inv = Math.max(s.inv, 0.6);
    game.hyperT = 3;
    burst(s.x, s.y, 18, '#e1bee7', 120);
    Sound.note(400, 0, 0.3, 0.08, 'sine', 1600);
}

function hitRock(i) {
    const r = game.rocks[i];
    game.rocks.splice(i, 1);
    addScore(SIZES[r.size].pts);
    burst(r.x, r.y, 6 + r.size * 5, r.gold ? '#ffd54f' : '#e3f2fd', 40 + r.size * 30);
    Sound.noise(0.12 + r.size * 0.08, 0.1 + r.size * 0.04, 600 + (3 - r.size) * 900);
    if (r.size > 1) for (let k = 0; k < 2; k++) {
        const c = makeRock(r.size - 1, r.x, r.y, r.gold && k === 0);
        c.vx += r.vx * 0.4; c.vy += r.vy * 0.4;
        game.rocks.push(c);
    } else if (r.gold) {
        game.gifts.push({ x: r.x, y: r.y, vx: r.vx * 0.3, vy: r.vy * 0.3, t: 0, kind: Math.random() < 0.5 ? 'shield' : 'triple' });
    }
    if (!game.rocks.length && game.state === 'play') {
        game.level++;
        addScore(500);
        Sound.chime([1046.5, 1318.5, 1568, 2093]);
        const gen = game.gen;      // ignore if a new game started meanwhile
        setTimeout(() => { if (gen === game.gen && (game.state === 'play' || game.state === 'pause')) startLevel(); }, 1200);
    }
}

function loseShip() {
    const s = game.ship;
    if (!s) return;
    burst(s.x, s.y, 40, '#ff8a80', 180);
    burst(s.x, s.y, 20, '#ffd54f', 120);
    Sound.noise(0.6, 0.25, 700);
    vibrate([40, 30, 80]);
    game.shake = 0.4;
    game.ship = null;
    game.lives--;
    game.shield = game.triple = 0;
    updateHud();
    if (game.lives <= 0) gameOver();
    else game.respawnT = 1.6;
}

function gameOver() {
    game.state = 'over';
    game.overT = 0;
    Sound.sad();
    const s = game.score;
    const record = s > 0 && s > game.best;
    if (record) { game.best = s; store.set('staerneSchlitte.best', s); }
    updateHud();
    setTimeout(() => {
        $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'Abgstürzt!';
        $('overScore').textContent = `${fmt(s)} Pünkt`;
        $('overText').textContent = `Bis Runde ${game.level} cho`;
        showOverlay($('overOverlay'));
        Kit.Scores.show($('overScores'), 'staerne-schlitte', s, game.level);
        if (record) Sound.jingle();
    }, 1300);
}

function popup(x, y, text, color, life = 1) { game.popups.push({ x, y, text, color, t: 0, life }); }
function burst(x, y, n, color, sp = 100) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(0.2, 1) * sp;
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 1), color });
    }
}

// ---------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    game.shake = Math.max(0, game.shake - dt);
    for (const p of game.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98; }
    game.particles = game.particles.filter(p => p.t < p.life);
    game.popups = game.popups.filter(p => (p.t += dt) < p.life);
    if (game.state === 'over') { game.overT += dt; moveRocks(dt); return; }
    if (game.state !== 'play') { if (game.state === 'title') moveRocks(dt); return; }

    game.fireT -= dt; game.hyperT -= dt; game.shield -= dt; game.triple -= dt;
    const s = game.ship;
    if (s) {
        if (input.left) s.a -= TURN * dt;
        if (input.right) s.a += TURN * dt;
        if (input.thrust) {
            s.vx += Math.cos(s.a) * THRUST * dt;
            s.vy += Math.sin(s.a) * THRUST * dt;
            s.flame = Math.min(1, s.flame + dt * 6);
            if (Math.random() < 0.6) game.particles.push({ x: s.x - Math.cos(s.a) * 12, y: s.y - Math.sin(s.a) * 12,
                vx: -Math.cos(s.a + rand(-0.3, 0.3)) * 120 + s.vx, vy: -Math.sin(s.a + rand(-0.3, 0.3)) * 120 + s.vy,
                t: 0, life: rand(0.2, 0.45), color: Math.random() < 0.5 ? '#ffd54f' : '#ffffff' });
        } else s.flame = Math.max(0, s.flame - dt * 6);
        const sp = Math.hypot(s.vx, s.vy);
        if (sp > MAX_V) { s.vx *= MAX_V / sp; s.vy *= MAX_V / sp; }
        s.vx *= Math.exp(-DRAG * dt); s.vy *= Math.exp(-DRAG * dt);
        s.x += s.vx * dt; s.y += s.vy * dt;
        wrap(s);
        s.inv -= dt;
        if (input.fire) fire();
    } else if (game.lives > 0) {
        game.respawnT -= dt;
        // respawn in the middle once it is clear
        if (game.respawnT <= 0 && game.rocks.every(r => dist2(r, { x: W / 2, y: H / 2 }) > (r.r + 70) ** 2)) game.ship = newShip();
    }

    for (const b of game.shots) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; wrap(b); }
    game.shots = game.shots.filter(b => b.t < SHOT_LIFE);
    moveRocks(dt);
    updateBalloon(dt);
    for (const g of game.gifts) { g.t += dt; g.x += g.vx * dt; g.y += g.vy * dt; wrap(g); }
    game.gifts = game.gifts.filter(g => g.t < 9);

    // snowballs vs chunks and balloon
    for (let i = game.shots.length - 1; i >= 0; i--) {
        const b = game.shots[i];
        const k = game.rocks.findIndex(r => dist2(r, b) < r.r * r.r * 0.85);
        if (k >= 0) { game.shots.splice(i, 1); hitRock(k); continue; }
        const bl = game.balloon;
        if (bl && dist2(bl, b) < 20 * 20) {
            game.shots.splice(i, 1);
            addScore(bl.small ? 1000 : 300);
            popup(bl.x, bl.y, `+${bl.small ? 1000 : 300}`, '#ffd54f');
            burst(bl.x, bl.y, 30, '#424242', 150);
            burst(bl.x, bl.y, 12, '#ff5252', 120);
            Sound.noise(0.4, 0.2, 1200);
            game.balloon = null;
        }
    }
    if (!s) return;
    // presents
    for (let i = game.gifts.length - 1; i >= 0; i--) {
        const g = game.gifts[i];
        if (dist2(g, s) < 24 * 24) {
            game.gifts.splice(i, 1);
            if (g.kind === 'shield') { game.shield = 8; popup(s.x, s.y - 24, 'Schutzschild! 🛡️', '#80d8ff'); }
            else { game.triple = 10; popup(s.x, s.y - 24, 'Stärneschuss! ✨', '#ffd54f'); }
            addScore(250);
            Sound.chime();
        }
    }
    // collisions with the sleigh
    if (s.inv > 0) return;
    const k = game.rocks.findIndex(r => dist2(r, s) < (r.r * 0.8 + 10) ** 2);
    if (k >= 0) {
        if (game.shield > 0) { hitRock(k); game.shake = 0.15; return; }
        loseShip();
        return;
    }
    const c = game.coal.findIndex(o => dist2(o, s) < 14 * 14);
    if (c >= 0) { game.coal.splice(c, 1); if (game.shield <= 0) loseShip(); return; }
    if (game.balloon && dist2(game.balloon, s) < 30 * 30 && game.shield <= 0) loseShip();
}

function moveRocks(dt) {
    for (const r of game.rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt; wrap(r); }
}

function updateBalloon(dt) {
    for (const o of game.coal) { o.t += dt; o.x += o.vx * dt; o.y += o.vy * dt; wrap(o); }
    game.coal = game.coal.filter(o => o.t < 1.6);
    if (game.level < 2 && !game.balloon) return;
    if (!game.balloon) {
        game.balloonT -= dt;
        if (game.balloonT > 0 || !game.rocks.length) return;
        const small = game.level >= 4 && Math.random() < 0.4;
        const dir = Math.random() < 0.5 ? 1 : -1;
        game.balloon = { x: dir > 0 ? -20 : W + 20, y: rand(80, H - 80), vx: dir * (small ? 95 : 70), small, shootT: 1.5, t: 0 };
        game.balloonT = Math.max(9, 20 - game.level * 1.5);
        Sound.note(220, 0, 0.5, 0.06, 'square', 180);
        return;
    }
    const b = game.balloon;
    b.t += dt;
    b.x += b.vx * dt;
    b.y += Math.sin(b.t * 1.6) * 30 * dt;
    if ((b.vx > 0 && b.x > W + 30) || (b.vx < 0 && b.x < -30)) { game.balloon = null; return; }
    b.shootT -= dt;
    if (b.shootT <= 0) {
        b.shootT = b.small ? 1.1 : 1.6;
        // the small balloon aims well, the big one roughly
        let a = Math.random() * Math.PI * 2;
        if (game.ship) a = Math.atan2(game.ship.y - b.y, game.ship.x - b.x) + rand(-1, 1) * (b.small ? 0.15 : 0.5);
        game.coal.push({ x: b.x, y: b.y + 12, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, t: 0 });
        Sound.note(160, 0, 0.08, 0.06, 'square');
    }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 12); }

// draw something on the wrapping field: repeat it near the edges
function drawWrapped(x, y, r, fn) {
    const xs = [x], ys = [y];
    if (x < r) xs.push(x + W); else if (x > W - r) xs.push(x - W);
    if (y < r) ys.push(y + H); else if (y > H - r) ys.push(y - H);
    for (const px of xs) for (const py of ys) fn(px, py);
}

function drawRock(r) {
    drawWrapped(r.x, r.y, r.r, (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(r.rot);
        ctx.beginPath();
        r.shape.forEach((k, i) => {
            const a = (i / r.shape.length) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * r.r * k, Math.sin(a) * r.r * k);
        });
        ctx.closePath();
        const g = ctx.createRadialGradient(-r.r * 0.3, -r.r * 0.3, r.r * 0.1, 0, 0, r.r);
        if (r.gold) { g.addColorStop(0, '#fff8e1'); g.addColorStop(1, '#ffb300'); }
        else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#90caf9'); }
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = r.gold ? '#ff8f00' : '#5c8fc7';
        ctx.lineWidth = 2;
        ctx.stroke();
        // frosty cracks
        ctx.strokeStyle = r.gold ? 'rgba(255,143,0,0.6)' : 'rgba(92,143,199,0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-r.r * 0.4, -r.r * 0.1); ctx.lineTo(0, r.r * 0.15); ctx.lineTo(r.r * 0.35, -r.r * 0.2);
        ctx.moveTo(0, r.r * 0.15); ctx.lineTo(r.r * 0.05, r.r * 0.5);
        ctx.stroke();
        if (r.gold && r.size === 1) { ctx.fillStyle = '#d32f2f'; ctx.fillRect(-3, -r.r * 0.7, 6, r.r * 1.4); }
        ctx.restore();
    });
}

function drawShip(s) {
    if (s.inv > 0 && Math.floor(s.inv * 10) % 2 === 0) return;
    drawWrapped(s.x, s.y, 20, (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.a + Math.PI / 2);         // sleigh points "up" in its own frame
        if (s.flame > 0) {
            const f = 10 + s.flame * (8 + Math.random() * 6);
            ctx.fillStyle = 'rgba(255,213,79,0.9)';
            ctx.beginPath(); ctx.moveTo(-5, 11); ctx.lineTo(0, 11 + f); ctx.lineTo(5, 11); ctx.fill();
        }
        // runners
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-11, 12); ctx.lineTo(-11, -6); ctx.quadraticCurveTo(-11, -14, -6, -14);
        ctx.moveTo(11, 12); ctx.lineTo(11, -6); ctx.quadraticCurveTo(11, -14, 6, -14);
        ctx.stroke();
        // body
        ctx.fillStyle = '#d32f2f';
        ctx.beginPath();
        ctx.moveTo(0, -16); ctx.lineTo(9, 4); ctx.lineTo(8, 11); ctx.lineTo(-8, 11); ctx.lineTo(-9, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-8, 3, 16, 3);
        // a little star on the nose
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 1.6 : 4; ctx.lineTo(Math.cos(a) * rr, -12 + Math.sin(a) * rr); }
        ctx.fill();
        ctx.restore();
        if (game.shield > 0 && (game.shield > 2 || Math.floor(game.shield * 8) % 2)) {
            ctx.strokeStyle = 'rgba(128,216,255,0.8)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(x, y, 24 + Math.sin(game.time * 8) * 1.5, 0, Math.PI * 2); ctx.stroke();
        }
    });
}

function drawBalloon(b) {
    const x = b.x, y = b.y, k = b.small ? 0.7 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.fillStyle = '#37474f';
    ctx.beginPath(); ctx.ellipse(0, -10, 18, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(-6, 12); ctx.moveTo(8, -10); ctx.lineTo(6, 12); ctx.stroke();
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(-9, 10, 18, 10);
    ctx.fillStyle = '#ff5252';
    ctx.fillRect(-18, -12, 36, 4);
    ctx.restore();
}

function drawGift(g) {
    const blink = g.t > 6 && Math.floor(g.t * 6) % 2;
    if (blink) return;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(Math.sin(g.t * 3) * 0.2);
    ctx.fillStyle = g.kind === 'shield' ? '#0288d1' : '#d32f2f';
    ctx.fillRect(-9, -9, 18, 18);
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(-2, -9, 4, 18);
    ctx.fillRect(-9, -2, 18, 4);
    ctx.beginPath(); ctx.ellipse(-4, -11, 4, 2.5, -0.5, 0, Math.PI * 2); ctx.ellipse(4, -11, 4, 2.5, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#050a1e');
    sky.addColorStop(1, '#14285a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    for (const st of game.stars) {
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(game.time * 1.5 + st.p);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // a faint moon
    ctx.fillStyle = 'rgba(255,248,225,0.12)';
    ctx.beginPath(); ctx.arc(W - 70, 70, 34, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    if (game.shake > 0) ctx.translate(rand(-4, 4) * game.shake * 3, rand(-4, 4) * game.shake * 3);
    for (const r of game.rocks) drawRock(r);
    for (const g of game.gifts) drawGift(g);
    if (game.balloon) drawBalloon(game.balloon);
    ctx.fillStyle = '#212121';
    for (const o of game.coal) { ctx.beginPath(); ctx.arc(o.x, o.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#ff7043'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.fillStyle = '#ffffff';
    for (const b of game.shots) { ctx.beginPath(); ctx.arc(b.x, b.y, game.triple > 0 ? 3.2 : 2.8, 0, Math.PI * 2); ctx.fill(); }
    if (game.ship && game.state !== 'title') drawShip(game.ship);
    for (const p of game.particles) {
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.textAlign = 'center';
    for (const p of game.popups) {
        ctx.globalAlpha = Math.min(1, (p.life - p.t) * 2);
        ctx.font = '700 22px Fredoka, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.strokeText(p.text, p.x, p.y - p.t * 20);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y - p.t * 20);
    }
    ctx.globalAlpha = 1;
    // power-up timers
    ctx.font = '600 13px Fredoka, sans-serif';
    ctx.textAlign = 'left';
    let y = H - 14;
    if (game.state === 'play') {
        if (game.shield > 0) { ctx.fillStyle = '#80d8ff'; ctx.fillText(`🛡️ ${Math.ceil(game.shield)} s`, 10, y); y -= 18; }
        if (game.triple > 0) { ctx.fillStyle = '#ffd54f'; ctx.fillText(`✨ ${Math.ceil(game.triple)} s`, 10, y); }
        ctx.textAlign = 'right';
        ctx.fillStyle = game.hyperT > 0 ? 'rgba(225,190,231,0.4)' : '#e1bee7';
        ctx.fillText(game.hyperT > 0 ? `Zauberstaub ${Math.ceil(game.hyperT)} s` : 'Zauberstaub bereit', W - 10, H - 14);
    }
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudLevel').textContent = game.level;
    $('hudLives').textContent = game.lives > 0 ? '🛷'.repeat(Math.min(game.lives, 5)) + (game.lives > 5 ? `+${game.lives - 5}` : '') : '–';
    $('hudBest').textContent = fmt(game.best);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const KEYMAP = {
    ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'thrust', w: 'thrust', W: 'thrust', ' ': 'fire', ArrowDown: 'hyper', s: 'hyper', S: 'hyper', Shift: 'hyper', h: 'hyper', H: 'hyper',
};
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { setPause(game.state === 'play'); return; }
    if ((e.key === 'Enter' || e.key === ' ') && (game.state === 'title' || (game.state === 'over' && game.overT > 1.5))) { e.preventDefault(); newGame(); return; }
    const k = KEYMAP[e.key];
    if (!k) return;
    e.preventDefault();
    if (k === 'hyper') { if (!e.repeat) hyper(); return; }
    if (k === 'fire' && !input.fire) game.fireT = Math.min(game.fireT, 0);
    input[k] = true;
});
document.addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k && k !== 'hyper') input[k] = false; });
Kit.bindControls(input, key => { if (key === 'hyper') hyper(); });

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPause(false));
$('pauseBtn').addEventListener('click', () => setPause(game.state === 'play'));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
if (Kit.isTouch()) $('hint').textContent = 'Mit de Chnöpf unde: dreihe, Gas, schüüsse, Zauberstaub';

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
Kit.init();
for (let i = 0; i < 5; i++) game.rocks.push(makeRock(1 + (i % 3), Math.random() * W, Math.random() * H));
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
