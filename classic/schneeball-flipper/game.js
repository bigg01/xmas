// Schneeball-Flipper – a Christmas pinball table (400×700). `step(dt)` holds all physics and rules and uses no DOM,
// so the table can be played headless in Node. Walls are segments, the top is a half circle, flippers are capsules.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

const W = 400, H = 700;
const R = 8.5;                       // ball radius
const GRAVITY = 720, MAX_SPEED = 1500, SUB = 1 / 600;
const TOP = { x: 201, y: 195, r: 189 };
const LANE_X = 360, LANE_BALL = { x: 375, y: 668 };
const PLUNGE = [780, 1280];          // launch speed from a tap to a full pull
const SAVE_TIME = 9, BALLS = 3;
const MID = 186;                     // the play field is symmetric around this x
const mir = x => 2 * MID - x;

// solid walls [x1, y1, x2, y2, bounce]
const WALLS = [
    [12, 195, 12, 700, 0.5], [390, 195, 390, 700, 0.3], [LANE_X, 200, LANE_X, 700, 0.5],
    // guides that lead to the flippers
    [44, 500, 44, 560, 0.4], [44, 560, 112, 604, 0.3], [mir(44), 500, mir(44), 560, 0.4], [mir(44), 560, mir(112), 604, 0.3],
    // slingshot bodies (the kicking side is in SLINGS)
    [70, 490, 70, 550, 0.4], [70, 550, 108, 575, 0.4], [mir(70), 490, mir(70), 550, 0.4], [mir(70), 550, mir(108), 575, 0.4],
    // target blocks on both sides
    [12, 306, 24, 326, 0.5], [24, 326, 24, 430, 0.6], [24, 430, 12, 446, 0.5],
    [360, 306, 348, 326, 0.5], [348, 326, 348, 430, 0.6], [348, 430, 360, 446, 0.5],
    // posts between the star lanes
    ...[102, 158, 214, 270].map(x => [x, 104, x, 138, 0.5]),
];
const GATE = [LANE_X, 200, 390, 158, 0.3];     // closes behind the launched ball
const SLINGS = [[70, 490, 108, 575], [mir(70), 490, mir(108), 575]];
const BUMPERS = [{ x: 128, y: 226, r: 25, hue: '#e53935' }, { x: 244, y: 226, r: 25, hue: '#43a047' }, { x: MID, y: 304, r: 25, hue: '#ffb300' }];
const STARS = [130, 186, 242].map(x => ({ x, y: 121 }));
const GIFTS = [0, 1, 2].map(i => ({ y1: 328 + i * 34, y2: 328 + i * 34 + 32 }));       // left block
const CANDLES = [0, 1, 2, 3].map(i => ({ y1: 326 + i * 26, y2: 326 + i * 26 + 26 }));  // right block
const SACK = { x: MID, y: 400, r: 15 };
const FLIP = { len: 59, r: 7, rest: 0.46, up: -0.5, speedUp: 19, speedDown: 9 };
const FLIPPERS = [{ x: 112, y: 610, dir: 1 }, { x: mir(112), y: 610, dir: -1 }];

const input = { left: false, right: false, plunge: false };
const game = {
    state: 'title', score: 0, best: store.get('flipper.best', 0), ball: 1, mult: 1, advent: 0,
    balls: [], flippers: FLIPPERS.map(f => ({ ...f, a: FLIP.rest, w: 0 })),
    stars: [false, false, false], gifts: [false, false, false], candles: [false, false, false, false],
    multiReady: false, saveT: 0, pull: 0, pulling: false, sackT: 0, sackBall: null, serveT: 0, hits: 0, bonus: 0,
    pops: [], bumpT: [0, 0, 0], slingT: [0, 0], t: 0, msg: '', msgT: 0, extra: false,
};

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
function add(points, x, y) {
    const p = points * game.mult;
    game.score += p;
    if (x !== undefined && p >= 100) game.pops.push({ x, y, text: fmt(p), t: 0 });
}
function message(text, secs = 2) { game.msg = text; game.msgT = secs; }

function serve() {
    game.balls.push({ ...LANE_BALL, vx: 0, vy: 0, lane: true, slow: 0 });
    game.pull = 0;
}

function newGame() {
    Sound.unlock();
    Object.assign(game, {
        state: 'play', score: 0, ball: 1, mult: 1, advent: 0, balls: [], stars: [false, false, false], gifts: [false, false, false],
        candles: [false, false, false, false], multiReady: false, saveT: 0, sackT: 0, sackBall: null, serveT: 0, hits: 0, pops: [], extra: false, saved: false,
    });
    input.left = input.right = input.plunge = false;
    serve();
    message('Zieh de Abschuss! ❄️', 3);
    showOverlay(null);
    updateHud();
}

function launch() {
    const b = game.balls.find(q => q.lane && q.y > 600 && Math.abs(q.vy) < 30);
    if (!b) return;
    b.vy = -(PLUNGE[0] + (PLUNGE[1] - PLUNGE[0]) * game.pull);
    if (!game.saved) game.saveT = SAVE_TIME;
    game.pull = 0;
    Sound.note(140, 0, 0.25, 0.12, 'triangle', 700);
}

function hitStar(i) {
    if (game.stars[i]) return;
    game.stars[i] = true;
    add(200, STARS[i].x, STARS[i].y);
    Sound.bell(880 + i * 180, 0, 0.3, 0.1);
    if (game.stars.every(Boolean)) {
        game.stars = [false, false, false];
        if (game.mult < 5) game.mult++;
        message(`⭐ Alles zählt ×${game.mult}`);
        Sound.chime();
    }
}

function hitGift(i) {
    if (game.gifts[i]) { add(50); return; }
    game.gifts[i] = true;
    add(300, 48, GIFTS[i].y1 + 16);
    Sound.bell(660, 0, 0.25, 0.1);
    if (game.gifts.every(Boolean)) {
        game.gifts = [false, false, false];
        if (!game.multiReady) { game.multiReady = true; message('🎁 Triff de Sack: Multiball!', 3); }
        else add(2000, MID, 380);
        Sound.chime();
    }
}

function hitCandle() {
    const i = game.candles.indexOf(false);     // like on the wreath, one candle after the other
    game.candles[i] = true;
    add(400, 322, CANDLES[i].y1 + 12);
    Sound.bell(523 + i * 130, 0, 0.35, 0.1);
    if (game.candles.every(Boolean)) {
        game.candles = [false, false, false, false];
        game.advent++;
        add(5000, MID, 360);
        message('🕯️ Vierte Advänt! 5000');
        Sound.jingle();
        if (game.advent === 1 && !game.extra) { game.extra = true; message('🕯️ Vierte Advänt: Extraball!', 3); }
    }
}

function drained() {
    if (game.balls.length || game.sackBall) return;
    if (game.saveT > 0) {
        game.saveT = 0;
        game.saved = true;           // only one rescue per ball
        message('❄️ Glück gha – nomal!');
        serve();
        return;
    }
    game.saved = false;
    game.bonus = game.hits * 20 * game.mult;
    game.score += game.bonus;
    Sound.sad();
    vibrate([40, 40, 80]);
    message(`Bonus ${fmt(game.bonus)}`, 2);
    game.state = 'between';
    game.serveT = 1.8;
}

function nextBall() {
    game.hits = 0;
    game.mult = 1;
    if (game.extra) { game.extra = false; message('🎅 Extraball!'); } else game.ball++;
    if (game.ball > BALLS) { gameOver(); return; }
    game.state = 'play';
    serve();
}

function gameOver() {
    game.ball = BALLS;
    game.state = 'over';
    const record = game.score > game.best;
    if (record) { game.best = game.score; store.set('flipper.best', game.score); }
    updateHud();
    $('overScore').textContent = `${fmt(game.score)} Pünkt`;
    $('overText').textContent = (game.advent ? `${game.advent}× alli Advänts-Cherze aazündt` : 'Tipp: Triff d Cherze rächts für en Extraball') + (record ? ' · neue Rekord!' : '');
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'schneeball-flipper', game.score, game.advent + 1);
}

// ---------------------------------------------------------------------------
// Physics
// ---------------------------------------------------------------------------
// push the ball out of a segment and reflect it; returns the impact speed (0 = no contact)
function hitSegment(b, x1, y1, x2, y2, bounce, rad = 0) {
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / (dx * dx + dy * dy)));
    return hitPoint(b, x1 + dx * t, y1 + dy * t, rad, bounce, 0, 0);
}
function hitPoint(b, px, py, rad, bounce, svx, svy) {
    let nx = b.x - px, ny = b.y - py;
    const d = Math.hypot(nx, ny), min = R + rad;
    if (d >= min || d === 0) return 0;
    nx /= d; ny /= d;
    b.x = px + nx * min;
    b.y = py + ny * min;
    const vn = (b.vx - svx) * nx + (b.vy - svy) * ny;
    if (vn >= 0) return 0.001;
    b.vx -= (1 + bounce) * vn * nx;
    b.vy -= (1 + bounce) * vn * ny;
    return -vn;
}

function moveFlipper(f, on, dt) {
    const goal = on ? FLIP.up : FLIP.rest, speed = on ? -FLIP.speedUp : FLIP.speedDown;
    const a = on ? Math.max(goal, f.a + speed * dt) : Math.min(goal, f.a + speed * dt);
    f.w = (a - f.a) / dt;
    f.a = a;
}

function hitFlipper(b, f) {
    const cx = Math.cos(f.a) * f.dir, sy = Math.sin(f.a);
    const t = Math.max(0, Math.min(FLIP.len, (b.x - f.x) * cx + (b.y - f.y) * sy));
    const px = f.x + cx * t, py = f.y + sy * t;
    // surface speed of the flipper at the contact point
    const w = f.w * f.dir;
    hitPoint(b, px, py, FLIP.r, f.w < 0 ? 0.25 : 0.3, -(py - f.y) * w, (px - f.x) * w);
}

function stepBall(b, dt) {
    b.vy += GRAVITY * dt;
    const v = Math.hypot(b.vx, b.vy);
    if (v > MAX_SPEED) { b.vx *= MAX_SPEED / v; b.vy *= MAX_SPEED / v; }
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.y < TOP.y) {
        const dx = b.x - TOP.x, dy = b.y - TOP.y, d = Math.hypot(dx, dy);
        if (d > TOP.r - R) {
            const nx = -dx / d, ny = -dy / d;
            b.x = TOP.x - nx * (TOP.r - R);
            b.y = TOP.y - ny * (TOP.r - R);
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) { b.vx -= 1.25 * vn * nx; b.vy -= 1.25 * vn * ny; }
        }
    }
    for (const w of WALLS) {
        const speed = hitSegment(b, w[0], w[1], w[2], w[3], w[4]);
        if (speed > 60 && w[0] === w[2] && b.y > 326 && b.y < 430) {
            if (w[0] === 24) hitGift(Math.max(0, Math.min(2, GIFTS.findIndex(g => b.y < g.y2 + 1))));
            else if (w[0] === 348) hitCandle();
        }
    }
    if (b.lane) {
        if (b.x < LANE_X - R - 2) b.lane = false;
        if (b.y > LANE_BALL.y) { b.y = LANE_BALL.y; b.vx = 0; b.vy = b.vy > 60 ? -b.vy * 0.25 : 0; }
    } else hitSegment(b, ...GATE);

    BUMPERS.forEach((p, i) => {
        const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d >= p.r + R) return;
        const nx = dx / d, ny = dy / d;
        b.x = p.x + nx * (p.r + R);
        b.y = p.y + ny * (p.r + R);
        const vn = b.vx * nx + b.vy * ny, kick = Math.max(430, -vn * 0.9);
        b.vx += (kick - vn) * nx;
        b.vy += (kick - vn) * ny;
        game.bumpT[i] = 0.18;
        game.hits++;
        add(100, p.x, p.y - 30);
        Sound.bell(700 + i * 120, 0, 0.18, 0.09);
    });
    SLINGS.forEach((s, i) => {
        if (!hitSegment(b, ...s, 0.4)) return;
        if (game.slingT[i] > 0) return;
        const dx = s[2] - s[0], dy = s[3] - s[1], l = Math.hypot(dx, dy), side = i ? -1 : 1;
        b.vx += side * dy / l * 330;
        b.vy += -Math.abs(dx) / l * 330;
        game.slingT[i] = 0.18;
        game.hits++;
        add(20);
        Sound.note(330, 0, 0.08, 0.08, 'square', 500);
    });
    for (const f of game.flippers) hitFlipper(b, f);

    STARS.forEach((s, i) => { if (Math.abs(b.x - s.x) < 22 && Math.abs(b.y - s.y) < 8) hitStar(i); });

    if (!game.sackBall && game.sackT <= 0 && Math.hypot(b.x - SACK.x, b.y - SACK.y) < SACK.r) {
        game.sackBall = b;
        game.sackT = 0.9;
        b.x = SACK.x; b.y = SACK.y; b.vx = b.vy = 0;
        add(1000, SACK.x, SACK.y - 24);
        Sound.chime([523, 659, 784]);
        if (game.multiReady) message('🎅 Multiball!!!', 3);
    }

    // a ball that rests anywhere (not on a raised flipper) gets a little push
    const held = input.left || input.right;
    b.slow = !b.lane && !held && Math.hypot(b.vx, b.vy) < 25 ? b.slow + dt : 0;
    if (b.slow > 1.5) { b.slow = 0; b.vx = Kit.rand(-160, 160); b.vy = -260; }
}

function openSack() {
    const b = game.sackBall, multi = game.multiReady;
    game.sackBall = null;
    game.sackT = 1.2;                  // the sack stays closed for a moment
    const shots = multi ? [-0.55, 0.05, 0.6] : [Kit.rand(-0.7, 0.7)];
    if (multi) { game.multiReady = false; game.saveT = Math.max(game.saveT, 6); }
    shots.forEach((a, i) => {
        const q = i ? { x: SACK.x, y: SACK.y, lane: false, slow: 0 } : b;
        q.x = SACK.x + Math.sin(a) * i * 4;
        q.vx = Math.sin(a) * 520;
        q.vy = -Math.cos(a) * 520;
        if (i) game.balls.push(q);
    });
    Sound.note(200, 0, 0.2, 0.12, 'triangle', 800);
}

function step(dt) {
    moveFlipper(game.flippers[0], input.left, dt);
    moveFlipper(game.flippers[1], input.right, dt);
    for (const b of game.balls) if (b !== game.sackBall) stepBall(b, dt);
    for (let i = 0; i < game.balls.length; i++) for (let j = i + 1; j < game.balls.length; j++) {
        const a = game.balls[i], b = game.balls[j];
        if (a === game.sackBall || b === game.sackBall) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= 2 * R || d === 0) continue;
        const nx = dx / d, ny = dy / d, o = (2 * R - d) / 2, vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
        if (vn < 0) { a.vx += vn * nx; a.vy += vn * ny; b.vx -= vn * nx; b.vy -= vn * ny; }
    }
    if (game.sackT > 0) {
        game.sackT -= dt;
        if (game.sackT <= 0 && game.sackBall) openSack();
    }
    const before = game.balls.length;
    if (game.balls.some(b => b.y > H + 20)) game.balls = game.balls.filter(b => b.y <= H + 20);
    if (before && game.balls.length < before) drained();
}

function waiting() { return game.balls.some(b => b.lane && b.y > 600 && Math.abs(b.vy) < 30); }

function update(dt) {
    game.t += dt;
    if (game.state === 'play' || game.state === 'between') {
        if (game.state === 'play') {
            // the plunger fills while held and fires on release
            const pull = input.plunge && waiting();
            if (pull) game.pull = Math.min(1, game.pull + dt * 0.9);
            else if (game.pulling && waiting()) launch();
            game.pulling = pull;
            if (game.saveT > 0 && !waiting()) game.saveT -= dt;
        }
        for (let t = dt; t > 1e-6; t -= SUB) step(Math.min(SUB, t));
        if (game.state === 'between' && (game.serveT -= dt) <= 0) nextBall();
        for (let i = 0; i < 3; i++) game.bumpT[i] = Math.max(0, game.bumpT[i] - dt);
        for (let i = 0; i < 2; i++) game.slingT[i] = Math.max(0, game.slingT[i] - dt);
        for (const p of game.pops) p.t += dt;
        game.pops = game.pops.filter(p => p.t < 0.8);
        game.msgT -= dt;
        updateHud();
    }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
const canvas = $('game'), ctx = canvas.getContext('2d'), stage = $('stage');
let view = { k: 1 }, table = null;
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 20); table = null; render(); }     // resizing clears the canvas

function line(g, pts, color, width) {
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
}
function disc(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

// everything that never changes is painted once
function paintTable() {
    table = document.createElement('canvas');
    table.width = canvas.width; table.height = canvas.height;
    const g = table.getContext('2d');
    g.scale(view.k, view.k);
    g.fillStyle = '#3e1a10';
    g.fillRect(0, 0, W, H);
    const field = new Path2D(`M12,700 V195 A189,189 0 0 1 390,195 V700 Z`);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b1440'); sky.addColorStop(0.55, '#24408a'); sky.addColorStop(1, '#15285e');
    g.save();
    g.clip(field);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) disc(g, (i * 97) % 390, (i * 61) % 470, 0.7 + (i % 3) * 0.5, 'rgba(255,255,255,0.5)');
    // snowy hills and firs
    disc(g, 90, 760, 230, 'rgba(225,238,255,0.20)');
    disc(g, 290, 780, 240, 'rgba(225,238,255,0.16)');
    for (const [x, y, s] of [[80, 470, 1], [300, 462, 1.1], [225, 505, 0.8], [150, 510, 0.7]]) {
        g.fillStyle = 'rgba(18,70,60,0.75)';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, y - (46 - k * 14) * s); g.lineTo(x + (12 + k * 5) * s, y - (20 - k * 14) * s); g.lineTo(x - (12 + k * 5) * s, y - (20 - k * 14) * s); g.fill(); }
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(LANE_X, 200, 30, 500);
    g.restore();
    g.strokeStyle = '#ffd54f'; g.lineWidth = 5;
    g.stroke(field);
    line(g, [[LANE_X, 200], [LANE_X, 700]], '#ffd54f', 4);
    for (const s of [x => x, mir]) {
        line(g, [[s(44), 500], [s(44), 560], [s(112), 604]], '#eceff1', 5);
        g.fillStyle = '#c62828';
        g.beginPath(); g.moveTo(s(70), 490); g.lineTo(s(70), 550); g.lineTo(s(108), 575); g.closePath(); g.fill();
        line(g, [[s(70), 490], [s(70), 550], [s(108), 575], [s(70), 490]], '#ffffff', 3);
        g.fillStyle = '#5d4037';
        g.beginPath(); g.moveTo(s(12), 306); g.lineTo(s(24), 326); g.lineTo(s(24), 430); g.lineTo(s(12), 446); g.fill();
    }
    for (const x of [102, 158, 214, 270]) line(g, [[x, 104], [x, 138]], '#eceff1', 5);
}

function star(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.fill();
}

function render() {
    if (!table) paintTable();
    const g = ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(table, 0, 0);
    g.setTransform(view.k, 0, 0, view.k, 0, 0);
    const blink = Math.sin(game.t * 8) > 0;

    STARS.forEach((s, i) => star(g, s.x, s.y, 13, game.stars[i] ? '#ffeb3b' : 'rgba(255,255,255,0.22)'));
    GIFTS.forEach((t, i) => {
        g.fillStyle = game.gifts[i] ? '#69f0ae' : '#e53935';
        g.fillRect(17, t.y1, 9, t.y2 - t.y1 - 2);
        g.fillStyle = '#ffd54f';
        g.fillRect(17, (t.y1 + t.y2) / 2 - 3, 9, 4);
    });
    CANDLES.forEach((t, i) => {
        g.fillStyle = '#ffcdd2';
        g.fillRect(346, t.y1 + 9, 9, 15);
        if (game.candles[i]) { disc(g, 350, t.y1 + 5, 8, 'rgba(255,193,7,0.4)'); disc(g, 350, t.y1 + 5, 4, '#ffca28'); } else disc(g, 350, t.y1 + 6, 1.5, '#555');
    });
    // the sack
    disc(g, SACK.x, SACK.y, SACK.r + 5, game.multiReady && blink ? '#ffeb3b' : '#8d6e63');
    disc(g, SACK.x, SACK.y, SACK.r, '#2a130a');
    g.font = '18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!game.sackBall) g.fillText('🎁', SACK.x, SACK.y + 1);

    if (!game.balls.some(b => b.lane)) line(g, [[GATE[0], GATE[1]], [GATE[2], GATE[3]]], '#cfd8dc', 4);
    BUMPERS.forEach((p, i) => {
        const r = p.r + game.bumpT[i] * 22;
        disc(g, p.x, p.y + 3, r + 2, 'rgba(0,0,0,0.35)');
        disc(g, p.x, p.y, r, game.bumpT[i] > 0 ? '#fff9c4' : p.hue);
        g.strokeStyle = '#ffffff'; g.lineWidth = 3;
        g.beginPath(); g.arc(p.x, p.y, r * 0.72, 0, 7); g.stroke();
        disc(g, p.x - r * 0.35, p.y - r * 0.4, r * 0.17, 'rgba(255,255,255,0.8)');
        star(g, p.x, p.y, r * 0.42, '#ffffff');
    });
    SLINGS.forEach((s, i) => { if (game.slingT[i] > 0) line(g, [[s[0], s[1]], [s[2], s[3]]], '#ffeb3b', 6); });
    for (const f of game.flippers) {
        const x = f.x + Math.cos(f.a) * f.dir * FLIP.len, y = f.y + Math.sin(f.a) * FLIP.len;
        line(g, [[f.x, f.y], [x, y]], '#7f1010', FLIP.r * 2 + 3);
        line(g, [[f.x, f.y], [x, y]], '#ffffff', FLIP.r * 2 - 1);
        line(g, [[f.x, f.y], [x, y]], '#e53935', 5);
    }
    // plunger
    const py = LANE_BALL.y + R + 2 + game.pull * 14;
    line(g, [[375, py], [375, 700]], '#b0bec5', 6);
    line(g, [[367, py], [383, py]], '#e53935', 5);
    if (game.pull > 0) { g.fillStyle = '#ffca28'; g.fillRect(393, 690 - game.pull * 120, 5, game.pull * 120); }

    for (const b of game.balls) {
        disc(g, b.x + 2, b.y + 3, R, 'rgba(0,0,0,0.35)');
        disc(g, b.x, b.y, R, '#ffffff');
        disc(g, b.x + 2, b.y + 2, R * 0.6, 'rgba(144,190,230,0.5)');
    }
    g.fillStyle = '#ffeb3b';
    g.font = '600 15px Fredoka, sans-serif';
    for (const p of game.pops) { g.globalAlpha = 1 - p.t / 0.8; g.fillText(p.text, p.x, p.y - p.t * 30); }
    g.globalAlpha = 1;
    if (game.saveT > 0 && game.state === 'play') { g.fillStyle = blink ? '#80d8ff' : '#4fa3d1'; g.font = '600 12px Fredoka, sans-serif'; g.fillText('Rettig aa', MID, 686); }
    if (game.msgT > 0) {
        g.font = '700 21px Fredoka, sans-serif';
        g.lineWidth = 5; g.strokeStyle = 'rgba(5,10,30,0.85)'; g.lineJoin = 'round';
        g.strokeText(game.msg, MID, 462);
        g.fillStyle = '#fff'; g.fillText(game.msg, MID, 462);
    }
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudBall').textContent = `${game.ball}/${BALLS}${game.extra ? ' +1' : ''}`;
    $('hudMult').textContent = `×${game.mult}`;
    $('hudBest').textContent = fmt(Math.max(game.best, game.score));
}

// ---------------------------------------------------------------------------
// Input: the left and right half of the table move the flippers; while the ball waits, holding pulls the plunger
// ---------------------------------------------------------------------------
const held = { left: new Set(), right: new Set(), plunge: new Set() };
function press(name, id, on) {
    const set = held[name], was = set.size > 0;
    if (on) set.add(id); else set.delete(id);
    input[name] = set.size > 0;
    if (on && !was && name !== 'plunge' && game.state === 'play') Sound.note(180, 0, 0.04, 0.05, 'square');
}
function release(id) { for (const k of Object.keys(held)) if (held[k].has(id)) press(k, id, false); }
function releaseAll() { for (const k of Object.keys(held)) { held[k].clear(); input[k] = false; } }

stage.addEventListener('pointerdown', e => {
    if (game.state !== 'play' || e.target.closest('.overlay')) return;
    e.preventDefault();
    stage.setPointerCapture?.(e.pointerId);
    if (waiting()) press('plunge', e.pointerId, true);
    const r = canvas.getBoundingClientRect();
    press(e.clientX < r.left + r.width * (MID / W) ? 'left' : 'right', e.pointerId, true);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(ev, e => release(e.pointerId));
stage.addEventListener('contextmenu', e => e.preventDefault());

const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', y: 'left', Y: 'left', ArrowRight: 'right', d: 'right', D: 'right', m: '', ' ': 'plunge', ArrowDown: 'plunge', Enter: 'plunge' };
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { setPause(game.state !== 'pause'); return; }
    if (e.key === 'Enter' && game.state === 'title') { e.preventDefault(); newGame(); return; }
    const k = KEYMAP[e.key];
    if (!k || (game.state !== 'play' && game.state !== 'between')) return;
    e.preventDefault();
    if (!e.repeat) press(k, 'key' + e.key, true);
});
document.addEventListener('keyup', e => release('key' + e.key));

let resumeState = 'play';
function setPause(on) {
    if (on && (game.state === 'play' || game.state === 'between')) {
        resumeState = game.state;
        releaseAll();
        game.pulling = false;
        game.pull = 0;
        game.state = 'pause';
        showOverlay($('pauseOverlay'));
    } else if (!on && game.state === 'pause') { game.state = resumeState; showOverlay(null); }
}

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPause(false));
$('pauseBtn').addEventListener('click', () => setPause(game.state !== 'pause'));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
if (Kit.isTouch()) $('hint').textContent = 'Lingg oder rächts tippe = Flipper · hebe und loslah = Abschuss';

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
Kit.init();
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
