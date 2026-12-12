// Schneeballschlacht – a Christmas fixed-shooter.
// The Christchindli throws snowballs at a marching formation of snow goblins,
// gingerbread men and star ghosts, hiding behind snow forts.
'use strict';

// Virtual playfield (scaled to fit the screen)
const W = 360;
const H = 540;
const PLAYER_Y = 498;
const GROUND_Y = 520;
const FORT_Y = 418;
const FORT_CELL = 3, FORT_COLS = 14, FORT_ROWS = 9;

const ENEMY_COLS = 8, ENEMY_ROWS = 5;
const SPACING_X = 34, SPACING_Y = 30;
const ENEMY_W = 24, ENEMY_H = 22;
const ENEMY_TYPES = ['star', 'ginger', 'ginger', 'kobold', 'kobold']; // per row, top to bottom
const POINTS = { star: 30, ginger: 20, kobold: 10 };
const EXTRA_LIFE_AT = 1500;
const MAX_LIVES = 5;

// Difficulty per wave: wave 1 is gentle
const waveCfg = wave => {
    const w = wave - 1;
    return {
        stepBase: Math.max(0.32, 0.8 - w * 0.07),       // seconds between formation steps (full formation)
        startY: 70 + Math.min(w, 5) * 10,
        maxShots: Math.min(5, 2 + Math.floor(w / 2)),
        fireMin: Math.max(0.45, 1.6 - w * 0.15),
        fireMax: Math.max(0.9, 2.6 - w * 0.2),
        shotSpeed: 125 + w * 12,
        aim: Math.min(0.5, 0.1 + w * 0.06),            // chance a shot comes from the column above the player
        giftChance: Math.max(0.04, 0.09 - w * 0.01),
    };
};

// ---------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
const rand = (a, b) => a + Math.random() * (b - a);
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ---------------------------------------------------------------------------
// Sound (synthesized)
// ---------------------------------------------------------------------------
const Sound = {
    ctx: null,
    muted: store.get('schneeballschlacht.muted', store.get('chindliChase.muted', false)),
    unlock() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    },
    note(freq, start, dur, vol = 0.12, type = 'sine', slideTo) {
        if (this.muted || !this.ctx) return;
        const t = this.ctx.currentTime + start;
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
    },
    noise(dur, vol, cutoff) {
        if (this.muted || !this.ctx) return;
        const rate = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, Math.floor(rate * dur), rate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
        const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        f.type = 'lowpass';
        f.frequency.value = cutoff;
        g.gain.value = vol;
        src.buffer = buf;
        src.connect(f).connect(g).connect(this.ctx.destination);
        src.start();
    },
    bell(f, start, dur, vol = 0.12) { this.note(f, start, dur, vol); this.note(f * 2.01, start, dur * 0.6, vol * 0.3); },
    throw() { this.note(700, 0, 0.09, 0.05, 'triangle', 1200); },
    hit() { this.noise(0.18, 0.18, 2500); this.note(1318.5, 0, 0.08, 0.05, 'triangle'); },
    march(i) { this.note([196, 174.6, 164.8, 146.8][i % 4], 0, 0.08, 0.06, 'square'); },
    playerHit() { this.noise(0.5, 0.3, 1200); [523.25, 392, 311].forEach((f, i) => this.note(f, i * 0.12, 0.2, 0.1, 'triangle')); },
    gift() { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.bell(f, i * 0.06, 0.25, 0.1)); },
    reindeer() { this.bell(1568, 0, 0.15, 0.05); this.bell(2093, 0.12, 0.15, 0.05); },
    // "Jingle Bells" (traditional, public domain) – opening phrase
    wave() {
        const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
        let t = 0;
        for (const [f, d] of [[E, .15], [E, .15], [E, .3], [E, .15], [E, .15], [E, .3], [E, .15], [G, .15], [C, .2], [D, .1], [E, .45]]) {
            this.bell(f, t, d + 0.15);
            t += d;
        }
    },
    toggle() {
        this.muted = !this.muted;
        store.set('schneeballschlacht.muted', this.muted);
        $('muteBtn').textContent = this.muted ? '🔇' : '🔊';
    },
};
const vibrate = ms => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } };

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const game = {
    state: 'title',       // title | ready | play | dying | wavebreak | over
    paused: false,
    timer: 0,
    time: 0,
    wave: 1,
    score: 0,
    best: store.get('schneeballschlacht.best', 0),
    lives: 3,
    extraGiven: false,
    shake: 0,
};

const player = { x: W / 2, w: 34, h: 26, cooldown: 0, triple: 0, shield: false, invuln: 0 };
let enemies = [];      // { row, col, type, alive }
const formation = { x: 0, y: 0, dir: 1, stepTimer: 0, frame: 0, steps: 0 };
let shots = [];        // player snowballs { x, y, vx }
let icicles = [];      // enemy shots { x, y, vy }
let gifts = [];        // { x, y, kind }
let forts = [];        // { x, y, cells: Uint8Array }
let particles = [];
let popups = [];
let reindeer = null;   // { x, y, vx, points }
let reindeerTimer = 0;
let fireTimer = 0;
let cfg = waveCfg(1);

function newGame() {
    Sound.unlock();
    game.wave = 1;
    game.score = 0;
    game.lives = 3;
    game.extraGiven = false;
    Object.assign(player, { x: W / 2, triple: 0, shield: false, invuln: 0, cooldown: 0 });
    startWave();
    showOverlay(null);
    updateHud();
}

function startWave() {
    cfg = waveCfg(game.wave);
    enemies = [];
    for (let r = 0; r < ENEMY_ROWS; r++) {
        for (let c = 0; c < ENEMY_COLS; c++) enemies.push({ row: r, col: c, type: ENEMY_TYPES[r], alive: true });
    }
    formation.x = (W - (ENEMY_COLS - 1) * SPACING_X) / 2;
    formation.y = cfg.startY;
    formation.dir = 1;
    formation.stepTimer = cfg.stepBase;
    shots = [];
    icicles = [];
    gifts = [];
    reindeer = null;
    reindeerTimer = rand(14, 24);
    fireTimer = rand(cfg.fireMin, cfg.fireMax) + 1;
    buildForts();
    setState('ready', 1.6);
    updateHud();
}

function buildForts() {
    forts = [];
    for (let i = 0; i < 4; i++) {
        const cells = new Uint8Array(FORT_COLS * FORT_ROWS);
        for (let r = 0; r < FORT_ROWS; r++) {
            for (let c = 0; c < FORT_COLS; c++) {
                const corner = (r === 0 && (c < 3 || c > FORT_COLS - 4)) || (r === 1 && (c < 1 || c > FORT_COLS - 2));
                const door = r >= FORT_ROWS - 3 && c >= 5 && c <= FORT_COLS - 6;
                cells[r * FORT_COLS + c] = corner || door ? 0 : 1;
            }
        }
        forts.push({ x: Math.round((i + 0.5) * W / 4 - FORT_COLS * FORT_CELL / 2), y: FORT_Y, cells });
    }
}

function setState(s, timer = 0) {
    game.state = s;
    game.timer = timer;
    $('pauseBtn').style.visibility = ['ready', 'play', 'dying', 'wavebreak'].includes(s) ? 'visible' : 'hidden';
}

const enemyBox = e => ({
    x: formation.x + e.col * SPACING_X - ENEMY_W / 2,
    y: formation.y + e.row * SPACING_Y - ENEMY_H / 2,
    w: ENEMY_W, h: ENEMY_H,
});
const playerBox = () => ({ x: player.x - player.w / 2, y: PLAYER_Y - player.h / 2, w: player.w, h: player.h });

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------
const input = { left: false, right: false, fire: false, touch: false, touchX: W / 2 };

function update(dt) {
    game.time += dt;
    game.shake = Math.max(0, game.shake - dt * 3);
    particles = particles.filter(p => {
        p.t += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        return p.t < p.life;
    });
    popups = popups.filter(p => (p.t += dt) < 1);
    if (game.paused) return;

    switch (game.state) {
        case 'ready':
            movePlayer(dt);
            if ((game.timer -= dt) <= 0) setState('play');
            break;
        case 'play':
            play(dt);
            break;
        case 'dying':
            if ((game.timer -= dt) <= 0) {
                if (game.lives <= 0) gameOver();
                else { player.invuln = 2; player.x = W / 2; setState('ready', 1); }
            }
            break;
        case 'wavebreak':
            if ((game.timer -= dt) <= 0) { game.wave++; startWave(); }
            break;
    }
}

function movePlayer(dt) {
    const speed = 220;
    let dx = 0;
    if (input.touch) {
        const diff = input.touchX - player.x;
        dx = Math.sign(diff) * Math.min(Math.abs(diff), speed * 1.4 * dt);
    } else {
        if (input.left) dx -= speed * dt;
        if (input.right) dx += speed * dt;
    }
    player.x = Math.max(player.w / 2 + 4, Math.min(W - player.w / 2 - 4, player.x + dx));
}

function play(dt) {
    movePlayer(dt);
    player.cooldown -= dt;
    player.invuln = Math.max(0, player.invuln - dt);
    if (player.triple > 0 && (player.triple -= dt) <= 0) { player.triple = 0; updateHud(); }
    if ((input.fire || input.touch) && player.cooldown <= 0) throwSnowball();

    stepFormation(dt);
    if (game.state !== 'play') return;

    // Enemy fire
    if ((fireTimer -= dt) <= 0) {
        fireTimer = rand(cfg.fireMin, cfg.fireMax);
        if (icicles.length < cfg.maxShots) enemyFire();
    }

    // Reindeer bonus
    if (!reindeer && (reindeerTimer -= dt) <= 0) {
        const fromLeft = Math.random() < 0.5;
        reindeer = { x: fromLeft ? -30 : W + 30, y: 40, vx: fromLeft ? 70 : -70, points: [50, 100, 150, 300][Math.floor(Math.random() * 4)] };
        Sound.reindeer();
    }
    if (reindeer) {
        reindeer.x += reindeer.vx * dt;
        if (reindeer.x < -40 || reindeer.x > W + 40) { reindeer = null; reindeerTimer = rand(18, 30); }
    }

    moveShots(dt);
    if (game.state !== 'play') return;

    // Gifts
    for (const g of gifts) g.y += 85 * dt;
    const pb = playerBox();
    gifts = gifts.filter(g => {
        if (overlap({ x: g.x - 8, y: g.y - 8, w: 16, h: 16 }, pb)) { collectGift(g); return false; }
        return g.y < GROUND_Y + 10;
    });

    if (!enemies.some(e => e.alive)) {
        setState('wavebreak', 2.2);
        addScore(100 * game.wave);
        popup(W / 2, 300, `+${100 * game.wave} Welle-Bonus`, '#ffd54f');
        Sound.wave();
    }
}

function stepFormation(dt) {
    const alive = enemies.filter(e => e.alive);
    if (!alive.length) return;
    const interval = Math.max(0.035, cfg.stepBase * (0.12 + 0.88 * alive.length / enemies.length));
    if ((formation.stepTimer -= dt) > 0) return;
    formation.stepTimer = interval;
    formation.frame ^= 1;
    Sound.march(formation.steps++);

    let minX = Infinity, maxX = -Infinity;
    for (const e of alive) {
        const x = formation.x + e.col * SPACING_X;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
    }
    const dx = formation.dir * 6;
    if (maxX + dx > W - 16 || minX + dx < 16) {
        formation.y += 14;
        formation.dir *= -1;
    } else {
        formation.x += dx;
    }

    // Enemies trample the forts and win if they reach the bottom
    for (const e of alive) {
        const b = enemyBox(e);
        for (const f of forts) eraseRect(f, b);
        if (b.y + b.h >= PLAYER_Y - 8) {
            player.shield = false;
            game.lives = 0;
            playerHit(true);
            return;
        }
    }
}

function throwSnowball() {
    player.cooldown = player.triple ? 0.3 : 0.34;
    const own = shots.length;
    if (!player.triple && own >= 2) return;
    const y = PLAYER_Y - 18;
    if (player.triple) {
        for (const vx of [-70, 0, 70]) shots.push({ x: player.x, y, vx });
    } else {
        shots.push({ x: player.x, y, vx: 0 });
    }
    Sound.throw();
}

function enemyFire() {
    const alive = enemies.filter(e => e.alive);
    if (!alive.length) return;
    const bottomOf = col => alive.filter(e => e.col === col).sort((a, b) => b.row - a.row)[0];
    let shooter;
    if (Math.random() < cfg.aim) {
        const col = Math.round((player.x - formation.x) / SPACING_X);
        shooter = bottomOf(col);
    }
    if (!shooter) {
        const cols = [...new Set(alive.map(e => e.col))];
        shooter = bottomOf(cols[Math.floor(Math.random() * cols.length)]);
    }
    const b = enemyBox(shooter);
    icicles.push({ x: b.x + b.w / 2, y: b.y + b.h, vy: cfg.shotSpeed * rand(0.9, 1.1) });
}

function moveShots(dt) {
    // Player snowballs
    shots = shots.filter(s => {
        s.x += s.vx * dt;
        s.y -= 430 * dt;
        if (s.y < 10 || s.x < 0 || s.x > W) return false;
        const sb = { x: s.x - 3, y: s.y - 3, w: 6, h: 6 };
        for (const f of forts) if (hitFort(f, s.x, s.y, 2)) return false;
        for (const e of enemies) {
            if (e.alive && overlap(sb, enemyBox(e))) { killEnemy(e); return false; }
        }
        if (reindeer && overlap(sb, { x: reindeer.x - 16, y: reindeer.y - 12, w: 32, h: 24 })) {
            addScore(reindeer.points);
            popup(reindeer.x, reindeer.y, String(reindeer.points), '#ffd54f');
            puff(reindeer.x, reindeer.y, ['#8d6e63', '#ffffff', '#e53935'], 20);
            gifts.push({ x: reindeer.x, y: reindeer.y, kind: pickGift() });
            reindeer = null;
            reindeerTimer = rand(18, 30);
            Sound.hit();
            return false;
        }
        for (const ic of icicles) {
            if (!ic.dead && Math.abs(ic.x - s.x) < 6 && Math.abs(ic.y - s.y) < 10) {
                ic.dead = true;
                puff(s.x, s.y, ['#e1f5fe', '#ffffff'], 6);
                return false;
            }
        }
        return true;
    });

    // Icicles
    const pb = playerBox();
    icicles = icicles.filter(ic => {
        if (ic.dead) return false;
        ic.y += ic.vy * dt;
        if (ic.y > GROUND_Y) { puff(ic.x, GROUND_Y, ['#e1f5fe'], 4); return false; }
        for (const f of forts) if (hitFort(f, ic.x, ic.y, 2)) return false;
        if (player.invuln <= 0 && overlap({ x: ic.x - 3, y: ic.y - 8, w: 6, h: 14 }, pb)) {
            playerHit(false);
            return false;
        }
        return true;
    });
}

function killEnemy(e) {
    e.alive = false;
    const b = enemyBox(e);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const pts = POINTS[e.type];
    addScore(pts);
    popup(cx, cy, String(pts), '#ffffff');
    puff(cx, cy, e.type === 'star' ? ['#ce93d8', '#fff59d'] : e.type === 'ginger' ? ['#a1662f', '#ffffff'] : ['#ffffff', '#b3e5fc'], 14);
    if (Math.random() < cfg.giftChance) gifts.push({ x: cx, y: cy, kind: pickGift() });
    Sound.hit();
}

function pickGift() {
    const r = Math.random();
    if (r < 0.2 && game.lives < MAX_LIVES) return 'life';
    return r < 0.6 ? 'triple' : 'shield';
}

function collectGift(g) {
    if (g.kind === 'triple') { player.triple = 10; popup(player.x, PLAYER_Y - 30, 'Dreifach! ❄❄❄', '#b3e5fc'); }
    else if (g.kind === 'shield') { player.shield = true; popup(player.x, PLAYER_Y - 30, 'Schild! 🛡', '#81d4fa'); }
    else { game.lives = Math.min(MAX_LIVES, game.lives + 1); popup(player.x, PLAYER_Y - 30, '+1 Läbe 👼', '#69f0ae'); }
    Sound.gift();
    vibrate(20);
    updateHud();
}

function playerHit(invaded) {
    if (!invaded && player.shield) {
        player.shield = false;
        player.invuln = 1;
        puff(player.x, PLAYER_Y - 10, ['#81d4fa', '#ffffff'], 18);
        Sound.hit();
        updateHud();
        return;
    }
    if (!invaded) game.lives--;
    puff(player.x, PLAYER_Y, ['#ffd54f', '#e53935', '#ffffff'], 40);
    icicles = [];
    shots = [];
    player.triple = 0;
    game.shake = 1;
    Sound.playerHit();
    vibrate([60, 40, 120]);
    setState('dying', invaded ? 2 : 1.6);
    updateHud();
}

function gameOver() {
    setState('over');
    const record = game.score > 0 && game.score >= game.best;
    $('overScore').textContent = game.score.toLocaleString('de-CH');
    $('overText').textContent = record
        ? `🎉 Neue Rekord! Du bisch bis Welle ${game.wave} cho.`
        : `Du bisch bis Welle ${game.wave} cho. Rekord: ${game.best.toLocaleString('de-CH')}`;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'schneeballschlacht', game.score, game.wave);
}

function addScore(n) {
    game.score += n;
    if (!game.extraGiven && game.score >= EXTRA_LIFE_AT) {
        game.extraGiven = true;
        game.lives = Math.min(MAX_LIVES, game.lives + 1);
        popup(player.x, PLAYER_Y - 40, '+1 Läbe 👼', '#69f0ae');
        Sound.gift();
    }
    if (game.score > game.best) {
        game.best = game.score;
        store.set('schneeballschlacht.best', game.best);
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// Snow forts (destructible)
// ---------------------------------------------------------------------------
function hitFort(f, x, y, radius) {
    const c = Math.floor((x - f.x) / FORT_CELL), r = Math.floor((y - f.y) / FORT_CELL);
    if (c < 0 || r < 0 || c >= FORT_COLS || r >= FORT_ROWS || !f.cells[r * FORT_COLS + c]) return false;
    for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= FORT_ROWS || cc >= FORT_COLS) continue;
            if (dr * dr + dc * dc <= radius * radius + (Math.random() < 0.5 ? 1 : 0)) f.cells[rr * FORT_COLS + cc] = 0;
        }
    }
    puff(x, y, ['#ffffff', '#e1f5fe'], 5);
    return true;
}

function eraseRect(f, b) {
    if (b.y + b.h < f.y || b.y > f.y + FORT_ROWS * FORT_CELL || b.x + b.w < f.x || b.x > f.x + FORT_COLS * FORT_CELL) return;
    for (let r = 0; r < FORT_ROWS; r++) {
        for (let c = 0; c < FORT_COLS; c++) {
            const cx = f.x + c * FORT_CELL, cy = f.y + r * FORT_CELL;
            if (cx + FORT_CELL > b.x && cx < b.x + b.w && cy + FORT_CELL > b.y && cy < b.y + b.h) f.cells[r * FORT_COLS + c] = 0;
        }
    }
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------
function puff(x, y, colors, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(30, 140);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: rand(0.35, 0.8), color: colors[i % colors.length], r: rand(1.2, 3) });
    }
}
function popup(x, y, text, color) { popups.push({ x, y, text, color, t: 0 }); }

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const view = { scale: 1, dpr: 1, bg: null };
const flakes = Array.from({ length: 50 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: rand(0.6, 1.8), v: rand(10, 30), p: Math.random() * 6 }));

function resize() {
    const r = stage.getBoundingClientRect();
    const scale = Math.max(0.4, Math.min((r.width - 20) / W, (r.height - 20) / H));
    view.scale = scale;
    view.dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = Math.round(W * scale) + 'px';
    canvas.style.height = Math.round(H * scale) + 'px';
    canvas.width = Math.round(W * scale * view.dpr);
    canvas.height = Math.round(H * scale * view.dpr);
    view.bg = buildBackground();
}

function buildBackground() {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const g = c.getContext('2d');
    g.scale(view.scale * view.dpr, view.scale * view.dpr);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b1538');
    sky.addColorStop(0.7, '#14245a');
    sky.addColorStop(1, '#1d3270');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // Stars
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
        g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
        g.fillRect(rnd() * W, rnd() * H * 0.75, rnd() < 0.15 ? 2 : 1, rnd() < 0.15 ? 2 : 1);
    }
    // Moon
    g.fillStyle = '#fffde7';
    g.beginPath();
    g.arc(W - 22, 20, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0b1538';
    g.beginPath();
    g.arc(W - 17, 17, 9, 0, Math.PI * 2);
    g.fill();
    // Distant fir trees
    for (let i = 0; i < 14; i++) {
        const x = i * 28 + 6, h = 22 + (i * 37 % 15);
        g.fillStyle = '#0f2a3a';
        g.beginPath();
        g.moveTo(x, GROUND_Y - h);
        g.lineTo(x + 11, GROUND_Y);
        g.lineTo(x - 11, GROUND_Y);
        g.closePath();
        g.fill();
    }
    // Snowy ground
    g.fillStyle = '#e8f1ff';
    g.beginPath();
    g.moveTo(0, GROUND_Y);
    for (let x = 0; x <= W; x += 20) g.quadraticCurveTo(x + 10, GROUND_Y - 4, x + 20, GROUND_Y);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    return c;
}

function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function render() {
    const s = view.scale * view.dpr;
    const shake = game.shake > 0 ? (Math.random() - 0.5) * 6 * game.shake : 0;
    ctx.setTransform(s, 0, 0, s, shake * s, 0);
    ctx.drawImage(view.bg, 0, 0, W, H);

    // Light snowfall
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (const f of flakes) {
        f.y += f.v / 60;
        f.x += Math.sin(game.time + f.p) * 0.2;
        if (f.y > GROUND_Y) { f.y = -4; f.x = Math.random() * W; }
        circle(f.x, f.y, f.r);
    }

    // Forts
    ctx.fillStyle = '#f4f8ff';
    for (const f of forts) {
        for (let r = 0; r < FORT_ROWS; r++) {
            for (let c = 0; c < FORT_COLS; c++) {
                if (f.cells[r * FORT_COLS + c]) ctx.fillRect(f.x + c * FORT_CELL, f.y + r * FORT_CELL, FORT_CELL + 0.3, FORT_CELL + 0.3);
            }
        }
    }
    ctx.fillStyle = 'rgba(120, 160, 220, 0.35)';
    for (const f of forts) {
        for (let c = 0; c < FORT_COLS; c++) {
            const r = FORT_ROWS - 1;
            if (f.cells[r * FORT_COLS + c]) ctx.fillRect(f.x + c * FORT_CELL, f.y + r * FORT_CELL, FORT_CELL, FORT_CELL);
        }
    }

    // Enemies
    for (const e of enemies) {
        if (!e.alive) continue;
        const b = enemyBox(e);
        const x = b.x + b.w / 2, y = b.y + b.h / 2;
        if (e.type === 'kobold') drawKobold(x, y, formation.frame);
        else if (e.type === 'ginger') drawGinger(x, y, formation.frame);
        else drawStarGhost(x, y, formation.frame);
    }

    if (reindeer) drawReindeer(reindeer.x, reindeer.y, reindeer.vx > 0 ? 1 : -1);
    for (const g of gifts) drawGift(g.x, g.y, g.kind);

    // Snowballs and icicles
    ctx.fillStyle = '#ffffff';
    for (const sh of shots) circle(sh.x, sh.y, 3.2);
    for (const ic of icicles) {
        ctx.fillStyle = '#b3e5fc';
        ctx.beginPath();
        ctx.moveTo(ic.x - 3, ic.y - 9);
        ctx.lineTo(ic.x + 3, ic.y - 9);
        ctx.lineTo(ic.x, ic.y + 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ic.x - 1, ic.y - 9, 1, 8);
    }

    const blink = player.invuln > 0 && Math.floor(game.time * 12) % 2 === 0;
    if (game.state !== 'dying' && game.state !== 'over' && !blink) drawPlayer(player.x, PLAYER_Y);

    for (const p of particles) {
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        circle(p.x, p.y, p.r);
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of popups) {
        ctx.globalAlpha = 1 - p.t;
        ctx.font = '700 13px Fredoka, sans-serif';
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y - p.t * 24);
    }
    ctx.globalAlpha = 1;

    let banner = null;
    if (game.state === 'ready') banner = `WELLE ${game.wave}`;
    else if (game.state === 'wavebreak') banner = 'SUPER GMACHT!';
    if (banner) {
        ctx.font = '700 30px Fredoka, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#7f0000';
        ctx.strokeText(banner, W / 2, 300);
        ctx.fillStyle = '#ffd54f';
        ctx.fillText(banner, W / 2, 300);
    }
}

function drawKobold(x, y, f) {
    // Snow goblin: grumpy snowball with twig arms
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const arm = f ? -6 : 2;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x - 14, y + arm);
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + 14, y + arm);
    ctx.stroke();
    ctx.fillStyle = '#f4f8ff';
    circle(x, y + 1, 10);
    ctx.fillStyle = 'rgba(120,160,220,0.35)';
    circle(x + 3, y + 4, 6);
    ctx.fillStyle = '#263238';
    circle(x - 3.5, y - 2, 1.6);
    circle(x + 3.5, y - 2, 1.6);
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 6);
    ctx.lineTo(x - 2, y - 4);
    ctx.moveTo(x + 6, y - 6);
    ctx.lineTo(x + 2, y - 4);
    ctx.stroke();
    ctx.fillStyle = '#ff7043';
    ctx.beginPath();
    ctx.moveTo(x - 1, y + 1);
    ctx.lineTo(x + 1, y + 1);
    ctx.lineTo(x, y + 5);
    ctx.fill();
}

function drawGinger(x, y, f) {
    // Gingerbread man with white icing, waving arms
    ctx.fillStyle = '#a1662f';
    circle(x, y - 6, 5.5);
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - 5, y - 2, 10, 10, 3) : ctx.rect(x - 5, y - 2, 10, 10);
    ctx.fill();
    ctx.strokeStyle = '#a1662f';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const a = f ? -4 : 1;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x - 11, y + a);
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + 11, y + a);
    ctx.moveTo(x - 3, y + 7);
    ctx.lineTo(x - 5 - (f ? 1 : 0), y + 11);
    ctx.moveTo(x + 3, y + 7);
    ctx.lineTo(x + 5 + (f ? 1 : 0), y + 11);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 10, y + a - 1);
    ctx.lineTo(x - 8, y + a / 2 + 1);
    ctx.moveTo(x + 10, y + a - 1);
    ctx.lineTo(x + 8, y + a / 2 + 1);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    circle(x - 2, y - 7, 1);
    circle(x + 2, y - 7, 1);
    ctx.fillStyle = '#e53935';
    circle(x, y + 1, 1.2);
    ctx.fillStyle = '#43a047';
    circle(x, y + 4.5, 1.2);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - 5, 2.5, 0.2, Math.PI - 0.2);
    ctx.stroke();
}

function drawStarGhost(x, y, f) {
    // Mischievous star spirit
    const rot = f ? 0.15 : -0.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(206, 147, 216, 0.35)';
    circle(0, 0, 13);
    ctx.fillStyle = '#ce93d8';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 5 : 12;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff59d';
    circle(-2.5, -1, 1.8);
    circle(2.5, -1, 1.8);
    ctx.fillStyle = '#4a148c';
    circle(-2.5, -0.6, 0.9);
    circle(2.5, -0.6, 0.9);
    ctx.restore();
}

function drawReindeer(x, y, dir) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.ellipse(0, 2, 11, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    circle(11, -4, 4.5);
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const leg = Math.sin(game.time * 14) * 3;
    ctx.beginPath();
    ctx.moveTo(-6, 6); ctx.lineTo(-8 + leg, 12);
    ctx.moveTo(6, 6); ctx.lineTo(8 - leg, 12);
    ctx.moveTo(10, -8); ctx.lineTo(8, -14); ctx.moveTo(9, -11); ctx.lineTo(5, -13);
    ctx.moveTo(13, -8); ctx.lineTo(15, -14); ctx.moveTo(14, -11); ctx.lineTo(18, -13);
    ctx.stroke();
    ctx.fillStyle = '#ff1744';
    circle(15.5, -3, 2);
    ctx.fillStyle = 'rgba(255, 23, 68, 0.3)';
    circle(15.5, -3, 4 + Math.sin(game.time * 8));
    ctx.fillStyle = '#212121';
    circle(11, -6, 0.9);
    ctx.restore();
}

function drawGift(x, y, kind) {
    const color = kind === 'triple' ? '#29b6f6' : kind === 'shield' ? '#7e57c2' : '#43a047';
    ctx.fillStyle = color;
    ctx.fillRect(x - 7, y - 5, 14, 12);
    ctx.fillRect(x - 8, y - 7, 16, 4);
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(x - 1.5, y - 7, 3, 14);
    ctx.fillRect(x - 7, y, 14, 2.5);
    ctx.beginPath();
    ctx.ellipse(x - 3, y - 9, 3, 2, -0.5, 0, Math.PI * 2);
    ctx.ellipse(x + 3, y - 9, 3, 2, 0.5, 0, Math.PI * 2);
    ctx.fill();
}

function drawPlayer(x, y) {
    // Sled
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 17, y + 12);
    ctx.lineTo(x + 13, y + 12);
    ctx.quadraticCurveTo(x + 19, y + 12, x + 18, y + 6);
    ctx.stroke();
    ctx.fillStyle = '#c62828';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - 16, y + 1, 30, 9, 3) : ctx.rect(x - 16, y + 1, 30, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 16, y + 1, 30, 2);
    // Christchindli: white robe, golden curls, crown
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 2);
    ctx.lineTo(x + 7, y + 2);
    ctx.lineTo(x + 4, y - 7);
    ctx.lineTo(x - 4, y - 7);
    ctx.closePath();
    ctx.fill();
    // Throwing arm
    ctx.strokeStyle = '#fbd9bd';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 4);
    ctx.lineTo(x + 7, y - 13);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    circle(x + 7.5, y - 15, 2.6);
    ctx.fillStyle = '#ffcc33';
    for (const [dx, dy] of [[-5, -11], [5, -11], [-4, -16], [4, -16], [0, -18]]) circle(x + dx, y + dy, 3.2);
    ctx.fillStyle = '#fbd9bd';
    circle(x, y - 12, 4.4);
    ctx.fillStyle = '#1e3a8a';
    circle(x - 1.6, y - 12.5, 0.8);
    circle(x + 1.6, y - 12.5, 0.8);
    ctx.fillStyle = '#ffc107';
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 18);
    ctx.lineTo(x - 4, y - 22);
    ctx.lineTo(x - 2, y - 20);
    ctx.lineTo(x, y - 23);
    ctx.lineTo(x + 2, y - 20);
    ctx.lineTo(x + 4, y - 22);
    ctx.lineTo(x + 4, y - 18);
    ctx.closePath();
    ctx.fill();
    // Wings
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const flap = Math.sin(game.time * 9) * 0.25;
    ctx.beginPath();
    ctx.ellipse(x - 9, y - 6, 5, 2.6, 0.6 + flap, 0, Math.PI * 2);
    ctx.ellipse(x + 9, y - 6, 5, 2.6, -0.6 - flap, 0, Math.PI * 2);
    ctx.fill();
    if (player.shield) {
        ctx.strokeStyle = `rgba(129, 212, 250, ${0.6 + Math.sin(game.time * 6) * 0.3})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y - 4, 22, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// ---------------------------------------------------------------------------
// HUD, overlays
// ---------------------------------------------------------------------------
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud() {
    setText('hudScore', game.score.toLocaleString('de-CH'));
    setText('hudBest', game.best.toLocaleString('de-CH'));
    setText('hudWave', String(game.wave));
    setText('hudLives', '👼'.repeat(Math.max(0, game.lives)) || '–');
    setText('hudPower', (player.triple ? '❄❄❄' : '') + (player.shield ? '🛡' : '') || '–');
}

function showOverlay(el) {
    for (const id of ['titleOverlay', 'pauseOverlay', 'overOverlay']) $(id).classList.toggle('show', $(id) === el);
}

function setPaused(on) {
    if (!['ready', 'play', 'dying', 'wavebreak'].includes(game.state)) return;
    game.paused = on;
    showOverlay(on ? $('pauseOverlay') : null);
    $('pauseBtn').textContent = on ? '▶' : '⏸';
}

function toMenu() {
    game.paused = false;
    $('pauseBtn').textContent = '⏸';
    setState('title');
    showOverlay($('titleOverlay'));
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
document.addEventListener('keydown', e => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { input.left = true; input.touch = false; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { input.right = true; input.touch = false; e.preventDefault(); }
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (game.state === 'title' || game.state === 'over') newGame();
        else input.fire = true;
    } else if (k === 'Enter' && (game.state === 'title' || game.state === 'over')) newGame();
    else if (k === 'p' || k === 'P' || k === 'Escape') setPaused(!game.paused);
    else if (k === 'm' || k === 'M') Sound.toggle();
});
document.addEventListener('keyup', e => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') input.left = false;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') input.right = false;
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') input.fire = false;
});

// Touch / mouse: hold anywhere on the board, the Christchindli follows your finger and throws automatically
function toVirtualX(clientX) {
    const r = canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * W;
}
stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.overlay')) return;
    Sound.unlock();
    input.touch = true;
    input.touchX = toVirtualX(e.clientX);
});
stage.addEventListener('pointermove', e => { if (input.touch) input.touchX = toVirtualX(e.clientX); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(ev, () => { input.touch = false; });

if (window.matchMedia('(pointer: coarse)').matches) {
    $('hint').textContent = 'Finger ufs Spielfeld legge und hin und her zieh – s Christchindli schmeisst automatisch.';
}

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('menuBtn').addEventListener('click', toMenu);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('quitBtn').addEventListener('click', toMenu);
$('pauseBtn').addEventListener('click', () => setPaused(!game.paused));
$('muteBtn').addEventListener('click', () => { Sound.unlock(); Sound.toggle(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
window.addEventListener('blur', () => { input.left = input.right = input.fire = input.touch = false; });

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}

$('muteBtn').textContent = Sound.muted ? '🔇' : '🔊';
buildForts();
startWaveForTitle();
setState('title');
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);

// Show the formation behind the title screen
function startWaveForTitle() {
    cfg = waveCfg(1);
    enemies = [];
    for (let r = 0; r < ENEMY_ROWS; r++) for (let c = 0; c < ENEMY_COLS; c++) enemies.push({ row: r, col: c, type: ENEMY_TYPES[r], alive: true });
    formation.x = (W - (ENEMY_COLS - 1) * SPACING_X) / 2;
    formation.y = cfg.startY;
}
