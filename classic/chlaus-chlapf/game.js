// Chlaus-Chlapf – a small side-view fighting game with four Christmas figures.
// Alone you fight through the three other figures (best of 3 rounds each); online two players fight.
// The simulation runs at a fixed 60 Hz. Online the host simulates both fighters from both inputs
// and sends snapshots; the guest sends its buttons (held mask + press counters) and draws the snapshots.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const W = 480, H = 270, GROUND = 232, LEFT_WALL = 24, RIGHT_WALL = W - 24;
const GRAV = 1500, JUMP = 560, ROUND_TIME = 60, ROUNDS_TO_WIN = 2;

const FIGHTERS = [
    { id: 'chlaus', name: 'Samichlaus', em: '🎅', speed: 150, power: 1.15, body: '#c62828', trim: '#ffffff', skin: '#f2c9a0', proj: { em: '🎁', speed: 300, dmg: 13, r: 11 }, info: 'starch' },
    { id: 'schmutzli', name: 'Schmutzli', em: '🧔🏿', speed: 205, power: 0.9, body: '#4e342e', trim: '#212121', skin: '#c99a6e', proj: { em: '🪨', speed: 420, dmg: 10, r: 9 }, info: 'schnäll' },
    { id: 'grittibaenz', name: 'Grittibänz', em: '🥨', speed: 175, power: 1.0, body: '#d9954a', trim: '#a8682b', skin: '#e2a75f', proj: { em: '🍪', speed: 350, dmg: 12, r: 10 }, info: 'usgliche' },
    { id: 'schneemaa', name: 'Schneemaa', em: '⛄', speed: 135, power: 1.25, body: '#eef4fb', trim: '#263238', skin: '#ffffff', proj: { em: '❄️', speed: 250, dmg: 15, r: 13 }, info: 'schwär' },
];
// attack frames in seconds: startup, active, recovery
const MOVES = {
    punch: { start: 0.07, active: 0.08, rec: 0.13, dmg: 6, reach: 44, knock: 140, stun: 0.24 },
    kick: { start: 0.15, active: 0.1, rec: 0.22, dmg: 10, reach: 60, knock: 260, stun: 0.34 },
    special: { start: 0.22, active: 0, rec: 0.3, cost: 50 },
};
const AI = [{ react: 0.45, block: 0.15, aggro: 0.45 }, { react: 0.28, block: 0.4, aggro: 0.6 }, { react: 0.16, block: 0.65, aggro: 0.75 }];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const input = { left: false, right: false, up: false, block: false, punch: false, kick: false, special: false };
const presses = { punch: 0, kick: 0, special: 0 };

const game = {
    state: 'title',        // title | intro | fight | roundEnd | over
    mode: 'cpu',           // cpu | online
    pick: store.get('chlapf.pick', 0),
    f: [], proj: [], sparks: [], round: 1, timer: ROUND_TIME, wait: 0, banner: '',
    ladder: [], stage: 0, score: 0, net: null, me: 0, t: 0, shake: 0,
    remote: { mask: 0, c: { punch: 0, kick: 0, special: 0 } }, seen: { punch: 0, kick: 0, special: 0 },
    sendAcc: 0,
};

// ---------------------------------------------------------------------------
function newFighter(ci, side) {
    return {
        ci, side, x: side ? W - 130 : 130, y: 0, vx: 0, vy: 0, face: side ? -1 : 1,
        hp: 100, energy: 30, act: 'idle', t: 0, hit: false, wins: 0, blocked: 0, flash: 0,
        ai: { next: 0, plan: null },
    };
}

function startCpu() {
    Sound.unlock();
    game.mode = 'cpu';
    game.net = null;
    game.me = 0;
    game.ladder = [0, 1, 2, 3].filter(i => i !== game.pick).sort(() => Math.random() - 0.5);
    game.stage = 0;
    game.score = 0;
    $('quitBtn').hidden = true;
    startBout(game.pick, game.ladder[0]);
}

function startBout(c0, c1) {
    game.f = [newFighter(c0, 0), newFighter(c1, 1)];
    game.round = 1;
    showOverlay(null);
    startRound();
}

function startRound() {
    for (const f of game.f) Object.assign(f, { x: f.side ? W - 130 : 130, y: 0, vx: 0, vy: 0, face: f.side ? -1 : 1, hp: 100, act: 'idle', t: 0, energy: Math.max(f.energy, 30) });
    game.proj = [];
    game.timer = ROUND_TIME;
    game.state = 'intro';
    game.wait = 1.6;
    game.banner = `Rundi ${game.round}`;
    Sound.note(392, 0, 0.15, 0.08, 'square');
    updateHud();
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function control(i) {
    // returns { left, right, up, block, punch, kick, special } with presses as edges
    if (game.mode === 'cpu' && i === 1) return aiControl(game.f[1], game.f[0]);
    if (game.mode === 'online' && i === 1) {
        const m = game.remote.mask, c = game.remote.c, s = game.seen;
        const out = { left: !!(m & 1), right: !!(m & 2), up: !!(m & 4), block: !!(m & 8) };
        for (const k of ['punch', 'kick', 'special']) { out[k] = c[k] > s[k]; s[k] = c[k]; }
        return out;
    }
    const out = { left: input.left, right: input.right, up: input.up, block: input.block };
    for (const k of ['punch', 'kick', 'special']) { const seen = game.seen['l' + k] ?? presses[k]; out[k] = presses[k] > seen; game.seen['l' + k] = presses[k]; }
    return out;
}

function aiControl(me, foe) {
    const cfg = AI[Math.min(2, game.stage)];
    const out = { left: false, right: false, up: false, block: false, punch: false, kick: false, special: false };
    const dist = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 'right' : 'left', away = toward === 'right' ? 'left' : 'right';
    // react to danger
    const threat = (['punch', 'kick'].includes(foe.act) && foe.t < MOVES[foe.act].start + MOVES[foe.act].active && dist < 80)
        || game.proj.some(p => p.owner !== me && Math.abs(p.x - me.x) < 110 && Math.sign(p.vx) === Math.sign(me.x - p.x));
    if (threat && me.ai.blockRoll === undefined) me.ai.blockRoll = Math.random() < cfg.block;
    if (!threat) me.ai.blockRoll = undefined;
    if (threat && me.ai.blockRoll) { out.block = true; return out; }
    me.ai.next -= 1 / 60;
    if (me.ai.next <= 0) {
        me.ai.next = cfg.react * (0.6 + Math.random() * 0.8);
        const r = Math.random();
        if (dist > 150) me.ai.plan = me.energy >= 50 && r < 0.35 ? 'special' : r < 0.85 ? 'walk' : 'jump';
        else if (dist > 62) me.ai.plan = r < cfg.aggro ? 'walk' : r < cfg.aggro + 0.15 && me.energy >= 50 ? 'special' : r < 0.9 ? 'wait' : 'back';
        else me.ai.plan = r < cfg.aggro ? (r < cfg.aggro * 0.55 ? 'punch' : 'kick') : r < 0.85 ? 'back' : 'jump';
    }
    switch (me.ai.plan) {
        case 'walk': out[toward] = true; break;
        case 'back': out[away] = true; break;
        case 'jump': out.up = true; out[toward] = true; me.ai.plan = 'walk'; break;
        case 'punch': case 'kick': case 'special': out[me.ai.plan] = true; me.ai.plan = 'wait'; break;
    }
    return out;
}

function busy(f) { return ['punch', 'kick', 'special', 'hit', 'ko'].includes(f.act); }

function step(dt) {
    game.t += dt;
    game.sparks = game.sparks.filter(s => (s.t += dt) < s.life);
    game.shake = Math.max(0, game.shake - dt);
    for (const f of game.f) f.flash = Math.max(0, f.flash - dt);
    if (game.state === 'intro') {
        if ((game.wait -= dt) <= 0) { game.state = 'fight'; game.banner = 'Chlapf!'; game.wait = 0.7; Sound.note(784, 0, 0.25, 0.1, 'square'); }
        return;
    }
    if (game.state === 'roundEnd') {
        physics(dt);
        if ((game.wait -= dt) <= 0) nextRound();
        return;
    }
    if (game.state !== 'fight') return;
    if (game.wait > 0 && (game.wait -= dt) <= 0) game.banner = '';
    game.timer -= dt;
    const ctl = [control(0), control(1)];
    game.f.forEach((f, i) => act(f, game.f[1 - i], ctl[i], dt));
    physics(dt);
    projectiles(dt);
    const ko = game.f.find(f => f.hp <= 0);
    if (ko || game.timer <= 0) endRound();
}

function act(f, foe, c, dt) {
    f.energy = Math.min(100, f.energy + dt * 4);
    if (f.act === 'hit' || f.act === 'ko') { if ((f.t -= dt) <= 0 && f.act === 'hit') f.act = 'idle'; return; }
    if (['punch', 'kick', 'special'].includes(f.act)) {
        f.t += dt;
        const m = MOVES[f.act];
        if (f.act === 'special' && !f.hit && f.t >= m.start) { f.hit = true; throwProj(f); }
        if (f.act !== 'special' && !f.hit && f.t >= m.start && f.t <= m.start + m.active) tryHit(f, foe, m);
        if (f.t >= m.start + m.active + m.rec) f.act = 'idle';
        if (f.y === 0) f.vx *= 0.8;
        return;
    }
    if (f.y === 0) f.face = foe.x > f.x ? 1 : -1;
    const fd = FIGHTERS[f.ci];
    if (c.punch || c.kick) { f.act = c.punch ? 'punch' : 'kick'; f.t = 0; f.hit = false; Sound.note(c.punch ? 260 : 200, 0, 0.05, 0.05, 'triangle'); return; }
    if (c.special && f.energy >= MOVES.special.cost && f.y === 0) { f.act = 'special'; f.t = 0; f.hit = false; f.energy -= MOVES.special.cost; f.vx = 0; return; }
    if (c.block && f.y === 0) { f.act = 'block'; f.vx = 0; return; }
    const dir = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    if (f.y === 0) {
        f.vx = dir * fd.speed * (dir === f.face ? 1 : 0.8);
        if (c.up) { f.vy = JUMP; f.y = 0.01; Sound.note(520, 0, 0.06, 0.04, 'triangle'); }
        f.act = dir ? 'walk' : 'idle';
    } else f.act = 'jump';
}

function physics(dt) {
    for (const f of game.f) {
        if (f.y > 0 || f.vy > 0) {
            f.vy -= GRAV * dt;
            f.y += f.vy * dt;
            if (f.y <= 0) { f.y = 0; f.vy = 0; if (f.act === 'jump') f.act = 'idle'; }
        }
        if (f.act === 'hit' || f.act === 'ko') f.vx *= 0.9;
        f.x = Math.max(LEFT_WALL, Math.min(RIGHT_WALL, f.x + f.vx * dt));
    }
    // fighters push each other apart
    const [a, b] = game.f;
    const d = b.x - a.x, min = 40;
    if (Math.abs(d) < min && Math.abs(a.y - b.y) < 70) {
        const push = (min - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1);
        a.x = Math.max(LEFT_WALL, a.x - push);
        b.x = Math.min(RIGHT_WALL, b.x + push);
    }
}

function tryHit(f, foe, m) {
    const dx = (foe.x - f.x) * f.face;
    if (dx < 0 || dx > m.reach + 10 || Math.abs(foe.y - f.y) > 70 || foe.act === 'ko') return;
    f.hit = true;
    damage(foe, f, m.dmg * FIGHTERS[f.ci].power, m.knock * f.face, m.stun, f.x + f.face * m.reach * 0.8, GROUND - f.y - 62);
}

function damage(foe, from, dmg, knock, stun, sx, sy) {
    const blocking = foe.act === 'block' && Math.sign(from.x - foe.x) === foe.face;
    if (blocking) {
        foe.hp -= dmg * 0.15;
        foe.vx = knock * 0.4;
        spark(sx, sy, '#b3e5fc', 6);
        Sound.note(900, 0, 0.04, 0.05, 'square');
    } else {
        foe.hp -= dmg;
        foe.act = 'hit';
        foe.t = stun;
        foe.vx = knock;
        if (foe.y > 0) foe.vy = 200;
        foe.flash = 0.12;
        foe.energy = Math.min(100, foe.energy + 6);
        from.energy = Math.min(100, from.energy + 10);
        spark(sx, sy, '#ffd54f', 12);
        game.shake = 0.12;
        Sound.note(140 + Math.random() * 40, 0, 0.09, 0.12, 'sawtooth');
        if (foe.side === game.me) vibrate(25);
    }
    foe.hp = Math.max(0, foe.hp);
    if (foe.hp <= 0) { foe.act = 'ko'; foe.vy = 300; foe.y = 0.01; foe.vx = knock * 1.4; Sound.sad(); }
}

function throwProj(f) {
    const p = FIGHTERS[f.ci].proj;
    game.proj.push({ owner: f, side: f.side, x: f.x + f.face * 30, y: GROUND - 64, vx: p.speed * f.face, ...p, spin: 0 });
    Sound.note(660, 0, 0.12, 0.08, 'triangle');
}

function projectiles(dt) {
    for (const p of game.proj) {
        p.x += p.vx * dt;
        p.spin += dt * 10;
        const foe = game.f[1 - p.side];
        if (!p.dead && Math.abs(foe.x - p.x) < 22 + p.r && GROUND - foe.y - 100 < p.y + p.r && GROUND - foe.y > p.y - p.r && foe.act !== 'ko') {
            p.dead = true;
            damage(foe, p.owner, p.dmg * FIGHTERS[p.owner.ci].power, 220 * Math.sign(p.vx), 0.4, p.x, p.y);
        }
        // two projectiles cancel each other
        for (const q of game.proj) if (q !== p && q.side !== p.side && !q.dead && !p.dead && Math.abs(q.x - p.x) < p.r + q.r) { p.dead = q.dead = true; spark(p.x, p.y, '#fff', 10); }
    }
    game.proj = game.proj.filter(p => !p.dead && p.x > -40 && p.x < W + 40);
}

function spark(x, y, color, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 160;
        game.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.3 + Math.random() * 0.25, color });
    }
}

function endRound() {
    const [a, b] = game.f;
    const w = a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1;
    if (w >= 0) game.f[w].wins++;
    game.state = 'roundEnd';
    game.wait = 2.4;
    game.banner = w < 0 ? 'Unentschiede!' : (game.f[1 - w].hp <= 0 ? 'K.O.! ' : 'Zit um! ') + `${FIGHTERS[game.f[w].ci].name} gwünnt`;
    if (game.mode === 'cpu' && w === 0) game.score += Math.round(a.hp * 10 + game.timer * 10 + 300 * (game.stage + 1));
    if (w === game.me) Sound.chime();
    updateHud();
    sync(true);
}

function nextRound() {
    const champ = game.f.find(f => f.wins >= ROUNDS_TO_WIN);
    if (!champ) { game.round++; startRound(); sync(true); return; }
    if (game.mode === 'online') { game.state = 'over'; sync(true); showResult(champ.side); return; }
    if (champ.side === 0 && game.stage < game.ladder.length - 1) {
        game.stage++;
        game.score += 1000;
        startBout(game.pick, game.ladder[game.stage]);
        game.banner = `Gägner ${game.stage + 1}: ${FIGHTERS[game.ladder[game.stage]].name}`;
        return;
    }
    game.state = 'over';
    if (champ.side === 0) game.score += 3000;
    showResult(champ.side);
}

function showResult(w) {
    const won = w === game.me;
    if (game.mode === 'cpu') {
        $('overTitle').textContent = won ? 'Du bisch de Chlaus-Chlapf-Champion! 🏆' : `${FIGHTERS[game.f[1].ci].name} isch z stark gsi`;
        $('overScore').textContent = `${fmt(game.score)} Pünkt`;
        $('overText').textContent = won ? 'Alli drü Gägner gschlage!' : `Bis zum Gägner ${game.stage + 1} vo 3 cho.`;
        const best = store.get('chlapf.best', 0);
        if (game.score > best) store.set('chlapf.best', game.score);
        if (game.score > 0) Kit.Scores.show($('overScores'), 'chlaus-chlapf', game.score, game.stage + 1);
        else $('overScores').textContent = '';
    } else {
        $('overTitle').textContent = won ? 'Du häsch gwunne! 🏆' : `${game.net ? game.net.names[w] : 'De Gägner'} gwünnt`;
        $('overScore').textContent = `${game.f[0].wins} : ${game.f[1].wins}`;
        $('overText').textContent = `${FIGHTERS[game.f[0].ci].name} gäge ${FIGHTERS[game.f[1].ci].name}`;
        $('overScores').textContent = '';
    }
    won ? Sound.jingle() : Sound.sad();
    showOverlay($('overOverlay'));
}

// ---------------------------------------------------------------------------
// Online
// ---------------------------------------------------------------------------
function inputMask() { return (input.left ? 1 : 0) | (input.right ? 2 : 0) | (input.up ? 4 : 0) | (input.block ? 8 : 0); }

function sync(now) {
    if (!game.net || !game.net.host) return;
    const r = v => Math.round(v);
    game.net.send({
        t: 's', st: game.state, rd: game.round, tm: Math.ceil(game.timer), bn: game.banner, sh: game.shake > 0 ? 1 : 0,
        f: game.f.map(f => [f.ci, r(f.x), r(f.y), f.face, Math.round(f.hp * 10) / 10, f.act, Math.round(f.t * 100) / 100, r(f.energy), f.wins, f.flash > 0 ? 1 : 0]),
        p: game.proj.map(p => [p.side, r(p.x), r(p.y), r(p.vx)]),
    }, now ? undefined : 's');
}

function applySnapshot(m) {
    const prev = game.f;
    game.f = m.f.map(([ci, x, y, face, hp, act, t, energy, wins, flash], i) => {
        const f = prev[i] && prev[i].ci === ci ? prev[i] : newFighter(ci, i);
        if (prev[i] && hp < prev[i].hp - 0.5) { spark(x - face * 10, GROUND - y - 62, act === 'hit' || act === 'ko' ? '#ffd54f' : '#b3e5fc', 8); Sound.note(150, 0, 0.08, 0.1, 'sawtooth'); if (i === game.me) vibrate(25); }
        return Object.assign(f, { x, y, face, hp, act, t, energy, wins, flash: flash ? 0.1 : 0 });
    });
    game.proj = m.p.map(([side, x, y, vx]) => ({ side, x, y, vx, ...FIGHTERS[game.f[side].ci].proj, spin: game.t * 10 }));
    if (m.sh) game.shake = 0.1;
    const was = game.state;
    game.state = m.st; game.round = m.rd; game.timer = m.tm; game.banner = m.bn;
    if (m.st === 'over' && was !== 'over') showResult(game.f[0].wins >= ROUNDS_TO_WIN ? 0 : 1);
    if (was === 'over' && m.st !== 'over') showOverlay(null);
    updateHud();
}

function startOnline(net) {
    game.net = net;
    game.mode = 'online';
    game.me = net.you;
    $('quitBtn').hidden = false;
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'hello' && Number.isInteger(m.c)) { game.remote = { mask: 0, c: { punch: 0, kick: 0, special: 0 } }; game.seen = { punch: 0, kick: 0, special: 0 }; game.guestPick = m.c % 4; startBout(game.pick, game.guestPick); sync(true); }
            else if (m.t === 'in') { game.remote.mask = m.m | 0; for (const k of ['punch', 'kick', 'special']) game.remote.c[k] = Math.max(game.remote.c[k], m[k] | 0); }
            else if (m.t === 'again' && game.state === 'over') { startBout(game.pick, game.guestPick); sync(true); }
        } else if (m.t === 's') applySnapshot(m);
    });
    if (net.host) { game.f = []; game.state = 'wait'; showOverlay(null); Online.toast(`${net.other} wählt e Figur…`); }
    else { showOverlay(null); game.state = 'wait'; net.send({ t: 'hello', c: game.pick }); }
}

function quit() {
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    toMenu();
}

function toMenu() {
    game.state = 'title';
    game.mode = 'cpu';
    game.me = 0;
    game.f = [];
    game.proj = [];
    $('quitBtn').hidden = true;
    renderChoices();
    showOverlay($('titleOverlay'));
    updateHud();
}

// ---------------------------------------------------------------------------
function update(dt) {
    if (game.mode === 'online' && !game.net?.host) {
        // guest: animate locally, send buttons
        game.t += dt;
        game.sparks = game.sparks.filter(s => (s.t += dt) < s.life);
        game.shake = Math.max(0, game.shake - dt);
        for (const p of game.proj) p.x += p.vx * dt;
        if (game.net) {
            game.sendAcc += dt;
            const mask = inputMask();
            if (mask !== game.lastMask || game.sendAcc > 0.1 || presses.punch + presses.kick + presses.special !== game.lastPresses) {
                game.sendAcc = 0;
                game.lastMask = mask;
                game.lastPresses = presses.punch + presses.kick + presses.special;
                game.net.send({ t: 'in', m: mask, ...presses }, 'in');
            }
        }
    } else {
        step(dt);
        if (game.net) { game.sendAcc += dt; if (game.sendAcc >= 1 / 30) { game.sendAcc = 0; sync(); } }
    }
    for (const s of game.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 8); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }

let bgCache = null;
function background() {
    if (bgCache) return bgCache;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#0a1230'); sky.addColorStop(1, '#2a3f7a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fffbe6';
    for (let i = 0; i < 60; i++) { g.globalAlpha = 0.3 + (i % 5) / 7; g.fillRect((i * 151) % W, (i * 67) % 130, 1.5, 1.5); }
    g.globalAlpha = 1;
    g.fillStyle = '#fff9c4'; g.beginPath(); g.arc(400, 46, 18, 0, Math.PI * 2); g.fill();
    // village houses
    const houses = [[0, 70, '#5d4037'], [64, 90, '#37474f'], [150, 60, '#6d4c41'], [300, 84, '#455a64'], [380, 64, '#5d4037'], [440, 90, '#4e342e']];
    for (const [x, h, col] of houses) {
        const top = GROUND - 40 - h;
        g.fillStyle = col; g.fillRect(x, top, 60, h + 40);
        g.fillStyle = '#eef4fb'; g.beginPath(); g.moveTo(x - 6, top); g.lineTo(x + 30, top - 26); g.lineTo(x + 66, top); g.fill();
        g.fillStyle = '#ffd54f';
        for (let yy = top + 12; yy < GROUND - 30; yy += 24) for (let xx = x + 10; xx < x + 50; xx += 22) g.fillRect(xx, yy, 10, 12);
    }
    // big tree in the middle
    g.fillStyle = '#1b5e20';
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(240, 40 + k * 30); g.lineTo(240 - 30 - k * 12, 80 + k * 32); g.lineTo(240 + 30 + k * 12, 80 + k * 32); g.fill(); }
    g.fillStyle = '#5d4037'; g.fillRect(234, 176, 12, 22);
    for (let k = 0; k < 18; k++) { g.fillStyle = ['#e53935', '#ffd54f', '#29b6f6'][k % 3]; g.beginPath(); g.arc(240 + Math.sin(k * 2.4) * (8 + k * 3), 66 + k * 6.5, 2.5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#ffd54f'; g.font = '20px serif'; g.textAlign = 'center'; g.fillText('⭐', 240, 44);
    // crowd fence and snowy ground
    g.fillStyle = '#3e2723'; g.fillRect(0, GROUND - 22, W, 4);
    for (let x = 6; x < W; x += 22) g.fillRect(x, GROUND - 28, 4, 28);
    const ground = g.createLinearGradient(0, GROUND, 0, H);
    ground.addColorStop(0, '#f4f8ff'); ground.addColorStop(1, '#c5d8ee');
    g.fillStyle = ground; g.fillRect(0, GROUND, W, H - GROUND);
    bgCache = c;
    return c;
}

function drawFighter(f) {
    const d = FIGHTERS[f.ci];
    const x = f.x, base = GROUND - f.y;
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(40,60,100,0.25)';
    ctx.beginPath(); ctx.ellipse(x, GROUND + 3, 24 - Math.min(14, f.y / 10), 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(x, base);
    if (f.act === 'ko') ctx.rotate(-f.face * Math.min(1.5, 0.3 + (f.y > 0 ? 0.6 : 1.4)));
    ctx.scale(f.face, 1);
    if (f.act === 'hit') ctx.rotate(-0.15);
    const bob = f.act === 'walk' ? Math.sin(game.t * 14) * 2 : f.act === 'idle' ? Math.sin(game.t * 3) * 1.2 : 0;
    const m = MOVES[f.act];
    const ext = m && m.reach ? (f.t < m.start ? 0.2 : f.t < m.start + m.active ? 1 : Math.max(0, 1 - (f.t - m.start - m.active) / m.rec)) : 0;
    const snow = d.id === 'schneemaa';
    // legs
    ctx.fillStyle = snow ? d.body : d.trim;
    const step = f.act === 'walk' ? Math.sin(game.t * 14) * 6 : 0;
    if (f.act === 'kick') {
        rr(-12, -34, 10, 34, 4);
        ctx.save(); ctx.translate(4, -38); ctx.rotate(-Math.PI / 2 * ext); rr(-5, 0, 11, 36, 5); ctx.restore();
    } else if (!snow) {
        rr(-12 + step, -34, 10, 34, 4);
        rr(3 - step, -34, 10, 34, 4);
    }
    // body
    if (snow) {
        ctx.fillStyle = '#ffffff'; circle(0, -22 + bob * 0.3, 24); circle(0, -58 + bob, 19);
        ctx.fillStyle = '#263238'; circle(2, -26, 2.5); circle(2, -16, 2.5); circle(2, -55 + bob, 2.2);
    } else {
        ctx.fillStyle = d.body; rr(-17, -74 + bob, 34, 44, 10);
        ctx.fillStyle = d.trim;
        if (d.id === 'chlaus') { ctx.fillStyle = '#fff'; rr(-17, -40 + bob, 34, 6, 3); ctx.fillStyle = '#212121'; rr(-17, -48 + bob, 34, 5, 2); ctx.fillStyle = '#ffd54f'; ctx.fillRect(-3, -49 + bob, 6, 7); }
        if (d.id === 'grittibaenz') { ctx.fillStyle = '#3e2723'; circle(0, -62 + bob, 2.6); circle(0, -50 + bob, 2.6); }
        if (d.id === 'schmutzli') { ctx.fillStyle = '#212121'; rr(-17, -46 + bob, 34, 4, 2); }
    }
    // back arm
    ctx.fillStyle = snow ? '#6d4c41' : d.body;
    if (snow) { ctx.save(); ctx.translate(-14, -60 + bob); ctx.rotate(0.9); ctx.fillRect(0, -1.5, 20, 3); ctx.restore(); }
    else rr(-22, -70 + bob, 9, 28, 4);
    // head
    const hy = snow ? -88 + bob : -88 + bob;
    if (snow) {
        ctx.fillStyle = '#fff'; circle(0, hy + 4, 15);
        ctx.fillStyle = '#212121'; circle(4, hy, 2); circle(10, hy, 2);
        ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.moveTo(10, hy + 4); ctx.lineTo(24, hy + 6); ctx.lineTo(10, hy + 8); ctx.fill();
        ctx.fillStyle = '#212121'; ctx.fillRect(-12, hy - 12, 24, 4); ctx.fillRect(-8, hy - 30, 16, 20);
        ctx.fillStyle = '#c62828'; ctx.fillRect(-8, hy - 16, 16, 3);
    } else {
        ctx.fillStyle = d.skin; circle(0, hy, 14);
        ctx.fillStyle = '#212121'; circle(6, hy - 2, 2); circle(11, hy - 2, 1.6);
        if (d.id === 'chlaus') {
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-10, hy + 2); ctx.quadraticCurveTo(4, hy + 26, 16, hy + 2); ctx.fill();
            ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.moveTo(-14, hy - 6); ctx.quadraticCurveTo(-6, hy - 34, -22, hy - 24); ctx.lineTo(14, hy - 6); ctx.fill();
            ctx.fillStyle = '#fff'; rr(-15, hy - 10, 30, 6, 3); circle(-22, hy - 24, 4);
        } else if (d.id === 'schmutzli') {
            ctx.fillStyle = '#212121'; ctx.beginPath(); ctx.moveTo(-8, hy + 2); ctx.quadraticCurveTo(4, hy + 22, 15, hy + 2); ctx.fill();
            ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.arc(0, hy - 2, 17, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(-17, hy + 10); ctx.fill();
        } else {
            ctx.fillStyle = '#3e2723'; circle(6, hy - 2, 2.4); circle(11, hy - 2, 2);
            ctx.strokeStyle = '#a8682b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(6, hy + 4, 5, 0.2, Math.PI - 0.2); ctx.stroke();
        }
    }
    // front arm: punch extends it, special raises it
    ctx.fillStyle = snow ? '#6d4c41' : d.body;
    const reach = f.act === 'punch' ? ext * 26 : 0;
    if (snow) {
        ctx.save(); ctx.translate(12, -60 + bob); ctx.rotate(f.act === 'punch' ? -0.1 : f.act === 'special' ? -1.2 : f.act === 'block' ? -1.6 : -0.7);
        ctx.fillRect(0, -1.5, 22 + reach, 3); ctx.restore();
        if (f.act === 'punch') { ctx.fillStyle = '#eceff1'; circle(36 * ext + 10, -60 + bob, 6); }
    } else if (f.act === 'block') {
        rr(6, -84 + bob, 9, 30, 4);
        ctx.fillStyle = d.skin; circle(12, -86 + bob, 5);
    } else {
        const up = f.act === 'special' ? -18 : 0;
        rr(6, -70 + bob + up, 12 + reach, 9, 4);
        ctx.fillStyle = d.skin; circle(19 + reach, -66 + bob + up, 5.5);
    }
    ctx.restore();
    if (f.flash > 0) {
        ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(x, base - 52, 20, 44, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
}

function bars() {
    const pad = 10, bw = 180;
    game.f.forEach((f, i) => {
        const d = FIGHTERS[f.ci];
        const x = i ? W - pad - bw : pad;
        ctx.fillStyle = 'rgba(8,16,40,0.75)'; rr(x - 2, 6, bw + 4, 26, 6);
        ctx.fillStyle = '#4a1010'; ctx.fillRect(x, 8, bw, 12);
        const hp = Math.max(0, f.hp) / 100;
        ctx.fillStyle = hp > 0.5 ? '#69f0ae' : hp > 0.25 ? '#ffd54f' : '#ff5252';
        if (i) ctx.fillRect(x + bw * (1 - hp), 8, bw * hp, 12); else ctx.fillRect(x, 8, bw * hp, 12);
        ctx.fillStyle = '#1a237e'; ctx.fillRect(x, 23, bw, 6);
        ctx.fillStyle = f.energy >= 50 ? '#40c4ff' : '#5c6bc0';
        if (i) ctx.fillRect(x + bw * (1 - f.energy / 100), 23, bw * f.energy / 100, 6); else ctx.fillRect(x, 23, bw * f.energy / 100, 6);
        ctx.fillStyle = '#fff'; ctx.font = '600 10px Fredoka, sans-serif'; ctx.textAlign = i ? 'right' : 'left';
        const who = game.mode === 'online' && game.net ? game.net.names[i] : i === 0 ? 'Du' : 'Computer';
        ctx.fillText(`${d.em} ${d.name} · ${who}`, i ? W - pad : pad, 44);
        ctx.fillStyle = '#ffd54f';
        ctx.fillText('★'.repeat(f.wins) + '☆'.repeat(ROUNDS_TO_WIN - f.wins), i ? W - pad : pad, 56);
    });
    ctx.fillStyle = 'rgba(8,16,40,0.85)'; rr(W / 2 - 20, 4, 40, 30, 8);
    ctx.fillStyle = game.timer <= 10 ? '#ff5252' : '#fff'; ctx.textAlign = 'center'; ctx.font = '700 20px Fredoka, sans-serif';
    ctx.fillText(Math.max(0, Math.ceil(game.timer)), W / 2, 26);
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const sh = game.shake > 0 ? (Math.random() - 0.5) * 6 : 0;
    ctx.translate(sh, sh * 0.5);
    ctx.drawImage(background(), 0, 0);
    // falling snow
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) { const y = (i * 53 + game.t * (20 + i % 5 * 8)) % H; circle((i * 97 + Math.sin(game.t + i) * 10) % W, y, 1.2 + (i % 3) * 0.5); }
    if (!game.f.length) {
        ctx.fillStyle = '#fff'; ctx.font = '700 18px Fredoka, sans-serif'; ctx.textAlign = 'center';
        if (game.state === 'wait') ctx.fillText('Gli gaht\'s los…', W / 2, H / 2);
        return;
    }
    const order = [...game.f].sort((a, b) => (a.act === 'ko') - (b.act === 'ko'));
    for (const f of order) drawFighter(f);
    for (const p of game.proj) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(game.t * 10 * Math.sign(p.vx));
        ctx.font = `${p.r * 2.2}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.em, 0, 0);
        ctx.restore();
    }
    for (const s of game.sparks) { ctx.globalAlpha = 1 - s.t / s.life; ctx.fillStyle = s.color; circle(s.x, s.y, 2.2); }
    ctx.globalAlpha = 1;
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    bars();
    if (game.banner) {
        ctx.font = '700 34px Fredoka, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 6; ctx.strokeStyle = '#7f0000'; ctx.fillStyle = '#ffd54f';
        ctx.strokeText(game.banner, W / 2, 120); ctx.fillText(game.banner, W / 2, 120);
    }
}

function updateHud() {
    const foe = game.f[1 - game.me];
    $('hudFoe').textContent = foe ? FIGHTERS[foe.ci].em : '–';
    $('hudRound').textContent = game.f.length ? game.round : '–';
    $('hudScore').textContent = game.mode === 'cpu' ? fmt(game.score) : '–';
}

function renderChoices() {
    const box = $('fighters');
    if (!box.children.length) {
        FIGHTERS.forEach((f, i) => {
            const b = document.createElement('button');
            b.className = 'fighter';
            b.innerHTML = `<span class="em">${f.em}</span><span class="nm">${f.name}</span><span class="st">${f.info}</span>`;
            b.addEventListener('click', () => { game.pick = i; store.set('chlapf.pick', i); renderChoices(); Sound.note(520 + i * 80, 0, 0.08, 0.06, 'triangle'); });
            box.appendChild(b);
        });
    }
    [...box.children].forEach((b, i) => b.classList.toggle('on', i === game.pick));
    const best = store.get('chlapf.best', 0);
    $('record').textContent = best ? `Rekord: ${fmt(best)} Pünkt` : '';
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const KEYS = {
    a: 'left', ArrowLeft: 'left', d: 'right', ArrowRight: 'right', w: 'up', ArrowUp: 'up', ' ': 'up',
    s: 'block', ArrowDown: 'block', j: 'punch', k: 'kick', l: 'special', y: 'punch', x: 'kick', c: 'special',
};
document.addEventListener('keydown', e => {
    const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!k || game.state === 'title') return;
    e.preventDefault();
    if (!input[k] && presses[k] !== undefined) presses[k]++;
    input[k] = true;
});
document.addEventListener('keyup', e => { const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) input[k] = false; });
Kit.bindControls(input, key => { if (presses[key] !== undefined) presses[key]++; });

const onlineOpts = {
    game: 'chlaus-chlapf', title: 'Chlaus-Chlapf',
    onStart: startOnline,
    onEnd: () => { if (game.net) { game.net = null; toMenu(); } },
};
$('cpuBtn').addEventListener('click', startCpu);
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('againBtn').addEventListener('click', () => {
    if (game.mode === 'cpu') return startCpu();
    if (!game.net) return toMenu();
    if (game.net.host) { startBout(game.pick, game.guestPick); sync(true); }
    else { game.net.send({ t: 'again' }); $('overText').textContent = 'Warte uf de Gägner…'; }
});
$('menuBtn').addEventListener('click', () => (game.net ? quit() : toMenu()));
$('quitBtn').addEventListener('click', quit);

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
renderChoices();
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
Online.autoJoin(onlineOpts);
