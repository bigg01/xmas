// Grittibänz-Hüpfer – side-scrolling winter platformer with generated worlds.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const T = 16, ROWS = 15;
const W = 400, H = ROWS * T;
const GRAV = 1100, JUMP_V = -395, RUN = 115, ACC = 700;
const E = 0, GROUND = 1, BRICK = 2, GIFT = 3, USED = 4, ROCK = 5;
const SOLID = new Set([GROUND, BRICK, GIFT, USED, ROCK]);

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const input = { left: false, right: false, jump: false };
const game = {
    state: 'title',      // title | play | dying | clear | over
    paused: false,
    level: 1, score: 0, cookies: 0, lives: 3, time: 0, clock: 0,
    map: null, cols: 0, goalX: 0, checkpoint: 0,
    enemies: [], items: [], particles: [], popups: [], bumps: [],
    camX: 0, timer: 0,
    best: store.get('grittibaenzHuepfer.best', 0),
};
const P = { x: 0, y: 0, vx: 0, vy: 0, w: 11, h: 15, ground: false, face: 1, inv: 0, star: 0, jumpHeld: false, walkT: 0, coyote: 0 };

// --------------------------------------------------------------------------
// World generation (seeded, so a world is the same every time)
// --------------------------------------------------------------------------
function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function buildWorld(level) {
    const R = rng(level * 7919 + 13);
    const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
    const diff = Math.min(1, (level - 1) / 6);
    const cols = 150 + level * 20;
    const map = Array.from({ length: ROWS }, () => new Uint8Array(cols));
    const enemies = [], items = [];
    const ground = (x, top = 13) => { for (let y = top; y < ROWS; y++) map[y][x] = GROUND; };
    const cookieArc = (x0, n, y) => { for (let i = 0; i < n; i++) items.push({ kind: 'cookie', x: (x0 + i) * T + 8, y: (y - (i > 0 && i < n - 1 ? 1 : 0)) * T + 8 }); };

    let x = 0;
    for (; x < 12; x++) ground(x);
    let checkpoint = 0;
    while (x < cols - 22) {
        const kind = R();
        if (!checkpoint && x > cols / 2) {
            checkpoint = x + 2;
            for (let i = 0; i < 6; i++) ground(x++);
            items.push({ kind: 'flag', x: checkpoint * T, y: 12 * T });
            continue;
        }
        if (kind < 0.2) {                               // gap
            const gw = ri(2, 2 + Math.round(diff));
            for (let i = 0; i < 3; i++) ground(x++);
            if (R() < 0.6) cookieArc(x - 1, gw + 2, 9);
            x += gw;
            for (let i = 0; i < 3; i++) ground(x++);
        } else if (kind < 0.42) {                       // blocks with a gift
            const len = ri(3, 6);
            for (let i = 0; i < len + 4; i++) ground(x + i);
            const gi = ri(0, len - 1);
            for (let i = 0; i < len; i++) map[9][x + 2 + i] = i === gi ? GIFT : BRICK;
            if (R() < 0.5) map[5][x + 2 + ri(0, len - 1)] = GIFT;
            if (R() < 0.3 + diff * 0.5) enemies.push(enemy(R() < 0.25 + diff * 0.3 ? 'hedgehog' : 'snowman', x + len + 2, 12));
            x += len + 4;
        } else if (kind < 0.58) {                       // stairs up and down
            const hgt = ri(2, 4);
            for (let i = 0; i < hgt; i++) ground(x++, 13 - i);
            for (let i = 0; i < 2; i++) ground(x++, 13 - hgt + 1);
            if (R() < 0.4 + diff * 0.3) { for (let i = 0; i < ri(1, 2); i++) x++; }    // gap at the top
            for (let i = hgt - 1; i >= 0; i--) ground(x++, 13 - i);
            cookieArc(x - hgt - 1, 3, 13 - hgt - 2);
        } else if (kind < 0.72) {                       // floating platforms over a pit
            for (let i = 0; i < 2; i++) ground(x++);
            const n = ri(2, 3);
            let py = ri(10, 11);
            for (let k = 0; k < n; k++) {
                x += ri(1, 2);
                if (k) py = Math.max(8, Math.min(11, py + ri(-2, 1)));
                const pw = ri(3, 4) - (diff > 0.5 ? 1 : 0);
                for (let i = 0; i < pw; i++) map[py][x + i] = BRICK;
                items.push({ kind: 'cookie', x: (x + pw / 2) * T, y: (py - 1.5) * T });
                x += pw;
            }
            x += ri(1, 2);
            for (let i = 0; i < 2; i++) ground(x++);
        } else if (kind < 0.86) {                       // rock pillars with enemies between
            for (let i = 0; i < 12; i++) ground(x + i);
            const h1 = ri(1, 2), h2 = ri(2, 3);
            for (let y = 13 - h1; y < 13; y++) { map[y][x + 1] = ROCK; map[y][x + 2] = ROCK; }
            for (let y = 13 - h2; y < 13; y++) { map[y][x + 9] = ROCK; map[y][x + 10] = ROCK; }
            enemies.push(enemy('snowman', x + 5, 12));
            if (R() < diff) enemies.push(enemy('hedgehog', x + 7, 12));
            x += 12;
        } else {                                        // open field with enemies
            const len = ri(8, 12);
            for (let i = 0; i < len; i++) ground(x + i);
            const n = 1 + Math.round(R() * (1 + diff * 2));
            for (let i = 0; i < n; i++) enemies.push(enemy(R() < 0.2 + diff * 0.4 ? 'hedgehog' : 'snowman', x + 3 + i * 2, 12));
            cookieArc(x + 2, 4, 10);
            x += len;
        }
    }
    for (; x < cols; x++) ground(x);
    const goalX = (cols - 8) * T;
    // A little hill of rocks before the tree
    for (let i = 0; i < 4; i++) for (let y = 12 - i; y < 13; y++) map[y][cols - 16 + i] = ROCK;
    return { map, cols, goalX, enemies, items, checkpoint: checkpoint * T };
}

function enemy(kind, tx, ty) {
    return { kind, x: tx * T + 2, y: ty * T + 2, w: 12, h: 14, vx: -28, vy: 0, dead: 0, alive: true, active: false };
}

// --------------------------------------------------------------------------
function newGame() {
    Sound.unlock();
    Object.assign(game, { level: 1, score: 0, cookies: 0, lives: 3 });
    startWorld(true);
    $('pauseBtn').style.visibility = 'visible';
    Sound.jingle();
}

function startWorld(fresh) {
    const w = buildWorld(game.level);
    Object.assign(game, { map: w.map, cols: w.cols, goalX: w.goalX, enemies: w.enemies, items: w.items, particles: [], popups: [], bumps: [] });
    if (fresh) game.checkpoint = 0;
    game.flagX = w.checkpoint;
    game.clock = 240;
    game.state = 'play';
    game.paused = false;
    respawn();
    showOverlay(null);
    updateHud();
}

function respawn() {
    Object.assign(P, { x: (game.checkpoint || 2 * T) + 2, y: 11 * T, vx: 0, vy: 0, inv: 1, star: 0, ground: false, face: 1 });
    game.camX = Math.max(0, P.x - W / 3);
}

const tileAt = (tx, ty) => (tx < 0 || tx >= game.cols ? GROUND : ty < 0 ? E : ty >= ROWS ? E : game.map[ty][tx]);
const solidAt = (tx, ty) => SOLID.has(tileAt(tx, ty));

// Move a box through the tile map, axis by axis. Returns which sides hit.
function moveBox(o, dt) {
    const hit = { left: false, right: false, up: false, down: false, upTile: null };
    o.x += o.vx * dt;
    let x0 = Math.floor(o.x / T), x1 = Math.floor((o.x + o.w - 0.01) / T);
    let y0 = Math.floor(o.y / T), y1 = Math.floor((o.y + o.h - 0.01) / T);
    for (let ty = y0; ty <= y1; ty++) {
        if (o.vx > 0 && solidAt(x1, ty)) { o.x = x1 * T - o.w; hit.right = true; }
        else if (o.vx < 0 && solidAt(x0, ty)) { o.x = (x0 + 1) * T; hit.left = true; }
    }
    o.y += o.vy * dt;
    x0 = Math.floor(o.x / T); x1 = Math.floor((o.x + o.w - 0.01) / T);
    y0 = Math.floor(o.y / T); y1 = Math.floor((o.y + o.h - 0.01) / T);
    for (let tx = x0; tx <= x1; tx++) {
        if (o.vy > 0 && solidAt(tx, y1)) { o.y = y1 * T - o.h; o.vy = 0; hit.down = true; }
        else if (o.vy < 0 && solidAt(tx, y0)) {
            o.y = (y0 + 1) * T; o.vy = 0; hit.up = true;
            // the tile closest to the middle of the head gets bumped
            const mid = Math.floor((o.x + o.w / 2) / T);
            if (!hit.upTile || tx === mid) hit.upTile = [tx, y0];
        }
    }
    return hit;
}

// --------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    game.bumps = game.bumps.filter(b => (b.t += dt) < 0.15);
    if (game.paused || game.state === 'title' || game.state === 'over') return;

    if (game.state === 'dying') {
        P.vy += GRAV * dt; P.y += P.vy * dt;
        if ((game.timer -= dt) <= 0) {
            if (game.lives <= 0) return gameOver();
            startWorld(false);
        }
        return;
    }
    if (game.state === 'clear') {
        // walk into the tree, count the time bonus
        P.vx = 40; P.face = 1; P.walkT += dt;
        moveBox(P, dt);
        P.vy += GRAV * dt;
        if (game.clock > 0) {
            const n = Math.min(game.clock, dt * 120);
            game.clock -= n;
            game.score += Math.round(n * 10);
            if (Math.random() < 0.3) Sound.note(1200, 0, 0.03, 0.03, 'square');
        } else if ((game.timer -= dt) <= 0) {
            game.level++;
            game.checkpoint = 0;
            startWorld(true);
        }
        updateHud();
        return;
    }

    game.clock -= dt;
    if (game.clock <= 0) { game.clock = 0; return die(); }

    // Player movement
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) { P.vx += dir * ACC * dt; P.face = dir; } else P.vx -= Math.sign(P.vx) * Math.min(Math.abs(P.vx), ACC * 1.2 * dt);
    P.vx = Math.max(-RUN, Math.min(RUN, P.vx));
    P.coyote = P.ground ? 0.08 : Math.max(0, P.coyote - dt);
    if (input.jump && !P.jumpHeld && P.coyote > 0) {
        P.vy = JUMP_V;
        P.coyote = 0;
        Sound.note(400, 0, 0.15, 0.08, 'square', 800);
    }
    if (!input.jump && P.vy < -140) P.vy = -140;                // short hop when released early
    P.jumpHeld = input.jump;
    P.vy = Math.min(P.vy + GRAV * dt, 600);
    const hit = moveBox(P, dt);
    P.ground = hit.down;
    if (P.ground && dir) P.walkT += dt;
    if (P.x < game.camX) { P.x = game.camX; P.vx = Math.max(0, P.vx); }
    if (hit.upTile) bump(...hit.upTile);
    if (P.y > H + 20) return die();
    P.inv = Math.max(0, P.inv - dt);
    P.star = Math.max(0, P.star - dt);

    // Camera
    game.camX = Math.max(game.camX, Math.min(P.x - W * 0.4, game.cols * T - W));

    updateEnemies(dt);
    updateItems(dt);

    if (game.flagX && game.checkpoint !== game.flagX && P.x > game.flagX) {
        game.checkpoint = game.flagX;
        game.popups.push({ x: P.x, y: P.y - 10, text: 'Zwüschehalt!', t: 0 });
        Sound.chime();
    }
    if (P.x + P.w > game.goalX) {
        game.state = 'clear';
        game.timer = 1.6;
        addScore(1000, P.x, P.y - 20);
        Sound.jingle();
    }
    updateHud();
}

function bump(tx, ty) {
    const t = game.map[ty][tx];
    game.bumps.push({ tx, ty, t: 0 });
    // Bumping knocks enemies standing on the block
    for (const e of game.enemies) if (e.alive && Math.abs(e.x + e.w / 2 - (tx * T + 8)) < 12 && Math.abs(e.y + e.h - ty * T) < 3) killEnemy(e, 100);
    if (t === GIFT) {
        game.map[ty][tx] = USED;
        const r = Math.random();
        const kind = r < 0.15 ? 'star' : r < 0.25 && game.lives < 5 ? 'heart' : 'pop';
        if (kind === 'pop') { getCookie(tx * T + 8, ty * T - 8); game.items.push({ kind: 'pop', x: tx * T + 8, y: ty * T - 6, vy: -160, t: 0 }); }
        else game.items.push({ kind, x: tx * T + 8, y: ty * T - 8, vx: 45, vy: -120, moving: true });
        Sound.note(660, 0, 0.1, 0.08, 'square', 1320);
    } else if (t === BRICK) {
        Sound.note(140, 0, 0.07, 0.07, 'square');
        {
            game.map[ty][tx] = E;
            addScore(20, tx * T + 8, ty * T);
            for (let i = 0; i < 6; i++) game.particles.push({ x: tx * T + 8, y: ty * T + 8, vx: rand(-90, 90), vy: rand(-220, -80), t: 0, life: 0.8, color: '#b3e5fc', r: 3 });
        }
    }
}

function updateEnemies(dt) {
    for (const e of game.enemies) {
        if (!e.alive) { e.dead -= dt; continue; }
        if (!e.active) { if (e.x < game.camX + W + 32) e.active = true; else continue; }
        e.vy = Math.min(e.vy + GRAV * dt, 600);
        const h = moveBox(e, dt);
        if (h.left || h.right) e.vx = -e.vx;
        // Hedgehogs turn at ledges
        if (e.kind === 'hedgehog' && h.down) {
            const ahead = Math.floor((e.vx > 0 ? e.x + e.w + 1 : e.x - 1) / T);
            if (!solidAt(ahead, Math.floor((e.y + e.h + 1) / T))) e.vx = -e.vx;
        }
        if (e.y > H + 40 || e.x < game.camX - 64) { e.alive = false; e.dead = 0; continue; }
        // Touching the player
        if (!overlap(P, e)) continue;
        if (P.star > 0) { killEnemy(e, 200); continue; }
        const stomp = e.kind === 'snowman' && P.vy > 40 && P.y + P.h - e.y < 9;
        if (stomp) {
            killEnemy(e, 100);
            P.vy = input.jump ? JUMP_V * 0.95 : -220;
        } else if (P.inv <= 0) {
            return die();
        }
    }
    game.enemies = game.enemies.filter(e => e.alive || e.dead > 0);
}

function killEnemy(e, pts) {
    e.alive = false;
    e.dead = 0.5;
    addScore(pts, e.x + 6, e.y);
    for (let i = 0; i < 10; i++) game.particles.push({ x: e.x + 6, y: e.y + 7, vx: rand(-100, 100), vy: rand(-180, -40), t: 0, life: 0.6, color: e.kind === 'snowman' ? '#ffffff' : '#8d6e63', r: 2.5 });
    Sound.noise(0.15, 0.15, 2500);
    vibrate(10);
}

function updateItems(dt) {
    for (const it of game.items) {
        if (it.kind === 'pop') { it.vy += 600 * dt; it.y += it.vy * dt; it.t += dt; if (it.t > 0.5) it.gone = true; continue; }
        if (it.moving) {
            const box = { x: it.x - 6, y: it.y - 6, w: 12, h: 12, vx: it.vx, vy: it.vy };
            it.vy = Math.min(it.vy + GRAV * dt, 500);
            box.vy = it.vy;
            const h = moveBox(box, dt);
            if (h.left || h.right) it.vx = -it.vx;
            if (h.down && it.kind === 'star') it.vy = -300;
            else if (h.down) it.vy = 0;
            it.x = box.x + 6; it.y = box.y + 6;
            if (it.y > H + 20) it.gone = true;
        }
        if (it.kind === 'flag') continue;
        if (Math.abs(it.x - (P.x + P.w / 2)) < 11 && Math.abs(it.y - (P.y + P.h / 2)) < 13) {
            it.gone = true;
            if (it.kind === 'cookie') getCookie(it.x, it.y);
            else if (it.kind === 'star') { P.star = 8; addScore(500, it.x, it.y); Sound.chime([784, 988, 1175, 1568]); }
            else if (it.kind === 'heart') { game.lives++; addScore(500, it.x, it.y); Sound.chime(); }
        }
    }
    game.items = game.items.filter(i => !i.gone);
}

function getCookie(x, y) {
    game.cookies++;
    addScore(50, x, y);
    Sound.bell(1568, 0, 0.12, 0.06);
    if (game.cookies % 50 === 0) { game.lives++; game.popups.push({ x, y: y - 14, text: '+1 Läbe!', t: 0 }); Sound.chime(); }
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function addScore(n, x, y) {
    game.score += n;
    game.popups.push({ x, y, text: `+${n}`, t: 0 });
}

function die() {
    game.state = 'dying';
    game.timer = 1.8;
    game.lives--;
    P.vy = -300;
    Sound.sad();
    vibrate([60, 40, 100]);
    updateHud();
}

function gameOver() {
    game.state = 'over';
    $('pauseBtn').style.visibility = 'hidden';
    const record = game.score > game.best;
    if (record) { game.best = game.score; store.set('grittibaenzHuepfer.best', game.score); }
    $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'Fertig gspilt';
    $('overScore').textContent = `${fmt(game.score)} Pünkt`;
    $('overText').textContent = `Welt ${game.level} · ${game.cookies} Guetzli gsammlet.`;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'grittibaenz-huepfer', game.score, game.level);
}

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 10); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function drawTile(t, x, y, tx, ty) {
    if (t === GROUND) {
        const top = !solidAt(tx, ty - 1);
        ctx.fillStyle = '#6d4c41'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#5d4037'; if ((tx + ty) % 3 === 0) ctx.fillRect(x + 4, y + 6, 3, 3);
        if (top) { ctx.fillStyle = '#f4f8ff'; ctx.fillRect(x, y, T, 6); ctx.beginPath(); ctx.arc(x + 4, y + 6, 3, 0, Math.PI); ctx.arc(x + 12, y + 6, 2.5, 0, Math.PI); ctx.fill(); }
    } else if (t === BRICK) {
        ctx.fillStyle = '#81d4fa'; ctx.fillRect(x, y, T, T);
        ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
        ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x + T, y + 8); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8, y + 8); ctx.moveTo(x + 4, y + 8); ctx.lineTo(x + 4, y + T); ctx.moveTo(x + 12, y + 8); ctx.lineTo(x + 12, y + T); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + 2, y + 2, 3, 2);
    } else if (t === GIFT) {
        ctx.fillStyle = '#e53935'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#ffd54f'; ctx.fillRect(x + 6, y, 4, T); ctx.fillRect(x, y + 6, T, 4);
        const p = 1 + Math.sin(game.time * 6) * 0.3;
        ctx.beginPath(); ctx.ellipse(x + 4, y + 1, 3 * p, 2, -0.5, 0, Math.PI * 2); ctx.ellipse(x + 12, y + 1, 3 * p, 2, 0.5, 0, Math.PI * 2); ctx.fill();
    } else if (t === USED) {
        ctx.fillStyle = '#8d6e63'; ctx.fillRect(x, y, T, T);
        ctx.strokeStyle = '#5d4037'; ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    } else if (t === ROCK) {
        ctx.fillStyle = '#78909c'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#90a4ae'; ctx.fillRect(x + 2, y + 2, 6, 5);
        if (!solidAt(tx, ty - 1)) { ctx.fillStyle = '#f4f8ff'; ctx.fillRect(x, y, T, 4); }
    }
}

function drawBaenz(x, y, face, walkT) {
    ctx.save();
    ctx.translate(x + P.w / 2, y + P.h);
    ctx.scale(face, 1);
    const leg = P.ground ? Math.sin(walkT * 18) * 3 : 2;
    ctx.fillStyle = '#c8803e';
    // legs
    ctx.fillRect(-5 + leg * 0.5, -5, 4, 5); ctx.fillRect(1 - leg * 0.5, -5, 4, 5);
    // body and arms
    ctx.beginPath(); ctx.roundRect(-6, -13, 12, 9, 3); ctx.fill();
    ctx.fillRect(-9, -12 + (P.ground ? 0 : -3), 4, 3); ctx.fillRect(5, -12 + (P.ground ? 0 : -3), 4, 3);
    // head
    circle(0, -16, 5.5);
    ctx.fillStyle = '#e0a060'; circle(-1.5, -17.5, 2);
    // raisin eyes and buttons, red scarf
    ctx.fillStyle = '#3e2723'; circle(2.5, -16.5, 1); circle(-0.5, -16.5, 1); circle(0, -9, 1); circle(0, -6.5, 1);
    ctx.fillStyle = '#e53935'; ctx.fillRect(-5, -12.5, 10, 2.5); ctx.fillRect(-6, -12, 2.5, 5);
    ctx.restore();
}

function drawSnowman(e) {
    const x = e.x + 6, y = e.y + e.h;
    const sq = e.alive ? 1 : 0.4;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, sq);
    ctx.fillStyle = '#ffffff'; circle(0, -5, 6); circle(0, -12, 4.5);
    ctx.fillStyle = '#212121'; circle(e.vx > 0 ? 1.5 : -1.5, -13, 0.9);
    ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(e.vx > 0 ? 5 : -5, -11.5); ctx.lineTo(0, -11); ctx.fill();
    ctx.fillStyle = '#1e88e5'; ctx.fillRect(-4, -17, 8, 2);
    ctx.restore();
}

function drawHedgehog(e) {
    const x = e.x + 6, y = e.y + e.h;
    ctx.save(); ctx.translate(x, y); if (e.vx > 0) ctx.scale(-1, 1);
    ctx.fillStyle = '#5d4037';
    ctx.beginPath(); ctx.ellipse(0, -5, 7, 5, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e1f5fe';
    for (let i = -6; i <= 6; i += 3) { ctx.beginPath(); ctx.moveTo(i - 1.5, -6); ctx.lineTo(i, -12 + Math.abs(i) * 0.4); ctx.lineTo(i + 1.5, -6); ctx.fill(); }
    ctx.fillStyle = '#d7ccc8'; ctx.beginPath(); ctx.ellipse(-6, -3, 3, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#212121'; circle(-8.5, -3.5, 1); circle(-6, -4.5, 0.8);
    ctx.restore();
}

function drawCookie(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.scale(Math.cos(game.time * 3 + x * 0.05), 1);
    ctx.fillStyle = '#8d5524';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.6 : 6, a = -Math.PI / 2 + i * Math.PI / 5; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fffdf5'; circle(0, 0, 2.2);
    ctx.restore();
}

function drawTree(x) {
    const base = 13 * T;
    ctx.fillStyle = '#5d4037'; ctx.fillRect(x + 12, base - 14, 8, 14);
    for (let i = 0; i < 4; i++) {
        const w = 34 - i * 7, y = base - 14 - i * 18;
        ctx.fillStyle = i % 2 ? '#2e7d32' : '#1b5e20';
        ctx.beginPath(); ctx.moveTo(x + 16 - w, y); ctx.lineTo(x + 16 + w, y); ctx.lineTo(x + 16, y - 30); ctx.fill();
    }
    const colors = ['#e53935', '#ffd54f', '#29b6f6', '#ab47bc'];
    for (let i = 0; i < 12; i++) {
        ctx.fillStyle = colors[(i + Math.floor(game.time * 3)) % 4];
        circle(x + 16 + Math.sin(i * 2.3) * (26 - i * 1.6), base - 22 - i * 7, 2.5);
    }
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(x + 16 + Math.cos(a) * r, base - 98 + Math.sin(a) * r); }
    ctx.fill();
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#5c8dd6');
    sky.addColorStop(1, '#c6dcf5');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // parallax: mountains and forest
    const cx = game.camX;
    ctx.fillStyle = '#a9c4ea';
    for (let i = -1; i < 6; i++) {
        const mx = i * 140 - (cx * 0.2) % 140;
        ctx.beginPath(); ctx.moveTo(mx, 170); ctx.lineTo(mx + 70, 70); ctx.lineTo(mx + 140, 170); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(mx + 70, 70); ctx.lineTo(mx + 56, 88); ctx.lineTo(mx + 84, 88); ctx.fill();
        ctx.fillStyle = '#a9c4ea';
    }
    ctx.fillStyle = '#6f9a8a';
    for (let i = -1; i < 18; i++) {
        const tx = i * 28 - (cx * 0.5) % 28;
        ctx.beginPath(); ctx.moveTo(tx, 208); ctx.lineTo(tx + 12, 168 + (i % 3) * 8); ctx.lineTo(tx + 24, 208); ctx.fill();
    }
    // falling snow
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) {
        const sx = ((i * 73 - cx * 0.7 + Math.sin(game.time + i) * 10) % W + W) % W;
        const sy = (i * 37 + game.time * (20 + (i % 5) * 6)) % H;
        circle(sx, sy, (i % 3) * 0.5 + 0.7);
    }
    if (!game.map) return;

    ctx.save();
    ctx.translate(-Math.round(cx), 0);
    const c0 = Math.floor(cx / T), c1 = Math.min(game.cols - 1, c0 + Math.ceil(W / T) + 1);
    for (let ty = 0; ty < ROWS; ty++) for (let tx = c0; tx <= c1; tx++) {
        const t = game.map[ty][tx];
        if (!t) continue;
        const b = game.bumps.find(b => b.tx === tx && b.ty === ty);
        drawTile(t, tx * T, ty * T - (b ? Math.sin(b.t / 0.15 * Math.PI) * 5 : 0), tx, ty);
    }
    drawTree(game.goalX);
    for (const it of game.items) {
        if (it.x < cx - 20 || it.x > cx + W + 20) continue;
        if (it.kind === 'cookie' || it.kind === 'pop') drawCookie(it.x, it.y);
        else if (it.kind === 'star') { ctx.fillStyle = '#ffd54f'; ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(game.time * 5); ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3 : 7, a = i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.restore(); }
        else if (it.kind === 'heart') { ctx.font = '13px serif'; ctx.textAlign = 'center'; ctx.fillText('❤️', it.x, it.y + 5); }
        else if (it.kind === 'flag') {
            ctx.fillStyle = '#eeeeee'; ctx.fillRect(it.x, it.y - 24, 2, 40);
            ctx.fillStyle = game.checkpoint === game.flagX ? '#43a047' : '#e53935';
            ctx.beginPath(); ctx.moveTo(it.x + 2, it.y - 24); ctx.lineTo(it.x + 16, it.y - 19); ctx.lineTo(it.x + 2, it.y - 14); ctx.fill();
        }
    }
    for (const e of game.enemies) {
        if (e.x < cx - 20 || e.x > cx + W + 20) continue;
        if (!e.alive) ctx.globalAlpha = Math.max(0, e.dead * 2);
        e.kind === 'snowman' ? drawSnowman(e) : drawHedgehog(e);
        ctx.globalAlpha = 1;
    }
    if (game.state !== 'title') {
        const blink = P.inv > 0 && Math.floor(game.time * 12) % 2;
        if (!blink) {
            if (P.star > 0) { ctx.fillStyle = `hsla(${game.time * 400 % 360},90%,60%,0.45)`; circle(P.x + P.w / 2, P.y + P.h / 2, 13); }
            drawBaenz(P.x, P.y, P.face, P.walkT);
        }
    }
    for (const p of game.particles) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = '700 10px Fredoka, sans-serif';
    for (const p of game.popups) { ctx.globalAlpha = 1 - p.t; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2.5; ctx.strokeText(p.text, p.x, p.y - p.t * 20); ctx.fillText(p.text, p.x, p.y - p.t * 20); }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (game.state === 'clear') {
        ctx.textAlign = 'center';
        ctx.font = '700 22px Fredoka, sans-serif';
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#b71c1c'; ctx.lineWidth = 4;
        ctx.strokeText(`Welt ${game.level} gschafft! 🎄`, W / 2, 60);
        ctx.fillText(`Welt ${game.level} gschafft! 🎄`, W / 2, 60);
    }
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudCookies').textContent = game.cookies;
    $('hudLevel').textContent = game.level;
    $('hudTime').textContent = Math.ceil(game.clock);
    $('hudLives').textContent = game.lives > 3 ? `❤️×${game.lives}` : '❤️'.repeat(Math.max(0, game.lives)) || '–';
}

function setPaused(on) {
    if (!['play', 'dying', 'clear'].includes(game.state)) return;
    game.paused = on;
    showOverlay(on ? $('pauseOverlay') : null);
    $('pauseBtn').textContent = on ? '▶' : '⏸';
}

// --------------------------------------------------------------------------
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump' };
document.addEventListener('keydown', e => {
    const k = KEYS[e.key];
    if (k) {
        e.preventDefault();
        if (k === 'jump' && (game.state === 'title' || game.state === 'over')) return newGame();
        input[k] = true;
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused(!game.paused);
});
document.addEventListener('keyup', e => { const k = KEYS[e.key]; if (k) input[k] = false; });
Kit.bindControls(input);
if (Kit.isTouch()) $('hint').textContent = 'Mit de Chnöpf unde spile – lang drucke = höcher gumpe';

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('pauseBtn').addEventListener('click', () => setPaused(!game.paused));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
$('pauseBtn').style.visibility = 'hidden';
{ const w = buildWorld(1); Object.assign(game, { map: w.map, cols: w.cols, goalX: w.goalX, enemies: w.enemies, items: w.items }); }
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
