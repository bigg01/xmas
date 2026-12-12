// Iispalast – first-person maze in an ice palace (raycasting). Throw snowballs at snowmen, find key and exit.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 320, H = 200;
const FOV = Math.PI / 3;
const TEX = 64;

// Maps: # ice wall, B blue bricks, G garland wall, D locked door, E golden exit,
// S start, m snowman, k key, c cookie (warmth), g gift (points), . floor
const LEVELS = [
    [
        '################',
        '#S....#........#',
        '#.....#..m.....#',
        '#..c..G........#',
        '#.....###.###..#',
        '#..............#',
        '###.####.#######',
        '#......B.......#',
        '#.m....B...g...#',
        '#......B.......#',
        '#..k...B..m....#',
        '#......B.......#',
        '####.#####.###D#',
        '#..........#...#',
        '#..m...c...#.E.#',
        '################',
    ],
    [
        '####################',
        '#S.#.....#.........#',
        '#..#..m..#..c...m..#',
        '#..#.....G.........#',
        '#..###.###.#####.###',
        '#..................#',
        '#.####.#####.#####.#',
        '#.#..........B...#.#',
        '#.#.m..g.....B.k.#.#',
        '#.#..........B...#.#',
        '#.######.#####.###.#',
        '#........#....m....#',
        '####.#####.####D####',
        '#....m.....#.......#',
        '#.c........#...m...#',
        '#....##.####.......#',
        '#....#.....#.##.##.#',
        '#..m.#..g..#.#...#.#',
        '#....#.....#.#.E.#c#',
        '####################',
    ],
    [
        '####################',
        '#S..#......#.....m.#',
        '#...#..m...#.......#',
        '#.c.#......G..###..#',
        '#...###.####..#k#..#',
        '#.............#.#..#',
        '#####.#######.#.#.##',
        '#.......B...#.....m#',
        '#..m....B.g.#.######',
        '#.......B...#......#',
        '#.#####.#####.####.#',
        '#.#.....m...#....#.#',
        '#.#.........D....#.#',
        '#.#...c.....#.m..#.#',
        '#.#####D#####....#.#',
        '#.....#.#...######.#',
        '#..m..#.#.k.#....m.#',
        '#.....#.#...#.####.#',
        '#..g..#...m...#E...#',
        '####################',
    ],
];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const input = { fwd: false, back: false, turnL: false, turnR: false, strafeL: false, strafeR: false, fire: false };
const game = {
    state: 'title',            // title | play | dying | clear | over
    paused: false,
    level: 0, score: 0, hp: 100, keys: 0,
    map: [], w: 0, h: 0,
    enemies: [], items: [], shots: [],
    cooldown: 0, throwAnim: 0, hurt: 0, timer: 0, time: 0, bob: 0, levelTime: 0,
    best: store.get('iispalast.best', 0),
};
const P = { x: 1.5, y: 1.5, a: 0 };
const zbuf = new Float32Array(W);

// --------------------------------------------------------------------------
// Procedural textures and sprites
// --------------------------------------------------------------------------
function makeCanvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
}
function seeded(n) { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const ICE_TEX = makeCanvas(TEX, TEX, (g) => {
        const r = seeded(7);
        g.fillStyle = '#9fd8f5'; g.fillRect(0, 0, TEX, TEX);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
            const ox = (y % 2) * 16 + x * 32;
            g.fillStyle = `hsl(200, 70%, ${72 + r() * 14}%)`;
            g.fillRect(ox + 1, y * 16 + 1, 30, 14);
            g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(ox + 3, y * 16 + 3, 10, 2);
        }
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, 0, TEX, 3);
    });
const TEXTURES = {
    '#': ICE_TEX,
    B: makeCanvas(TEX, TEX, (g) => {
        g.fillStyle = '#2b4c8c'; g.fillRect(0, 0, TEX, TEX);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
            g.fillStyle = (x + y) % 3 ? '#3a64b0' : '#335aa0';
            g.fillRect((y % 2) * 8 + x * 16 + 1, y * 8 + 1, 14, 6);
        }
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, TEX, 4);
        for (let x = 0; x < TEX; x += 6) g.fillRect(x, 4, 3, 2 + (x % 4));
    }),
    G: makeCanvas(TEX, TEX, (g) => {
        g.drawImage(ICE_TEX, 0, 0);
        g.strokeStyle = '#2e7d32'; g.lineWidth = 6;
        g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(32, 38, 64, 14); g.stroke();
        for (const [x, y, c] of [[10, 22, '#e53935'], [32, 30, '#ffd54f'], [54, 22, '#e53935'], [21, 27, '#29b6f6'], [43, 27, '#ab47bc']]) {
            g.fillStyle = c; g.beginPath(); g.arc(x, y + 4, 4, 0, Math.PI * 2); g.fill();
        }
    }),
    D: makeCanvas(TEX, TEX, (g) => {
        g.fillStyle = '#8d1c1c'; g.fillRect(0, 0, TEX, TEX);
        g.fillStyle = '#b71c1c'; g.fillRect(6, 4, 52, 60);
        g.fillStyle = '#7f1010'; for (let x = 10; x < 58; x += 12) g.fillRect(x, 4, 2, 60);
        g.fillStyle = '#ffd54f'; g.fillRect(44, 30, 8, 10); g.fillStyle = '#212121'; g.fillRect(47, 33, 2, 5);
    }),
    E: makeCanvas(TEX, TEX, (g) => {
        const gr = g.createLinearGradient(0, 0, 0, TEX);
        gr.addColorStop(0, '#fff59d'); gr.addColorStop(1, '#f9a825');
        g.fillStyle = gr; g.fillRect(0, 0, TEX, TEX);
        g.fillStyle = '#e65100';
        g.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 16, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(32 + Math.cos(a) * r, 30 + Math.sin(a) * r); }
        g.fill();
        g.strokeStyle = '#bf7a00'; g.lineWidth = 3; g.strokeRect(4, 4, 56, 58);
    }),
};

const SPRITES = {
    m: makeCanvas(64, 64, (g) => {
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(32, 48, 15, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(32, 26, 11, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#5d4037'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(18, 42); g.lineTo(4, 30); g.moveTo(46, 42); g.lineTo(60, 30); g.stroke();
        g.fillStyle = '#212121'; g.fillRect(20, 12, 24, 4); g.fillRect(24, 1, 16, 12);
        g.fillStyle = '#c62828'; g.fillRect(24, 9, 16, 3);
        g.fillStyle = '#212121'; g.beginPath(); g.arc(27, 24, 2, 0, Math.PI * 2); g.arc(37, 24, 2, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#212121'; g.lineWidth = 2; g.beginPath(); g.moveTo(23, 19); g.lineTo(29, 21); g.moveTo(41, 19); g.lineTo(35, 21); g.stroke();
        g.fillStyle = '#ff7043'; g.beginPath(); g.moveTo(32, 27); g.lineTo(42, 29); g.lineTo(32, 30); g.fill();
        g.fillStyle = '#212121'; for (const y of [42, 50]) { g.beginPath(); g.arc(32, y, 2, 0, Math.PI * 2); g.fill(); }
    }),
    k: makeCanvas(64, 64, (g) => {
        g.fillStyle = '#ffd54f'; g.strokeStyle = '#f9a825'; g.lineWidth = 3;
        g.beginPath(); g.arc(32, 30, 9, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#0a1230'; g.beginPath(); g.arc(32, 30, 4, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd54f'; g.fillRect(30, 38, 5, 22); g.fillRect(35, 50, 7, 4); g.fillRect(35, 56, 5, 4);
    }),
    c: makeCanvas(64, 64, (g) => {
        g.fillStyle = '#8d5524';
        g.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 15, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(32 + Math.cos(a) * r, 46 + Math.sin(a) * r); }
        g.fill();
        g.fillStyle = '#fffdf5'; g.beginPath(); g.arc(32, 46, 6, 0, Math.PI * 2); g.fill();
    }),
    g: makeCanvas(64, 64, (g) => {
        g.fillStyle = '#43a047'; g.fillRect(18, 36, 28, 24);
        g.fillStyle = '#ffd54f'; g.fillRect(30, 36, 4, 24); g.fillRect(18, 45, 28, 4);
        g.beginPath(); g.ellipse(26, 33, 6, 4, -0.5, 0, Math.PI * 2); g.ellipse(38, 33, 6, 4, 0.5, 0, Math.PI * 2); g.fill();
    }),
    ball: makeCanvas(16, 16, (g) => {
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(8, 8, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(120,160,220,0.6)'; g.beginPath(); g.arc(10, 10, 3, 0, Math.PI * 2); g.fill();
    }),
    ice: makeCanvas(16, 16, (g) => {
        g.fillStyle = '#4fc3f7'; g.beginPath(); g.arc(8, 8, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e1f5fe'; g.beginPath(); g.arc(6, 6, 3, 0, Math.PI * 2); g.fill();
    }),
};

// --------------------------------------------------------------------------
function loadLevel(n) {
    const rows = LEVELS[n];
    game.h = rows.length;
    game.w = rows[0].length;
    game.map = rows.map(r => r.split(''));
    game.enemies = [];
    game.items = [];
    game.shots = [];
    game.keys = 0;
    for (let y = 0; y < game.h; y++) for (let x = 0; x < game.w; x++) {
        const t = game.map[y][x];
        if (t === 'S') { P.x = x + 0.5; P.y = y + 0.5; game.map[y][x] = '.'; }
        else if (t === 'm') { game.enemies.push({ x: x + 0.5, y: y + 0.5, hp: 2 + (n >= 2 ? 1 : 0), cool: rand(1, 2.5), flash: 0, seen: false, dead: 0 }); game.map[y][x] = '.'; }
        else if ('kcg'.includes(t)) { game.items.push({ kind: t, x: x + 0.5, y: y + 0.5 }); game.map[y][x] = '.'; }
    }
    // face the most open direction
    let best = 0;
    for (const [a, dx, dy] of [[0, 1, 0], [Math.PI / 2, 0, 1], [Math.PI, -1, 0], [-Math.PI / 2, 0, -1]]) {
        let d = 0;
        while (!isWall(Math.floor(P.x + dx * (d + 1)), Math.floor(P.y + dy * (d + 1))) && d < 20) d++;
        if (d > best) { best = d; P.a = a; }
    }
    game.levelTime = 0;
    updateHud();
}

const tile = (x, y) => (x < 0 || y < 0 || x >= game.w || y >= game.h ? '#' : game.map[y][x]);
const isWall = (x, y) => tile(x, y) !== '.';

function newGame() {
    Sound.unlock();
    Object.assign(game, { level: 0, score: 0, hp: 100 });
    startLevel();
    $('pauseBtn').style.visibility = 'visible';
}

function startLevel() {
    loadLevel(game.level);
    Object.assign(game, { state: 'play', paused: false, cooldown: 0, hurt: 0 });
    showOverlay(null);
    say(`Stock ${game.level + 1} – find de Schlüssel 🔑`);
    Sound.jingle();
}

let msgTimer = null;
function say(text) {
    const m = $('msg');
    m.textContent = text;
    m.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => m.classList.remove('show'), 2200);
}

// --------------------------------------------------------------------------
// Update
// --------------------------------------------------------------------------
function tryMove(nx, ny) {
    const r = 0.22;
    // touching doors / exit
    for (const [tx, ty] of [[Math.floor(nx + Math.sign(nx - P.x) * r), Math.floor(P.y)], [Math.floor(P.x), Math.floor(ny + Math.sign(ny - P.y) * r)]]) {
        const t = tile(tx, ty);
        if (t === 'D') {
            if (game.keys > 0) {
                game.keys--;
                game.map[ty][tx] = '.';
                say('D Tür isch offe! 🚪');
                Sound.chime([523, 659, 784]);
                updateHud();
            } else if (!game.doorHint || game.time - game.doorHint > 3) {
                game.doorHint = game.time;
                say('Verschlosse – du bruchsch en Schlüssel 🔑');
                Sound.note(180, 0, 0.15, 0.08, 'square');
            }
        } else if (t === 'E') {
            levelClear();
            return;
        }
    }
    if (!isWall(Math.floor(nx + Math.sign(nx - P.x) * r), Math.floor(P.y))) P.x = nx;
    if (!isWall(Math.floor(P.x), Math.floor(ny + Math.sign(ny - P.y) * r))) P.y = ny;
}

function lineOfSight(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.ceil(d * 6);
    for (let i = 1; i < steps; i++) {
        const t = i / steps;
        if (isWall(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false;
    }
    return true;
}

function update(dt) {
    game.time += dt;
    if (game.paused || game.state === 'title' || game.state === 'over') return;
    game.hurt = Math.max(0, game.hurt - dt);
    game.throwAnim = Math.max(0, game.throwAnim - dt);
    if (game.state === 'dying' || game.state === 'clear') {
        if ((game.timer -= dt) <= 0) {
            if (game.state === 'dying') return gameOver();
            game.level++;
            if (game.level >= LEVELS.length) return gameOver(true);
            startLevel();
        }
        return;
    }
    game.levelTime += dt;

    // Movement
    const turn = (input.turnR ? 1 : 0) - (input.turnL ? 1 : 0);
    P.a += turn * 2.6 * dt + mouseTurn;
    mouseTurn = 0;
    const fwd = (input.fwd ? 1 : 0) - (input.back ? 1 : 0);
    const side = (input.strafeR ? 1 : 0) - (input.strafeL ? 1 : 0);
    if (fwd || side) {
        const sp = 2.6 * dt;
        const ca = Math.cos(P.a), sa = Math.sin(P.a);
        tryMove(P.x + (ca * fwd - sa * side) * sp, P.y + (sa * fwd + ca * side) * sp);
        game.bob += dt * 9;
    }
    if (game.state !== 'play') return;

    // Throwing
    game.cooldown = Math.max(0, game.cooldown - dt);
    if (input.fire && game.cooldown <= 0) {
        game.cooldown = 0.45;
        game.throwAnim = 0.25;
        game.shots.push({ x: P.x + Math.cos(P.a) * 0.3, y: P.y + Math.sin(P.a) * 0.3, vx: Math.cos(P.a) * 9, vy: Math.sin(P.a) * 9, mine: true, life: 2 });
        Sound.note(500, 0, 0.12, 0.08, 'triangle', 250);
    }

    // Shots
    for (const s of game.shots) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
        if (isWall(Math.floor(s.x), Math.floor(s.y))) { s.life = 0; Sound.noise(0.08, 0.05, 3000); continue; }
        if (s.mine) {
            for (const e of game.enemies) {
                if (e.dead || Math.hypot(e.x - s.x, e.y - s.y) > 0.4) continue;
                s.life = 0;
                e.hp--;
                e.flash = 0.15;
                e.seen = true;
                if (e.hp <= 0) {
                    e.dead = 1;
                    game.score += 100;
                    Sound.noise(0.3, 0.18, 2500);
                    say('Schneemaa gschmulze! +100');
                } else Sound.note(300, 0, 0.08, 0.08, 'square');
                updateHud();
                break;
            }
        } else if (Math.hypot(P.x - s.x, P.y - s.y) < 0.35) {
            s.life = 0;
            hurt(12);
        }
    }
    game.shots = game.shots.filter(s => s.life > 0);

    // Enemies
    for (const e of game.enemies) {
        e.flash = Math.max(0, e.flash - dt);
        if (e.dead) { e.dead = Math.max(0, e.dead - dt * 1.5) || -1; continue; }
        const d = Math.hypot(P.x - e.x, P.y - e.y);
        const sees = d < 9 && lineOfSight(e.x, e.y, P.x, P.y);
        if (sees && !e.seen) { e.seen = true; e.cool = Math.max(e.cool, 0.8); }
        if (!e.seen) continue;
        if (d > 1.6 && (sees || d < 5)) {
            const sp = (0.9 + game.level * 0.15) * dt;
            const nx = e.x + (P.x - e.x) / d * sp, ny = e.y + (P.y - e.y) / d * sp;
            if (!isWall(Math.floor(nx), Math.floor(e.y))) e.x = nx;
            if (!isWall(Math.floor(e.x), Math.floor(ny))) e.y = ny;
        }
        e.cool -= dt;
        if (sees && e.cool <= 0) {
            e.cool = Math.max(0.9, 2.2 - game.level * 0.35) * rand(0.8, 1.3);
            const sp = 5.5;
            game.shots.push({ x: e.x, y: e.y, vx: (P.x - e.x) / d * sp, vy: (P.y - e.y) / d * sp, mine: false, life: 3 });
            Sound.note(220, 0, 0.1, 0.05, 'triangle');
        }
        if (d < 0.6) hurt(25 * dt);
    }
    game.enemies = game.enemies.filter(e => e.dead >= 0);

    // Items
    for (const it of game.items) {
        if (Math.hypot(it.x - P.x, it.y - P.y) > 0.5) continue;
        it.gone = true;
        if (it.kind === 'k') { game.keys++; say('Schlüssel gfunde! 🔑'); Sound.chime([784, 988, 1175, 1568]); }
        else if (it.kind === 'c') { game.hp = Math.min(100, game.hp + 30); game.score += 50; say('Mmh, es Guetzli! +30 Wärmi'); Sound.chime(); }
        else if (it.kind === 'g') { game.score += 250; say('Es Gschänkli! +250'); Sound.chime([1046, 1318, 1568]); }
        updateHud();
    }
    game.items = game.items.filter(i => !i.gone);
}

function hurt(n) {
    game.hp -= n;
    game.hurt = 0.3;
    if (n > 5) { Sound.noise(0.15, 0.15, 800); vibrate(40); }
    if (game.hp <= 0) {
        game.hp = 0;
        game.state = 'dying';
        game.timer = 1.5;
        Sound.sad();
    }
    updateHud();
}

function levelClear() {
    if (game.state !== 'play') return;
    const bonus = Math.max(0, Math.round(1500 - game.levelTime * 8)) + Math.round(game.hp) * 5;
    game.score += 500 + bonus;
    game.state = 'clear';
    game.timer = 2.2;
    say(`Stock gschafft! +${fmt(500 + bonus)}`);
    Sound.jingle();
    updateHud();
}

function gameOver(won) {
    game.state = 'over';
    $('pauseBtn').style.visibility = 'hidden';
    document.exitPointerLock?.();
    const record = game.score > game.best;
    if (record) { game.best = game.score; store.set('iispalast.best', game.score); }
    $('overTitle').textContent = won ? 'Befreit! 🎉' : 'Iigfrore! 🥶';
    $('overScore').textContent = `${fmt(game.score)} Pünkt`;
    $('overText').textContent = won ? 'Du häsch alli Stöck vom Iispalast gschafft!' : `Du bisch bis in Stock ${game.level + 1} cho.`;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'iispalast', game.score, game.level + 1);
}

// --------------------------------------------------------------------------
// Rendering (raycasting)
// --------------------------------------------------------------------------
function resize() {
    view = Kit.fitCanvas(canvas, stage, W, H, 8);
    ctx.imageSmoothingEnabled = false;
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // ceiling and floor
    const ceil = ctx.createLinearGradient(0, 0, 0, H / 2);
    ceil.addColorStop(0, '#0a1230'); ceil.addColorStop(1, '#233a7a');
    ctx.fillStyle = ceil; ctx.fillRect(0, 0, W, H / 2);
    const floor = ctx.createLinearGradient(0, H / 2, 0, H);
    floor.addColorStop(0, '#6b86b8'); floor.addColorStop(1, '#e8f1ff');
    ctx.fillStyle = floor; ctx.fillRect(0, H / 2, W, H / 2);
    if (!game.map.length) return;

    const bob = Math.sin(game.bob) * 2;
    const dirX = Math.cos(P.a), dirY = Math.sin(P.a);
    const plane = Math.tan(FOV / 2);
    const plX = -dirY * plane, plY = dirX * plane;

    for (let col = 0; col < W; col++) {
        const cam = 2 * col / W - 1;
        const rx = dirX + plX * cam, ry = dirY + plY * cam;
        let mx = Math.floor(P.x), my = Math.floor(P.y);
        const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
        let stepX, stepY, sdx, sdy;
        if (rx < 0) { stepX = -1; sdx = (P.x - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - P.x) * ddx; }
        if (ry < 0) { stepY = -1; sdy = (P.y - my) * ddy; } else { stepY = 1; sdy = (my + 1 - P.y) * ddy; }
        let side = 0, t = '.', guard = 0;
        while (guard++ < 64) {
            if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
            t = tile(mx, my);
            if (t !== '.') break;
        }
        const dist = side === 0 ? sdx - ddx : sdy - ddy;
        zbuf[col] = dist;
        const lineH = H / Math.max(dist, 0.05);
        const top = H / 2 - lineH / 2 + bob;
        let wx = side === 0 ? P.y + dist * ry : P.x + dist * rx;
        wx -= Math.floor(wx);
        let texX = Math.floor(wx * TEX);
        if ((side === 0 && rx > 0) || (side === 1 && ry < 0)) texX = TEX - texX - 1;
        ctx.drawImage(TEXTURES[t] || TEXTURES['#'], texX, 0, 1, TEX, col, top, 1, lineH);
        const shade = Math.min(0.75, dist / 14) + (side ? 0.12 : 0);
        if (shade > 0.02) { ctx.fillStyle = `rgba(5,10,40,${shade})`; ctx.fillRect(col, top, 1, lineH); }
    }

    // Sprites, far to near
    const sprites = [];
    for (const e of game.enemies) sprites.push({ x: e.x, y: e.y, img: SPRITES.m, size: 1, flash: e.flash, alpha: e.dead ? e.dead : 1, sink: e.dead ? 1 - e.dead : 0 });
    for (const it of game.items) sprites.push({ x: it.x, y: it.y, img: SPRITES[it.kind], size: 0.7, float: true });
    for (const s of game.shots) sprites.push({ x: s.x, y: s.y, img: s.mine ? SPRITES.ball : SPRITES.ice, size: 0.18, mid: true });
    for (const s of sprites) s.d = (s.x - P.x) ** 2 + (s.y - P.y) ** 2;
    sprites.sort((a, b) => b.d - a.d);
    const inv = 1 / (plX * dirY - dirX * plY);
    for (const s of sprites) {
        const sx = s.x - P.x, sy = s.y - P.y;
        const tx = inv * (dirY * sx - dirX * sy);
        const ty = inv * (-plY * sx + plX * sy);
        if (ty <= 0.1) continue;
        const screenX = (W / 2) * (1 + tx / ty);
        const full = H / ty;
        const size = full * s.size;
        const groundY = H / 2 + full / 2 + bob;
        let topY = s.mid ? H / 2 - size / 2 + bob : groundY - size + (s.sink || 0) * size;
        if (s.float) topY -= Math.sin(game.time * 3 + s.x) * full * 0.03;
        const left = screenX - size / 2;
        const img = s.img;
        ctx.globalAlpha = s.alpha ?? 1;
        const c0 = Math.max(0, Math.floor(left)), c1 = Math.min(W - 1, Math.floor(left + size));
        for (let c = c0; c <= c1; c++) {
            if (zbuf[c] < ty) continue;
            const u = Math.floor((c - left) / size * img.width);
            if (u < 0 || u >= img.width) continue;
            ctx.drawImage(img, u, 0, 1, img.height, c, topY, 1, size);
        }
        if (s.flash > 0) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff5252'; for (let c = c0; c <= c1; c++) if (zbuf[c] >= ty) ctx.fillRect(c, topY + size * 0.1, 1, size * 0.85); }
        ctx.globalAlpha = 1;
    }

    // Hand with snowball
    const hb = Math.sin(game.bob) * 3, th = game.throwAnim > 0 ? (game.throwAnim / 0.25) : 0;
    const hx = W / 2 + 40 + hb, hy = H - 18 + Math.abs(hb) - (th > 0 ? 25 * Math.sin(th * Math.PI) : 0);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(hx + 6, hy + 14, 22, 14, -0.3, 0, Math.PI * 2); ctx.fill();   // sleeve
    ctx.fillStyle = '#ffe0b2'; ctx.beginPath(); ctx.arc(hx - 6, hy, 10, 0, Math.PI * 2); ctx.fill();
    if (game.cooldown <= 0.2) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(hx - 10, hy - 8, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(120,160,220,0.5)'; ctx.beginPath(); ctx.arc(hx - 7, hy - 5, 4, 0, Math.PI * 2); ctx.fill(); }

    // crosshair
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(W / 2 - 4, H / 2, 3, 1); ctx.fillRect(W / 2 + 2, H / 2, 3, 1); ctx.fillRect(W / 2, H / 2 - 4, 1, 3); ctx.fillRect(W / 2, H / 2 + 2, 1, 3);

    drawMinimap();
    if (game.hurt > 0) { ctx.fillStyle = `rgba(100,180,255,${game.hurt})`; ctx.fillRect(0, 0, W, H); }
    if (game.state === 'dying') { ctx.fillStyle = `rgba(200,230,255,${1 - game.timer / 1.5})`; ctx.fillRect(0, 0, W, H); }
    if (game.state === 'clear') { ctx.fillStyle = `rgba(255,213,79,${1 - game.timer / 2.2})`; ctx.fillRect(0, 0, W, H); }
}

function drawMinimap() {
    const s = 2.5, ox = 4, oy = 4;
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#0a1230';
    ctx.fillRect(ox - 1, oy - 1, game.w * s + 2, game.h * s + 2);
    for (let y = 0; y < game.h; y++) for (let x = 0; x < game.w; x++) {
        const t = game.map[y][x];
        if (t === '.') continue;
        ctx.fillStyle = t === 'D' ? '#e53935' : t === 'E' ? '#ffd54f' : '#81d4fa';
        ctx.fillRect(ox + x * s, oy + y * s, s, s);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + P.x * s - 1, oy + P.y * s - 1, 2, 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(ox + P.x * s, oy + P.y * s); ctx.lineTo(ox + (P.x + Math.cos(P.a) * 1.6) * s, oy + (P.y + Math.sin(P.a) * 1.6) * s); ctx.stroke();
    ctx.globalAlpha = 1;
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudHp').textContent = Math.ceil(game.hp);
    $('hudHp').style.color = game.hp < 30 ? '#ff5252' : '';
    $('hudLevel').textContent = `${game.level + 1}/${LEVELS.length}`;
    $('hudKeys').textContent = game.keys ? '🔑'.repeat(game.keys) : '–';
}

function setPaused(on) {
    if (!['play', 'dying', 'clear'].includes(game.state)) return;
    game.paused = on;
    showOverlay(on ? $('pauseOverlay') : null);
    $('pauseBtn').textContent = on ? '▶' : '⏸';
    if (on) document.exitPointerLock?.();
}

// --------------------------------------------------------------------------
// Input
// --------------------------------------------------------------------------
const KEYS = {
    ArrowUp: 'fwd', w: 'fwd', W: 'fwd', ArrowDown: 'back', s: 'back', S: 'back',
    ArrowLeft: 'turnL', a: 'turnL', A: 'turnL', ArrowRight: 'turnR', d: 'turnR', D: 'turnR',
    q: 'strafeL', Q: 'strafeL', e: 'strafeR', E: 'strafeR', ' ': 'fire', f: 'fire', F: 'fire',
};
document.addEventListener('keydown', e => {
    const k = KEYS[e.key];
    if (k) {
        e.preventDefault();
        if (k === 'fire' && (game.state === 'title' || game.state === 'over')) return newGame();
        input[k] = true;
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused(!game.paused);
});
document.addEventListener('keyup', e => { const k = KEYS[e.key]; if (k) input[k] = false; });

// Mouse look on desktop: click the view to lock the pointer, mouse turns, click throws
let mouseTurn = 0;
canvas.addEventListener('click', () => {
    if (game.state !== 'play' || Kit.isTouch()) return;
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
});
document.addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) mouseTurn += e.movementX * 0.0035; });
document.addEventListener('mousedown', () => { if (document.pointerLockElement === canvas) input.fire = true; });
document.addEventListener('mouseup', () => { if (document.pointerLockElement === canvas) input.fire = false; });

// Touch: swipe horizontally on the view to turn
let swipe = null;
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') swipe = { x: e.clientX, id: e.pointerId }; });
canvas.addEventListener('pointermove', e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    mouseTurn += (e.clientX - swipe.x) * 0.008;
    swipe.x = e.clientX;
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { swipe = null; });

Kit.bindControls(input);
if (Kit.isTouch()) $('hint').textContent = 'Chnöpf unde zum Laufe und Schmeisse · übers Bild wüsche zum Dräie';

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('pauseBtn').addEventListener('click', () => setPaused(!game.paused));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
$('pauseBtn').style.visibility = 'hidden';
loadLevel(0);
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
