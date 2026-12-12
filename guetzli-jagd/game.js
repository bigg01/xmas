// Christchindlis Guetzli-Jagd – a Swiss Christmas maze-chase arcade game.
// The Christchindli eats Guetzli, Zimtsterne turn the snowmen into prey, gifts give bonus points.
'use strict';

// ---------------------------------------------------------------------------
// Maze
// '#' wall  '.' cookie  'o' Zimtstern (power-up)  ' ' empty path
// '-' workshop door (snowmen only)  'G' snowmen workshop  'P' Chindli start
// Rows that are open at both edges are tunnels that wrap around.
// ---------------------------------------------------------------------------
const MAZE = [
    '###################',
    '#o.......#.......o#',
    '#.###.##.#.##.###.#',
    '#.#.............#.#',
    '#.#.##.#####.##.#.#',
    '#......#...#......#',
    '###.##.#.#.#.##.###',
    '###.#.........#.###',
    '   .#.###-###.#.   ',
    '###.#.#GGGGG#.#.###',
    '###...#######...###',
    '###.#.........#.###',
    '#...#.###.###.#...#',
    '#.#...#.....#...#.#',
    '#.#.#.#.###.#.#.#.#',
    '#o..#....P....#..o#',
    '##.##.##.#.##.##.##',
    '#.....#..#..#.....#',
    '#.###.#.###.#.###.#',
    '#.................#',
    '###################',
];
const COLS = MAZE[0].length;
const ROWS = MAZE.length;

const DOOR_EXIT = { x: 9, y: 7 };   // tile just above the workshop door
const HOUSE_CENTER = { x: 9, y: 9 };
const GIFT_TILE = { x: 9, y: 11 };
const CHINDLI_START = (() => {
    for (let y = 0; y < ROWS; y++) {
        const x = MAZE[y].indexOf('P');
        if (x >= 0) return { x, y };
    }
    return { x: 9, y: 15 };
})();

const UP = { x: 0, y: -1, name: 'up' };
const DOWN = { x: 0, y: 1, name: 'down' };
const LEFT = { x: -1, y: 0, name: 'left' };
const RIGHT = { x: 1, y: 0, name: 'right' };
const DIRS = [UP, LEFT, DOWN, RIGHT]; // tie-break order when choosing a direction
const DIR_BY_NAME = { up: UP, down: DOWN, left: LEFT, right: RIGHT };
const opposite = d => (d === UP ? DOWN : d === DOWN ? UP : d === LEFT ? RIGHT : LEFT);

const wrapX = x => (x + COLS) % COLS;
const cellAt = (x, y) => (y < 0 || y >= ROWS ? '#' : MAZE[y][wrapX(x)]);
const isTunnel = (x, y) => cellAt(x, y) === ' ' && (x < 3 || x > COLS - 4);

// ---------------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------------
// Scatter / chase phases (seconds, alternating). Early levels scatter longer and chase less.
const modeSchedule = level => (level <= 2
    ? [10, 12, 10, 15, 8, 20, 6, Infinity]
    : [7, 20, 7, 20, 5, 20, 5, Infinity]);
const GIFT_POINTS = [100, 300, 500, 700, 1000, 2000, 3000, 5000];
const GIFT_COLORS = [['#e53935', '#ffd54f'], ['#43a047', '#ffffff'], ['#1e88e5', '#ffd54f'],
                     ['#8e24aa', '#ffffff'], ['#ffd54f', '#e53935'], ['#ffffff', '#e53935']];
const EXTRA_LIFE_AT = 10000;
const START_LIVES = 3;

// Gentle ramp: level 1 is slow and forgiving, speed builds up over ~8 levels.
const chindliSpeed = level => 6.2 * (1 + Math.min(level - 1, 8) * 0.04);
const SNOWMAN_RATIO = [0.72, 0.78, 0.84, 0.88, 0.9, 0.92, 0.94, 0.96]; // snowman speed vs. Christchindli
const snowmanSpeed = level => chindliSpeed(level) * SNOWMAN_RATIO[Math.min(level, SNOWMAN_RATIO.length) - 1];
const frightSeconds = level => Math.max(1.2, 9 - (level - 1) * 0.8);
// Steering help
const TURN_GRACE = 0.35;   // can still take a corner up to this far (in tiles) past it
const WANT_MEMORY = 0.9;   // seconds a not-yet-possible direction is remembered

const SNOWMEN = [
    { name: 'Sleet', color: '#e53935', start: { x: 9, y: 7 }, dir: LEFT, corner: { x: COLS - 2, y: -2 } },
    { name: 'Slush', color: '#ec407a', start: { x: 9, y: 9 }, dir: UP, corner: { x: 1, y: -2 } },
    { name: 'Blizzard', color: '#29b6f6', start: { x: 7, y: 9 }, dir: RIGHT, corner: { x: COLS - 1, y: ROWS + 1 } },
    { name: 'Frostbite', color: '#ffa726', start: { x: 11, y: 9 }, dir: LEFT, corner: { x: 0, y: ROWS + 1 } },
];

const HEROES = ['Engeli', 'Sternli', 'Guetzli', 'Mailänderli', 'Brunsli', 'Grittibänz', 'Chläusli', 'Schneeflöckli', 'Tannli', 'Glöggli'];

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('de-CH');
const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
const ui = {
    score: $('hudScore'), best: $('hudBest'), level: $('hudLevel'), lives: $('hudLives'),
    title: $('titleOverlay'), pause: $('pauseOverlay'), over: $('overOverlay'),
    overTitle: $('overTitle'), overScore: $('overScore'), overNote: $('overNote'),
    name: $('playerName'), mute: $('muteBtn'), pauseBtn: $('pauseBtn'),
};

const store = {
    get(k, d) { try { const v = localStorage.getItem('chindliChase.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('chindliChase.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

// ---------------------------------------------------------------------------
// Sound (Web Audio, synthesized – no files to load)
// ---------------------------------------------------------------------------
const Sound = {
    ctx: null,
    muted: store.get('muted', false),
    lastCookie: 0,
    cookieFlip: false,

    unlock() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    },

    note(freq, start, dur, vol = 0.2, type = 'sine') {
        if (this.muted || !this.ctx) return;
        const t = this.ctx.currentTime + start;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
    },

    bell(freq, start, dur, vol = 0.18) {
        this.note(freq, start, dur, vol, 'sine');
        this.note(freq * 2.01, start, dur * 0.6, vol * 0.35, 'sine');
        this.note(freq * 3.0, start, dur * 0.3, vol * 0.12, 'triangle');
    },

    sweep(from, to, dur, vol = 0.15, type = 'square') {
        if (this.muted || !this.ctx) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + dur);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
    },

    cookie() {
        const now = performance.now();
        if (now - this.lastCookie < 60) return;
        this.lastCookie = now;
        this.cookieFlip = !this.cookieFlip;
        this.note(this.cookieFlip ? 1318.5 : 1568, 0, 0.06, 0.06, 'triangle');
    },
    power() { [784, 988, 1175, 1568].forEach((f, i) => this.bell(f, i * 0.06, 0.25, 0.14)); },
    eatSnowman() { this.sweep(300, 1600, 0.35, 0.12, 'triangle'); },
    gift() { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.bell(f, i * 0.07, 0.3, 0.12)); },
    extraLife() { [1568, 2093, 1568, 2093].forEach((f, i) => this.bell(f, i * 0.12, 0.3, 0.12)); },
    death() {
        [523.25, 493.88, 466.16, 440, 392, 349.23].forEach((f, i) => this.note(f, i * 0.14, 0.22, 0.12, 'triangle'));
    },
    // "Jingle Bells" (traditional, public domain) – opening phrase
    jingle() {
        const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
        const seq = [[E, .15], [E, .15], [E, .3], [E, .15], [E, .15], [E, .3], [E, .15], [G, .15], [C, .2], [D, .1], [E, .45]];
        let t = 0;
        for (const [f, d] of seq) { this.bell(f, t, d + 0.15, 0.13); t += d; }
    },
    // "Deck the Halls" (traditional, public domain) – first bar
    levelClear() {
        const notes = [[784, .3], [698.46, .1], [659.25, .2], [587.33, .2], [523.25, .2], [587.33, .2], [659.25, .2], [523.25, .4]];
        let t = 0;
        for (const [f, d] of notes) { this.bell(f, t, d + 0.15, 0.13); t += d; }
    },

    toggle() {
        this.muted = !this.muted;
        store.set('muted', this.muted);
        updateMuteButton();
    },
};

function updateMuteButton() {
    ui.mute.textContent = Sound.muted ? '🔇' : '🔊';
}

const vibrate = ms => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } };

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const game = {
    state: 'title',      // title | ready | play | dying | clear | over
    paused: false,
    timer: 0,
    time: 0,             // animation clock
    level: 1,
    score: 0,
    best: store.get('best', 0),
    lives: START_LIVES,
    extraGiven: false,
    pellets: [],         // per-row arrays of '.', 'o' or ''
    pelletsLeft: 0,
    pelletsEaten: 0,
    levelTime: 0,
    modeIndex: 0,
    modeTimer: 0,
    frightTimer: 0,
    chain: 0,
    freeze: 0,
    gift: null,          // { timer, points, colors }
    giftsSpawned: 0,
    popups: [],
    particles: [],
    playerName: '',
};

const chindli = { tx: 0, ty: 0, p: 0, dir: LEFT, want: LEFT, wantAt: 0, held: null, moving: false, face: 1 };
const snowmen = SNOWMEN.map(cfg => ({ ...cfg, tx: 0, ty: 0, p: 0, dir: cfg.dir, state: 'house', frightened: false, release: 0 }));

function resetPellets() {
    game.pellets = MAZE.map(row => [...row].map(c => (c === '.' || c === 'o' ? c : '')));
    game.pelletsLeft = game.pellets.flat().filter(Boolean).length;
    game.pelletsEaten = 0;
    game.giftsSpawned = 0;
    game.gift = null;
}

function resetPositions() {
    Object.assign(chindli, { tx: CHINDLI_START.x, ty: CHINDLI_START.y, p: 0, dir: LEFT, want: LEFT, wantAt: game.time, moving: false, face: -1 });
    const lv = game.level;
    // Seconds until each snowman leaves the workshop (later on easy levels)
    const releases = [0, Math.max(1, 4 - lv), Math.max(2, 11 - lv * 1.5), Math.max(3, 17 - lv * 2)];
    snowmen.forEach((s, i) => {
        Object.assign(s, {
            tx: s.start.x, ty: s.start.y, p: 0, dir: SNOWMEN[i].dir,
            state: i === 0 ? 'active' : 'house', frightened: false, release: releases[i],
        });
    });
    game.levelTime = 0;
    game.modeIndex = 0;
    game.modeTimer = modeSchedule(lv)[0];
    game.frightTimer = 0;
    game.chain = 0;
    game.freeze = 0;
    game.gift = null;
}

function startGame() {
    Sound.unlock();
    const typed = ui.name.value.trim();
    game.playerName = typed || HEROES[Math.floor(Math.random() * HEROES.length)];
    if (typed) store.set('name', typed);
    ui.name.blur();

    game.level = 1;
    game.score = 0;
    game.lives = START_LIVES;
    game.extraGiven = false;
    game.popups = [];
    game.particles = [];
    resetPellets();
    resetPositions();
    showOverlay(null);
    setState('ready', 2.4);
    Sound.jingle();
    updateHud();
}

function setState(state, timer = 0) {
    game.state = state;
    game.timer = timer;
    ui.pauseBtn.style.visibility = state === 'title' || state === 'over' ? 'hidden' : 'visible';
}

function showOverlay(el) {
    for (const o of [ui.title, ui.pause, ui.over]) o.classList.toggle('show', o === el);
}

function setPaused(p) {
    if (game.state === 'title' || game.state === 'over') return;
    game.paused = p;
    showOverlay(p ? ui.pause : null);
    ui.pauseBtn.textContent = p ? '▶' : '⏸';
}

function goToMenu() {
    game.paused = false;
    ui.pauseBtn.textContent = '⏸';
    setState('title');
    showOverlay(ui.title);
    resetPellets();
    resetPositions();
    Leaderboard.refresh();
}

// ---------------------------------------------------------------------------
// Movement. Each mover sits on tile (tx,ty) and is `p` (0..1) of the way to the
// next tile in `dir`. Decisions are made only at tile centers (p === 0).
// ---------------------------------------------------------------------------
function posOf(m) {
    return { x: m.tx + m.dir.x * m.p, y: m.ty + m.dir.y * m.p };
}

function reverseMover(m) {
    if (m.p > 0) {
        m.tx = wrapX(m.tx + m.dir.x);
        m.ty += m.dir.y;
        m.p = 1 - m.p;
    }
    m.dir = opposite(m.dir);
}

function advance(m, dist, choose, onTile) {
    let guard = 0;
    while (dist > 1e-9 && guard++ < 20) {
        if (m.p === 0) {
            const d = choose(m);
            if (!d) { m.moving = false; return; }
            m.dir = d;
        }
        m.moving = true;
        const need = 1 - m.p;
        if (dist >= need) {
            m.tx = wrapX(m.tx + m.dir.x);
            m.ty += m.dir.y;
            m.p = 0;
            dist -= need;
            if (onTile) onTile(m);
        } else {
            m.p += dist;
            dist = 0;
        }
    }
}

const chindliCanEnter = (x, y) => { const c = cellAt(x, y); return c !== '#' && c !== '-' && c !== 'G'; };

function chooseChindli(m) {
    if (m.want && chindliCanEnter(m.tx + m.want.x, m.ty + m.want.y)) return m.want;
    if (chindliCanEnter(m.tx + m.dir.x, m.ty + m.dir.y)) return m.dir;
    return null;
}

function snowmanCanEnter(s, x, y) {
    const c = cellAt(x, y);
    if (c === '#') return false;
    if (c === '-' || c === 'G') return s.state === 'leaving' || s.state === 'eaten';
    return true;
}

function snowmanTarget(s) {
    if (s.state === 'leaving') return DOOR_EXIT;
    if (s.state === 'eaten') return HOUSE_CENTER;
    const scatter = game.modeIndex % 2 === 0;
    if (scatter) return s.corner;
    const sp = { x: chindli.tx, y: chindli.ty };
    const d = chindli.dir;
    switch (s.name) {
        case 'Sleet': return sp;                                              // straight for Chindli
        case 'Slush': return { x: sp.x + d.x * 4, y: sp.y + d.y * 4 };       // cuts him off
        case 'Blizzard': {                                                   // flanks with Sleet
            const ax = sp.x + d.x * 2, ay = sp.y + d.y * 2;
            const lead = snowmen[0];
            return { x: ax * 2 - lead.tx, y: ay * 2 - lead.ty };
        }
        default: {                                                           // shy: backs off up close
            const dist = Math.hypot(s.tx - sp.x, s.ty - sp.y);
            return dist > 8 ? sp : s.corner;
        }
    }
}

function chooseSnowman(s) {
    let options = DIRS.filter(d => d !== opposite(s.dir) && snowmanCanEnter(s, s.tx + d.x, s.ty + d.y));
    if (!options.length) {
        const back = opposite(s.dir);
        return snowmanCanEnter(s, s.tx + back.x, s.ty + back.y) ? back : null;
    }
    if (s.frightened && s.state === 'active') return options[Math.floor(Math.random() * options.length)];
    const t = snowmanTarget(s);
    let best = options[0], bestD = Infinity;
    for (const d of options) {
        const dist = Math.hypot(s.tx + d.x - t.x, s.ty + d.y - t.y);
        if (dist < bestD - 1e-6) { bestD = dist; best = d; }
    }
    return best;
}

function snowmanArrived(s) {
    if (s.state === 'leaving' && s.tx === DOOR_EXIT.x && s.ty === DOOR_EXIT.y) {
        s.state = 'active';
        s.dir = LEFT;
    } else if (s.state === 'eaten' && s.tx === HOUSE_CENTER.x && s.ty === HOUSE_CENTER.y) {
        s.state = 'leaving';
        s.frightened = false;
        s.dir = UP;
    }
}

// ---------------------------------------------------------------------------
// Eating & scoring
// ---------------------------------------------------------------------------
function addScore(points) {
    game.score += points;
    if (!game.extraGiven && game.score >= EXTRA_LIFE_AT) {
        game.extraGiven = true;
        game.lives++;
        Sound.extraLife();
        popup(chindli.tx, chindli.ty - 1, '+1 👼', '#69f0ae');
    }
    if (game.score > game.best) {
        game.best = game.score;
        store.set('best', game.best);
    }
    updateHud();
}

function chindliArrived(m) {
    const row = game.pellets[m.ty];
    const c = row && row[m.tx];
    if (c) {
        row[m.tx] = '';
        game.pelletsLeft--;
        game.pelletsEaten++;
        if (c === '.') {
            addScore(10);
            Sound.cookie();
        } else {
            addScore(50);
            startFright();
        }
        if ((game.pelletsEaten === 60 || game.pelletsEaten === 130) && !game.gift) spawnGift();
        if (game.pelletsLeft === 0) levelCleared();
    }
    if (game.gift && m.tx === GIFT_TILE.x && m.ty === GIFT_TILE.y) {
        addScore(game.gift.points);
        popup(GIFT_TILE.x, GIFT_TILE.y, String(game.gift.points), '#ffd54f');
        burst(GIFT_TILE.x, GIFT_TILE.y, game.gift.colors, 18);
        game.gift = null;
        Sound.gift();
    }
}

function spawnGift() {
    const i = Math.min(game.level - 1, GIFT_POINTS.length - 1);
    game.gift = {
        timer: 9 + Math.random(),
        points: GIFT_POINTS[i],
        colors: GIFT_COLORS[(game.level - 1 + game.giftsSpawned) % GIFT_COLORS.length],
    };
    game.giftsSpawned++;
}

function startFright() {
    const secs = frightSeconds(game.level);
    game.frightTimer = secs;
    game.chain = 0;
    for (const s of snowmen) {
        if (s.state === 'eaten') continue;
        s.frightened = true;
        if (s.state === 'active') reverseMover(s);
    }
    const sp = posOf(chindli);
    burst(sp.x, sp.y, ['#ffffff', '#e53935'], 14);
    Sound.power();
    vibrate(25);
}

function eatSnowman(s) {
    s.state = 'eaten';
    s.frightened = false;
    const points = 200 * 2 ** game.chain;
    game.chain = Math.min(game.chain + 1, 3);
    addScore(points);
    const p = posOf(s);
    popup(p.x, p.y, String(points), '#81d4fa');
    burst(p.x, p.y, ['#ffffff', '#b3e5fc'], 22);
    game.freeze = 0.5;
    Sound.eatSnowman();
    vibrate(30);
}

function chindliCaught() {
    setState('dying', 1.8);
    game.lives--;
    game.gift = null;
    updateHud();
    Sound.death();
    vibrate([60, 40, 120]);
}

function levelCleared() {
    setState('clear', 2.6);
    Sound.levelClear();
}

function gameOver() {
    setState('over');
    ui.overTitle.textContent = 'Fertig gspilt';
    ui.overScore.textContent = fmt(game.score);
    ui.overNote.textContent = game.score > 0 ? 'Din Punktestand flügt a d Bestenliste…' : '';
    showOverlay(ui.over);
    if (game.score > 0) {
        Leaderboard.submit(game.playerName, game.score, game.level).then(rank => {
            ui.overNote.textContent = rank
                ? `🎉 ${game.playerName}, du bisch Nummer ${rank} uf de Bestenliste!`
                : `Guet gspilt, ${game.playerName}! Du bisch bis Level ${game.level} cho.`;
        });
    }
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------
function popup(x, y, text, color) {
    game.popups.push({ x, y, text, color, t: 0 });
}

function burst(x, y, colors, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 1.5 + Math.random() * 3.5;
        game.particles.push({
            x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1,
            life: 0.6 + Math.random() * 0.5, t: 0,
            color: colors[i % colors.length],
        });
    }
}

function updateEffects(dt) {
    game.popups = game.popups.filter(p => (p.t += dt) < 1.1);
    game.particles = game.particles.filter(p => {
        p.t += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 4 * dt;
        return p.t < p.life;
    });
}

// ---------------------------------------------------------------------------
// Update loop
// ---------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    updateEffects(dt);
    if (game.paused) return;

    switch (game.state) {
        case 'ready':
            if ((game.timer -= dt) <= 0) setState('play');
            break;
        case 'play':
            if (game.freeze > 0) { game.freeze -= dt; break; }
            // Small fixed sub-steps keep collisions reliable on slow frames.
            for (let left = dt; left > 0 && game.state === 'play' && game.freeze <= 0; left -= 1 / 120) {
                step(Math.min(left, 1 / 120));
            }
            break;
        case 'dying':
            if ((game.timer -= dt) <= 0) {
                if (game.lives <= 0) gameOver();
                else { resetPositions(); setState('ready', 1.6); }
            }
            break;
        case 'clear':
            if ((game.timer -= dt) <= 0) {
                game.level++;
                resetPellets();
                resetPositions();
                setState('ready', 1.8);
                updateHud();
            }
            break;
    }
}

function step(dt) {
    game.levelTime += dt;

    // Scatter/chase schedule (paused while the snowmen are frightened)
    if (game.frightTimer > 0) {
        game.frightTimer -= dt;
        if (game.frightTimer <= 0) {
            for (const s of snowmen) s.frightened = false;
            game.chain = 0;
        }
    } else if ((game.modeTimer -= dt) <= 0 && game.modeIndex < modeSchedule(game.level).length - 1) {
        game.modeIndex++;
        game.modeTimer = modeSchedule(game.level)[game.modeIndex];
        for (const s of snowmen) if (s.state === 'active') reverseMover(s);
    }

    if (game.gift && (game.gift.timer -= dt) <= 0) game.gift = null;

    // Chindli
    steerAssist();
    const sSpeed = chindliSpeed(game.level) * (game.frightTimer > 0 ? 1.06 : 1);
    advance(chindli, sSpeed * dt, chooseChindli, chindliArrived);
    if (chindli.dir.x) chindli.face = chindli.dir.x;
    if (game.state !== 'play') return; // level cleared mid-step

    // Snowmen
    const base = snowmanSpeed(game.level);
    for (const s of snowmen) {
        if (s.state === 'house') {
            if (game.levelTime >= s.release) s.state = 'leaving';
            continue;
        }
        let speed = base;
        if (s.state === 'eaten') speed = 15;
        else if (s.state === 'leaving') speed = base * 0.6;
        else if (s.frightened) speed = base * 0.55;
        else if (isTunnel(s.tx, s.ty)) speed = base * 0.55;
        else if (s.name === 'Sleet' && game.pelletsLeft < 20) speed = base * 1.08;
        advance(s, speed * dt, chooseSnowman, snowmanArrived);
    }

    // Collisions
    const sp = posOf(chindli);
    for (const s of snowmen) {
        if (s.state !== 'active' && s.state !== 'leaving') continue;
        const p = posOf(s);
        let dx = Math.abs(p.x - sp.x);
        dx = Math.min(dx, COLS - dx);
        if (Math.hypot(dx, p.y - sp.y) < 0.6) {
            if (s.frightened) eatSnowman(s);
            else { chindliCaught(); return; }
        }
    }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const view = { T: 20, w: 0, h: 0, dpr: 1, maze: null, mazeFlash: null, lights: [] };

function resize() {
    const r = stage.getBoundingClientRect();
    const T = Math.max(8, Math.floor(Math.min((r.width - 20) / COLS, (r.height - 20) / ROWS)));
    view.T = T;
    view.w = T * COLS;
    view.h = T * ROWS;
    view.dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = view.w + 'px';
    canvas.style.height = view.h + 'px';
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    view.maze = buildMazeLayer(false);
    view.mazeFlash = buildMazeLayer(true);
    buildLights();
}

const isWall = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && MAZE[y][x] === '#';

function buildMazeLayer(flash) {
    const { T, dpr } = view;
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    // Night sky with a hint of northern lights
    const bg = g.createLinearGradient(0, 0, 0, view.h);
    bg.addColorStop(0, '#0d1b3d');
    bg.addColorStop(1, '#060d22');
    g.fillStyle = bg;
    g.fillRect(0, 0, view.w, view.h);
    const aurora = g.createRadialGradient(view.w * 0.5, 0, 0, view.w * 0.5, 0, view.w * 0.8);
    aurora.addColorStop(0, 'rgba(105, 240, 174, 0.10)');
    aurora.addColorStop(1, 'rgba(105, 240, 174, 0)');
    g.fillStyle = aurora;
    g.fillRect(0, 0, view.w, view.h);

    // Workshop floor: warm glow
    const floor = g.createLinearGradient(0, 9 * T, 0, 10 * T);
    floor.addColorStop(0, 'rgba(255, 167, 38, 0.30)');
    floor.addColorStop(1, 'rgba(121, 85, 72, 0.45)');
    g.fillStyle = floor;
    g.fillRect(7 * T, 9 * T, 5 * T, T);

    // Walls as fir garlands: thick dark stroke, lighter inner stroke, snow on top.
    const passes = flash
        ? [{ w: 0.78, c: '#cfe8ff' }, { w: 0.56, c: '#ffffff' }]
        : [{ w: 0.78, c: '#0b3d20' }, { w: 0.56, c: '#1e7a3c' }, { w: 0.22, c: 'rgba(255,255,255,0.55)', dy: -0.16 }];
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const pass of passes) {
        const dy = (pass.dy || 0) * T;
        g.strokeStyle = pass.c;
        g.fillStyle = pass.c;
        g.lineWidth = pass.w * T;
        const snow = Boolean(pass.dy); // snow only settles on the top edges
        g.beginPath();
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (!isWall(x, y) || (snow && isWall(x, y - 1))) continue;
                const cx = (x + 0.5) * T, cy = (y + 0.5) * T + dy;
                g.moveTo(cx, cy);
                g.lineTo(cx + 0.01, cy);
                if (isWall(x + 1, y) && !(snow && isWall(x + 1, y - 1))) { g.moveTo(cx, cy); g.lineTo(cx + T, cy); }
                if (!snow && isWall(x, y + 1)) { g.moveTo(cx, cy); g.lineTo(cx, cy + T); }
            }
        }
        g.stroke();
        if (!pass.dy) {
            for (let y = 0; y < ROWS - 1; y++) {
                for (let x = 0; x < COLS - 1; x++) {
                    if (isWall(x, y) && isWall(x + 1, y) && isWall(x, y + 1) && isWall(x + 1, y + 1)) {
                        g.fillRect((x + 0.5) * T, (y + 0.5) * T, T, T);
                    }
                }
            }
        }
    }

    // Candy-striped door
    const dx = 9 * T, dy = 8 * T + T * 0.38, dw = T, dh = T * 0.24;
    g.save();
    g.beginPath();
    g.rect(dx - 1, dy, dw + 2, dh);
    g.clip();
    g.fillStyle = '#ffffff';
    g.fillRect(dx - 1, dy, dw + 2, dh);
    g.strokeStyle = '#e53935';
    g.lineWidth = T * 0.12;
    for (let i = -2; i < 6; i++) {
        g.beginPath();
        g.moveTo(dx + i * T * 0.25, dy + dh);
        g.lineTo(dx + i * T * 0.25 + dh, dy);
        g.stroke();
    }
    g.restore();
    return c;
}

function buildLights() {
    // Deterministic pseudo-random so the lights don't jump around on resize.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const colors = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#ff80ab'];
    view.lights = [];
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (!isWall(x, y)) continue;
            for (const d of DIRS) {
                if (isWall(x + d.x, y + d.y) || cellAt(x + d.x, y + d.y) === '#') continue;
                if (y + d.y < 0 || y + d.y >= ROWS || rnd() > 0.22) continue;
                view.lights.push({
                    x: x + 0.5 + d.x * 0.3, y: y + 0.5 + d.y * 0.3,
                    color: colors[Math.floor(rnd() * colors.length)], phase: rnd() * Math.PI * 2,
                });
            }
        }
    }
}

function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

function render() {
    const { T, dpr } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);

    const flashing = game.state === 'clear' && game.timer < 1.8 && Math.floor(game.time * 5) % 2 === 0;
    ctx.drawImage(flashing ? view.mazeFlash : view.maze, 0, 0, view.w, view.h);

    // Twinkling garland lights
    for (const l of view.lights) {
        const a = 0.45 + 0.55 * Math.max(0, Math.sin(game.time * 2.2 + l.phase));
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = l.color;
        circle(l.x * T, l.y * T, T * 0.2);
        ctx.globalAlpha = a;
        circle(l.x * T, l.y * T, T * 0.09);
    }
    ctx.globalAlpha = 1;

    drawPellets();
    if (game.gift) drawGift(GIFT_TILE.x + 0.5, GIFT_TILE.y + 0.5, game.gift.colors, game.gift.timer < 2);

    const hideSnowmen = game.state === 'dying' && game.timer < 1.3;
    if (!hideSnowmen && game.state !== 'clear') {
        for (const s of snowmen) {
            if (game.freeze > 0 && s.state === 'eaten' && s.p === 0 && hiddenAfterEat(s)) continue;
            drawWrapped(s, drawSnowman);
        }
    }
    drawWrapped(chindli, drawChindli);

    // Particles & score popups
    for (const p of game.particles) {
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        circle(p.x * T + T / 2, p.y * T + T / 2, T * 0.09);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of game.popups) {
        ctx.globalAlpha = 1 - p.t / 1.1;
        ctx.font = `700 ${Math.round(T * 0.75)}px Fredoka, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        const y = (p.y + 0.5 - p.t * 0.8) * T;
        ctx.strokeText(p.text, (p.x + 0.5) * T, y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, (p.x + 0.5) * T, y);
    }
    ctx.globalAlpha = 1;

    // Banner text below the workshop
    let banner = null;
    if (game.state === 'ready') banner = game.level === 1 && game.score === 0 ? 'PARAT?' : `LEVEL ${game.level}`;
    else if (game.state === 'clear') banner = 'SUPER GMACHT!';
    if (banner) {
        ctx.font = `700 ${Math.round(T * 0.9)}px Fredoka, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#7f0000';
        ctx.strokeText(banner, view.w / 2, 11.5 * T);
        ctx.fillStyle = '#ffd54f';
        ctx.fillText(banner, view.w / 2, 11.5 * T);
    }
}

// Eaten snowmen are invisible during the short freeze that shows the points.
function hiddenAfterEat(s) {
    return game.popups.some(p => p.t < 0.5 && Math.abs(p.x - s.tx) < 1 && Math.abs(p.y - s.ty) < 1);
}

function drawWrapped(m, fn) {
    const p = posOf(m);
    fn(m, p.x, p.y);
    if (p.x < 0.5) fn(m, p.x + COLS, p.y);
    if (p.x > COLS - 1.5) fn(m, p.x - COLS, p.y);
}

function drawPellets() {
    const T = view.T;
    const pulse = 1 + Math.sin(game.time * 6) * 0.12;
    for (let y = 0; y < ROWS; y++) {
        const row = game.pellets[y];
        if (!row) continue;
        for (let x = 0; x < COLS; x++) {
            const c = row[x];
            if (!c) continue;
            const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
            if (c === '.') {
                // Cookie
                ctx.fillStyle = '#d7a061';
                circle(cx, cy, T * 0.13);
                if (T >= 18) {
                    ctx.fillStyle = '#5d3a1a';
                    circle(cx - T * 0.04, cy - T * 0.03, T * 0.025);
                    circle(cx + T * 0.05, cy + T * 0.03, T * 0.025);
                }
            } else {
                drawZimtstern(cx, cy, T * 0.5 * pulse);
            }
        }
    }
}

function drawStar(cx, cy, outer, inner, fill, stroke, lw) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const rad = i % 2 ? inner : outer;
        const ang = -Math.PI / 2 + i * Math.PI / 5;
        const px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = lw;
        ctx.strokeStyle = stroke;
        ctx.stroke();
    }
}

// Zimtstern: cinnamon star cookie with white icing
function drawZimtstern(cx, cy, s) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#ffe082';
    circle(cx, cy, s * 0.75);
    ctx.globalAlpha = 1;
    drawStar(cx, cy, s * 0.62, s * 0.3, '#8d5524', '#6d3f19', Math.max(1, s * 0.06));
    drawStar(cx, cy - s * 0.03, s * 0.5, s * 0.24, '#fffdf5');
}

function drawGift(x, y, [box, ribbon], blink) {
    if (blink && Math.floor(game.time * 8) % 2) return;
    const T = view.T;
    const s = T * 0.62 * (1 + Math.sin(game.time * 4) * 0.05);
    const cx = x * T, cy = y * T + T * 0.05;
    ctx.fillStyle = box;
    ctx.fillRect(cx - s / 2, cy - s / 2 + s * 0.15, s, s * 0.85);
    ctx.fillRect(cx - s * 0.56, cy - s / 2, s * 1.12, s * 0.22);
    ctx.fillStyle = ribbon;
    ctx.fillRect(cx - s * 0.08, cy - s / 2, s * 0.16, s);
    ctx.fillRect(cx - s / 2, cy + s * 0.05, s, s * 0.14);
    ctx.beginPath();
    ctx.ellipse(cx - s * 0.18, cy - s * 0.58, s * 0.18, s * 0.1, -0.5, 0, Math.PI * 2);
    ctx.ellipse(cx + s * 0.18, cy - s * 0.58, s * 0.18, s * 0.1, 0.5, 0, Math.PI * 2);
    ctx.fill();
}

const dirAngle = d => (d === RIGHT ? 0 : d === DOWN ? Math.PI / 2 : d === LEFT ? Math.PI : -Math.PI / 2);

function drawChindli(m, x, y) {
    const T = view.T;
    const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
    let r = T * 0.46;
    let mouth;
    let spin = 0;

    if (game.state === 'dying') {
        const k = Math.min(1, Math.max(0, (1.8 - game.timer) / 1.4));
        mouth = 0.1 + k * Math.PI * 0.9;
        spin = k * Math.PI * 2;
        r *= 1 - k * 0.3;
        if (k >= 1) return;
    } else {
        const chomp = m.moving && game.state === 'play' && !game.paused;
        mouth = chomp ? (Math.sin(game.time * 22) + 1) / 2 * Math.PI * 0.24 + 0.04 : Math.PI * 0.14;
    }
    const a = dirAngle(m.dir) + spin;
    const side = m.face || 1;

    ctx.save();
    ctx.translate(cx, cy);

    // Soft golden glow
    const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.6);
    glow.addColorStop(0, 'rgba(255, 236, 140, 0.35)');
    glow.addColorStop(1, 'rgba(255, 236, 140, 0)');
    ctx.fillStyle = glow;
    circle(0, 0, r * 1.6);

    // Wings behind the head, gently flapping
    const flap = Math.sin(game.time * 10) * 0.25;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (const w of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(w * r * 0.95, r * 0.05, r * 0.55, r * 0.28, w * (0.5 + flap), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = 'rgba(179, 229, 252, 0.8)';
    for (const w of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(w * r * 1.05, r * 0.12, r * 0.35, r * 0.14, w * (0.5 + flap), 0, Math.PI * 2);
        ctx.fill();
    }

    // Everything outside the mouth wedge
    ctx.beginPath();
    ctx.rect(-T, -T * 1.2, T * 2, T * 2.4);
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 2, a - mouth, a + mouth);
    ctx.closePath();
    ctx.save();
    ctx.clip('evenodd');

    // Face
    ctx.fillStyle = '#fbd9bd';
    circle(0, 0, r);
    // White robe collar with golden trim
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    circle(0, r * 1.25, r * 0.7);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.arc(0, r * 1.25, r * 0.7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();
    // Golden curls framing the face
    ctx.fillStyle = '#ffcc33';
    for (let i = 0; i <= 6; i++) {
        const ang = Math.PI * (1.0 + i / 6);
        circle(Math.cos(ang) * r * 0.82, Math.sin(ang) * r * 0.78 - r * 0.05, r * 0.27);
    }
    circle(-r * 0.92, r * 0.25, r * 0.22);
    circle(r * 0.92, r * 0.25, r * 0.22);
    ctx.fillStyle = '#f5b400';
    circle(-r * 0.35, -r * 0.8, r * 0.12);
    circle(r * 0.3, -r * 0.85, r * 0.12);
    // Eye & rosy cheek
    const horizontal = m.dir === LEFT || m.dir === RIGHT;
    const ex = horizontal ? side * r * 0.14 : side * r * 0.3;
    const ey = horizontal ? -r * 0.22 : -r * 0.1;
    ctx.fillStyle = '#1e3a8a';
    circle(ex, ey, r * 0.1);
    ctx.fillStyle = '#ffffff';
    circle(ex + r * 0.03, ey - r * 0.03, r * 0.035);
    ctx.fillStyle = 'rgba(236, 64, 122, 0.4)';
    circle(ex + side * r * 0.12, ey + r * 0.24, r * 0.13);
    ctx.restore();

    // Golden crown with a star (drawn over the curls, not cut by the mouth)
    ctx.fillStyle = '#ffc107';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.82);
    ctx.lineTo(-r * 0.55, -r * 1.12);
    ctx.lineTo(-r * 0.27, -r * 0.98);
    ctx.lineTo(0, -r * 1.22);
    ctx.lineTo(r * 0.27, -r * 0.98);
    ctx.lineTo(r * 0.55, -r * 1.12);
    ctx.lineTo(r * 0.5, -r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e53935';
    circle(0, -r * 0.92, r * 0.07);
    const tw = 0.8 + Math.sin(game.time * 6) * 0.2;
    drawStar(0, -r * 1.36, r * 0.24 * tw, r * 0.1 * tw, '#fff59d');

    // Inside of the mouth
    if (game.state !== 'dying') {
        ctx.fillStyle = '#7f0000';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r * 0.55, a - mouth * 0.7, a + mouth * 0.7);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

function drawSnowman(s, x, y) {
    const T = view.T;
    let cx = (x + 0.5) * T, cy = (y + 0.5) * T;
    if (s.state === 'house') cy += Math.sin(game.time * 6 + s.start.x) * T * 0.12;
    const d = s.state === 'house' ? (Math.sin(game.time * 2 + s.start.x) > 0 ? LEFT : RIGHT) : s.dir;
    const look = { x: d.x * T * 0.05, y: d.y * T * 0.05 };
    const eaten = s.state === 'eaten';
    const fright = s.frightened && !eaten;
    const flash = fright && game.frightTimer < 2 && Math.floor(game.time * 6) % 2 === 0;
    const wobble = fright ? Math.sin(game.time * 14) * T * 0.03 : 0;

    if (!eaten) {
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + T * 0.44, T * 0.3, T * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        // Body
        const body = fright ? (flash ? '#ffffff' : '#3949ab') : '#f4f8ff';
        ctx.fillStyle = body;
        circle(cx + wobble, cy + T * 0.17, T * 0.29);
        circle(cx - wobble, cy - T * 0.14, T * 0.21);
        if (!fright) {
            ctx.fillStyle = 'rgba(120, 160, 210, 0.35)';
            circle(cx + T * 0.08, cy + T * 0.22, T * 0.2);
            ctx.fillStyle = '#f4f8ff';
            circle(cx - T * 0.02, cy + T * 0.14, T * 0.22);
            // Coal buttons
            ctx.fillStyle = '#263238';
            circle(cx, cy + T * 0.1, T * 0.035);
            circle(cx, cy + T * 0.24, T * 0.035);
            // Scarf
            ctx.fillStyle = s.color;
            ctx.fillRect(cx - T * 0.2, cy - T * 0.01, T * 0.4, T * 0.07);
            ctx.fillRect(cx + T * 0.08, cy - T * 0.01, T * 0.07, T * 0.2);
        }
    }

    // Top hat
    const hatColor = fright ? (flash ? '#e53935' : '#1a237e') : '#212121';
    ctx.fillStyle = hatColor;
    ctx.fillRect(cx - T * 0.24 - wobble, cy - T * 0.36, T * 0.48, T * 0.06);
    ctx.fillRect(cx - T * 0.15 - wobble, cy - T * 0.58, T * 0.3, T * 0.23);
    if (!fright) {
        ctx.fillStyle = s.color;
        ctx.fillRect(cx - T * 0.15, cy - T * 0.42, T * 0.3, T * 0.05);
    }

    // Face
    const fx = cx - wobble, fy = cy - T * 0.15;
    if (fright) {
        ctx.fillStyle = flash ? '#e53935' : '#ffffff';
        circle(fx - T * 0.07, fy - T * 0.02, T * 0.035);
        circle(fx + T * 0.07, fy - T * 0.02, T * 0.035);
        ctx.strokeStyle = flash ? '#e53935' : '#ffffff';
        ctx.lineWidth = Math.max(1, T * 0.03);
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
            const px = fx - T * 0.1 + i * T * 0.05;
            const py = fy + T * 0.09 + (i % 2 ? -1 : 1) * T * 0.02;
            i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
        return;
    }
    // Eyes (eaten snowmen are just a floating hat and eyes heading home)
    ctx.fillStyle = eaten ? '#ffffff' : '#263238';
    const er = eaten ? T * 0.06 : T * 0.035;
    circle(fx - T * 0.07 + look.x, fy - T * 0.03 + look.y, er);
    circle(fx + T * 0.07 + look.x, fy - T * 0.03 + look.y, er);
    if (eaten) {
        ctx.fillStyle = '#1565c0';
        circle(fx - T * 0.07 + look.x * 1.6, fy - T * 0.03 + look.y * 1.6, er * 0.5);
        circle(fx + T * 0.07 + look.x * 1.6, fy - T * 0.03 + look.y * 1.6, er * 0.5);
        return;
    }
    // Angry brows
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = Math.max(1, T * 0.03);
    ctx.beginPath();
    ctx.moveTo(fx - T * 0.12, fy - T * 0.11);
    ctx.lineTo(fx - T * 0.03, fy - T * 0.07);
    ctx.moveTo(fx + T * 0.12, fy - T * 0.11);
    ctx.lineTo(fx + T * 0.03, fy - T * 0.07);
    ctx.stroke();
    // Carrot nose pointing where he's heading
    const nx = d.x || 0.25, ny = d.y;
    ctx.fillStyle = '#ff7043';
    ctx.beginPath();
    ctx.moveTo(fx - ny * T * 0.04, fy + T * 0.03 + nx * T * 0.03);
    ctx.lineTo(fx + ny * T * 0.04, fy + T * 0.03 - nx * T * 0.03);
    ctx.lineTo(fx + nx * T * 0.2, fy + T * 0.03 + ny * T * 0.14);
    ctx.closePath();
    ctx.fill();
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const hudCache = {};
function setText(el, key, value) {
    if (hudCache[key] !== value) { hudCache[key] = value; el.textContent = value; }
}
function updateHud() {
    setText(ui.score, 'score', fmt(game.score));
    setText(ui.best, 'best', fmt(Math.max(game.best, Leaderboard.top)));
    setText(ui.level, 'level', String(game.level));
    setText(ui.lives, 'lives', '👼'.repeat(Math.max(0, Math.min(game.lives, 6))) || '–');
}

// ---------------------------------------------------------------------------
// Input: keyboard, swipe on the board, on-screen d-pad
// ---------------------------------------------------------------------------
function steer(dir) {
    if (!dir) return;
    chindli.want = dir;
    chindli.wantAt = game.time;
}

// Makes turning forgiving: late corner taking, instant reversing, and a short
// memory so an early swipe doesn't cause a surprise turn much later.
function steerAssist() {
    const m = chindli;
    if (m.held) { m.want = m.held; m.wantAt = game.time; }     // d-pad held down
    const want = m.want;
    if (!want || want === m.dir) return;
    if (want === opposite(m.dir)) {
        if (m.p > 0) reverseMover(m);
        else m.dir = want;
        return;
    }
    // Just passed a junction that allows the wanted direction: snap back and turn.
    if (m.p > 0 && m.p <= TURN_GRACE && chindliCanEnter(m.tx + want.x, m.ty + want.y)) {
        m.p = 0;
        m.dir = want;
        return;
    }
    // Forget a direction that hasn't been possible for a while.
    if (game.time - m.wantAt > WANT_MEMORY) m.want = m.dir;
}

const KEY_DIRS = {
    ArrowUp: UP, ArrowDown: DOWN, ArrowLeft: LEFT, ArrowRight: RIGHT,
    w: UP, s: DOWN, a: LEFT, d: RIGHT, W: UP, S: DOWN, A: LEFT, D: RIGHT,
};

document.addEventListener('keydown', e => {
    if (e.target === ui.name) {
        if (e.key === 'Enter') { e.preventDefault(); startGame(); }
        return;
    }
    if (KEY_DIRS[e.key]) {
        e.preventDefault();
        steer(KEY_DIRS[e.key]);
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        setPaused(!game.paused);
    } else if (e.key === 'm' || e.key === 'M') {
        Sound.toggle();
    } else if ((e.key === 'Enter' || e.key === ' ') && (game.state === 'title' || game.state === 'over')) {
        e.preventDefault();
        startGame();
    } else if (e.key === ' ') {
        e.preventDefault();
    }
});

// Swipe anywhere on the board; a new swipe can start without lifting the finger.
const swipe = { active: false, x: 0, y: 0 };
stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.overlay')) return;
    swipe.active = true;
    swipe.x = e.clientX;
    swipe.y = e.clientY;
    Sound.unlock();
});
stage.addEventListener('pointermove', e => {
    if (!swipe.active) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : (dy > 0 ? DOWN : UP));
    swipe.x = e.clientX;
    swipe.y = e.clientY;
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(ev, () => { swipe.active = false; });

document.querySelectorAll('.dpad button').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        Sound.unlock();
        steer(DIR_BY_NAME[btn.dataset.dir]);
        chindli.held = DIR_BY_NAME[btn.dataset.dir];
        btn.classList.add('active');
        vibrate(8);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
        btn.addEventListener(ev, () => {
            btn.classList.remove('active');
            if (chindli.held === DIR_BY_NAME[btn.dataset.dir]) chindli.held = null;
        });
    }
});

// Show the d-pad on touch devices (and as soon as anyone touches the screen).
const markTouch = () => {
    if (!document.body.classList.contains('touch')) {
        document.body.classList.add('touch');
        $('controlsHint').textContent = 'Wisch übers Spielfeld oder bruch d Pfiil';
        requestAnimationFrame(resize);
    }
};
if (window.matchMedia('(pointer: coarse)').matches) markTouch();
window.addEventListener('touchstart', markTouch, { once: true, passive: true });

$('playBtn').addEventListener('click', startGame);
$('againBtn').addEventListener('click', startGame);
$('menuBtn').addEventListener('click', goToMenu);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('quitBtn').addEventListener('click', goToMenu);
ui.pauseBtn.addEventListener('click', () => setPaused(!game.paused));
ui.mute.addEventListener('click', () => { Sound.unlock(); Sound.toggle(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state !== 'title') setPaused(true); });
window.addEventListener('blur', () => { if (['play', 'ready'].includes(game.state)) setPaused(true); });

// ---------------------------------------------------------------------------
// Leaderboard (Go backend: GET/POST /api/scores, GET /api/health)
// ---------------------------------------------------------------------------
const Leaderboard = {
    candidates: [...new Set([
        '/api',
        'https://xmas.guggenbuehl.net/api',
        'https://chindli.apps.g01.containerize.ch/api',
        ...(['localhost', '127.0.0.1'].includes(location.hostname) ? ['http://localhost:8080/api'] : []),
    ])],
    base: null,
    rankings: [],
    available: null,
    top: 0,
    lastEntry: null,

    async fetchT(url, opts = {}, ms = 3000) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), ms);
        try {
            const res = await fetch(url, { ...opts, signal: ctrl.signal });
            if (!res.ok) throw new Error(res.status);
            return await res.json();
        } finally {
            clearTimeout(timer);
        }
    },

    async findBase() {
        if (this.base) return this.base;
        if (location.protocol === 'file:') this.candidates = this.candidates.filter(c => c.startsWith('http'));
        for (const c of this.candidates) {
            try {
                await this.fetchT(`${c}/health`, {}, 2000);
                this.base = c;
                return c;
            } catch { /* try next */ }
        }
        throw new Error('no leaderboard available');
    },

    setRankings(list) {
        this.rankings = Array.isArray(list) ? list : [];
        this.available = true;
        this.top = this.rankings.reduce((m, r) => Math.max(m, r.score || 0), 0);
        this.render();
        updateHud();
    },

    async refresh() {
        try {
            const base = await this.findBase();
            const data = await this.fetchT(`${base}/scores`);
            this.setRankings(data.rankings);
        } catch {
            this.available = false;
            this.render();
        }
    },

    async submit(name, score, level) {
        this.lastEntry = { name, score, level };
        try {
            const base = await this.findBase();
            const data = await this.fetchT(`${base}/scores`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, score, level }),
            });
            this.setRankings(data.rankings);
            const i = this.rankings.findIndex(r => r.name === name && r.score === score);
            return i >= 0 ? i + 1 : null;
        } catch {
            this.available = false;
            this.render();
            return null;
        }
    },

    render() {
        for (const id of ['boardTitle', 'boardOver']) {
            const ol = $(id);
            ol.textContent = '';
            if (this.available === false || this.available === null || !this.rankings.length) {
                const li = document.createElement('li');
                const span = document.createElement('span');
                span.className = 'muted';
                span.style.gridColumn = '1 / -1';
                span.textContent = this.available === false ? '❄️ D Bestenliste isch grad iigschneit'
                    : this.available === null ? 'Lade…' : 'No kei Pünkt – bis du de Erscht!';
                li.appendChild(span);
                ol.appendChild(li);
                continue;
            }
            let marked = false;
            this.rankings.forEach((r, i) => {
                const li = document.createElement('li');
                const me = !marked && this.lastEntry && r.name === this.lastEntry.name && r.score === this.lastEntry.score;
                if (me) { li.className = 'me'; marked = true; }
                const cells = [
                    ['rank', ['🥇', '🥈', '🥉'][i] || `${i + 1}.`],
                    ['name', r.name],
                    ['lvl', r.level ? `L${r.level}` : ''],
                    ['pts', fmt(Number(r.score || 0))],
                ];
                for (const [cls, text] of cells) {
                    const span = document.createElement('span');
                    span.className = cls;
                    span.textContent = text;
                    li.appendChild(span);
                }
                ol.appendChild(li);
            });
        }
    },
};

// ---------------------------------------------------------------------------
// Falling snow (page background)
// ---------------------------------------------------------------------------
const Snow = {
    canvas: $('snow'),
    flakes: [],
    init() {
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const n = reduced ? 15 : window.innerWidth < 700 ? 45 : 90;
        this.flakes = Array.from({ length: n }, () => this.make(true));
    },
    make(anywhere) {
        return {
            x: Math.random() * window.innerWidth,
            y: anywhere ? Math.random() * window.innerHeight : -10,
            r: 0.8 + Math.random() * 2.4,
            vy: 18 + Math.random() * 40,
            drift: Math.random() * Math.PI * 2,
        };
    },
    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = window.innerWidth * dpr;
        this.canvas.height = window.innerHeight * dpr;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    update(dt) {
        const c = this.ctx;
        c.clearRect(0, 0, window.innerWidth, window.innerHeight);
        c.fillStyle = 'rgba(255,255,255,0.8)';
        for (let i = 0; i < this.flakes.length; i++) {
            const f = this.flakes[i];
            f.y += f.vy * dt;
            f.drift += dt;
            f.x += Math.sin(f.drift) * 12 * dt;
            if (f.y > window.innerHeight + 10) this.flakes[i] = this.make(false);
            c.beginPath();
            c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            c.fill();
        }
    },
};

// ---------------------------------------------------------------------------
// Advent wreath & Christmas countdown
// ---------------------------------------------------------------------------
function renderSeason() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const year = today.getFullYear();
    const christmas = new Date(year, 11, 25);
    const back = christmas.getDay() === 0 ? 7 : christmas.getDay();
    const fourth = new Date(year, 11, 25 - back);
    const sundays = [21, 14, 7, 0].map(n => new Date(year, 11, fourth.getDate() - n));
    let lit = sundays.filter(d => today >= d).length;
    const params = new URLSearchParams(location.search);
    if (params.has('advent')) lit = Math.max(0, Math.min(4, parseInt(params.get('advent'), 10) || 0));

    const wreath = $('wreath');
    const inSeason = lit > 0 && today.getMonth() === 11;
    wreath.style.display = inSeason || params.has('advent') ? 'inline-flex' : 'none';
    wreath.title = `${lit}. Advent`;
    wreath.textContent = '';
    for (let i = 0; i < 4; i++) {
        const c = document.createElement('span');
        c.className = 'candle' + (i < lit ? ' lit' : '');
        wreath.appendChild(c);
    }

    const eve = new Date(year, 11, 24);
    const days = Math.round((eve - today) / 86400000);
    let text = '';
    if (days > 1 && days <= 40) text = `🎄 No ${days} Mal schlafe bis Heiligabig`;
    else if (days === 1) text = '🎄 Morn isch Heiligabig!';
    else if (days <= 0 && days >= -2) text = '🎁 Schöni Wiehnachte! 🎁';
    $('xmasCountdown').textContent = text;
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    Snow.update(dt);
    requestAnimationFrame(frame);
}

ui.name.value = store.get('name', '');
updateMuteButton();
resetPellets();
resetPositions();
setState('title');
renderSeason();
Snow.init();
resize();
updateHud();
Leaderboard.render();
Leaderboard.refresh();
new ResizeObserver(() => resize()).observe(stage);
window.addEventListener('resize', () => Snow.resize());
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => render());
requestAnimationFrame(frame);
