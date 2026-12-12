// Schlittespur – a Christmas light-trail game.
// Sleds leave glowing trails in the snow; hit a trail or the edge and you're out.
// Last sled standing wins the round, first to 3 rounds wins the match.
'use strict';

const COLS = 44;
const ROWS = 44;
const WINS_NEEDED = 3;

const UP = { x: 0, y: -1 }, DOWN = { x: 0, y: 1 }, LEFT = { x: -1, y: 0 }, RIGHT = { x: 1, y: 0 };
const DIRS = [UP, RIGHT, DOWN, LEFT];
const DIR_BY_NAME = { up: UP, down: DOWN, left: LEFT, right: RIGHT };
const opposite = d => (d === UP ? DOWN : d === DOWN ? UP : d === LEFT ? RIGHT : LEFT);

const SLOTS = [   // start positions (index 0 is always player 1)
    { x: 5, y: ROWS / 2, dir: RIGHT },
    { x: COLS - 6, y: ROWS / 2 - 1, dir: LEFT },
    { x: COLS / 2 - 1, y: 5, dir: DOWN },
    { x: COLS / 2, y: ROWS - 6, dir: UP },
];
const COLORS = [
    { main: '#ffd54f', glow: '#ffb300' },   // gold
    { main: '#ff5252', glow: '#d50000' },   // red
    { main: '#69f0ae', glow: '#00c853' },   // green
    { main: '#40c4ff', glow: '#0091ea' },   // ice blue
];
const BOT_NAMES = ['Samichlaus', 'Schmutzli', 'Grittibänz'];

// Bot strength: how far ahead they look, how often they blunder, and game speed (cells/s)
const DIFFICULTY = {
    easy: { lookahead: 30, blunder: 0.08, speed: 9, speedUp: 0.15 },
    normal: { lookahead: 140, blunder: 0.02, speed: 11, speedUp: 0.25 },
    hard: { lookahead: 500, blunder: 0, speed: 13, speedUp: 0.3 },
};
const MAX_SPEED = 20;

// ---------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------
const Sound = {
    ctx: null,
    muted: store.get('schlittespur.muted', store.get('chindliChase.muted', false)),
    unlock() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    },
    note(freq, start, dur, vol = 0.15, type = 'sine') {
        if (this.muted || !this.ctx) return;
        const t = this.ctx.currentTime + start;
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
    },
    bell(f, start, dur, vol = 0.12) {
        this.note(f, start, dur, vol);
        this.note(f * 2.01, start, dur * 0.6, vol * 0.3);
    },
    crash() {
        if (this.muted || !this.ctx) return;
        const len = 0.4, rate = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, Math.floor(rate * len), rate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
        const src = this.ctx.createBufferSource();
        const g = this.ctx.createGain();
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1800;
        g.gain.value = 0.25;
        src.buffer = buf;
        src.connect(f).connect(g).connect(this.ctx.destination);
        src.start();
    },
    turn() { this.note(880, 0, 0.04, 0.03, 'triangle'); },
    tick(n) { this.bell(n > 0 ? 784 : 1568, 0, n > 0 ? 0.2 : 0.45, 0.12); },
    roundWin() { [1046.5, 1318.5, 1568].forEach((f, i) => this.bell(f, i * 0.1, 0.35)); },
    // "Jingle Bells" (traditional, public domain) – opening phrase
    matchWin() {
        const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
        let t = 0;
        for (const [f, d] of [[E, .15], [E, .15], [E, .3], [E, .15], [E, .15], [E, .3], [E, .15], [G, .15], [C, .2], [D, .1], [E, .45]]) {
            this.bell(f, t, d + 0.15);
            t += d;
        }
    },
    lose() { [523.25, 466.16, 392, 349.23].forEach((f, i) => this.note(f, i * 0.16, 0.25, 0.1, 'triangle')); },
    toggle() {
        this.muted = !this.muted;
        store.set('schlittespur.muted', this.muted);
        $('muteBtn').textContent = this.muted ? '🔇' : '🔊';
    },
};

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const game = {
    screen: 'title',        // title | countdown | play | roundover | matchover
    paused: false,
    mode: 'bots',           // bots | duo | online
    net: null,              // online session: the host simulates, the guest mirrors
    me: 0,
    stepN: 0,
    lastSync: 0,
    bots: store.get('schlittespur.bots', 2),
    diff: store.get('schlittespur.diff', 'normal'),
    players: [],
    grid: new Uint8Array(COLS * ROWS),   // 0 = free, otherwise player index + 1
    round: 0,
    speed: 11,
    acc: 0,
    timer: 0,
    roundTime: 0,
    time: 0,
    particles: [],
    banner: '',
    lastWinner: null,
};

const idx = (x, y) => y * COLS + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const free = (x, y) => inside(x, y) && game.grid[idx(x, y)] === 0;

function playerName() {
    return store.get('chindliChase.name', '') || 'Du';
}

const isGuest = () => game.mode === 'online' && game.net && !game.net.host;
const isHost = () => game.mode === 'online' && game.net && game.net.host;
const myPlayer = () => game.players[game.mode === 'online' ? game.me : 0];

function setupMatch(mode) {
    Sound.unlock();
    game.mode = mode;
    const humans = mode === 'bots' ? 1 : 2;
    const bots = mode === 'bots' ? game.bots : 0;
    game.players = [];
    for (let i = 0; i < humans + bots; i++) {
        const human = i < humans;
        game.players.push({
            id: i,
            human,
            name: mode === 'online' ? game.net.names[i] : human ? (mode === 'duo' ? `Spieler ${i + 1}` : playerName()) : BOT_NAMES[i - humans],
            color: COLORS[i],
            wins: 0,
            keys: mode === 'duo' ? (i === 0 ? 'wasd' : 'arrows') : 'all',
        });
    }
    game.round = 0;
    showOverlay(null);
    if (isGuest()) { updateHud(); return; }     // the host starts the rounds
    startRound();
}

function startRound() {
    game.round++;
    game.grid.fill(0);
    game.particles = [];
    game.speed = DIFFICULTY[game.diff].speed;
    game.acc = 0;
    game.roundTime = 0;
    game.lastWinner = null;
    game.stepN = 0;
    game.players.forEach((p, i) => {
        const s = SLOTS[i];
        Object.assign(p, {
            x: s.x, y: s.y, dir: s.dir, queue: [], alive: true,
            path: [{ x: s.x, y: s.y }], prevX: s.x, prevY: s.y,
        });
        game.grid[idx(s.x, s.y)] = i + 1;
    });
    rebuildTrails();
    setScreen('countdown', 3);
    Sound.tick(3);
    updateHud();
}

function setScreen(screen, timer = 0) {
    game.screen = screen;
    game.timer = timer;
    if (isHost()) game.net.send({ t: 'sc', screen, timer, round: game.round, n: game.stepN, banner: game.banner, wins: game.players.map(p => p.wins), lw: game.lastWinner ? game.lastWinner.id : -1 });
    $('pauseBtn').style.visibility = ['countdown', 'play'].includes(screen) ? 'visible' : 'hidden';
}

// ---------------------------------------------------------------------------
// Simulation (one grid step)
// ---------------------------------------------------------------------------
function step() {
    const alive = game.players.filter(p => p.alive);

    for (const p of alive) {
        if (p.human) {
            while (p.queue.length) {
                const d = p.queue.shift();
                if (d !== p.dir && d !== opposite(p.dir)) { p.dir = d; break; }
            }
        } else {
            botThink(p);
        }
        p.nx = p.x + p.dir.x;
        p.ny = p.y + p.dir.y;
    }

    // Who crashes: walls/trails, or two sleds entering the same cell (head-on)
    const crashed = new Set();
    for (const p of alive) {
        if (!free(p.nx, p.ny)) crashed.add(p);
        for (const q of alive) {
            if (q !== p && q.nx === p.nx && q.ny === p.ny) crashed.add(p);
        }
    }

    for (const p of alive) {
        if (crashed.has(p)) continue;
        p.prevX = p.x;
        p.prevY = p.y;
        p.x = p.nx;
        p.y = p.ny;
        game.grid[idx(p.x, p.y)] = p.id + 1;
        p.path.push({ x: p.x, y: p.y });
        drawSegment(p, p.prevX, p.prevY, p.x, p.y);
    }

    game.stepN++;
    if (isHost()) game.net.send({ t: 'st', n: game.stepN, p: alive.map(p => [p.id, p.x, p.y, crashed.has(p) ? 0 : 1, p.nx, p.ny]) });
    if (crashed.size) {
        for (const p of crashed) crash(p);
        rebuildTrails();
        updateHud();
    }

    const left = game.players.filter(p => p.alive);
    if (left.length <= 1) endRound(left[0] || null);
}

function crash(p) {
    p.alive = false;
    const cx = Math.min(Math.max(p.nx, 0), COLS - 1), cy = Math.min(Math.max(p.ny, 0), ROWS - 1);
    burst((p.x + cx) / 2, (p.y + cy) / 2, p.color.main, 40);
    // The trail melts away and frees the space
    for (const c of p.path) {
        if (game.grid[idx(c.x, c.y)] === p.id + 1) game.grid[idx(c.x, c.y)] = 0;
        if (Math.random() < 0.25) burst(c.x, c.y, p.color.main, 1, 0.6);
    }
    Sound.crash();
    if (p.human && navigator.vibrate) navigator.vibrate(120);
}

function endRound(winner) {
    game.lastWinner = winner;
    if (winner) winner.wins++;
    updateHud();
    const champion = game.players.find(p => p.wins >= WINS_NEEDED);
    if (champion) {
        setScreen('matchover', 1.4);
        return;
    }
    if (!winner) game.banner = 'Unentschiede!';
    else if (winner.human && game.mode === 'bots') game.banner = 'Rundi gwunne! 🎉';
    else game.banner = `${winner.name} gwünnt d Rundi`;
    if (winner && winner.human) Sound.roundWin();
    setScreen('roundover', 2.2);
}

// ---------------------------------------------------------------------------
// Bots: pick the move that keeps the most room, with a little personality
// ---------------------------------------------------------------------------
function floodArea(sx, sy, limit, blocked) {
    const seen = new Uint8Array(COLS * ROWS);
    const stack = [sx, sy];
    seen[idx(sx, sy)] = 1;
    let count = 0;
    while (stack.length && count < limit) {
        const y = stack.pop(), x = stack.pop();
        count++;
        for (const d of DIRS) {
            const nx = x + d.x, ny = y + d.y;
            if (!inside(nx, ny)) continue;
            const k = idx(nx, ny);
            if (seen[k] || game.grid[k] || blocked.has(k)) continue;
            seen[k] = 1;
            stack.push(nx, ny);
        }
    }
    return count;
}

function botThink(p) {
    const cfg = DIFFICULTY[game.diff];
    // Cells next to other sleds' heads are risky (head-on crash)
    const danger = new Set();
    for (const q of game.players) {
        if (q === p || !q.alive) continue;
        for (const d of DIRS) if (inside(q.x + d.x, q.y + d.y)) danger.add(idx(q.x + d.x, q.y + d.y));
    }
    const options = [p.dir, ...DIRS.filter(d => d !== p.dir && d !== opposite(p.dir))]
        .filter(d => free(p.x + d.x, p.y + d.y));
    if (!options.length) return;
    if (Math.random() < cfg.blunder) {
        p.dir = options[Math.floor(Math.random() * options.length)];
        return;
    }
    let best = null, bestScore = -Infinity;
    for (const d of options) {
        const nx = p.x + d.x, ny = p.y + d.y;
        const area = floodArea(nx, ny, cfg.lookahead, danger);
        let score = area;
        if (d === p.dir) score += 2;                                 // prefer smooth lines
        if (danger.has(idx(nx, ny))) score -= cfg.lookahead * 0.5;
        // Hard bots cut in front of the player, but only while they have room to spare
        const h = game.players[0];
        if (game.diff === 'hard' && h !== p && h.alive && area >= cfg.lookahead) {
            score -= (Math.abs(nx - (h.x + h.dir.x * 4)) + Math.abs(ny - (h.y + h.dir.y * 4))) * 0.4;
        }
        score += Math.random() * 1.5;
        if (score > bestScore) { bestScore = score; best = d; }
    }
    p.dir = best;
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    game.particles = game.particles.filter(pt => {
        pt.t += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.96;
        pt.vy *= 0.96;
        return pt.t < pt.life;
    });
    if (game.paused) return;

    if (isGuest()) {
        // the guest only animates; the host's messages change rounds and move the sleds
        if (game.screen === 'countdown') {
            const before = Math.ceil(game.timer);
            game.timer = Math.max(0.01, game.timer - dt * 2);
            if (Math.ceil(game.timer) !== before) Sound.tick(Math.ceil(game.timer));
        } else if (game.screen === 'matchover' && game.timer > 0 && (game.timer -= dt) <= 0) showMatchResult();
        return;
    }
    switch (game.screen) {
        case 'countdown': {
            const before = Math.ceil(game.timer);
            game.timer -= dt * 2;     // 3-2-1 in 1.5 s
            const now = Math.ceil(game.timer);
            if (now !== before) Sound.tick(now);
            if (game.timer <= 0) setScreen('play');
            break;
        }
        case 'play': {
            game.roundTime += dt;
            const cfg = DIFFICULTY[game.diff];
            game.speed = Math.min(MAX_SPEED, cfg.speed + game.roundTime * cfg.speedUp);
            // Once no human is left, fast-forward the bots' duel
            const humanAlive = game.players.some(p => p.human && p.alive);
            const rate = game.speed * (humanAlive ? 1 : 4);
            game.acc += dt * rate;
            let guard = 0;
            while (game.acc >= 1 && game.screen === 'play' && guard++ < 12) {
                game.acc -= 1;
                step();
            }
            break;
        }
        case 'roundover':
            if ((game.timer -= dt) <= 0) startRound();
            break;
        case 'matchover':
            if (game.timer > 0 && (game.timer -= dt) <= 0) showMatchResult();
            break;
    }
}

function showMatchResult() {
    const champion = game.players.find(p => p.wins >= WINS_NEEDED);
    const humanWon = champion && champion.human;
    $('overTitle').textContent = game.mode === 'online'
        ? (champion.id === game.me ? 'Du häsch gwunne! 🏆' : `${champion.name} gwünnt! 🏆`)
        : game.mode === 'duo'
        ? `${champion.name} gwünnt! 🏆`
        : humanWon ? 'Du häsch gwunne! 🏆' : 'Fertig gspilt';
    if (game.mode === 'bots') {
        const key = `schlittespur.wins.${game.diff}`;
        if (humanWon) store.set(key, store.get(key, 0) + 1);
        $('overText').textContent = humanWon
            ? `Bravo! Du häsch ${game.players.length - 1} Gägner uf Stufe ${diffLabel()} gschlage.`
            : `${champion.name} isch hüt schneller gsi. Probiers nomal!`;
        humanWon ? Sound.matchWin() : Sound.lose();
        if (humanWon) {
            // Harder bots, more of them and fewer lost rounds score more
            const me = game.players.find(p => p.human);
            const lost = game.players.reduce((n, p) => n + (p.human ? 0 : p.wins), 0);
            const pts = { easy: 100, normal: 250, hard: 500 }[game.diff] * (game.players.length - 1) + me.wins * 100 - lost * 40;
            $('overText').textContent += ` ${pts.toLocaleString('de-CH')} Pünkt.`;
            Kit.Scores.show($('overScores'), 'schlittespur', pts, game.players.length - 1);
        } else { $('overScores').textContent = ''; $('overScores').className = ''; }
    } else {
        $('overText').textContent = game.players.map(p => `${p.name}: ${'★'.repeat(p.wins) || '–'}`).join(' · ');
        $('overScores').textContent = '';
        $('overScores').className = '';
        Sound.matchWin();
    }
    showOverlay($('overOverlay'));
}

const diffLabel = () => ({ easy: 'Eifach', normal: 'Mittel', hard: 'Schwär' }[game.diff]);

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const view = { cell: 10, w: 0, h: 0, dpr: 1, bg: null, trails: null, tctx: null };

function resize() {
    const r = stage.getBoundingClientRect();
    const cell = Math.max(5, Math.floor(Math.min(r.width - 12, r.height - 12) / COLS));
    view.cell = cell;
    view.w = cell * COLS;
    view.h = cell * ROWS;
    view.dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = view.w + 'px';
    canvas.style.height = view.h + 'px';
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    view.bg = buildBackground();
    view.trails = document.createElement('canvas');
    view.trails.width = canvas.width;
    view.trails.height = canvas.height;
    view.tctx = view.trails.getContext('2d');
    view.tctx.scale(view.dpr, view.dpr);
    rebuildTrails();
}

function buildBackground() {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const g = c.getContext('2d');
    g.scale(view.dpr, view.dpr);
    const { cell, w, h } = view;
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1433');
    bg.addColorStop(1, '#050a1c');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // Snowy grid
    for (let i = 0; i <= COLS; i++) {
        const major = i % 4 === 0;
        g.strokeStyle = major ? 'rgba(129, 212, 250, 0.16)' : 'rgba(129, 212, 250, 0.06)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(i * cell + 0.5, 0);
        g.lineTo(i * cell + 0.5, h);
        g.moveTo(0, i * cell + 0.5);
        g.lineTo(w, i * cell + 0.5);
        g.stroke();
    }
    // Little fir trees in the corners for decoration
    for (const [x, y] of [[1.5, 1.5], [COLS - 1.5, 1.5], [1.5, ROWS - 1.5], [COLS - 1.5, ROWS - 1.5]]) {
        g.fillStyle = 'rgba(105, 240, 174, 0.18)';
        g.beginPath();
        g.moveTo(x * cell, (y - 1) * cell);
        g.lineTo((x + 0.8) * cell, (y + 0.7) * cell);
        g.lineTo((x - 0.8) * cell, (y + 0.7) * cell);
        g.closePath();
        g.fill();
    }
    return c;
}

const center = v => (v + 0.5) * view.cell;

function drawSegment(p, x1, y1, x2, y2) {
    const g = view.tctx;
    if (!g) return;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.shadowColor = p.color.glow;
    g.shadowBlur = view.cell * 0.9;
    g.strokeStyle = p.color.main;
    g.lineWidth = view.cell * 0.5;
    g.beginPath();
    g.moveTo(center(x1), center(y1));
    g.lineTo(center(x2), center(y2));
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = view.cell * 0.14;
    g.stroke();
    g.restore();
}

function rebuildTrails() {
    const g = view.tctx;
    if (!g) return;
    g.clearRect(0, 0, view.w, view.h);
    for (const p of game.players) {
        if (!p.alive || !p.path) continue;
        for (let i = 1; i < p.path.length; i++) {
            drawSegment(p, p.path[i - 1].x, p.path[i - 1].y, p.path[i].x, p.path[i].y);
        }
    }
}

function burst(x, y, color, n, speed = 1) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 8) * speed;
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.5 + Math.random() * 0.7, color });
    }
}

function render() {
    const { cell, dpr } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(view.bg, 0, 0, view.w, view.h);
    ctx.drawImage(view.trails, 0, 0, view.w, view.h);

    // Heads glide smoothly between cells
    const t = game.screen === 'play' && !game.paused ? Math.min(game.acc, 1) : 0;
    for (const p of game.players) {
        if (!p.alive || !p.dir) continue;
        const hx = center(p.x) + p.dir.x * t * cell * 0.9;
        const hy = center(p.y) + p.dir.y * t * cell * 0.9;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = p.color.main;
        ctx.lineWidth = cell * 0.5;
        ctx.beginPath();
        ctx.moveTo(center(p.x), center(p.y));
        ctx.lineTo(hx, hy);
        ctx.stroke();
        drawSled(p, hx, hy);
        ctx.restore();
    }

    for (const pt of game.particles) {
        ctx.globalAlpha = 1 - pt.t / pt.life;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(center(pt.x), center(pt.y), cell * 0.22, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Countdown / banner
    let text = null, size = 0.18;
    if (game.screen === 'countdown') {
        const n = Math.ceil(game.timer);
        text = n > 0 ? String(n) : 'LOS!';
        size = 0.3;
    } else if (game.screen === 'roundover') {
        text = game.banner;
        size = 0.075;
    } else if (game.screen === 'matchover') {
        text = 'Spiel fertig!';
        size = 0.09;
    }
    if (text) {
        ctx.font = `700 ${Math.round(view.w * size)}px Fredoka, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.strokeText(text, view.w / 2, view.h / 2);
        ctx.fillStyle = '#ffd54f';
        ctx.fillText(text, view.w / 2, view.h / 2);
    }
    // Who's who at the start of a round
    if (game.screen === 'countdown') {
        ctx.font = `600 ${Math.max(11, Math.round(cell * 1.3))}px Fredoka, sans-serif`;
        for (const p of game.players) {
            const dy = p.dir === DOWN ? -1.6 : 1.8;
            ctx.fillStyle = p.color.main;
            ctx.fillText(p.human && game.mode === 'bots' ? 'Du' : p.name, center(p.x), center(p.y) + dy * cell);
        }
    }
}

function drawSled(p, x, y) {
    const c = view.cell;
    const ang = Math.atan2(p.dir.y, p.dir.x);
    ctx.translate(x, y);
    ctx.rotate(ang);
    // glow
    ctx.fillStyle = p.color.glow;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, c * 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // runners
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, c * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-c * 0.7, -c * 0.42);
    ctx.lineTo(c * 0.5, -c * 0.42);
    ctx.quadraticCurveTo(c * 0.85, -c * 0.42, c * 0.8, -c * 0.1);
    ctx.moveTo(-c * 0.7, c * 0.42);
    ctx.lineTo(c * 0.5, c * 0.42);
    ctx.quadraticCurveTo(c * 0.85, c * 0.42, c * 0.8, c * 0.1);
    ctx.stroke();
    // body
    ctx.fillStyle = p.color.main;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-c * 0.6, -c * 0.3, c * 1.1, c * 0.6, c * 0.15) : ctx.rect(-c * 0.6, -c * 0.3, c * 1.1, c * 0.6);
    ctx.fill();
}

// ---------------------------------------------------------------------------
// HUD & overlays
// ---------------------------------------------------------------------------
function updateHud() {
    const box = $('hudPlayers');
    box.textContent = '';
    for (const p of game.players) {
        const el = document.createElement('span');
        el.className = 'pl' + (p.alive === false && ['play', 'roundover'].includes(game.screen) ? ' out' : '');
        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.style.color = p.color.main;
        const name = document.createElement('span');
        name.textContent = p.name;
        const stars = document.createElement('span');
        stars.className = 'stars';
        stars.textContent = '★'.repeat(p.wins) + '☆'.repeat(WINS_NEEDED - p.wins);
        el.append(dot, name, stars);
        box.appendChild(el);
    }
    if (!game.players.length) box.textContent = 'Wähl dini Gägner und fahr los!';
}

function showOverlay(el) {
    for (const id of ['titleOverlay', 'pauseOverlay', 'overOverlay']) $(id).classList.toggle('show', $(id) === el);
}

function setPaused(on) {
    if (on && game.mode === 'online') return;     // an online match can't be paused
    if (!['countdown', 'play'].includes(game.screen)) return;
    game.paused = on;
    showOverlay(on ? $('pauseOverlay') : null);
    $('pauseBtn').textContent = on ? '▶' : '⏸';
}

function toMenu() {
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    game.mode = 'bots';
    game.paused = false;
    $('pauseBtn').textContent = '⏸';
    game.players = [];
    game.grid.fill(0);
    rebuildTrails();
    setScreen('title');
    showOverlay($('titleOverlay'));
    renderChoices();
    updateHud();
}

function renderChoices() {
    for (const [segId, value] of [['botsSeg', String(game.bots)], ['diffSeg', game.diff]]) {
        $(segId).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === value));
    }
    const wins = store.get(`schlittespur.wins.${game.diff}`, 0);
    $('record').textContent = wins ? `Gwunnig Spiel uf Stufe ${diffLabel()}: ${wins} 🏆` : '';
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function queueTurn(p, d) {
    if (!p || !p.alive || game.screen === 'title') return;
    if (isGuest()) {
        game.net.send({ t: 'turn', d: Object.keys(DIR_BY_NAME).find(k => DIR_BY_NAME[k] === d) });
        Sound.turn();
        return;
    }
    const last = p.queue.length ? p.queue[p.queue.length - 1] : p.dir;
    if (d === last || d === opposite(last) || p.queue.length >= 3) return;
    p.queue.push(d);
    Sound.turn();
}

const WASD = { w: UP, a: LEFT, s: DOWN, d: RIGHT };
const ARROWS = { ArrowUp: UP, ArrowLeft: LEFT, ArrowDown: DOWN, ArrowRight: RIGHT };

document.addEventListener('keydown', e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (WASD[k] || ARROWS[k]) {
        e.preventDefault();
        for (const p of game.players) {
            if (!p.human || (game.mode === 'online' && p.id !== game.me)) continue;
            const map = p.keys === 'wasd' ? WASD : p.keys === 'arrows' ? ARROWS : { ...WASD, ...ARROWS };
            if (map[k]) queueTurn(p, map[k]);
        }
    } else if (k === 'p' || k === 'Escape') {
        setPaused(!game.paused);
    } else if (k === 'm') {
        Sound.toggle();
    } else if ((k === 'Enter' || k === ' ') && (game.screen === 'title' || $('overOverlay').classList.contains('show'))) {
        e.preventDefault();
        setupMatch(game.screen === 'title' ? 'bots' : game.mode);
    }
});

const swipe = { on: false, x: 0, y: 0 };
stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.overlay')) return;
    Sound.unlock();
    Object.assign(swipe, { on: true, x: e.clientX, y: e.clientY });
});
stage.addEventListener('pointermove', e => {
    if (!swipe.on) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
    queueTurn(myPlayer(), Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : (dy > 0 ? DOWN : UP));
    Object.assign(swipe, { x: e.clientX, y: e.clientY });
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(ev, () => { swipe.on = false; });

document.querySelectorAll('.dpad button').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        Sound.unlock();
        queueTurn(myPlayer(), DIR_BY_NAME[btn.dataset.dir]);
        btn.classList.add('active');
        if (navigator.vibrate) navigator.vibrate(8);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => btn.classList.remove('active'));
});

const markTouch = () => {
    if (document.body.classList.contains('touch')) return;
    document.body.classList.add('touch');
    $('hint').textContent = 'Wisch übers Spielfeld oder bruch d Pfiil';
    requestAnimationFrame(resize);
};
if (window.matchMedia('(pointer: coarse)').matches) markTouch();
window.addEventListener('touchstart', markTouch, { once: true, passive: true });

for (const segId of ['botsSeg', 'diffSeg']) {
    $(segId).addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (segId === 'botsSeg') { game.bots = Number(b.dataset.v); store.set('schlittespur.bots', game.bots); }
        else { game.diff = b.dataset.v; store.set('schlittespur.diff', game.diff); }
        renderChoices();
    });
}
$('playBtn').addEventListener('click', () => setupMatch('bots'));
$('duoBtn').addEventListener('click', () => setupMatch('duo'));
$('againBtn').addEventListener('click', () => {
    if (game.mode !== 'online') return setupMatch(game.mode);
    if (game.net.host) setupMatch('online');
    else { game.net.send({ t: 'again' }); $('overText').textContent = `Warte uf ${game.net.names[0]}…`; }
});

// ---------------------------------------------------------------------------
// Online
// ---------------------------------------------------------------------------
function guestRound(round) {
    game.round = round;
    game.grid.fill(0);
    game.particles = [];
    game.stepN = 0;
    game.lastWinner = null;
    game.players.forEach((p, i) => {
        const s = SLOTS[i];
        Object.assign(p, { x: s.x, y: s.y, dir: s.dir, queue: [], alive: true, path: [{ x: s.x, y: s.y }], prevX: s.x, prevY: s.y });
        game.grid[idx(s.x, s.y)] = i + 1;
    });
    rebuildTrails();
}

function guestStep(m) {
    if (m.n !== game.stepN + 1) {
        if (m.n > game.stepN && performance.now() - game.lastSync > 400) { game.lastSync = performance.now(); game.net.send({ t: 'sync' }); }
        return;
    }
    game.stepN = m.n;
    let crashedAny = false;
    for (const [id, x, y, ok, nx, ny] of m.p) {
        const p = game.players[id];
        if (!p || !p.alive) continue;
        if (!ok) { p.nx = nx; p.ny = ny; crash(p); crashedAny = true; continue; }
        if (x === p.x && y === p.y) continue;
        p.prevX = p.x; p.prevY = p.y; p.x = x; p.y = y;
        p.dir = DIRS.find(d => d.x === Math.sign(x - p.prevX) && d.y === Math.sign(y - p.prevY)) || p.dir;
        game.grid[idx(x, y)] = p.id + 1;
        p.path.push({ x, y });
        drawSegment(p, p.prevX, p.prevY, x, y);
    }
    if (crashedAny) { rebuildTrails(); updateHud(); }
}

function guestFull(m) {
    game.grid.fill(0);
    game.stepN = m.n;
    m.p.forEach((q, i) => {
        const p = game.players[i];
        p.path = [];
        for (let k = 0; k < q.path.length; k += 2) p.path.push({ x: q.path[k], y: q.path[k + 1] });
        p.alive = !!q.a;
        const last = p.path[p.path.length - 1] || { x: p.x, y: p.y };
        p.x = last.x; p.y = last.y; p.dir = DIRS[q.d] || p.dir;
        if (p.alive) for (const c of p.path) game.grid[idx(c.x, c.y)] = i + 1;
    });
    rebuildTrails();
    updateHud();
}

function startOnline(net) {
    game.net = net;
    game.me = net.you;
    setupMatch('online');
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'turn' && DIR_BY_NAME[m.d]) queueTurn(game.players[1], DIR_BY_NAME[m.d]);
            else if (m.t === 'sync') net.send({ t: 'full', n: game.stepN, p: game.players.map(p => ({ path: p.path.flatMap(c => [c.x, c.y]), a: p.alive ? 1 : 0, d: DIRS.indexOf(p.dir) })) });
            else if (m.t === 'again' && game.screen === 'matchover') setupMatch('online');
            else if (m.t === 'hello' && game.round) setScreen(game.screen, game.timer);
        } else if (m.t === 'sc') {
            if (m.screen === 'countdown' && m.round !== game.round) {
                if (m.round === 1) { game.players.forEach(p => { p.wins = 0; }); showOverlay(null); }
                guestRound(m.round);
            }
            game.players.forEach((p, i) => { p.wins = m.wins[i] ?? p.wins; });
            game.banner = m.banner;
            game.lastWinner = game.players[m.lw] || null;
            if (m.screen === 'roundover' && m.lw === game.me) Sound.roundWin();
            if (m.n !== undefined && m.n !== game.stepN && m.round === game.round) game.net.send({ t: 'sync' });
            setScreen(m.screen, m.screen === 'matchover' ? 1.4 : m.timer);
            updateHud();
        } else if (m.t === 'st') guestStep(m);
        else if (m.t === 'full') guestFull(m);
    });
    if (!net.host) net.send({ t: 'hello' });
}

const onlineOpts = {
    game: 'schlittespur', title: 'Schlittespur',
    onStart: startOnline,
    onEnd: () => { if (game.net) { game.net = null; toMenu(); } },
};
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('menuBtn').addEventListener('click', toMenu);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('quitBtn').addEventListener('click', toMenu);
$('pauseBtn').addEventListener('click', () => setPaused(!game.paused));
$('muteBtn').addEventListener('click', () => { Sound.unlock(); Sound.toggle(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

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
setScreen('title');
renderChoices();
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
Online.autoJoin(onlineOpts);
