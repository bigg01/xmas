// Wiehnachts-Dame – checkers on 8x8: red (player 0, starts at the bottom) against green (player 1).
// Men move and capture diagonally forward, capturing is compulsory, multi-jumps continue,
// a man reaching the far row becomes a king (moves one step in all four directions).
// Modes: against the computer (alpha-beta search), two players on one device, online (host checks the moves).
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

// board: 64 squares, 0 empty, 1 red man, 2 red king, 3 green man, 4 green king
const owner = v => (v === 0 ? -1 : v <= 2 ? 0 : 1);
const isKing = v => v === 2 || v === 4;
const rc = i => [i >> 3, i & 7];
const at = (r, c) => (r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c);
const FORWARD = [-1, 1];          // red moves up (row -1), green moves down
const DIFFS = [{ name: 'Liecht', depth: 1, random: 0.35, bonus: 500 }, { name: 'Mittel', depth: 4, random: 0, bonus: 1200 }, { name: 'Schwär', depth: 7, random: 0, bonus: 2500 }];
const DRAW_AFTER = 50;            // moves without a capture

const game = {
    mode: 'cpu', diff: store.get('dame.diff', 1),
    board: [], turn: 0, sel: -1, moves: 0, quiet: 0, last: null, win: -1,
    names: ['Du', 'Computer'], net: null, me: 0, flip: false, cpuTimer: null, endTimer: null,
};

function initialBoard() {
    const b = Array(64).fill(0);
    for (let i = 0; i < 64; i++) {
        const [r, c] = rc(i);
        if ((r + c) % 2 === 0) continue;
        if (r < 3) b[i] = 3;
        else if (r > 4) b[i] = 1;
    }
    return b;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
function dirsFor(v) {
    const p = owner(v);
    return isKing(v) ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[FORWARD[p], -1], [FORWARD[p], 1]];
}

function jumpsFrom(b, from, v, path, caps, out) {
    const [r, c] = rc(from);
    let extended = false;
    for (const [dr, dc] of dirsFor(v)) {
        const mid = at(r + dr, c + dc), to = at(r + 2 * dr, c + 2 * dc);
        if (mid < 0 || to < 0 || b[to] !== 0 || owner(b[mid]) !== 1 - owner(v) || caps.includes(mid)) continue;
        extended = true;
        const promote = !isKing(v) && (to >> 3) === (owner(v) === 0 ? 0 : 7);
        const nb = b.slice();
        nb[to] = v; nb[from] = 0;
        if (promote) out.push({ from: path[0], to, path: [...path, to], caps: [...caps, mid] });    // the jump ends on promotion
        else jumpsFrom(nb, to, v, [...path, to], [...caps, mid], out);
    }
    if (!extended && caps.length) out.push({ from: path[0], to: from, path, caps });
}

function legalMoves(b, p) {
    const jumps = [], steps = [];
    for (let i = 0; i < 64; i++) {
        if (owner(b[i]) !== p) continue;
        jumpsFrom(b, i, b[i], [i], [], jumps);
        if (jumps.length) continue;
        const [r, c] = rc(i);
        for (const [dr, dc] of dirsFor(b[i])) {
            const to = at(r + dr, c + dc);
            if (to >= 0 && b[to] === 0) steps.push({ from: i, to, path: [i, to], caps: [] });
        }
    }
    return jumps.length ? jumps : steps;
}

function applyMove(b, m) {
    const nb = b.slice();
    let v = nb[m.from];
    nb[m.from] = 0;
    for (const c of m.caps) nb[c] = 0;
    if (v === 1 && m.to >> 3 === 0) v = 2;
    if (v === 3 && m.to >> 3 === 7) v = 4;
    nb[m.to] = v;
    return nb;
}

const count = (b, p) => b.filter(v => owner(v) === p).length;

// ---------------------------------------------------------------------------
// Computer (green): alpha-beta search
// ---------------------------------------------------------------------------
function evaluate(b) {
    let s = 0;
    for (let i = 0; i < 64; i++) {
        const v = b[i];
        if (!v) continue;
        const [r, c] = rc(i);
        let val = isKing(v) ? 1.7 : 1 + (owner(v) === 1 ? r : 7 - r) * 0.04;
        if (c === 0 || c === 7) val += 0.03;                   // edges are safe
        if (!isKing(v) && (owner(v) === 1 ? r === 0 : r === 7)) val += 0.06;   // keep the back row
        s += owner(v) === 1 ? val : -val;
    }
    return s;
}

function search(b, p, depth, alpha, beta) {
    const moves = legalMoves(b, p);
    if (!moves.length) return p === 1 ? -100 - depth : 100 + depth;
    if (depth <= 0 && !moves[0].caps.length) return evaluate(b);
    if (depth <= -4) return evaluate(b);
    if (p === 1) {
        let best = -Infinity;
        for (const m of moves) {
            best = Math.max(best, search(applyMove(b, m), 0, depth - 1, alpha, beta));
            alpha = Math.max(alpha, best);
            if (alpha >= beta) break;
        }
        return best;
    }
    let best = Infinity;
    for (const m of moves) {
        best = Math.min(best, search(applyMove(b, m), 1, depth - 1, alpha, beta));
        beta = Math.min(beta, best);
        if (alpha >= beta) break;
    }
    return best;
}

function cpuMove() {
    const moves = legalMoves(game.board, 1);
    const d = DIFFS[game.diff];
    if (Math.random() < d.random) return moves[Math.floor(Math.random() * moves.length)];
    let best = [], bestScore = -Infinity;
    for (const m of moves) {
        const s = search(applyMove(game.board, m), 0, d.depth - 1, -Infinity, Infinity) + Math.random() * 0.01;
        if (s > bestScore + 1e-9) { bestScore = s; best = [m]; }
    }
    return best[0];
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function startMatch(mode, net) {
    Sound.unlock();
    clearTimeout(game.cpuTimer);
    clearTimeout(game.endTimer);
    game.mode = mode;
    game.net = net || null;
    game.me = net ? net.you : 0;
    game.flip = game.me === 1;
    game.names = mode === 'cpu' ? [store.get('chindliChase.name', '') || 'Du', `Computer (${DIFFS[game.diff].name})`]
        : mode === 'duo' ? ['Rot 🎅', 'Grüen 🎄'] : net.names.slice();
    Object.assign(game, { board: initialBoard(), turn: 0, sel: -1, moves: 0, quiet: 0, last: null, win: -1 });
    $('quitBtn').hidden = mode === 'cpu';
    showOverlay(null);
    sync();
    render();
}

function doMove(m) {
    const captured = m.caps.length;
    const promoted = !isKing(game.board[m.from]) && isKing(applyMove(game.board, m)[m.to]);
    game.board = applyMove(game.board, m);
    game.last = { from: m.from, to: m.to };
    game.sel = -1;
    game.moves++;
    game.quiet = captured ? 0 : game.quiet + 1;
    if (captured) { Sound.note(330, 0, 0.1, 0.1, 'square'); for (let k = 1; k < captured; k++) Sound.note(392 + k * 60, k * 0.08, 0.1, 0.08, 'square'); vibrate(20); }
    else Sound.note(620, 0, 0.06, 0.06, 'triangle');
    if (promoted) Sound.chime();
    game.turn ^= 1;
    if (!legalMoves(game.board, game.turn).length) end(1 - game.turn);
    else if (game.quiet >= DRAW_AFTER) end(2);
    sync();
    render();
    maybeCpu();
}

function end(w) {
    game.win = w;
    const mine = game.mode === 'duo' || w === game.me;
    game.endTimer = setTimeout(() => {
        const left = count(game.board, game.me);
        if (game.mode === 'cpu') {
            const pts = w === 0 ? DIFFS[game.diff].bonus + left * 80 + Math.max(0, 60 - game.moves) * 10 : 0;
            $('overTitle').textContent = w === 0 ? 'Gwunne! 🏆' : w === 2 ? 'Unentschiede 🤝' : 'De Computer gwünnt 😅';
            $('overScore').textContent = w === 0 ? `${fmt(pts)} Pünkt` : '';
            $('overText').textContent = w === 2 ? `${DRAW_AFTER} Züg ohni Schlah – remis.` : `${game.moves} Züg · ${left} Stei übrig`;
            if (pts > 0) {
                const key = `dame.best.${game.diff}`;
                if (pts > store.get(key, 0)) store.set(key, pts);
                Kit.Scores.show($('overScores'), 'wiehnachts-dame', pts, game.diff + 1);
            } else $('overScores').textContent = '';
        } else {
            $('overTitle').textContent = w === 2 ? 'Unentschiede 🤝' : game.mode === 'duo' ? `${game.names[w]} gwünnt! 🏆` : w === game.me ? 'Du häsch gwunne! 🏆' : `${game.names[w]} gwünnt! 🏆`;
            $('overScore').textContent = '';
            $('overText').textContent = `${game.moves} Züg`;
            $('overScores').textContent = '';
        }
        if (mine && w !== 2) Sound.jingle(); else if (w !== 2) Sound.sad();
        showOverlay($('overOverlay'));
    }, 700);
}

function maybeCpu() {
    if (game.mode !== 'cpu' || game.turn !== 1 || game.win >= 0) return;
    clearTimeout(game.cpuTimer);
    game.cpuTimer = setTimeout(() => { if (game.mode === 'cpu' && game.turn === 1 && game.win < 0) doMove(cpuMove()); }, 500);
}

function myTurn() {
    if (game.win >= 0) return false;
    if (game.mode === 'cpu') return game.turn === 0;
    if (game.mode === 'online') return game.turn === game.me;
    return true;
}

function clickSquare(i) {
    if (!myTurn() || !game.board.length) return;
    const moves = legalMoves(game.board, game.turn);
    if (owner(game.board[i]) === game.turn) {
        game.sel = moves.some(m => m.from === i) ? i : -1;
        if (game.sel < 0) { Sound.note(180, 0, 0.08, 0.05, 'square'); flashMust(moves); }
        render();
        return;
    }
    const m = moves.find(x => x.from === game.sel && x.to === i);
    if (!m) return;
    if (game.mode === 'online' && !game.net.host) {
        game.net.send({ t: 'mv', from: m.from, to: m.to });
        game.sel = -1;
        render();
        return;
    }
    doMove(m);
}

function flashMust(moves) {
    if (!moves[0] || !moves[0].caps.length) return;
    $('status').textContent = 'Du muesch schlah! ⚠️';
}

// ---------------------------------------------------------------------------
// Online
// ---------------------------------------------------------------------------
function sync() {
    if (!game.net || !game.net.host) return;
    const { board, turn, moves, quiet, last, win } = game;
    game.net.send({ t: 'st', board, turn, moves, quiet, last, win }, 'st');
}

function startOnline(net) {
    startMatch('online', net);
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'mv' && game.turn === 1 && game.win < 0) {
                const mv = legalMoves(game.board, 1).find(x => x.from === m.from && x.to === m.to);
                if (mv) doMove(mv);
            } else if (m.t === 'hello') sync();
            else if (m.t === 'again' && game.win >= 0) startMatch('online', net);
        } else if (m.t === 'st') {
            const before = game.board;
            const restarted = game.win >= 0 && m.win < 0;
            Object.assign(game, { board: m.board, turn: m.turn, moves: m.moves, quiet: m.quiet, last: m.last, sel: -1 });
            if (restarted) { game.win = -1; showOverlay(null); }
            if (before.length && m.last && before[m.last.to] === 0) {
                const caps = before.filter((v, i) => v && !m.board[i]).length - 1;
                if (caps > 0) Sound.note(330, 0, 0.1, 0.1, 'square'); else Sound.note(620, 0, 0.06, 0.06, 'triangle');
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
    clearTimeout(game.endTimer);
    game.mode = 'cpu';
    game.flip = false;
    game.me = 0;
    game.board = initialBoard();
    game.win = -1;
    game.moves = 0;
    game.last = null;
    $('quitBtn').hidden = true;
    renderChoices();
    showOverlay($('titleOverlay'));
    render();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const squares = [];
for (let k = 0; k < 64; k++) {
    const el = document.createElement('button');
    el.className = 'sq';
    el.addEventListener('click', () => clickSquare(game.flip ? 63 - k : k));
    $('board').appendChild(el);
    squares.push(el);
}

function sizeBoard() {
    const r = $('stage').getBoundingClientRect();
    $('board').style.setProperty('--bs', Math.max(240, Math.min(r.width - 20, r.height - 60, 560)) + 'px');
}

function render() {
    const moves = game.board.length && game.win < 0 ? legalMoves(game.board, game.turn) : [];
    const targets = moves.filter(m => m.from === game.sel).map(m => m.to);
    const mustFrom = moves.length && moves[0].caps.length && myTurn() ? new Set(moves.map(m => m.from)) : new Set();
    squares.forEach((el, k) => {
        const i = game.flip ? 63 - k : k;
        const [r, c] = rc(i);
        const v = game.board[i] || 0;
        el.className = 'sq' + ((r + c) % 2 ? ' dark' : '')
            + (game.last && (game.last.from === i || game.last.to === i) ? ' last' : '')
            + (i === game.sel ? ' sel' : '') + (targets.includes(i) && myTurn() ? ' can' : '') + (mustFrom.has(i) && game.sel < 0 ? ' must' : '');
        const key = String(v);
        if (el.dataset.v !== key) {
            el.dataset.v = key;
            el.innerHTML = v ? `<div class="pc p${owner(v)} pop">${isKing(v) ? '⭐' : owner(v) === 0 ? '🎅' : '🎄'}</div>` : '';
        }
        el.setAttribute('aria-label', v ? `${owner(v) ? 'Grüen' : 'Rot'}${isKing(v) ? ' Dame' : ''}` : 'leer');
    });
    const bottom = game.flip ? 1 : 0;
    $('n0').textContent = game.names[bottom] + (bottom === 0 ? ' 🎅' : ' 🎄');
    $('n1').textContent = game.names[1 - bottom] + (bottom === 0 ? ' 🎄' : ' 🎅');
    $('s0').textContent = game.board.length ? count(game.board, bottom) : 12;
    $('s1').textContent = game.board.length ? count(game.board, 1 - bottom) : 12;
    $('s0').className = 'value turn' + (game.win < 0 && game.turn === bottom && game.moves + 1 ? ' active' : '');
    $('s1').className = 'value turn' + (game.win < 0 && game.turn !== bottom ? ' active' : '');
    $('moves').textContent = game.moves || '–';
    let s = '';
    if (game.win >= 0) s = game.win === 2 ? 'Unentschiede' : `${game.names[game.win]} gwünnt!`;
    else if (game.mode === 'cpu') s = game.turn === 0 ? (mustFrom.size ? 'Du bisch dra – du muesch schlah!' : 'Du bisch dra 🎅') : 'De Computer studiert… 🎄';
    else if (game.mode === 'duo') s = `${game.names[game.turn]} isch dra` + (mustFrom.size ? ' – muess schlah!' : '');
    else s = game.turn === game.me ? 'Du bisch dra' + (mustFrom.size ? ' – du muesch schlah!' : '') : `${game.names[game.turn]} isch dra…`;
    $('status').textContent = s;
}

function renderChoices() {
    $('diffSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.diff));
    const best = store.get(`dame.best.${game.diff}`, 0);
    $('record').textContent = best ? `Rekord gäge ${DIFFS[game.diff].name}: ${fmt(best)} Pünkt` : '';
}

const onlineOpts = {
    game: 'wiehnachts-dame', title: 'Wiehnachts-Dame',
    onStart: startOnline,
    onEnd: () => { if (game.net) { game.net = null; toMenu(); } },
};
$('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.diff = Number(b.dataset.v);
    store.set('dame.diff', game.diff);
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
game.board = initialBoard();
renderChoices();
render();
sizeBoard();
new ResizeObserver(sizeBoard).observe($('stage'));
Online.autoJoin(onlineOpts);
