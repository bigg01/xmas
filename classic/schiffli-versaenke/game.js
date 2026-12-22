// Schiffli versänke – find the other fleet on the winter lake with snowballs. A hit gives another shot, ships never touch.
// Modes: against the computer (leaderboard) or online. Online each device keeps its own fleet secret and only answers
// shots ('sh' → 'rs'), so there is no host; unanswered messages are sent again and handled only once.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

const N = 10;
const FLEET = [
    { name: 'Dampfschiff', len: 5, color: '#f5f5f5', deck: '#c62828' },
    { name: 'Fähri', len: 4, color: '#ffca28', deck: '#5d4037' },
    { name: 'Samichlaus-Schiff', len: 3, color: '#e53935', deck: '#ffffff' },
    { name: 'Ledischiff', len: 3, color: '#8d6e63', deck: '#3e2723' },
    { name: 'Pedalo', len: 2, color: '#4db6ac', deck: '#ffffff' },
];
const DIFFS = [{ name: 'Liecht', win: 300 }, { name: 'Mittel', win: 600 }, { name: 'Schwär', win: 1000 }];
const RESEND = 4000;
// marks on a side: 0 unknown, 1 miss, 2 hit, 3 sunk, 4 surely water (next to a sunk ship)
const FREE = 0, MISS = 1, HIT = 2, SUNK = 3, WATER = 4;

// ---------------------------------------------------------------------------
// Rules (no DOM)
// ---------------------------------------------------------------------------
const cellsOf = s => Array.from({ length: FLEET[s.k].len }, (_, i) => (s.y + (s.v ? i : 0)) * N + s.x + (s.v ? 0 : i));
const inside = s => s.x >= 0 && s.y >= 0 && s.x + (s.v ? 0 : FLEET[s.k].len - 1) < N && s.y + (s.v ? FLEET[s.k].len - 1 : 0) < N;

function around(cells) {
    const out = new Set();
    for (const c of cells) {
        const x = c % N, y = (c - x) / N;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const a = x + dx, b = y + dy;
            if (a >= 0 && b >= 0 && a < N && b < N) out.add(b * N + a);
        }
    }
    return out;
}

// does ship s fit next to the others (inside the lake and not touching)?
function fits(s, others) {
    if (!inside(s)) return false;
    const zone = around(cellsOf(s));
    return others.every(o => o.k === s.k || cellsOf(o).every(c => !zone.has(c)));
}

function randomFleet() {
    for (;;) {
        const ships = [];
        for (let k = 0; k < FLEET.length; k++) {
            for (let t = 0; t < 80 && ships.length === k; t++) {
                const s = { k, x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N), v: Math.random() < 0.5 };
                if (fits(s, ships)) ships.push(s);
            }
            if (ships.length === k) break;
        }
        if (ships.length === FLEET.length) return ships;
    }
}

const newSide = ships => ({ ships, marks: Array(N * N).fill(FREE), sunk: [] });

// what a shot at cell c does to the side that owns the ships; does not change it
function resolve(side, c) {
    const s = side.ships.find(q => cellsOf(q).includes(c));
    if (!s) return { c, hit: false, ship: null, over: false };
    const down = cellsOf(s).every(q => q === c || side.marks[q] === HIT);
    return { c, hit: true, ship: down ? { k: s.k, x: s.x, y: s.y, v: s.v } : null, over: down && side.sunk.length === FLEET.length - 1 };
}

function applyResult(side, res) {
    side.marks[res.c] = res.hit ? HIT : MISS;
    if (!res.ship) return;
    const cells = cellsOf(res.ship);
    for (const c of around(cells)) if (side.marks[c] === FREE) side.marks[c] = WATER;
    for (const c of cells) side.marks[c] = SUNK;
    side.sunk.push(res.ship);
}

// The computer only looks at the marks. It counts how many ways the remaining ships could lie over each cell.
function cpuPick(side, diff) {
    const { marks } = side;
    const free = marks.map((m, c) => (m === FREE ? c : -1)).filter(c => c >= 0);
    const any = () => free[Math.floor(Math.random() * free.length)];
    const wounded = marks.includes(HIT);
    if (diff === 0 && Math.random() < 0.45) return any();
    if (diff < 2 && !wounded) return any();
    const heat = Array(N * N).fill(0);
    for (let k = 0; k < FLEET.length; k++) {
        if (side.sunk.some(s => s.k === k)) continue;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const v of [false, true]) {
            const s = { k, x, y, v };
            if (!inside(s)) continue;
            const cells = cellsOf(s);
            if (!cells.every(c => marks[c] === FREE || marks[c] === HIT)) continue;
            const hits = cells.filter(c => marks[c] === HIT).length;
            if (wounded && !hits) continue;
            for (const c of cells) if (marks[c] === FREE) heat[c] += 40 ** hits;
        }
    }
    const top = Math.max(...free.map(c => heat[c]));
    const best = free.filter(c => heat[c] === top);
    return best[Math.floor(Math.random() * best.length)];
}

// ---------------------------------------------------------------------------
const game = {
    state: 'title',              // title | place | wait | play | over
    mode: 'cpu', diff: store.get('schiffli.diff', 1),
    own: newSide(randomFleet()), enemy: newSide(null),
    turn: 0,                     // 0 = I shoot, 1 = the other side shoots
    shots: 0, names: ['Du', 'Computer'], round: 0,
    net: null, peerReady: 0, pending: -1, replies: {},
    timer: null, resend: null,
    cursor: -1, drag: null, fx: [], won: false,
};

function startMatch(mode, net) {
    Sound.unlock();
    game.mode = mode;
    game.net = net || null;
    game.round = 0;
    game.peerReady = 0;
    game.names = net ? [net.names[net.you] || 'Du', net.other] : [store.get('chindliChase.name', '') || 'Du', `Computer (${DIFFS[game.diff].name})`];
    newPlacing();
}

function newPlacing() {
    clearTimeout(game.timer);
    clearInterval(game.resend);
    game.round++;
    Object.assign(game, { state: 'place', own: newSide(randomFleet()), enemy: newSide(null), shots: 0, pending: -1, replies: {}, cursor: -1, drag: null, fx: [] });
    showOverlay(null);
    refresh();
}

function ready() {
    if (game.state !== 'place') return;
    game.drag = null;
    if (game.mode === 'cpu') {
        game.enemy = newSide(randomFleet());
        begin(Math.random() < 0.5 ? 0 : 1);
        return;
    }
    game.state = 'wait';
    sendReady();
    game.resend = setInterval(sendReady, RESEND);
    if (game.peerReady === game.round) beginOnline();
    refresh();
}

function begin(turn) {
    game.state = 'play';
    game.turn = turn;
    Sound.chime();
    refresh();
    maybeCpu();
}

function shoot(c) {
    if (game.state !== 'play' || game.turn !== 0 || game.pending >= 0 || game.enemy.marks[c] !== FREE) return;
    game.shots++;
    Sound.note(500, 0, 0.18, 0.06, 'sine', 180);
    if (game.mode === 'cpu') { landed(0, resolve(game.enemy, c)); return; }
    game.pending = c;
    const send = () => game.net && game.net.send({ t: 'sh', r: game.round, c });
    send();
    clearInterval(game.resend);
    game.resend = setInterval(send, RESEND);
    refresh();
}

// a shot by side `by` (0 = me) has been answered with res
function landed(by, res) {
    const side = by === 0 ? game.enemy : game.own;
    applyResult(side, res);
    game.fx.push({ side: by === 0 ? 'enemy' : 'own', c: res.c, hit: res.hit, t0: performance.now() });
    if (res.ship) { Sound.noise(0.5, 0.25, 900); Sound.note(220, 0.05, 0.5, 0.1, 'triangle', 70); vibrate([30, 30, 60]); }
    else if (res.hit) { Sound.noise(0.25, 0.22, 1800); vibrate(30); }
    else Sound.note(300, 0.05, 0.2, 0.05, 'sine', 120);
    if (res.ship) say(by === 0 ? `${FLEET[res.ship.k].name} versänkt! 🎉` : `Dis ${FLEET[res.ship.k].name} isch versänkt 😱`);
    if (res.over) { finish(by === 0); return; }
    if (!res.hit) game.turn = 1 - by;
    refresh();
    maybeCpu();
}

function maybeCpu() {
    if (game.mode !== 'cpu' || game.state !== 'play' || game.turn !== 1) return;
    clearTimeout(game.timer);
    game.timer = setTimeout(() => {
        if (game.state === 'play' && game.turn === 1) landed(1, resolve(game.own, cpuPick(game.own, game.diff)));
    }, 750 + Math.random() * 350);
}

function finish(won) {
    game.state = 'over';
    game.won = won;
    clearInterval(game.resend);
    if (game.net) game.net.send({ t: 'rev', r: game.round, ships: game.own.ships });
    if (won) Sound.jingle(); else Sound.sad();
    refresh();
    game.timer = setTimeout(showOver, 2200);
}

function showOver() {
    const left = game.own.ships.length - game.own.sunk.length;
    $('overTitle').textContent = game.won ? 'Gwunne! 🏆' : 'Alli Schiffli versänkt 🌊';
    $('overScores').textContent = '';
    if (game.mode === 'online') {
        $('overScore').textContent = '';
        $('overText').textContent = game.won ? `Mit ${game.shots} Schneebäll gäge ${game.names[1]} – ${left} vo dine Schiff schwümmed no.` : `${game.names[1]} het gwunne. Revanche?`;
    } else {
        const dry = game.own.ships.flatMap(cellsOf).filter(c => game.own.marks[c] === FREE || game.own.marks[c] === WATER).length;
        const hits = game.enemy.marks.filter(m => m === HIT || m === SUNK).length;
        const points = game.won ? DIFFS[game.diff].win + Math.max(0, 70 - game.shots) * 10 + dry * 15 : hits * 10;
        const key = `schiffli.best.${game.diff}`;
        if (points > store.get(key, 0)) store.set(key, points);
        $('overScore').textContent = `${fmt(points)} Pünkt`;
        $('overText').textContent = `${game.shots} Schneebäll gäge ${DIFFS[game.diff].name}`;
        if (points > 0) Kit.Scores.show($('overScores'), 'schiffli-versaenke', points, game.diff + 1);
    }
    showOverlay($('overOverlay'));
}

// ---------------------------------------------------------------------------
// Online
// ---------------------------------------------------------------------------
function sendReady() { if (game.net) game.net.send({ t: 'rdy', r: game.round, got: game.peerReady === game.round }, 'rdy'); }

function beginOnline() {
    clearInterval(game.resend);
    begin((game.round + game.net.you) % 2 ? 0 : 1);      // the players take turns starting
}

const isCell = c => Number.isInteger(c) && c >= 0 && c < N * N;
const isShip = s => !!s && Number.isInteger(s.k) && !!FLEET[s.k] && Number.isInteger(s.x) && Number.isInteger(s.y) && typeof s.v === 'boolean' && inside(s);

function onMessage(m) {
    if (m.t === 'rdy') {
        if (!Number.isInteger(m.r) || m.r < game.round) return;
        game.peerReady = m.r;
        if (m.r === game.round) {
            if (!m.got && game.state !== 'place') sendReady();
            if (game.state === 'wait') beginOnline();
        }
        refresh();
    } else if (m.r !== game.round) {
        return;
    } else if (m.t === 'sh' && isCell(m.c)) {
        if (!game.replies[m.c]) {
            if (game.state !== 'play' || game.turn !== 1) return;
            const res = resolve(game.own, m.c);
            game.replies[m.c] = res;
            game.net.send({ t: 'rs', r: game.round, res });
            landed(1, res);
        } else game.net.send({ t: 'rs', r: game.round, res: game.replies[m.c] });
    } else if (m.t === 'rs' && m.res && m.res.c === game.pending && game.state === 'play') {
        clearInterval(game.resend);
        game.pending = -1;
        const ship = isShip(m.res.ship) && !game.enemy.sunk.some(s => s.k === m.res.ship.k) ? m.res.ship : null;
        landed(0, { c: m.res.c, hit: !!m.res.hit, ship, over: !!m.res.over });
    } else if (m.t === 'rev' && Array.isArray(m.ships) && m.ships.length === FLEET.length && m.ships.every(isShip)) {
        if (game.state === 'over') { game.enemy.ships = m.ships; refresh(); }
    }
}

function startOnline(net) {
    startMatch('online', net);
    net.on('msg', onMessage);
}

const onlineOpts = {
    game: 'schiffli-versaenke', title: 'Schiffli versänke',
    onStart: startOnline,
    onEnd: () => { if (game.mode === 'online') { game.net = null; toMenu(); } },
};

function toMenu() {
    clearTimeout(game.timer);
    clearInterval(game.resend);
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    game.mode = 'cpu';
    game.state = 'title';
    renderChoices();
    showOverlay($('titleOverlay'));
    refresh();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
const cv = { enemy: $('enemy'), own: $('own') };
const size = { enemy: 0, own: 0 };

function layout() {
    const r = $('stage').getBoundingClientRect();
    const placing = game.state === 'place' || game.state === 'wait' || game.state === 'title';
    const wide = r.width > r.height;
    $('boards').classList.toggle('wide', wide && !placing);
    $('enemyBox').hidden = placing;
    const w = r.width - 12, h = r.height - $('status').offsetHeight - $('tools').offsetHeight - 16;
    if (placing) size.own = Math.min(w, h - 24, 460);
    else if (wide) {
        size.enemy = Math.min(h - 24, w * 0.58);
        size.own = Math.min(w - size.enemy - 20, size.enemy * 0.7);
    } else {
        size.enemy = Math.min(w, (h - 52) * 0.62, 460);
        size.own = Math.min(size.enemy * 0.8, h - 52 - size.enemy);
    }
    const dpr = Math.min(devicePixelRatio || 1, 3);
    for (const k of ['enemy', 'own']) {
        const s = Math.max(90, Math.floor(size[k]));
        size[k] = s;
        cv[k].style.width = cv[k].style.height = s + 'px';
        if (cv[k].width !== Math.round(s * dpr)) cv[k].width = cv[k].height = Math.round(s * dpr);
    }
}

function drawShip(g, s, u, alpha, bad) {
    const f = FLEET[s.k], L = f.len * u;
    g.save();
    g.globalAlpha = alpha;
    g.translate(s.x * u, s.y * u);
    if (s.v) { g.translate(u, 0); g.rotate(Math.PI / 2); }
    const m = u * 0.14;
    g.fillStyle = bad ? '#ef5350' : f.color;
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = u * 0.06;
    g.beginPath();
    g.moveTo(m * 2, m);
    g.lineTo(L - u * 0.6, m);
    g.quadraticCurveTo(L - m, u * 0.3, L - m, u / 2);
    g.quadraticCurveTo(L - m, u * 0.7, L - u * 0.6, u - m);
    g.lineTo(m * 2, u - m);
    g.quadraticCurveTo(m, u - m, m, u / 2);
    g.quadraticCurveTo(m, m, m * 2, m);
    g.fill();
    g.stroke();
    g.fillStyle = f.deck;
    g.fillRect(u * 0.45, u * 0.36, L - u * 1.25, u * 0.28);
    g.fillStyle = s.k === 2 ? '#ffd54f' : 'rgba(0,0,0,0.45)';
    for (let i = 0; i < f.len - 1; i++) { g.beginPath(); g.arc(u * (0.75 + i * 0.95), u / 2, u * 0.1, 0, 7); g.fill(); }
    g.restore();
}

function drawBoard(key, now) {
    const c = cv[key], g = c.getContext('2d'), u = c.width / N, side = game[key];
    const water = g.createLinearGradient(0, 0, c.width, c.height);
    water.addColorStop(0, '#1c5f8c');
    water.addColorStop(1, '#0d3358');
    g.fillStyle = water;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = 'rgba(200,235,255,0.22)';
    g.lineWidth = Math.max(1, u * 0.03);
    g.beginPath();
    for (let i = 1; i < N; i++) { g.moveTo(i * u, 0); g.lineTo(i * u, c.height); g.moveTo(0, i * u); g.lineTo(c.width, i * u); }
    g.stroke();

    const ships = side.ships && (key === 'own' || game.state === 'over') ? side.ships : side.sunk;
    for (const s of ships) {
        if (game.drag && game.drag.moved && game.drag.ship.k === s.k && key === 'own') continue;
        drawShip(g, s, u, side.sunk.some(q => q.k === s.k) ? 0.5 : 1);
    }
    if (key === 'own' && game.drag && game.drag.moved) drawShip(g, game.drag.ghost, u, 0.85, !fits(game.drag.ghost, side.ships));

    side.marks.forEach((m, i) => {
        if (!m) return;
        const x = (i % N + 0.5) * u, y = (Math.floor(i / N) + 0.5) * u;
        if (m === HIT || m === SUNK) {
            g.fillStyle = m === SUNK ? 'rgba(20,10,20,0.45)' : 'rgba(255,82,82,0.35)';
            g.fillRect(x - u / 2, y - u / 2, u, u);
            g.strokeStyle = m === SUNK ? '#ffab91' : '#ffeb3b';
            g.lineWidth = u * 0.13;
            g.lineCap = 'round';
            const d = u * 0.24;
            g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.stroke();
        } else {
            g.fillStyle = m === MISS ? '#f4f8ff' : 'rgba(244,248,255,0.28)';
            g.beginPath(); g.arc(x, y, u * (m === MISS ? 0.17 : 0.09), 0, 7); g.fill();
        }
    });

    if (key === 'enemy' && game.state === 'play') {
        const mark = game.pending >= 0 ? game.pending : game.turn === 0 ? game.cursor : -1;
        if (mark >= 0) {
            g.strokeStyle = '#ffd54f';
            g.lineWidth = u * 0.1;
            g.strokeRect((mark % N) * u + u * 0.06, Math.floor(mark / N) * u + u * 0.06, u * 0.88, u * 0.88);
        }
    }
    for (const f of game.fx) {
        if (f.side !== key) continue;
        const p = Math.min(1, (now - f.t0) / 600), x = (f.c % N + 0.5) * u, y = (Math.floor(f.c / N) + 0.5) * u;
        g.globalAlpha = 1 - p;
        g.strokeStyle = f.hit ? '#ff9800' : '#e1f5fe';
        g.lineWidth = u * 0.16;
        g.beginPath(); g.arc(x, y, u * (0.2 + p * 1.1), 0, 7); g.stroke();
        g.fillStyle = f.hit ? '#ffeb3b' : '#ffffff';
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4 + f.c;
            g.beginPath(); g.arc(x + Math.cos(a) * u * p * 1.4, y + Math.sin(a) * u * p * 1.4, u * 0.1, 0, 7); g.fill();
        }
        g.globalAlpha = 1;
    }
}

let raf = 0;
function paint(now = performance.now()) {
    raf = 0;
    game.fx = game.fx.filter(f => now - f.t0 < 600);
    if (!$('enemyBox').hidden) drawBoard('enemy', now);
    drawBoard('own', now);
    if (game.fx.length) schedule();
}
function schedule() { if (!raf) raf = requestAnimationFrame(paint); }

let sayUntil = 0, sayText = '', sayTimer;
function say(text) {
    sayText = text;
    sayUntil = performance.now() + 1800;
    clearTimeout(sayTimer);
    sayTimer = setTimeout(refresh, 1850);
}

function refresh() {
    const { state, turn, names } = game;
    const afloat = side => FLEET.length - side.sunk.length;
    $('n0').textContent = names[0];
    $('n1').textContent = names[1];
    $('s0').textContent = `⛴ ${afloat(game.own)}`;
    $('s1').textContent = `⛴ ${afloat(game.enemy)}`;
    $('s0').classList.toggle('active', state === 'play' && turn === 0);
    $('s1').classList.toggle('active', state === 'play' && turn === 1);
    $('shots').textContent = game.shots;
    let s = '';
    if (state === 'place') s = game.peerReady === game.round && game.net ? `${names[1]} isch parat – und du?` : 'Schieb dini Schiffli · Tippe = dreihe';
    else if (state === 'wait') s = `Warte uf ${names[1]}…`;
    else if (state === 'over') s = game.won ? 'Alli versänkt – du gwünnsch! 🏆' : `${names[1]} gwünnt`;
    else if (state === 'play') {
        if (performance.now() < sayUntil) s = sayText;
        else if (turn === 0) s = game.pending >= 0 ? 'De Schneeball flügt…' : 'Du bisch dra – wirf en Schneeball!';
        else s = `${names[1]} ziilt…`;
    }
    $('status').textContent = s;
    $('tools').hidden = state !== 'place';
    $('quitBtn').hidden = state === 'title';
    layout();
    schedule();
}

function renderChoices() {
    $('diffSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.diff));
    const best = store.get(`schiffli.best.${game.diff}`, 0);
    $('record').textContent = best ? `Rekord gäge ${DIFFS[game.diff].name}: ${fmt(best)} Pünkt` : '';
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function cellAt(e, key) {
    const r = cv[key].getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / r.width * N), y: Math.floor((e.clientY - r.top) / r.height * N) };
}

cv.enemy.addEventListener('click', e => {
    const p = cellAt(e, 'enemy');
    if (p.x >= 0 && p.y >= 0 && p.x < N && p.y < N) shoot(p.y * N + p.x);
});

cv.own.addEventListener('pointerdown', e => {
    if (game.state !== 'place') return;
    const p = cellAt(e, 'own');
    const ship = game.own.ships.find(s => cellsOf(s).includes(p.y * N + p.x));
    if (!ship) return;
    cv.own.setPointerCapture(e.pointerId);
    game.drag = { ship, dx: p.x - ship.x, dy: p.y - ship.y, ghost: { ...ship }, moved: false };
});
cv.own.addEventListener('pointermove', e => {
    const d = game.drag;
    if (!d) return;
    const p = cellAt(e, 'own'), len = FLEET[d.ship.k].len;
    const x = Math.max(0, Math.min(N - (d.ship.v ? 1 : len), p.x - d.dx)), y = Math.max(0, Math.min(N - (d.ship.v ? len : 1), p.y - d.dy));
    if (x === d.ghost.x && y === d.ghost.y) return;
    Object.assign(d.ghost, { x, y });
    d.moved = true;
    schedule();
});
function dropShip(cancel) {
    const d = game.drag;
    if (!d) return;
    game.drag = null;
    if (!cancel) {
        const to = d.moved ? (fits(d.ghost, game.own.ships) ? d.ghost : null) : turned(d.ship);
        if (to) { Object.assign(d.ship, to); Sound.note(660, 0, 0.08, 0.06, 'triangle'); } else { Sound.note(160, 0, 0.15, 0.08, 'square'); vibrate(30); }
    }
    schedule();
}
cv.own.addEventListener('pointerup', () => dropShip(false));
cv.own.addEventListener('pointercancel', () => dropShip(true));

// the ship turned by 90°, at the nearest place where it fits
function turned(ship) {
    let best = null, bd = 99;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const s = { k: ship.k, x, y, v: !ship.v }, d = Math.abs(x - ship.x) + Math.abs(y - ship.y);
        if (d < bd && d <= 5 && fits(s, game.own.ships)) { best = s; bd = d; }
    }
    return best;
}

document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON' || game.state !== 'play') return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
        e.preventDefault();
        const c = game.cursor < 0 ? 44 : game.cursor;
        const x = Math.max(0, Math.min(N - 1, c % N + d[0])), y = Math.max(0, Math.min(N - 1, Math.floor(c / N) + d[1]));
        game.cursor = y * N + x;
        schedule();
    } else if ((e.key === 'Enter' || e.key === ' ') && game.cursor >= 0) { e.preventDefault(); shoot(game.cursor); }
});

$('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.diff = Number(b.dataset.v);
    store.set('schiffli.diff', game.diff);
    renderChoices();
});
$('cpuBtn').addEventListener('click', () => startMatch('cpu'));
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('mixBtn').addEventListener('click', () => { if (game.state === 'place') { game.own.ships = randomFleet(); Sound.bell(660, 0, 0.2, 0.08); schedule(); } });
$('readyBtn').addEventListener('click', ready);
$('againBtn').addEventListener('click', newPlacing);
$('menuBtn').addEventListener('click', toMenu);
$('quitBtn').addEventListener('click', toMenu);

Kit.init();
renderChoices();
refresh();
new ResizeObserver(() => { layout(); schedule(); }).observe($('stage'));
Online.autoJoin(onlineOpts);
