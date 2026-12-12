// Wiehnachts-Mühli – nine men's morris with red (player 0) and golden (player 1) Christmas baubles.
// Placing phase (9 each), then moving along the lines; with 3 pieces left a player may jump.
// A mill (3 in a line) removes an opponent piece that is not in a mill (unless all are).
// A full move is { from (-1 when placing), to, remove (-1 when no mill) }.
// Modes: against the computer (alpha-beta), two players on one device, online (host checks every move).
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

// points on a 7x7 grid
const POS = [[0, 0], [3, 0], [6, 0], [1, 1], [3, 1], [5, 1], [2, 2], [3, 2], [4, 2], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3],
    [2, 4], [3, 4], [4, 4], [1, 5], [3, 5], [5, 5], [0, 6], [3, 6], [6, 6]];
const MILLS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
    [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23]];
const ADJ = POS.map(() => []);
for (const [a, b, c] of MILLS) { ADJ[a].push(b); ADJ[b].push(a, c); ADJ[c].push(b); }
const MILLS_AT = POS.map((_, i) => MILLS.filter(m => m.includes(i)));
const PIECES = 9, DRAW_AFTER = 60;
const DIFFS = [{ name: 'Liecht', depth: 1, random: 0.4, bonus: 500 }, { name: 'Mittel', depth: 3, random: 0, bonus: 1200 }, { name: 'Schwär', depth: 5, random: 0, bonus: 2500 }];

const game = {
    mode: 'cpu', diff: store.get('muehli.diff', 1),
    s: null,                    // { b: [24], hand: [9, 9], turn, quiet }
    moves: 0, win: -1, last: null,
    sel: -1, pending: null,     // pending: a move that closed a mill and waits for the removal click
    names: ['Du', 'Computer'], net: null, me: 0, cpuTimer: null,
};

const newState = () => ({ b: Array(24).fill(-1), hand: [PIECES, PIECES], turn: 0, quiet: 0 });
const onBoard = (s, p) => s.b.filter(v => v === p).length;
const inMill = (b, i) => b[i] >= 0 && MILLS_AT[i].some(m => m.every(k => b[k] === b[i]));
const closesMill = (b, from, to, p) => MILLS_AT[to].some(m => m.every(k => (k === to ? true : k !== from && b[k] === p)));

function removable(b, p) {
    const opp = b.map((v, i) => (v === 1 - p ? i : -1)).filter(i => i >= 0);
    const free = opp.filter(i => !inMill(b, i));
    return free.length ? free : opp;
}

// all full moves for the player to move
function legalMoves(s) {
    const p = s.turn, b = s.b, out = [];
    const steps = [];
    if (s.hand[p] > 0) {
        for (let i = 0; i < 24; i++) if (b[i] < 0) steps.push([-1, i]);
    } else {
        const fly = onBoard(s, p) === 3;
        for (let i = 0; i < 24; i++) {
            if (b[i] !== p) continue;
            const targets = fly ? b.map((v, k) => (v < 0 ? k : -1)).filter(k => k >= 0) : ADJ[i].filter(k => b[k] < 0);
            for (const t of targets) steps.push([i, t]);
        }
    }
    for (const [from, to] of steps) {
        if (closesMill(b, from, to, p)) {
            const nb = b.slice();
            if (from >= 0) nb[from] = -1;
            nb[to] = p;
            for (const r of removable(nb, p)) out.push({ from, to, remove: r });
        } else out.push({ from, to, remove: -1 });
    }
    return out;
}

function apply(s, m) {
    const b = s.b.slice(), hand = s.hand.slice(), p = s.turn;
    if (m.from >= 0) b[m.from] = -1; else hand[p]--;
    b[m.to] = p;
    if (m.remove >= 0) b[m.remove] = -1;
    const placing = hand[0] + hand[1] > 0;
    return { b, hand, turn: 1 - p, quiet: m.remove >= 0 || placing ? 0 : s.quiet + 1 };
}

// -1 running, 0/1 winner, 2 draw (for the player who has just been handed the turn)
function result(s) {
    const p = s.turn;
    if (onBoard(s, p) + s.hand[p] < 3) return 1 - p;
    if (!legalMoves(s).length) return 1 - p;
    if (s.quiet >= DRAW_AFTER) return 2;
    return -1;
}

// ---------------------------------------------------------------------------
// Computer (player 1)
// ---------------------------------------------------------------------------
function evaluate(s) {
    let v = 0;
    for (const p of [0, 1]) {
        const sign = p === 1 ? 1 : -1;
        v += sign * (onBoard(s, p) + s.hand[p]) * 10;
        for (const m of MILLS) {
            const own = m.filter(k => s.b[k] === p).length, empty = m.filter(k => s.b[k] < 0).length;
            if (own === 3) v += sign * 2;
            else if (own === 2 && empty === 1) v += sign * 1.5;
        }
        if (!s.hand[p]) v += sign * s.b.reduce((n, x, i) => n + (x === p ? ADJ[i].filter(k => s.b[k] < 0).length : 0), 0) * 0.15;
    }
    return v;
}

function search(s, depth, alpha, beta) {
    const r = result(s);
    if (r === 1) return 1000 + depth;
    if (r === 0) return -1000 - depth;
    if (r === 2) return 0;
    if (depth <= 0) return evaluate(s);
    const moves = legalMoves(s);
    moves.sort((a, b) => (b.remove >= 0) - (a.remove >= 0));
    if (s.turn === 1) {
        let best = -Infinity;
        for (const m of moves) { best = Math.max(best, search(apply(s, m), depth - 1, alpha, beta)); alpha = Math.max(alpha, best); if (alpha >= beta) break; }
        return best;
    }
    let best = Infinity;
    for (const m of moves) { best = Math.min(best, search(apply(s, m), depth - 1, alpha, beta)); beta = Math.min(beta, best); if (alpha >= beta) break; }
    return best;
}

function cpuMove() {
    const moves = legalMoves(game.s), d = DIFFS[game.diff];
    if (Math.random() < d.random) return moves[Math.floor(Math.random() * moves.length)];
    // fewer moves while many pieces are still in hand keeps the search quick
    const depth = game.s.hand[0] + game.s.hand[1] > 10 ? Math.min(d.depth, 3) : d.depth;
    let best = null, bestScore = -Infinity;
    for (const m of moves.sort(() => Math.random() - 0.5)) {
        const v = search(apply(game.s, m), depth - 1, -Infinity, Infinity);
        if (v > bestScore) { bestScore = v; best = m; }
    }
    return best;
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function startMatch(mode, net) {
    Sound.unlock();
    clearTimeout(game.cpuTimer);
    game.mode = mode;
    game.net = net || null;
    game.me = net ? net.you : 0;
    game.names = mode === 'cpu' ? [store.get('chindliChase.name', '') || 'Du', `Computer (${DIFFS[game.diff].name})`]
        : mode === 'duo' ? ['Rot', 'Gold'] : net.names.slice();
    Object.assign(game, { s: newState(), moves: 0, win: -1, last: null, sel: -1, pending: null });
    $('quitBtn').hidden = mode === 'cpu';
    showOverlay(null);
    sync();
    render();
}

function doMove(m) {
    const placing = m.from < 0;
    game.s = apply(game.s, m);
    game.last = m;
    game.moves++;
    game.sel = -1;
    game.pending = null;
    if (m.remove >= 0) { Sound.chime(); setTimeout(() => Sound.note(220, 0, 0.12, 0.08, 'square'), 180); vibrate(25); }
    else Sound.note(placing ? 700 : 560, 0, 0.07, 0.06, 'triangle');
    const r = result(game.s);
    if (r >= 0) end(r);
    sync();
    render();
    maybeCpu();
}

function end(w) {
    game.win = w;
    setTimeout(() => {
        const left = onBoard(game.s, game.me) + game.s.hand[game.me];
        if (game.mode === 'cpu') {
            const pts = w === 0 ? DIFFS[game.diff].bonus + left * 100 + Math.max(0, 60 - game.moves) * 10 : 0;
            $('overTitle').textContent = w === 0 ? 'Gwunne! 🏆' : w === 2 ? 'Unentschiede 🤝' : 'De Computer gwünnt 😅';
            $('overScore').textContent = pts ? `${fmt(pts)} Pünkt` : '';
            $('overText').textContent = w === 2 ? `${DRAW_AFTER} Züg ohni Mühli – remis.` : `${game.moves} Züg · ${left} Kugle übrig`;
            if (pts) {
                if (pts > store.get(`muehli.best.${game.diff}`, 0)) store.set(`muehli.best.${game.diff}`, pts);
                Kit.Scores.show($('overScores'), 'wiehnachts-muehli', pts, game.diff + 1);
            } else $('overScores').textContent = '';
        } else {
            $('overTitle').textContent = w === 2 ? 'Unentschiede 🤝' : game.mode === 'duo' ? `${game.names[w]} gwünnt! 🏆` : w === game.me ? 'Du häsch gwunne! 🏆' : `${game.names[w]} gwünnt! 🏆`;
            $('overScore').textContent = '';
            $('overText').textContent = `${game.moves} Züg`;
            $('overScores').textContent = '';
        }
        if (w === 2) Sound.note(440, 0, 0.3, 0.08, 'triangle');
        else if (game.mode === 'duo' || w === game.me) Sound.jingle(); else Sound.sad();
        showOverlay($('overOverlay'));
    }, 700);
}

function maybeCpu() {
    if (game.mode !== 'cpu' || game.s.turn !== 1 || game.win >= 0) return;
    clearTimeout(game.cpuTimer);
    game.cpuTimer = setTimeout(() => { if (game.mode === 'cpu' && game.s.turn === 1 && game.win < 0) doMove(cpuMove()); }, 450);
}

function myTurn() {
    if (game.win >= 0 || !game.s) return false;
    if (game.mode === 'cpu') return game.s.turn === 0;
    if (game.mode === 'online') return game.s.turn === game.me;
    return true;
}

function submit(m) {
    if (game.mode === 'online' && !game.net.host) {
        game.net.send({ t: 'mv', from: m.from, to: m.to, remove: m.remove });
        game.sel = -1;
        game.pending = null;
        render();
        return;
    }
    doMove(m);
}

function clickPoint(i) {
    if (!myTurn()) return;
    const moves = legalMoves(game.s), p = game.s.turn;
    if (game.pending) {
        const m = moves.find(x => x.from === game.pending.from && x.to === game.pending.to && x.remove === i);
        if (m) submit(m);
        else Sound.note(180, 0, 0.08, 0.05, 'square');
        return;
    }
    if (game.s.b[i] === p && game.s.hand[p] === 0) {
        game.sel = moves.some(m => m.from === i) ? i : -1;
        if (game.sel < 0) Sound.note(180, 0, 0.08, 0.05, 'square');
        render();
        return;
    }
    const from = game.s.hand[p] > 0 ? -1 : game.sel;
    const options = moves.filter(m => m.from === from && m.to === i);
    if (!options.length) return;
    if (options[0].remove < 0) return submit(options[0]);
    game.pending = { from, to: i };       // mill: now pick a piece to take away
    Sound.chime();
    render();
}

// ---------------------------------------------------------------------------
// Online
// ---------------------------------------------------------------------------
function sync() {
    if (!game.net || !game.net.host) return;
    game.net.send({ t: 'st', s: game.s, moves: game.moves, last: game.last, win: game.win }, 'st');
}

function startOnline(net) {
    startMatch('online', net);
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'mv' && game.s.turn === 1 && game.win < 0) {
                const mv = legalMoves(game.s).find(x => x.from === m.from && x.to === m.to && x.remove === m.remove);
                if (mv) doMove(mv);
            } else if (m.t === 'hello') sync();
            else if (m.t === 'again' && game.win >= 0) startMatch('online', net);
        } else if (m.t === 'st') {
            const restarted = game.win >= 0 && m.win < 0;
            const changed = game.moves !== m.moves;
            Object.assign(game, { s: m.s, moves: m.moves, last: m.last });
            if (restarted) { game.win = -1; showOverlay(null); }
            if (changed && m.last) {
                game.sel = -1; game.pending = null;
                if (m.last.remove >= 0) Sound.chime(); else Sound.note(m.last.from < 0 ? 700 : 560, 0, 0.07, 0.06, 'triangle');
            }
            if (m.win >= 0 && game.win < 0) end(m.win);
            render();
        }
    });
    if (!net.host) net.send({ t: 'hello' });
}

function quit() {
    clearTimeout(game.cpuTimer);
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    toMenu();
}

function toMenu() {
    Object.assign(game, { mode: 'cpu', me: 0, s: newState(), win: -1, moves: 0, last: null, sel: -1, pending: null });
    $('quitBtn').hidden = true;
    renderChoices();
    showOverlay($('titleOverlay'));
    render();
}

// ---------------------------------------------------------------------------
// Rendering (the guest sees the board turned so its own side is at the bottom)
// ---------------------------------------------------------------------------
const pts = [];
(() => {
    const board = $('board');
    const lines = [[0, 2], [3, 5], [6, 8], [9, 11], [12, 14], [15, 17], [18, 20], [21, 23], [0, 21], [3, 18], [6, 15], [1, 7], [16, 22], [8, 17], [5, 20], [2, 23]];
    const c = i => POS[i].map(v => 8 + v * 14);
    board.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${lines.map(([a, b]) => `<line x1="${c(a)[0]}" y1="${c(a)[1]}" x2="${c(b)[0]}" y2="${c(b)[1]}" stroke="#ffe0b2" stroke-width="1.6" stroke-linecap="round"/>`).join('')}
        <text x="50" y="53.5" text-anchor="middle" font-size="9">🎄</text></svg>`;
    POS.forEach((_, i) => {
        const el = document.createElement('button');
        el.className = 'pt';
        el.addEventListener('click', () => clickPoint(i));
        board.appendChild(el);
        pts.push(el);
    });
})();

function sizeBoard() {
    const r = $('stage').getBoundingClientRect();
    $('board').style.setProperty('--bs', Math.max(240, Math.min(r.width - 20, r.height - 60, 540)) + 'px');
}

function render() {
    const s = game.s;
    if (!s) return;
    const flip = game.mode === 'online' && game.me === 1;
    const moves = myTurn() ? legalMoves(s) : [];
    const p = s.turn;
    const placing = s.hand[p] > 0;
    const targets = new Set(game.pending ? [] : moves.filter(m => m.from === (placing ? -1 : game.sel)).map(m => m.to));
    const removes = new Set(game.pending ? moves.filter(m => m.from === game.pending.from && m.to === game.pending.to).map(m => m.remove) : []);
    const shown = s.b.slice();
    if (game.pending) { if (game.pending.from >= 0) shown[game.pending.from] = -1; shown[game.pending.to] = p; }
    pts.forEach((el, i) => {
        const [x, y] = POS[i];
        const sx = flip ? 6 - x : x, sy = flip ? 6 - y : y;
        el.style.left = `${8 + sx * 14}%`;
        el.style.top = `${8 + sy * 14}%`;
        const v = shown[i];
        el.className = 'pt' + (targets.has(i) ? ' can' : '') + (i === game.sel ? ' sel' : '') + (removes.has(i) ? ' rm' : '')
            + (game.last && game.last.to === i ? ' last' : '') + (v >= 0 && inMill(shown, i) ? ' mill' : '');
        const key = String(v);
        if (el.dataset.v !== key) { el.dataset.v = key; el.innerHTML = v >= 0 ? `<div class="pc p${v} pop"></div>` : '<div class="dot"></div>'; }
        el.setAttribute('aria-label', v >= 0 ? (v ? 'goldigi Kugle' : 'roti Kugle') : 'leere Punkt');
    });
    const bottom = flip ? 1 : 0;
    const info = q => `${onBoard(s, q)}${s.hand[q] ? ` +${s.hand[q]}` : ''}`;
    $('n0').textContent = `${game.names[bottom]} ${bottom ? '🟡' : '🔴'}`;
    $('n1').textContent = `${game.names[1 - bottom]} ${bottom ? '🔴' : '🟡'}`;
    $('s0').textContent = info(bottom);
    $('s1').textContent = info(1 - bottom);
    $('s0').className = 'value turn' + (game.win < 0 && p === bottom ? ' active' : '');
    $('s1').className = 'value turn' + (game.win < 0 && p !== bottom ? ' active' : '');
    $('moves').textContent = game.moves || '–';
    let t;
    const who = game.mode === 'duo' ? `${game.names[p]}: ` : '';
    if (game.win >= 0) t = game.win === 2 ? 'Unentschiede' : `${game.names[game.win]} gwünnt!`;
    else if (!myTurn()) t = game.mode === 'cpu' ? 'De Computer studiert…' : `${game.names[p]} isch dra…`;
    else if (game.pending) t = `${who}Mühli! 🎉 Nimm e Kugle vom Gägner weg`;
    else if (placing) t = `${who}Setz e Kugle (no ${s.hand[p]} i de Hand)`;
    else if (onBoard(s, p) === 3) t = `${who}Nume no 3 – du darfsch springe!`;
    else t = game.sel >= 0 ? `${who}Wohi söll d Kugle?` : `${who}Wähl e Kugle zum Fahre`;
    $('status').textContent = t;
}

function renderChoices() {
    $('diffSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.diff));
    const best = store.get(`muehli.best.${game.diff}`, 0);
    $('record').textContent = best ? `Rekord gäge ${DIFFS[game.diff].name}: ${fmt(best)} Pünkt` : '';
}

const onlineOpts = {
    game: 'wiehnachts-muehli', title: 'Wiehnachts-Mühli',
    onStart: startOnline,
    onEnd: () => { if (game.net) { game.net = null; toMenu(); } },
};
$('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.diff = Number(b.dataset.v);
    store.set('muehli.diff', game.diff);
    renderChoices();
});
$('cpuBtn').addEventListener('click', () => startMatch('cpu'));
$('duoBtn').addEventListener('click', () => startMatch('duo'));
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('againBtn').addEventListener('click', () => {
    if (game.mode !== 'online') return startMatch(game.mode);
    if (game.net.host) startMatch('online', game.net);
    else { game.net.send({ t: 'again' }); $('overText').textContent = `Warte uf ${game.names[0]}…`; }
});
$('menuBtn').addEventListener('click', () => (game.net ? quit() : toMenu()));
$('quitBtn').addEventListener('click', quit);

Kit.init();
game.s = newState();
renderChoices();
render();
sizeBoard();
new ResizeObserver(sizeBoard).observe($('stage'));
Online.autoJoin(onlineOpts);
