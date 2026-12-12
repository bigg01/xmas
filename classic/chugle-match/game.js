// Chugle-Match – swap Christmas baubles, three or more in a row disappear.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const N = 8, CELL = 44, OX = 4, OY = 92;
const W = OX * 2 + N * CELL, H = OY + N * CELL + 8;
const COLORS = [
    { name: 'roti', base: '#e53935', light: '#ff8a80', dark: '#8e0000' },
    { name: 'grüeni', base: '#43a047', light: '#b9f6ca', dark: '#1b5e20' },
    { name: 'blaui', base: '#1e88e5', light: '#82b1ff', dark: '#0d47a1' },
    { name: 'goldigi', base: '#fbc02d', light: '#fff59d', dark: '#c17900' },
    { name: 'violetti', base: '#8e24aa', light: '#ea80fc', dark: '#4a0072' },
    { name: 'silbrigi', base: '#b0bec5', light: '#ffffff', dark: '#546e7a' },
];
const SP_NONE = 0, SP_GLITTER = 1, SP_STAR = 2;

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const game = {
    state: 'title',             // title | idle | anim | clear | over
    level: store.get('chugleMatch.level', 1),
    score: 0,
    moves: 0,
    colors: 5,
    goals: [],                  // { color, need, got }
    grid: [],                   // grid[r][c] = gem { color, sp, x, y, pop }
    sel: null,
    combo: 0,
    lastSwap: null,
    after: null,                // callback when animation settles
    clearT: 0,
    particles: [],
    popups: [],
    time: 0,
    hintT: 0,
};

const rndColor = () => Math.floor(Math.random() * game.colors);
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

// --------------------------------------------------------------------------
// Levels
// --------------------------------------------------------------------------
function setupLevel(level) {
    game.colors = level <= 2 ? 5 : 6;
    const kinds = level <= 2 ? 2 : level <= 6 ? 3 : 4;
    const picks = shuffle([...Array(game.colors).keys()]).slice(0, kinds);
    const need = Math.min(34, 9 + level * 2 - (kinds - 2) * 3);
    game.goals = picks.map(color => ({ color, need, got: 0 }));
    game.moves = Math.max(18, 25 - Math.floor(level / 3)) + (kinds - 2) * 4;
    game.combo = 0;
    game.sel = null;
    game.particles = [];
    game.popups = [];
    fillGrid();
}

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function fillGrid() {
    do {
        game.grid = [];
        for (let r = 0; r < N; r++) {
            game.grid.push([]);
            for (let c = 0; c < N; c++) {
                let color;
                do { color = rndColor(); } while (
                    (c >= 2 && game.grid[r][c - 1].color === color && game.grid[r][c - 2].color === color) ||
                    (r >= 2 && game.grid[r - 1][c].color === color && game.grid[r - 2][c].color === color));
                game.grid[r].push({ color, sp: SP_NONE, x: c, y: r - N - 1 - Math.random() * 2, pop: 0 });
            }
        }
    } while (!findMove());
}

// --------------------------------------------------------------------------
// Matching
// --------------------------------------------------------------------------
function findRuns() {
    const runs = [];
    const g = game.grid;
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N;) {
            let e = c + 1;
            while (e < N && g[r][e] && g[r][c] && g[r][e].color === g[r][c].color) e++;
            if (g[r][c] && e - c >= 3) runs.push({ cells: Array.from({ length: e - c }, (_, i) => [r, c + i]), dir: 'h' });
            c = e;
        }
    }
    for (let c = 0; c < N; c++) {
        for (let r = 0; r < N;) {
            let e = r + 1;
            while (e < N && g[e][c] && g[r][c] && g[e][c].color === g[r][c].color) e++;
            if (g[r][c] && e - r >= 3) runs.push({ cells: Array.from({ length: e - r }, (_, i) => [r + i, c]), dir: 'v' });
            r = e;
        }
    }
    return runs;
}

function swapCells(a, b) {
    const g = game.grid;
    [g[a[0]][a[1]], g[b[0]][b[1]]] = [g[b[0]][b[1]], g[a[0]][a[1]]];
}

// Returns a valid move [a, b] or null
function findMove() {
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            for (const [dr, dc] of [[0, 1], [1, 0]]) {
                const a = [r, c], b = [r + dr, c + dc];
                if (!inside(...b)) continue;
                if (game.grid[r][c].sp === SP_STAR || game.grid[b[0]][b[1]].sp === SP_STAR) return [a, b];
                swapCells(a, b);
                const ok = findRuns().length > 0;
                swapCells(a, b);
                if (ok) return [a, b];
            }
        }
    }
    return null;
}

function trySwap(a, b) {
    if (game.state !== 'idle' || !inside(...b)) return;
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return;
    game.sel = null;
    game.hintT = 0;
    const ga = game.grid[a[0]][a[1]], gb = game.grid[b[0]][b[1]];
    swapCells(a, b);
    game.state = 'anim';
    Sound.note(500, 0, 0.06, 0.05, 'triangle');

    // A star bauble clears every bauble of the other one's colour
    if (ga.sp === SP_STAR || gb.sp === SP_STAR) {
        game.after = () => {
            game.moves--;
            game.combo = 1;
            const star = ga.sp === SP_STAR ? ga : gb, other = star === ga ? gb : ga;
            const set = new Set();
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
                const g = game.grid[r][c];
                if (g === star || g.color === other.color || (other.sp === SP_STAR)) set.add(r * N + c);
            }
            star.sp = SP_NONE;
            clearCells(set);
        };
        return;
    }
    game.after = () => {
        if (findRuns().length === 0) {
            swapCells(a, b);
            game.state = 'anim';
            game.after = () => { game.state = 'idle'; };
            Sound.note(220, 0, 0.12, 0.06, 'square');
            return;
        }
        game.moves--;
        game.combo = 0;
        game.lastSwap = [a, b];
        resolve();
    };
}

function resolve() {
    const runs = findRuns();
    if (!runs.length) {
        game.lastSwap = null;
        checkEnd();
        return;
    }
    game.combo++;
    const set = new Set();
    const keep = new Map();      // cell index -> special to create
    for (const run of runs) {
        for (const [r, c] of run.cells) set.add(r * N + c);
        if (run.cells.length >= 4) {
            // Prefer the cell the player just moved
            let pick = run.cells[Math.floor(run.cells.length / 2)];
            if (game.lastSwap) for (const s of game.lastSwap) if (run.cells.some(([r, c]) => r === s[0] && c === s[1])) pick = s;
            keep.set(pick[0] * N + pick[1], run.cells.length >= 5 ? SP_STAR : SP_GLITTER);
        }
    }
    // Crossing runs (L/T shapes) also give a glitter bauble
    const seen = new Map();
    for (const run of runs) for (const [r, c] of run.cells) seen.set(r * N + c, (seen.get(r * N + c) || 0) + 1);
    for (const [idx, n] of seen) if (n > 1 && !keep.has(idx)) keep.set(idx, SP_GLITTER);
    game.lastSwap = null;
    clearCells(set, keep);
}

function clearCells(set, keep = new Map()) {
    // Glitter baubles inside the set explode their row and column
    const queue = [...set];
    const done = new Set();
    while (queue.length) {
        const idx = queue.pop();
        if (done.has(idx)) continue;
        done.add(idx);
        const r = Math.floor(idx / N), c = idx % N;
        const g = game.grid[r][c];
        if (g && g.sp === SP_GLITTER && !keep.has(idx)) {
            for (let i = 0; i < N; i++) { queue.push(r * N + i); queue.push(i * N + c); }
            set.add(idx);
            Sound.noise(0.25, 0.12, 3000);
        }
        set.add(idx);
    }
    let cleared = 0;
    for (const idx of set) {
        const r = Math.floor(idx / N), c = idx % N;
        const g = game.grid[r][c];
        if (!g) continue;
        if (keep.has(idx)) {
            g.sp = keep.get(idx);
            continue;
        }
        g.pop = 0.001;
        cleared++;
        const goal = game.goals.find(q => q.color === g.color);
        if (goal && goal.got < goal.need) goal.got++;
        burst(OX + (c + 0.5) * CELL, OY + (r + 0.5) * CELL, COLORS[g.color].base);
    }
    const pts = cleared * 10 * game.combo;
    game.score += pts;
    if (cleared) {
        const [r, c] = [...set].map(i => [Math.floor(i / N), i % N])[0];
        game.popups.push({ x: OX + (c + 0.5) * CELL, y: OY + (r + 0.5) * CELL, text: `+${pts}`, t: 0 });
    }
    if (game.combo > 1) game.popups.push({ x: W / 2, y: OY + N * CELL / 2, text: `${game.combo}× Kombo!`, t: 0, big: true });
    const base = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
    Sound.bell(base[Math.max(0, Math.min(game.combo - 1, 7))], 0, 0.3, 0.1);
    if (game.combo > 2) vibrate(12);
    game.state = 'clear';
    game.clearT = 0.22;
    updateHud();
}

function collapse() {
    for (let c = 0; c < N; c++) {
        let write = N - 1;
        for (let r = N - 1; r >= 0; r--) {
            const g = game.grid[r][c];
            if (g && !g.pop) {
                game.grid[r][c] = null;
                game.grid[write][c] = g;
                write--;
            } else if (g) {
                game.grid[r][c] = null;
            }
        }
        for (let r = write, k = 1; r >= 0; r--, k++) {
            game.grid[r][c] = { color: rndColor(), sp: SP_NONE, x: c, y: -k, pop: 0 };
        }
    }
    game.state = 'anim';
    game.after = resolve;
}

function checkEnd() {
    const won = game.goals.every(g => g.got >= g.need);
    if (won) {
        const bonus = game.moves * 50;
        game.score += bonus;
        game.state = 'over';
        game.level++;
        store.set('chugleMatch.level', game.level);
        store.set('chugleMatch.score', game.score);
        setTimeout(() => {
            $('endTitle').textContent = `Level ${game.level - 1} gschafft! 🎉`;
            $('endScore').textContent = `${fmt(game.score)} Pünkt`;
            $('endText').textContent = game.moves ? `${game.moves} Züg übrig = ${fmt(bonus)} Bonuspünkt` : 'Grad no gschafft!';
            $('nextBtn').textContent = '▶ Wiiter';
            $('endScores').textContent = '';
            $('endScores').className = '';
            showOverlay($('endOverlay'));
            Sound.jingle();
            updateHud();
        }, 500);
        return;
    }
    if (game.moves <= 0) {
        game.state = 'over';
        setTimeout(() => {
            $('endTitle').textContent = 'Kei Züg meh 😢';
            $('endScore').textContent = `${fmt(game.score)} Pünkt`;
            $('endText').textContent = `Fasch! Level ${game.level} nomal probiere?`;
            $('nextBtn').textContent = '↻ Nomal';
            showOverlay($('endOverlay'));
            Kit.Scores.show($('endScores'), 'chugle-match', game.score, game.level);
            game.score = game.levelStart;
            Sound.sad();
        }, 500);
        return;
    }
    if (!findMove()) {
        game.popups.push({ x: W / 2, y: OY + N * CELL / 2, text: 'Neu gmischlet!', t: 0, big: true });
        for (const row of game.grid) for (const g of row) g.y -= N + 2;
        const flat = game.grid.flat();
        do {
            shuffle(flat);
            flat.forEach((g, i) => { game.grid[Math.floor(i / N)][i % N] = g; g.x = i % N; });
        } while (findRuns().length || !findMove());
        game.state = 'anim';
        game.after = () => { game.state = 'idle'; };
        return;
    }
    game.state = 'idle';
}

function burst(x, y, color) {
    for (let i = 0; i < 7; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(40, 130);
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: rand(0.3, 0.6), color: i % 3 ? color : '#ffffff' });
    }
}

// --------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    if (game.state === 'title') return;

    let moving = false;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = game.grid[r][c];
        if (!g) continue;
        if (g.pop) g.pop += dt * 5;
        const sp = 13 * dt;
        if (g.x !== c) { g.x += Math.sign(c - g.x) * Math.min(Math.abs(c - g.x), sp * 0.8); moving = true; }
        if (g.y !== r) { g.y += Math.sign(r - g.y) * Math.min(Math.abs(r - g.y), sp); moving = true; }
    }
    if (game.state === 'clear') {
        if ((game.clearT -= dt) <= 0) collapse();
        return;
    }
    if (game.state === 'anim' && !moving) {
        const f = game.after;
        game.after = null;
        game.state = 'idle';
        if (f) f();
    }
    if (game.state === 'idle') game.hintT += dt;
}

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 12); }

function drawBauble(x, y, r, color, sp, alpha = 1) {
    const col = COLORS[color];
    ctx.globalAlpha = alpha;
    // cap and loop
    ctx.fillStyle = '#cfa93a';
    ctx.fillRect(x - r * 0.28, y - r - 3, r * 0.56, 5);
    ctx.strokeStyle = '#cfa93a';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y - r - 5, 2.5, 0, Math.PI * 2); ctx.stroke();
    // ball
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, col.light);
    g.addColorStop(0.45, col.base);
    g.addColorStop(1, col.dark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    // decoration band
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.15, r * 0.92, r * 0.28, 0, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.4, r * 0.18, r * 0.11, -0.7, 0, Math.PI * 2); ctx.fill();
    if (sp === SP_GLITTER) {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 5; i++) {
            const a = game.time * 2 + i * 1.256;
            const s = 1.2 + Math.sin(game.time * 6 + i) * 0.8;
            ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r + 2, 0, Math.PI * 2); ctx.stroke();
    } else if (sp === SP_STAR) {
        ctx.fillStyle = '#fff59d';
        ctx.save(); ctx.translate(x, y); ctx.rotate(game.time);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const rr = i % 2 ? r * 0.3 : r * 0.75, a = -Math.PI / 2 + i * Math.PI / 5;
            i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
        ctx.restore();
    }
    ctx.globalAlpha = 1;
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0e1a44');
    bg.addColorStop(1, '#1a2c66');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Goals
    ctx.textAlign = 'center';
    ctx.font = '600 12px Fredoka, sans-serif';
    ctx.fillStyle = '#90a4ae';
    ctx.fillText('SAMMLE', W / 2, 18);
    const gw = 76, gx0 = W / 2 - (game.goals.length * gw) / 2;
    game.goals.forEach((q, i) => {
        const x = gx0 + i * gw + gw / 2;
        drawBauble(x - 14, 52, 15, q.color, SP_NONE);
        const done = q.got >= q.need;
        ctx.font = '700 18px Fredoka, sans-serif';
        ctx.fillStyle = done ? '#69f0ae' : '#ffffff';
        ctx.textAlign = 'left';
        ctx.fillText(done ? '✓' : String(q.need - q.got), x + 6, 59);
        ctx.textAlign = 'center';
    });

    // Board
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.roundRect(OX - 2, OY - 2, N * CELL + 4, N * CELL + 4, 10); ctx.fill();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if ((r + c) % 2) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(OX + c * CELL, OY + r * CELL, CELL, CELL); }
    }
    if (game.state === 'title') return;

    // hint after a while
    let hint = null;
    if (game.state === 'idle' && game.hintT > 6) hint = findMove();

    ctx.save();
    ctx.beginPath(); ctx.rect(OX, OY, N * CELL, N * CELL); ctx.clip();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = game.grid[r][c];
        if (!g) continue;
        const x = OX + (g.x + 0.5) * CELL, y = OY + (g.y + 0.5) * CELL + 3;
        let rad = CELL * 0.36;
        if (g.pop) rad *= Math.max(0, 1 - g.pop) * 1.3;
        if (hint && hint.some(([hr, hc]) => hr === r && hc === c)) rad *= 1 + Math.sin(game.time * 8) * 0.08;
        if (rad > 0.5) drawBauble(x, y, rad, g.color, g.sp);
    }
    ctx.restore();
    if (game.sel) {
        const [r, c] = game.sel;
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(OX + c * CELL + 2, OY + r * CELL + 2, CELL - 4, CELL - 4, 8); ctx.stroke();
    }
    for (const p of game.particles) {
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of game.popups) {
        ctx.globalAlpha = 1 - p.t;
        ctx.font = p.big ? '700 28px Fredoka, sans-serif' : '700 16px Fredoka, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.strokeText(p.text, p.x, p.y - p.t * 30);
        ctx.fillStyle = p.big ? '#ffd54f' : '#ffffff';
        ctx.fillText(p.text, p.x, p.y - p.t * 30);
    }
    ctx.globalAlpha = 1;
}

function updateHud() {
    $('hudLevel').textContent = game.level;
    $('hudMoves').textContent = game.moves;
    $('hudScore').textContent = fmt(game.score);
}

// --------------------------------------------------------------------------
// Input: swipe a bauble, or tap two neighbours
// --------------------------------------------------------------------------
let drag = null;
function cellAt(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    const c = Math.floor((x - OX) / CELL), row = Math.floor((y - OY) / CELL);
    return inside(row, c) ? [row, c] : null;
}
canvas.addEventListener('pointerdown', e => {
    if (game.state !== 'idle') return;
    const cell = cellAt(e);
    if (!cell) return;
    if (game.sel && Math.abs(game.sel[0] - cell[0]) + Math.abs(game.sel[1] - cell[1]) === 1) {
        trySwap(game.sel, cell);
        return;
    }
    game.sel = cell;
    drag = { cell, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const th = canvas.getBoundingClientRect().width / W * CELL * 0.35;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < th) return;
    const [r, c] = drag.cell;
    const to = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
    drag = null;
    trySwap([r, c], to);
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { drag = null; });

function startLevel() {
    Sound.unlock();
    game.levelStart = game.score;
    setupLevel(game.level);
    game.state = 'anim';
    game.after = () => { game.state = 'idle'; };
    game.hintT = 0;
    showOverlay(null);
    updateHud();
}
$('playBtn').addEventListener('click', () => {
    game.score = game.level > 1 ? store.get('chugleMatch.score', 0) : 0;
    startLevel();
});
$('restartBtn').addEventListener('click', () => {
    game.level = 1;
    game.score = 0;
    store.set('chugleMatch.level', 1);
    startLevel();
});
$('nextBtn').addEventListener('click', startLevel);

if (game.level > 1) {
    $('playBtn').textContent = `▶ Level ${game.level}`;
    $('restartBtn').style.display = '';
}
if (!Kit.isTouch()) $('hint').textContent = 'Zieh e Chugle mit de Muus oder klick zwei Chugle nachenand';

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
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
