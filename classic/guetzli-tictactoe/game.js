// Guetzli-Tic-Tac-Toe – Zimtstern (player 0) against Mailänderli (player 1).
// Modes: against the computer (5 rounds, leaderboard), two players on one device, online.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

const starPath = (() => {
    let d = '';
    for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 20 : 46, a = -Math.PI / 2 + i * Math.PI / 5;
        d += `${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(1)},${(53 + Math.sin(a) * r).toFixed(1)}`;
    }
    return d + 'Z';
})();
const heart = 'M50,88 C8,62 6,30 27,21 C40,16 48,24 50,32 C52,24 60,16 73,21 C94,30 92,62 50,88Z';
const PIECES = [
    { name: 'Zimtstern', svg: `<svg viewBox="0 0 100 100"><path d="${starPath}" fill="#8d5524" stroke="#5d3412" stroke-width="3" stroke-linejoin="round"/><path d="${starPath}" fill="#fffdf5" transform="translate(50 53) scale(.78) translate(-50 -53)"/></svg>` },
    { name: 'Mailänderli', svg: `<svg viewBox="0 0 100 100"><path d="${heart}" fill="#f2c14e" stroke="#b87a12" stroke-width="4"/><path d="${heart}" fill="none" stroke="#fff3c4" stroke-width="3" transform="translate(50 52) scale(.68) translate(-50 -52)"/></svg>` },
];
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const CPU_ROUNDS = 5;
const DIFFS = [{ name: 'Liecht', random: 0.55, win: 100, draw: 20 }, { name: 'Mittel', random: 0.2, win: 250, draw: 60 }, { name: 'Schwär', random: 0, win: 500, draw: 150 }];

const game = {
    mode: 'cpu',          // cpu | duo | online
    diff: store.get('tictactoe.diff', 1),
    board: Array(9).fill(0),
    turn: 0, starter: 0, win: -1, line: null, score: [0, 0], round: 0, points: 0,
    names: ['Du', 'Computer'],
    net: null,            // online session
    me: 0,                // which piece this device plays online
    nextTimer: null, cpuTimer: null,
};

// ---------------------------------------------------------------------------
const cells = [];
for (let i = 0; i < 9; i++) {
    const b = document.createElement('button');
    b.className = 'cell';
    b.setAttribute('aria-label', `Fäld ${i + 1}`);
    b.addEventListener('click', () => clickCell(i));
    $('board').appendChild(b);
    cells.push(b);
}

function sizeBoard() {
    const r = $('stage').getBoundingClientRect();
    $('board').style.setProperty('--bs', Math.max(180, Math.min(r.width - 24, r.height - 70, 460)) + 'px');
}

function winnerOf(b) {
    for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { p: b[l[0]] - 1, line: l };
    return b.every(v => v) ? { p: 2, line: null } : null;
}

// ---------------------------------------------------------------------------
function startMatch(mode, net) {
    Sound.unlock();
    clearTimeout(game.nextTimer);
    clearTimeout(game.cpuTimer);
    game.mode = mode;
    game.net = net || null;
    game.me = net ? net.you : 0;
    game.names = mode === 'cpu' ? [Kit.store.get('chindliChase.name', '') || 'Du', `Computer (${DIFFS[game.diff].name})`]
        : mode === 'duo' ? ['Zimtstern', 'Mailänderli'] : net.names.slice();
    Object.assign(game, { score: [0, 0], round: 0, points: 0, starter: 1 });
    $('quitBtn').hidden = mode === 'cpu';
    showOverlay(null);
    if (!net || net.host) newRound();
    render();
}

function newRound() {
    game.round++;
    game.starter ^= 1;
    Object.assign(game, { board: Array(9).fill(0), turn: game.starter, win: -1, line: null });
    sync();
    render();
    maybeCpu();
}

function clickCell(i) {
    if (game.win >= 0 || game.board[i]) return;
    if (game.mode === 'cpu' && game.turn !== 0) return;
    if (game.mode === 'online') {
        if (game.turn !== game.me || !game.net) return;
        if (!game.net.host) { game.net.send({ t: 'mv', c: i }); return; }
    }
    place(i);
}

function place(i) {
    if (game.win >= 0 || game.board[i]) return;
    game.board[i] = game.turn + 1;
    Sound.note(game.turn ? 784 : 587, 0, 0.12, 0.08, 'triangle');
    vibrate(10);
    const w = winnerOf(game.board);
    if (w) endRound(w);
    else game.turn ^= 1;
    sync();
    render();
    maybeCpu();
}

function endRound(w) {
    game.win = w.p;
    game.line = w.line;
    if (w.p < 2) game.score[w.p]++;
    if (game.mode === 'cpu') {
        const d = DIFFS[game.diff];
        game.points += w.p === 0 ? d.win : w.p === 2 ? d.draw : 0;
    }
    const mine = game.mode === 'online' ? game.me : 0;
    if (w.p === 2) Sound.note(440, 0, 0.3, 0.08, 'triangle');
    else if (game.mode === 'duo' || w.p === mine) Sound.chime();
    else Sound.sad();
    if (game.mode === 'cpu' && game.round >= CPU_ROUNDS) {
        game.nextTimer = setTimeout(finishCpu, 1500);
        return;
    }
    if (!game.net || game.net.host) game.nextTimer = setTimeout(newRound, 1900);
}

function finishCpu() {
    const [a, b] = game.score;
    $('overTitle').textContent = a > b ? 'Gwunne! 🏆' : a === b ? 'Unentschiede 🤝' : 'De Computer isch besser gsi 😅';
    $('overScore').textContent = `${fmt(game.points)} Pünkt`;
    $('overText').textContent = `${a} : ${b} nach ${CPU_ROUNDS} Runde gäge ${DIFFS[game.diff].name}`;
    const key = `tictactoe.best.${game.diff}`;
    if (game.points > store.get(key, 0)) store.set(key, game.points);
    showOverlay($('overOverlay'));
    if (game.points > 0) Kit.Scores.show($('overScores'), 'guetzli-tictactoe', game.points, game.diff + 1);
    else $('overScores').textContent = '';
    if (a > b) Sound.jingle();
}

// ---------------------------------------------------------------------------
// Computer: minimax with some random moves on the easier levels
// ---------------------------------------------------------------------------
function minimax(b, p) {
    const w = winnerOf(b);
    if (w) return { s: w.p === 2 ? 0 : w.p === 1 ? 10 : -10 };
    let best = { s: p === 1 ? -99 : 99, m: -1 };
    for (let i = 0; i < 9; i++) {
        if (b[i]) continue;
        b[i] = p + 1;
        const r = minimax(b, p ^ 1);
        b[i] = 0;
        const s = r.s - Math.sign(r.s) * 0.1;      // prefer quick wins, slow losses
        if (p === 1 ? s > best.s : s < best.s) best = { s, m: i };
    }
    return best;
}

function cpuMove() {
    const free = game.board.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
    if (Math.random() < DIFFS[game.diff].random) return free[Math.floor(Math.random() * free.length)];
    if (free.length === 9) return [0, 2, 4, 6, 8][Math.floor(Math.random() * 5)];
    return minimax(game.board.slice(), 1).m;
}

function maybeCpu() {
    if (game.mode !== 'cpu' || game.turn !== 1 || game.win >= 0) return;
    clearTimeout(game.cpuTimer);
    game.cpuTimer = setTimeout(() => place(cpuMove()), 450 + Math.random() * 350);
}

// ---------------------------------------------------------------------------
// Online: the host keeps the board and sends it after every change
// ---------------------------------------------------------------------------
function sync() {
    if (!game.net || !game.net.host) return;
    const { board, turn, starter, win, line, score, round } = game;
    game.net.send({ t: 'st', board, turn, starter, win, line, score, round }, 'st');
}

function startOnline(net) {
    startMatch('online', net);
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'mv' && game.turn === 1 && Number.isInteger(m.c) && m.c >= 0 && m.c < 9) place(m.c);
            else if (m.t === 'hello') sync();
        } else if (m.t === 'st') {
            const placed = m.board.findIndex((v, i) => v && !game.board[i]);
            const ended = m.win >= 0 && game.win < 0;
            Object.assign(game, { board: m.board, turn: m.turn, starter: m.starter, win: m.win, line: m.line, score: m.score, round: m.round });
            if (placed >= 0) Sound.note(m.board[placed] === 2 ? 784 : 587, 0, 0.12, 0.08, 'triangle');
            if (ended) {
                if (m.win === 2) Sound.note(440, 0, 0.3, 0.08, 'triangle');
                else if (m.win === game.me) Sound.chime(); else Sound.sad();
            }
            render();
        }
    });
    if (!net.host) net.send({ t: 'hello' });
}

function quit() {
    clearTimeout(game.nextTimer);
    clearTimeout(game.cpuTimer);
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    toMenu();
}

function toMenu() {
    game.mode = 'cpu';
    game.round = 0;
    game.board = Array(9).fill(0);
    game.win = -1;
    $('quitBtn').hidden = true;
    renderChoices();
    showOverlay($('titleOverlay'));
    render();
}

// ---------------------------------------------------------------------------
function render() {
    cells.forEach((c, i) => {
        const v = game.board[i];
        const html = v ? PIECES[v - 1].svg : '';
        if (c.dataset.v !== String(v)) { c.innerHTML = html; c.dataset.v = v; }
        c.classList.toggle('taken', !!v);
        c.classList.toggle('win', !!(game.line && game.line.includes(i)));
    });
    const names = game.names;
    $('n0').textContent = `${names[0]} ⭐`;
    $('n1').textContent = `${names[1]} 💛`;
    $('s0').textContent = game.score[0];
    $('s1').textContent = game.score[1];
    $('s0').className = 'value turn' + (game.win < 0 && game.turn === 0 && game.round ? ' active' : '');
    $('s1').className = 'value turn' + (game.win < 0 && game.turn === 1 && game.round ? ' active' : '');
    $('round').textContent = game.round ? (game.mode === 'cpu' ? `${game.round}/${CPU_ROUNDS}` : game.round) : '–';
    let s = '';
    if (!game.round) s = '';
    else if (game.win === 2) s = 'Unentschiede! 🤝';
    else if (game.win >= 0) {
        const me = game.mode === 'online' ? game.me : 0;
        s = game.mode === 'duo' ? `${PIECES[game.win].name} gwünnt! 🎉` : game.win === me ? 'Du gwünnsch d Rundi! 🎉' : `${names[game.win]} gwünnt d Rundi`;
    } else if (game.mode === 'duo') s = `${PIECES[game.turn].name} isch dra`;
    else if (game.mode === 'cpu') s = game.turn === 0 ? 'Du bisch dra' : 'De Computer studiert…';
    else s = game.turn === game.me ? `Du bisch dra (${PIECES[game.me].name})` : `${names[game.turn]} isch dra…`;
    $('status').textContent = s;
}

function renderChoices() {
    $('diffSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.diff));
    const best = store.get(`tictactoe.best.${game.diff}`, 0);
    $('record').textContent = best ? `Rekord gäge ${DIFFS[game.diff].name}: ${fmt(best)} Pünkt` : '';
}

const onlineOpts = {
    game: 'guetzli-tictactoe', title: 'Guetzli-Tic-Tac-Toe',
    onStart: startOnline,
    onEnd: () => { if (game.mode === 'online') { game.net = null; toMenu(); } },
};

$('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.diff = Number(b.dataset.v);
    store.set('tictactoe.diff', game.diff);
    renderChoices();
});
$('cpuBtn').addEventListener('click', () => startMatch('cpu'));
$('duoBtn').addEventListener('click', () => startMatch('duo'));
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('againBtn').addEventListener('click', () => startMatch('cpu'));
$('menuBtn').addEventListener('click', toMenu);
$('quitBtn').addEventListener('click', quit);
document.addEventListener('keydown', e => {
    const n = Number(e.key);
    if (n >= 1 && n <= 9) clickCell([6, 7, 8, 3, 4, 5, 0, 1, 2][n - 1]);   // number pad layout
});

Kit.init();
renderChoices();
render();
sizeBoard();
new ResizeObserver(sizeBoard).observe($('stage'));
Online.autoJoin(onlineOpts);
