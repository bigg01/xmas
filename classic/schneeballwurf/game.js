// Schneeballwurf – slingshot snowballs at snowmen hiding in towers of ice and wood.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 480, H = 320, GROUND = 296;
const GRAVITY = 520;
const ANCHOR = { x: 72, y: 226 };
const MAX_PULL = 70, POWER = 8.2;
const STEP = 1 / 120;
const KINDS = {
    w: { m: 2.0, hp: 2.6, color: '#8d5a2b', edge: '#5d3a1a' },       // wood
    i: { m: 0.9, hp: 1.0, color: '#b3e5fc', edge: '#4fc3f7' },       // ice
    s: { m: 1.0, hp: 1, w: 22, h: 32 },                               // snowman
    b: { m: 3.0, w: 14, h: 14 },                                      // snowball
};

// Levels: [kind, x, width, height] placed left to right; each item lands on whatever is below it.
const LEVELS = [
    { balls: 3, items: [['w', 300, 12, 48], ['w', 352, 12, 48], ['w', 292, 80, 10], ['s', 321], ['s', 420]] },
    { balls: 3, items: [['i', 290, 40, 40], ['s', 299], ['w', 370, 12, 60], ['w', 424, 12, 60], ['w', 362, 82, 10], ['s', 392]] },
    { balls: 4, items: [['i', 300, 30, 30], ['i', 334, 30, 30], ['i', 368, 30, 30], ['i', 402, 30, 30], ['w', 296, 140, 10], ['s', 314], ['i', 352, 30, 30], ['s', 394], ['w', 340, 54, 10], ['s', 356]] },
    { balls: 4, items: [['s', 335], ['s', 385], ['w', 300, 12, 64], ['w', 434, 12, 64], ['w', 292, 162, 10], ['i', 318, 36, 30], ['i', 392, 36, 30], ['s', 356]] },
    { balls: 4, items: [['w', 260, 14, 80], ['i', 330, 56, 36], ['i', 335, 46, 36], ['i', 340, 36, 30], ['s', 347], ['w', 414, 12, 70], ['s', 436]] },
    { balls: 5, items: [['s', 362], ['w', 296, 12, 76], ['w', 336, 12, 76], ['w', 290, 64, 10], ['s', 311], ['w', 400, 12, 76], ['w', 440, 12, 76], ['w', 394, 64, 10], ['s', 415], ['i', 300, 46, 28], ['i', 404, 46, 28]] },
    { balls: 5, items: [['i', 262, 18, 96], ['s', 300], ['w', 340, 12, 50], ['w', 392, 12, 50], ['w', 334, 76, 10], ['i', 350, 40, 34], ['s', 358], ['s', 438], ['w', 428, 40, 10]] },
    { balls: 5, items: [['s', 310], ['s', 375], ['w', 290, 12, 60], ['w', 348, 12, 60], ['w', 408, 12, 60], ['w', 284, 72, 10], ['w', 358, 70, 10], ['s', 306], ['i', 370, 40, 36], ['s', 379], ['s', 446]] },
];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const game = {
    state: 'title',            // title | aim | fly | end
    level: Math.min(store.get('schneeballwurf.level', 1), LEVELS.length),
    score: 0,
    levelScore: 0,
    balls: 0,
    bodies: [],
    particles: [],
    popups: [],
    pull: null,                // { x, y } pull vector while aiming
    armed: false,
    calm: 0,
    flyT: 0,
    time: 0,
    acc: 0,
    stars: store.get('schneeballwurf.stars', {}),
    clouds: Array.from({ length: 4 }, (_, i) => ({ x: i * 140 + rand(0, 60), y: rand(20, 80), s: rand(0.7, 1.2) })),
};

// --------------------------------------------------------------------------
function buildLevel(n) {
    const def = LEVELS[n - 1];
    const bodies = [];
    for (const [kind, x, w0, h0] of def.items) {
        const w = w0 || KINDS[kind].w, h = h0 || KINDS[kind].h;
        let top = GROUND;
        for (const b of bodies) if (b.x < x + w && b.x + b.w > x) top = Math.min(top, b.y);
        bodies.push(makeBody(kind, x, top - h, w, h));
    }
    return bodies;
}

function makeBody(kind, x, y, w, h) {
    const k = KINDS[kind];
    const area = (w * h) / 400;
    return { kind, x, y, w, h, vx: 0, vy: 0, m: kind === 'b' || kind === 's' ? k.m : k.m * area, hp: k.hp ?? 99, dead: false, age: 0, rest: 0 };
}

function startLevel(n) {
    Sound.unlock();
    game.level = n;
    game.bodies = buildLevel(n);
    game.balls = LEVELS[n - 1].balls;
    game.levelScore = 0;
    game.particles = [];
    game.popups = [];
    game.pull = null;
    game.armed = false;
    game.state = 'aim';
    showOverlay(null);
    updateHud();
}

const snowmen = () => game.bodies.filter(b => b.kind === 's' && !b.dead);

// --------------------------------------------------------------------------
// Physics: axis-aligned boxes with impulses, small and robust enough for stacks
// --------------------------------------------------------------------------
function physics(dt) {
    for (const b of game.bodies) {
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.age += dt;
    }
    for (let it = 0; it < 6; it++) {
        for (let i = 0; i < game.bodies.length; i++) {
            const a = game.bodies[i];
            ground(a);
            for (let j = i + 1; j < game.bodies.length; j++) collide(a, game.bodies[j]);
        }
    }
    for (const b of game.bodies) {
        if (b.y + b.h >= GROUND - 0.5) b.vx *= Math.max(0, 1 - 4 * dt);
        if (b.x > W + 60 || b.x + b.w < -60 || b.y > H + 60) hitBody(b, 99, true);
        if (b.kind === 'b') {
            b.rest = Math.abs(b.vx) + Math.abs(b.vy) < 20 ? b.rest + dt : 0;
            if (b.rest > 0.6 || b.age > 6) { b.dead = true; puff(b.x + b.w / 2, b.y + b.h / 2, '#ffffff', 8); }
        }
    }
    game.bodies = game.bodies.filter(b => !b.dead);
}

function ground(b) {
    if (b.y + b.h <= GROUND) return;
    b.y = GROUND - b.h;
    if (b.vy > 0) {
        if (b.vy > 170) hitBody(b, b.vy / 170 - 0.6);
        b.vy = b.vy > 120 ? -b.vy * 0.15 : 0;
    }
}

function collide(a, b) {
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox <= 0 || oy <= 0) return;
    const ia = 1 / a.m, ib = 1 / b.m, s = ia + ib;
    let nx = 0, ny = 0, pen;
    if (ox < oy) { nx = a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1; pen = ox; }
    else { ny = a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1; pen = oy; }
    // Push apart (n points from b towards a)
    a.x += nx * pen * ia / s; a.y += ny * pen * ia / s;
    b.x -= nx * pen * ib / s; b.y -= ny * pen * ib / s;
    const rv = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rv >= 0) return;
    const speed = -rv;
    if (game.armed && speed > 90) {
        const dmg = (speed - 70) / 160;
        hitBody(a, dmg * b.m / (a.m + b.m) * 2);
        hitBody(b, dmg * a.m / (a.m + b.m) * 2);
        if (speed > 140) Sound.note(160 + Math.random() * 80, 0, 0.08, Math.min(0.15, speed / 3000), 'triangle');
    }
    const j = (1 + 0.1) * speed / s;
    a.vx += j * nx * ia; a.vy += j * ny * ia;
    b.vx -= j * nx * ib; b.vy -= j * ny * ib;
    // Friction along the contact
    const tx = -ny, ty = nx;
    const rt = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty;
    const jt = Math.max(-0.6 * j, Math.min(0.6 * j, -rt / s));
    a.vx += jt * tx * ia; a.vy += jt * ty * ia;
    b.vx -= jt * tx * ib; b.vy -= jt * ty * ib;
}

function hitBody(b, dmg, gone = false) {
    if (b.dead || b.kind === 'b' || (!game.armed && !gone)) return;
    b.hp -= dmg;
    if (b.hp > 0 && !gone) return;
    b.dead = true;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (b.kind === 's') {
        game.levelScore += 500;
        puff(cx, cy, '#ffffff', 26);
        game.popups.push({ x: cx, y: cy - 20, text: '+500', t: 0 });
        Sound.chime([784, 988, 1175]);
        vibrate(25);
    } else {
        game.levelScore += b.kind === 'i' ? 50 : 80;
        puff(cx, cy, KINDS[b.kind].color, 14);
        Sound.noise(0.18, 0.12, b.kind === 'i' ? 4000 : 900);
    }
    updateHud();
}

function puff(x, y, color, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(30, 150);
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: rand(0.4, 0.9), color, r: rand(1.5, 3.5) });
    }
}

// --------------------------------------------------------------------------
function launch() {
    const p = game.pull;
    game.pull = null;
    if (!p || Math.hypot(p.x, p.y) < 10 || game.balls <= 0) return;
    const b = makeBody('b', ANCHOR.x - p.x - 7, ANCHOR.y - p.y - 7, 14, 14);
    b.vx = p.x * POWER;
    b.vy = p.y * POWER;
    game.bodies.push(b);
    game.balls--;
    game.armed = true;
    game.state = 'fly';
    game.flyT = 0;
    game.calm = 0;
    Sound.note(300, 0, 0.25, 0.12, 'triangle', 700);
    updateHud();
}

function update(dt) {
    game.time += dt;
    for (const c of game.clouds) { c.x += 6 * dt * c.s; if (c.x > W + 60) c.x = -80; }
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1.2);
    if (game.state === 'title' || game.state === 'end') return;

    game.acc = Math.min(game.acc + dt, 0.1);
    while (game.acc >= STEP) { physics(STEP); game.acc -= STEP; }

    if (game.state === 'fly') {
        game.flyT += dt;
        const moving = game.bodies.some(b => Math.abs(b.vx) + Math.abs(b.vy) > 25);
        game.calm = moving ? 0 : game.calm + dt;
        if (!snowmen().length && (game.calm > 0.4 || game.flyT > 5)) return endLevel(true);
        if (game.calm > 0.7 || game.flyT > 7) {
            if (game.balls > 0) game.state = 'aim';
            else endLevel(false);
        }
    }
}

function endLevel(won) {
    game.state = 'end';
    if (won) {
        const bonus = game.balls * 1000;
        game.levelScore += bonus;
        game.score += game.levelScore;
        const stars = game.balls >= 2 ? 3 : game.balls === 1 ? 2 : 1;
        game.stars[game.level] = Math.max(game.stars[game.level] || 0, stars);
        store.set('schneeballwurf.stars', game.stars);
        const next = Math.min(game.level + 1, LEVELS.length);
        if (game.level < LEVELS.length) store.set('schneeballwurf.level', Math.max(store.get('schneeballwurf.level', 1), next));
        store.set('schneeballwurf.score', game.score);
        const last = game.level === LEVELS.length;
        $('endTitle').textContent = last ? 'Alli Level gschafft! 🏆' : `Level ${game.level} gschafft!`;
        $('endStars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
        $('endScore').textContent = `${fmt(game.score)} Pünkt`;
        $('endText').textContent = bonus ? `${game.balls} Schneebäll übrig = ${fmt(bonus)} Bonus` : 'Mit em letschte Schneeball – knapp!';
        $('nextBtn').style.display = last ? 'none' : '';
        if (last) Kit.Scores.show($('endScores'), 'schneeballwurf', game.score, game.level);
        else { $('endScores').textContent = ''; $('endScores').className = ''; }
        Sound.jingle();
    } else {
        $('endTitle').textContent = 'Kei Schneebäll meh!';
        $('endStars').textContent = '☆☆☆';
        $('endScore').textContent = `${snowmen().length} Schneemanne übrig`;
        $('endText').textContent = 'Zil emal uf d Stützpfiiler – denn chunnt alles is Rutsche.';
        $('nextBtn').style.display = 'none';
        Kit.Scores.show($('endScores'), 'schneeballwurf', game.score, game.level - 1);
        Sound.sad();
    }
    setTimeout(() => showOverlay($('endOverlay')), 500);
    updateHud();
}

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 12); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function drawSnowman(b) {
    const cx = b.x + b.w / 2, by = b.y + b.h;
    ctx.fillStyle = '#ffffff';
    circle(cx, by - 9, 10);
    circle(cx, by - 23, 8);
    ctx.strokeStyle = 'rgba(120,150,200,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, by - 9, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#212121';
    ctx.fillRect(cx - 7, by - 31, 14, 2.5);
    ctx.fillRect(cx - 4.5, by - 39, 9, 8);
    ctx.fillStyle = '#e53935'; ctx.fillRect(cx - 4.5, by - 33, 9, 2);
    // angry eyebrows and eyes
    ctx.fillStyle = '#212121';
    circle(cx - 3, by - 25, 1.3); circle(cx + 3, by - 25, 1.3);
    ctx.strokeStyle = '#212121'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx - 5, by - 28.5); ctx.lineTo(cx - 1.5, by - 27); ctx.moveTo(cx + 5, by - 28.5); ctx.lineTo(cx + 1.5, by - 27); ctx.stroke();
    ctx.fillStyle = '#ff7043';
    ctx.beginPath(); ctx.moveTo(cx, by - 23); ctx.lineTo(cx - 8, by - 21.5); ctx.lineTo(cx, by - 21); ctx.fill();
    ctx.fillStyle = '#c62828'; ctx.fillRect(cx - 8, by - 17, 16, 3);
    ctx.fillStyle = '#212121'; circle(cx, by - 10, 1.1); circle(cx, by - 5, 1.1);
}

function drawBlock(b) {
    const k = KINDS[b.kind];
    ctx.fillStyle = k.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = k.edge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5);
    if (b.kind === 'w') {
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        if (b.w > b.h) for (let y = b.y + 4; y < b.y + b.h - 2; y += 4) { ctx.moveTo(b.x + 3, y); ctx.lineTo(b.x + b.w - 3, y); }
        else for (let x = b.x + 4; x < b.x + b.w - 2; x += 4) { ctx.moveTo(x, b.y + 3); ctx.lineTo(x, b.y + b.h - 3); }
        ctx.stroke();
    } else {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(b.x + 3, b.y + 3, Math.min(6, b.w / 4), b.h - 6);
    }
    // cracks when damaged
    if (b.hp < KINDS[b.kind].hp * 0.7) {
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.3, b.y); ctx.lineTo(b.x + b.w * 0.45, b.y + b.h * 0.4); ctx.lineTo(b.x + b.w * 0.35, b.y + b.h * 0.7);
        ctx.stroke();
    }
    // snow cap on top
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(b.x - 1, b.y - 2, b.w + 2, 4, 2); ctx.fill();
}

function drawSnowball(x, y) {
    ctx.fillStyle = '#ffffff';
    circle(x, y, 7);
    ctx.fillStyle = 'rgba(120,160,220,0.5)';
    circle(x + 2, y + 2, 3);
}

function drawSling(front) {
    const fx = ANCHOR.x, fy = ANCHOR.y;
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    if (!front) {
        ctx.beginPath(); ctx.moveTo(fx, GROUND); ctx.lineTo(fx, fy + 22); ctx.lineTo(fx - 10, fy); ctx.moveTo(fx, fy + 22); ctx.lineTo(fx + 10, fy); ctx.stroke();
        return;
    }
    const p = game.pull;
    const bx = p ? fx - p.x : fx, by = p ? fy - p.y : fy;
    ctx.strokeStyle = '#c62828';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx - 10, fy); ctx.lineTo(bx, by); ctx.lineTo(fx + 10, fy); ctx.stroke();
    if (game.state === 'aim' && game.balls > 0) drawSnowball(bx, by);
}

function drawChindli() {
    // the Christchindli watching from beside the slingshot
    const x = 34, y = GROUND;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.lineTo(x + 5, y - 26); ctx.lineTo(x - 5, y - 26); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    const flap = Math.sin(game.time * 3) * 2;
    ctx.beginPath(); ctx.ellipse(x - 10, y - 22, 7, 4 + flap, -0.6, 0, Math.PI * 2); ctx.ellipse(x + 10, y - 22, 7, 4 + flap, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe0b2'; circle(x, y - 31, 6);
    ctx.fillStyle = '#ffcc33'; ctx.beginPath(); ctx.arc(x, y - 32, 6.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffc107'; ctx.fillRect(x - 5, y - 41, 10, 3);
    ctx.fillStyle = '#fff59d'; circle(x, y - 42, 1.6);
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0d1b4c');
    sky.addColorStop(1, '#3f5fae');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 30; i++) circle((i * 97) % W, (i * 53) % 130, (i % 3) * 0.4 + 0.4);
    // mountains
    ctx.fillStyle = '#2a3f7a';
    ctx.beginPath(); ctx.moveTo(0, GROUND);
    for (const [x, y] of [[40, 200], [110, 150], [180, 210], [260, 130], [340, 205], [420, 160], [480, 190]]) ctx.lineTo(x, y);
    ctx.lineTo(W, GROUND); ctx.fill();
    ctx.fillStyle = '#e3ecff';
    for (const [x, y] of [[110, 150], [260, 130], [420, 160]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 16, y + 20); ctx.lineTo(x + 16, y + 20); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    for (const c of game.clouds) { ctx.beginPath(); ctx.ellipse(c.x, c.y, 40 * c.s, 12 * c.s, 0, 0, Math.PI * 2); ctx.fill(); }
    // ground
    ctx.fillStyle = '#f4f8ff';
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = 'rgba(150,180,230,0.35)';
    ctx.fillRect(0, GROUND, W, 3);

    drawChindli();
    drawSling(false);
    // aim preview
    if (game.state === 'aim' && game.pull) {
        let x = ANCHOR.x - game.pull.x, y = ANCHOR.y - game.pull.y, vx = game.pull.x * POWER, vy = game.pull.y * POWER;
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 14; i++) {
            for (let k = 0; k < 4; k++) { vy += GRAVITY / 60; x += vx / 60; y += vy / 60; }
            if (y > GROUND) break;
            circle(x, y, 2.2 - i * 0.1);
        }
    }
    for (const b of game.bodies) {
        if (b.kind === 's') drawSnowman(b);
        else if (b.kind === 'b') drawSnowball(b.x + b.w / 2, b.y + b.h / 2);
        else drawBlock(b);
    }
    drawSling(true);

    for (const p of game.particles) {
        ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
        ctx.fillStyle = p.color;
        circle(p.x, p.y, p.r);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const p of game.popups) {
        ctx.globalAlpha = Math.max(0, 1 - p.t / 1.2);
        ctx.font = '700 16px Fredoka, sans-serif';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.strokeText(p.text, p.x, p.y - p.t * 25);
        ctx.fillStyle = '#ffd54f';
        ctx.fillText(p.text, p.x, p.y - p.t * 25);
    }
    ctx.globalAlpha = 1;
}

function updateHud() {
    $('hudLevel').textContent = `${game.level}/${LEVELS.length}`;
    $('hudBalls').textContent = game.state === 'title' ? '–' : '⚪'.repeat(game.balls) || '–';
    $('hudScore').textContent = fmt(game.score + (game.state === 'end' ? 0 : game.levelScore));
}

// --------------------------------------------------------------------------
// Input: drag anywhere to pull the slingshot back
// --------------------------------------------------------------------------
let dragFrom = null;
const toWorld = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
};
canvas.addEventListener('pointerdown', e => {
    if (game.state !== 'aim' || game.balls <= 0) return;
    const p = toWorld(e);
    // Grabbing near the slingshot pulls from the slingshot itself, elsewhere it's a relative drag
    dragFrom = Math.hypot(p.x - ANCHOR.x, p.y - ANCHOR.y) < 50 ? { ...ANCHOR } : p;
    game.pull = { x: 0, y: 0 };
    canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
    if (!dragFrom || game.state !== 'aim') return;
    const p = toWorld(e);
    let dx = dragFrom.x - p.x, dy = dragFrom.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len > MAX_PULL) { dx *= MAX_PULL / len; dy *= MAX_PULL / len; }
    game.pull = { x: dx, y: dy };
});
canvas.addEventListener('pointerup', () => {
    if (!dragFrom) return;
    dragFrom = null;
    if (game.state === 'aim') launch();
});
canvas.addEventListener('pointercancel', () => { dragFrom = null; game.pull = null; });

$('playBtn').addEventListener('click', () => { game.score = game.level > 1 ? store.get('schneeballwurf.score', 0) : 0; startLevel(game.level); });
$('restartBtn').addEventListener('click', () => { game.score = 0; store.set('schneeballwurf.score', 0); startLevel(1); });
$('nextBtn').addEventListener('click', () => startLevel(Math.min(game.level + 1, LEVELS.length)));
$('againBtn').addEventListener('click', () => startLevel(game.level));
$('retryBtn').addEventListener('click', () => { if (game.state !== 'title') startLevel(game.level); });
document.addEventListener('keydown', e => {
    if (e.key === 'r' || e.key === 'R') { if (game.state !== 'title') startLevel(game.level); }
});

if (game.level > 1) {
    $('playBtn').textContent = `▶ Level ${game.level}`;
    $('restartBtn').style.display = '';
}

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
Kit.init();
game.bodies = buildLevel(game.level);
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
