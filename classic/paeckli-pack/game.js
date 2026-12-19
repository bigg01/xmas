// Päckli-Pack – falling-blocks puzzle: pack the present pieces into full rows, which are loaded onto the sleigh.
// 10×20 board, 7-bag randomizer, hold, 3-piece preview, ghost, lock delay. Gold star cells give a bonus when cleared.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const COLS = 10, ROWS = 20, C = 30;
const BX = 12, BY = 12;                    // board origin in virtual px
const PX = BX + COLS * C + 14;             // side panel x
const W = PX + 96, H = BY * 2 + ROWS * C;
const DAS = 0.16, ARR = 0.045;             // auto-shift delay / repeat
const LOCK = 0.5, LOCK_RESETS = 15;
const CLEAR_TIME = 0.32;
const STAR_CHANCE = 0.16;

// present colours: [box, ribbon]
const COLORS = [null,
    ['#d32f2f', '#ffd54f'], ['#2e7d32', '#ffffff'], ['#1565c0', '#ffd54f'], ['#6a1b9a', '#f8bbd0'],
    ['#ef6c00', '#ffffff'], ['#00838f', '#ffe082'], ['#ad1457', '#ffffff'],
];
const SHAPES = [
    ['....', 'XXXX', '....', '....'],
    ['XX', 'XX'],
    ['.X.', 'XXX', '...'],
    ['.XX', 'XX.', '...'],
    ['XX.', '.XX', '...'],
    ['X..', 'XXX', '...'],
    ['..X', 'XXX', '...'],
].map(s => s.map(r => [...r].map(ch => (ch === 'X' ? 1 : 0))));
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];
const CLEAR_NAMES = ['', 'Eis!', 'Zwöi!', 'Drü!', 'Vierer-Pack! 🎁'];
const CLEAR_POINTS = [0, 100, 300, 500, 800];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1, scale: 1 };

const input = { left: false, right: false, down: false };
const game = {
    state: 'title',            // title | play | pause | over
    board: [], piece: null, hold: null, canHold: true, queue: [], bag: [],
    score: 0, lines: 0, level: 1, combo: -1, b2b: false,
    fall: 0, lockT: 0, lockResets: 0,
    clearing: null,            // { rows, t }
    das: { dir: 0, t: 0, rep: 0 },
    best: store.get('paeckliPack.best', 0),
    particles: [], popups: [], shake: 0, time: 0, overT: 0,
    flakes: Array.from({ length: 50 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: rand(0.6, 2), v: rand(10, 28) })),
};

const gravity = lvl => Math.max(0.018, Math.pow(0.8 - (lvl - 1) * 0.007, lvl - 1));
const emptyRow = () => Array(COLS).fill(0);

// cells are 0 or { c: colour 1..7, star: bool }
function newPiece(type) {
    const m = SHAPES[type].map(r => r.map(v => (v ? { c: type + 1, star: false } : 0)));
    if (Math.random() < STAR_CHANCE) {
        const cells = m.flat().filter(Boolean);
        cells[Math.floor(Math.random() * cells.length)].star = true;
    }
    return { type, m, x: Math.floor((COLS - m[0].length) / 2), y: type === 0 ? -1 : 0 };
}

function nextType() {
    if (!game.bag.length) {
        game.bag = [0, 1, 2, 3, 4, 5, 6];
        for (let i = 6; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [game.bag[i], game.bag[j]] = [game.bag[j], game.bag[i]]; }
    }
    return newPiece(game.bag.pop());
}

function fits(m, x, y) {
    for (let r = 0; r < m.length; r++) for (let c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        const bx = x + c, by = y + r;
        if (bx < 0 || bx >= COLS || by >= ROWS) return false;
        if (by >= 0 && game.board[by][bx]) return false;
    }
    return true;
}

const rotated = (m, dir) => m[0].map((_, i) => (dir > 0 ? m.map(r => r[i]).reverse() : m.map(r => r[r.length - 1 - i])));
const grounded = () => !fits(game.piece.m, game.piece.x, game.piece.y + 1);

function touched() {
    // a successful move while resting on the stack buys more time, a limited number of times
    if (grounded() && game.lockResets < LOCK_RESETS) { game.lockT = 0; game.lockResets++; }
}

function move(dx) {
    const p = game.piece;
    if (!p || !fits(p.m, p.x + dx, p.y)) return false;
    p.x += dx;
    touched();
    Sound.note(300, 0, 0.03, 0.03, 'square');
    return true;
}

function rotate(dir) {
    const p = game.piece;
    if (!p || p.type === 1) return;
    const m = rotated(p.m, dir);
    for (const [kx, ky] of KICKS) {
        if (fits(m, p.x + kx, p.y + ky)) {
            p.m = m; p.x += kx; p.y += ky;
            touched();
            Sound.note(620, 0, 0.05, 0.05, 'triangle');
            return;
        }
    }
}

function softStep() {
    const p = game.piece;
    if (!p || !fits(p.m, p.x, p.y + 1)) return false;
    p.y++;
    game.score += 1;
    return true;
}

function hardDrop() {
    const p = game.piece;
    if (!p) return;
    let n = 0;
    while (fits(p.m, p.x, p.y + 1)) { p.y++; n++; }
    game.score += n * 2;
    game.shake = 0.12;
    Sound.noise(0.12, 0.12, 700);
    lock();
}

function holdPiece() {
    if (!game.piece || !game.canHold) return;
    const t = game.piece.type;
    if (game.hold === null) { game.hold = t; spawn(); } else { const h = game.hold; game.hold = t; spawn(newPiece(h)); }
    game.canHold = false;
    Sound.bell(523, 0, 0.15, 0.06);
}

function spawn(piece) {
    game.piece = piece || game.queue.shift();
    if (!piece) game.queue.push(nextType());
    game.fall = 0; game.lockT = 0; game.lockResets = 0;
    if (!fits(game.piece.m, game.piece.x, game.piece.y)) {
        // try one row higher before giving up
        if (fits(game.piece.m, game.piece.x, game.piece.y - 1)) game.piece.y--;
        else gameOver();
    }
}

function lock() {
    const p = game.piece;
    let above = true;
    p.m.forEach((row, r) => row.forEach((v, c) => {
        if (!v) return;
        const y = p.y + r;
        if (y >= 0) { game.board[y][p.x + c] = v; above = false; }
    }));
    game.piece = null;
    game.canHold = true;
    if (above) { gameOver(); return; }
    Sound.note(180, 0, 0.08, 0.08, 'triangle');
    const rows = [];
    for (let y = 0; y < ROWS; y++) if (game.board[y].every(Boolean)) rows.push(y);
    if (rows.length) {
        game.clearing = { rows, t: 0 };
        scoreClear(rows);
    } else {
        game.combo = -1;
        spawn();
    }
    updateHud();
}

function scoreClear(rows) {
    const n = rows.length, lvl = game.level;
    let pts = CLEAR_POINTS[n] * lvl;
    const tetra = n === 4;
    if (tetra && game.b2b) { pts = Math.round(pts * 1.5); popup(BX + COLS * C / 2, BY + rows[0] * C - 30, 'Nomal es Vierer-Pack!', '#69f0ae'); }
    game.b2b = tetra ? true : false;
    game.combo++;
    if (game.combo > 0) pts += 50 * game.combo * lvl;
    let stars = 0;
    for (const y of rows) for (const v of game.board[y]) if (v.star) stars++;
    if (stars) pts += 250 * stars * lvl;
    game.score += pts;
    game.lines += n;
    const midY = BY + (rows[0] + rows[n - 1] + 1) / 2 * C;
    popup(BX + COLS * C / 2, midY, `${CLEAR_NAMES[n]} +${fmt(pts)}`, tetra ? '#ffd54f' : '#ffffff');
    if (game.combo > 0) popup(BX + COLS * C / 2, midY + 24, `Kombi ×${game.combo}`, '#b3e5fc');
    if (stars) popup(BX + COLS * C / 2, midY - 24, `⭐ Stärn-Bonus ×${stars}`, '#ffd54f');
    for (const y of rows) for (let x = 0; x < COLS; x++) {
        const v = game.board[y][x];
        burst(BX + x * C + C / 2, BY + y * C + C / 2, v.star ? 10 : 3, v.star ? '#ffd54f' : COLORS[v.c][1]);
    }
    if (tetra) { Sound.jingle(); vibrate([20, 30, 40]); game.shake = 0.3; }
    else { Sound.chime([784, 988, 1175, 1568].slice(0, n + 1)); vibrate(20); }
    if (stars) Sound.bell(1568, 0.15, 0.4, 0.12);
    const newLevel = 1 + Math.floor(game.lines / 10);
    if (newLevel > game.level) {
        game.level = newLevel;
        popup(BX + COLS * C / 2, BY + 6 * C, `Level ${newLevel}! 🎄`, '#69f0ae');
        Sound.chime([1046.5, 1318.5, 1568, 2093]);
    }
}

function finishClear() {
    const rows = game.clearing.rows;
    game.board = game.board.filter((_, y) => !rows.includes(y));
    while (game.board.length < ROWS) game.board.unshift(emptyRow());
    game.clearing = null;
    spawn();
}

function gameOver() {
    if (game.state === 'over') return;
    game.state = 'over';
    game.overT = 0;
    game.piece = null;
    Sound.noise(0.5, 0.2, 800);
    Sound.sad();
    vibrate([40, 30, 80]);
    const s = game.score;
    const record = s > 0 && s > game.best;
    if (record) { game.best = s; store.set('paeckliPack.best', s); }
    updateHud();
    setTimeout(() => {
        $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'De Schlitte isch voll!';
        $('overScore').textContent = `${fmt(s)} Pünkt`;
        $('overText').textContent = `${game.lines} Reihe glade · Level ${game.level}`;
        showOverlay($('overOverlay'));
        Kit.Scores.show($('overScores'), 'paeckli-pack', s, game.level);
        if (record) Sound.jingle();
    }, 1200);
}

function newGame() {
    Sound.unlock();
    Object.assign(game, {
        board: Array.from({ length: ROWS }, emptyRow), piece: null, hold: null, canHold: true, queue: [], bag: [],
        score: 0, lines: 0, level: 1, combo: -1, b2b: false, clearing: null, particles: [], popups: [], shake: 0,
    });
    game.das = { dir: 0, t: 0, rep: 0 };
    for (let i = 0; i < 3; i++) game.queue.push(nextType());
    game.state = 'play';
    spawn();
    showOverlay(null);
    updateHud();
}

function setPause(on) {
    if (on && game.state === 'play') { game.state = 'pause'; showOverlay($('pauseOverlay')); }
    else if (!on && game.state === 'pause') { game.state = 'play'; showOverlay(null); last = performance.now(); }
}

function popup(x, y, text, color) { game.popups.push({ x, y, text, color, t: 0 }); }
function burst(x, y, n, color) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(40, 160);
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: rand(0.4, 0.9), color });
    }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function press(k) {
    if (game.state !== 'play' || game.clearing) {
        if (k === 'left' || k === 'right') game.das = { dir: k === 'left' ? -1 : 1, t: 0, rep: 0 };
        return;
    }
    switch (k) {
        case 'left': case 'right': {
            const d = k === 'left' ? -1 : 1;
            move(d);
            game.das = { dir: d, t: 0, rep: 0 };
            break;
        }
        case 'rot': rotate(1); break;
        case 'rotl': rotate(-1); break;
        case 'drop': hardDrop(); break;
        case 'hold': holdPiece(); break;
        case 'down': game.fall = 0; if (softStep()) updateHud(); break;
    }
}

const KEYMAP = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'rot', x: 'rot', X: 'rot',
    z: 'rotl', Z: 'rotl', y: 'rotl', Y: 'rotl', Control: 'rotl', ' ': 'drop', c: 'hold', C: 'hold', Shift: 'hold',
    a: 'left', A: 'left', d: 'right', D: 'right', s: 'down', S: 'down', w: 'rot', W: 'rot',
};
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { setPause(game.state === 'play'); return; }
    if ((e.key === 'Enter' || e.key === ' ') && (game.state === 'title' || game.state === 'over') && !document.activeElement?.closest('form')) {
        e.preventDefault();
        if (game.state === 'title' || game.overT > 1.2) newGame();
        return;
    }
    const k = KEYMAP[e.key];
    if (!k) return;
    e.preventDefault();
    if (k in input) { if (input[k]) return; input[k] = true; }
    else if (e.repeat) return;
    press(k);
});
document.addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k in input) input[k] = false; });
Kit.bindControls(input, press);

// Gestures on the board: drag sideways = move, drag down = soft drop, tap = rotate, fast flick down = hard drop
let gesture = null;
stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.overlay') || game.state !== 'play') return;
    gesture = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), moved: false, steps: 0 };
});
stage.addEventListener('pointermove', e => {
    if (!gesture || e.pointerId !== gesture.id || game.state !== 'play' || game.clearing) return;
    const cell = C * view.scale * 0.9;
    while (e.clientX - gesture.lx >= cell) { move(1); gesture.lx += cell; gesture.moved = true; }
    while (gesture.lx - e.clientX >= cell) { move(-1); gesture.lx -= cell; gesture.moved = true; }
    while (e.clientY - gesture.ly >= cell) { if (softStep()) game.fall = 0; gesture.ly += cell; gesture.moved = true; gesture.steps++; }
    if (gesture.moved) updateHud();
});
const endGesture = e => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture;
    gesture = null;
    if (game.state !== 'play' || game.clearing) return;
    const dt = performance.now() - g.t0, dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (dy > C * view.scale * 2 && dt < 260 && dy > Math.abs(dx) * 1.5) hardDrop();
    else if (!g.moved && dt < 300 && Math.hypot(dx, dy) < 12) rotate(1);
};
stage.addEventListener('pointerup', endGesture);
stage.addEventListener('pointercancel', () => { gesture = null; });

// ---------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    for (const f of game.flakes) { f.y += f.v * dt; if (f.y > H) { f.y = -4; f.x = Math.random() * W; } }
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1.2);
    game.shake = Math.max(0, game.shake - dt);
    if (game.state === 'over') { game.overT += dt; return; }
    if (game.state !== 'play') return;

    if (game.clearing) {
        game.clearing.t += dt;
        if (game.clearing.t >= CLEAR_TIME) finishClear();
        return;
    }
    const p = game.piece;
    if (!p) return;

    // auto-shift while a direction is held
    const d = game.das;
    if (d.dir && !(d.dir < 0 ? input.left : input.right)) {
        d.dir = input.left ? -1 : input.right ? 1 : 0;
        d.t = 0; d.rep = 0;
    }
    if (d.dir) {
        d.t += dt;
        if (d.t >= DAS) {
            d.rep += dt;
            while (d.rep >= ARR) { d.rep -= ARR; if (!move(d.dir)) { d.rep = 0; break; } }
        }
    }

    // gravity (faster while soft dropping)
    const g = gravity(game.level);
    const interval = input.down ? Math.min(g, 0.035) : g;
    if (!grounded()) {
        game.fall += dt;
        while (game.fall >= interval) {
            game.fall -= interval;
            if (input.down) { if (!softStep()) break; } else if (fits(p.m, p.x, p.y + 1)) p.y++;
            if (grounded()) { game.fall = 0; break; }
        }
        if (input.down) updateHud();
    } else {
        game.lockT += dt;
        if (game.lockT >= LOCK) lock();
    }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 12); }

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawStar(cx, cy, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
}

// one present cell: box with ribbon cross, a bow on star cells
function drawCell(x, y, cell, s = C, alpha = 1, grey = false) {
    const [box, ribbon] = grey ? ['#546e7a', '#90a4ae'] : COLORS[cell.c];
    ctx.globalAlpha = alpha;
    roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.16);
    ctx.fillStyle = box;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + 3, y + 2, s - 6, s * 0.14);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + 3, y + s - 2 - s * 0.14, s - 6, s * 0.12);
    ctx.fillStyle = ribbon;
    const rw = Math.max(2, s * 0.16);
    ctx.fillRect(x + s / 2 - rw / 2, y + 1, rw, s - 2);
    ctx.fillRect(x + 1, y + s / 2 - rw / 2, s - 2, rw);
    if (cell.star && !grey) {
        const tw = 0.85 + Math.sin(game.time * 6 + x) * 0.15;
        ctx.fillStyle = 'rgba(255,213,79,0.35)';
        ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.42, 0, Math.PI * 2); ctx.fill();
        drawStar(x + s / 2, y + s / 2, s * 0.36 * tw, '#ffd54f');
    }
    ctx.globalAlpha = 1;
}

// small preview of a piece matrix (cells as on the board) centred on cx, cy
function drawMini(m, cx, cy, s, alpha = 1) {
    let minR = 9, maxR = -1, minC = 9, maxC = -1;
    m.forEach((row, r) => row.forEach((v, c) => { if (v) { minR = Math.min(minR, r); maxR = Math.max(maxR, r); minC = Math.min(minC, c); maxC = Math.max(maxC, c); } }));
    const w = (maxC - minC + 1) * s, h = (maxR - minR + 1) * s;
    m.forEach((row, r) => row.forEach((v, c) => { if (v) drawCell(cx - w / 2 + (c - minC) * s, cy - h / 2 + (r - minR) * s, v, s, alpha); }));
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b1538');
    sky.addColorStop(1, '#1d3270');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (const f of game.flakes) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }

    ctx.save();
    if (game.shake > 0) ctx.translate(rand(-3, 3) * game.shake * 8, rand(-3, 3) * game.shake * 8);

    // board: a wooden sleigh bed
    const bw = COLS * C, bh = ROWS * C;
    ctx.fillStyle = 'rgba(6, 12, 30, 0.78)';
    roundRect(BX - 4, BY - 4, bw + 8, bh + 8, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) { ctx.moveTo(BX + x * C + 0.5, BY); ctx.lineTo(BX + x * C + 0.5, BY + bh); }
    for (let y = 1; y < ROWS; y++) { ctx.moveTo(BX, BY + y * C + 0.5); ctx.lineTo(BX + bw, BY + y * C + 0.5); }
    ctx.stroke();
    // danger glow when the stack gets high
    let top = ROWS;
    for (let y = 0; y < ROWS && game.board.length; y++) if (game.board[y].some(Boolean)) { top = y; break; }
    const danger = top < 5 && game.state === 'play';
    ctx.strokeStyle = danger ? `rgba(255,82,82,${0.55 + Math.sin(game.time * 8) * 0.35})` : '#8d6e63';
    ctx.lineWidth = 4;
    roundRect(BX - 4, BY - 4, bw + 8, bh + 8, 8);
    ctx.stroke();

    // settled cells
    const greyRows = game.state === 'over' ? Math.min(ROWS, Math.floor(game.overT * 30)) : 0;
    game.board.forEach((row, y) => row.forEach((v, x) => {
        if (!v) return;
        const flashing = game.clearing && game.clearing.rows.includes(y);
        if (flashing) {
            const t = game.clearing.t / CLEAR_TIME;
            drawCell(BX + x * C, BY + y * C, v, C, 1 - t);
            ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - t)})`;
            ctx.fillRect(BX + x * C, BY + y * C, C, C);
        } else drawCell(BX + x * C, BY + y * C, v, C, 1, ROWS - 1 - y < greyRows);
    }));

    // ghost + falling piece
    const p = game.piece;
    if (p && game.state !== 'over') {
        let gy = p.y;
        while (fits(p.m, p.x, gy + 1)) gy++;
        p.m.forEach((row, r) => row.forEach((v, c) => {
            if (!v || gy + r < 0) return;
            ctx.strokeStyle = COLORS[v.c][0];
            ctx.globalAlpha = 0.9;
            ctx.lineWidth = 2;
            roundRect(BX + (p.x + c) * C + 3, BY + (gy + r) * C + 3, C - 6, C - 6, 5);
            ctx.stroke();
            ctx.globalAlpha = 0.12;
            ctx.fillStyle = COLORS[v.c][0];
            ctx.fill();
            ctx.globalAlpha = 1;
        }));
        const lockFade = grounded() ? 1 - 0.35 * (game.lockT / LOCK) : 1;
        p.m.forEach((row, r) => row.forEach((v, c) => {
            if (v && p.y + r >= 0) drawCell(BX + (p.x + c) * C, BY + (p.y + r) * C, v, C, lockFade);
        }));
    }

    for (const q of game.particles) {
        ctx.globalAlpha = 1 - q.t / q.life;
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // side panel
    ctx.textAlign = 'center';
    const pcx = PX + 41;
    const box = (y, h, label) => {
        ctx.fillStyle = 'rgba(6, 12, 30, 0.7)';
        roundRect(PX, y, 82, h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,213,79,0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#90a4ae';
        ctx.font = '600 11px Fredoka, sans-serif';
        ctx.fillText(label, pcx, y + 15);
    };
    box(BY - 4, 78, 'BHALTE');
    if (game.hold !== null) drawMini(SHAPES[game.hold].map(r => r.map(v => (v ? { c: game.hold + 1 } : 0))), pcx, BY + 44, 15, game.canHold ? 1 : 0.35);
    box(BY + 84, 210, 'NÄCHSCHTI');
    game.queue.slice(0, 3).forEach((q, i) => drawMini(q.m, pcx, BY + 135 + i * 60, i ? 13 : 16));
    const stat = (y, label, value) => {
        ctx.fillStyle = '#90a4ae';
        ctx.font = '600 11px Fredoka, sans-serif';
        ctx.fillText(label, pcx, y);
        ctx.fillStyle = '#ffd54f';
        ctx.font = '700 20px Fredoka, sans-serif';
        ctx.fillText(value, pcx, y + 22);
    };
    stat(BY + 330, 'LEVEL', String(game.level));
    stat(BY + 380, 'REIHE', String(game.lines));
    stat(BY + 430, 'KOMBI', game.combo > 0 ? `×${game.combo}` : '–');
    // a little sleigh at the bottom of the panel, loaded by the cleared rows
    drawSleigh(pcx, BY + bh - 40, Math.min(1, game.lines / 40));

    // popups over the board
    for (const q of game.popups) {
        const a = Math.min(1, (1.2 - q.t) * 2);
        ctx.globalAlpha = a;
        ctx.font = '700 22px Fredoka, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.strokeText(q.text, q.x, q.y - q.t * 30);
        ctx.fillStyle = q.color;
        ctx.fillText(q.text, q.x, q.y - q.t * 30);
    }
    ctx.globalAlpha = 1;
}

function drawSleigh(cx, cy, load) {
    // presents piled on the sleigh grow with the lines cleared
    const piles = Math.round(load * 6);
    for (let i = 0; i < piles; i++) {
        const col = (i % 3), row = Math.floor(i / 3);
        drawCell(cx - 24 + col * 14, cy - 14 - row * 13, { c: 1 + (i * 3) % 7 }, 13);
    }
    ctx.fillStyle = '#c62828';
    roundRect(cx - 32, cy, 58, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(cx - 30, cy + 4, 54, 3);
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy + 26);
    ctx.lineTo(cx + 26, cy + 26);
    ctx.quadraticCurveTo(cx + 38, cy + 26, cx + 36, cy + 14);
    ctx.moveTo(cx - 22, cy + 18); ctx.lineTo(cx - 22, cy + 26);
    ctx.moveTo(cx + 14, cy + 18); ctx.lineTo(cx + 14, cy + 26);
    ctx.stroke();
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudLines').textContent = fmt(game.lines);
    $('hudLevel').textContent = game.level;
    $('hudBest').textContent = fmt(game.best);
}

// ---------------------------------------------------------------------------
$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPause(false));
$('pauseBtn').addEventListener('click', () => setPause(game.state === 'play'));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
if (Kit.isTouch()) $('hint').textContent = 'Wische = schiebe · tippe = drehe · schnäll abe = falle la';

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
Kit.init();
game.board = Array.from({ length: ROWS }, emptyRow);
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
