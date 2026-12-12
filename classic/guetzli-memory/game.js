// Guetzli-Memory – find matching pairs of Swiss Christmas cookies.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

// Cookie artwork as small inline SVGs (viewBox 0 0 100 100)
const star = (cx, cy, ro, ri, n = 5) => {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
        const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / n;
        d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
    }
    return d + 'Z';
};
const heart = 'M50,85 C10,60 8,30 28,22 C40,17 48,25 50,32 C52,25 60,17 72,22 C92,30 90,60 50,85Z';
const COOKIES = [
    { name: 'Mailänderli', svg: `<path d="${heart}" fill="#f2c14e" stroke="#c98b1c" stroke-width="4"/><path d="${heart}" fill="none" stroke="#fff3c4" stroke-width="2" transform="translate(50 50) scale(.7) translate(-50 -50)"/>` },
    { name: 'Zimtstern', svg: `<path d="${star(50, 52, 44, 20)}" fill="#8d5524" stroke="#6d3f19" stroke-width="3" stroke-linejoin="round"/><path d="${star(50, 50, 36, 16)}" fill="#fffdf5"/>` },
    { name: 'Brunsli', svg: `<path d="${heart}" fill="#4e2a12" stroke="#2e1508" stroke-width="4"/><g fill="#fff">${[[35, 40], [60, 38], [48, 55], [40, 64], [62, 58], [52, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2"/>`).join('')}</g>` },
    { name: 'Spitzbueb', svg: `<circle cx="50" cy="50" r="42" fill="#f5deb3" stroke="#d2a86a" stroke-width="4"/><circle cx="50" cy="50" r="34" fill="#fff" opacity=".55"/><path d="${heart}" fill="#c62828" transform="translate(50 50) scale(.35) translate(-50 -50)"/><circle cx="28" cy="34" r="6" fill="#c62828"/><circle cx="72" cy="34" r="6" fill="#c62828"/><circle cx="50" cy="76" r="6" fill="#c62828"/>` },
    { name: 'Chräbeli', svg: `<path d="M18,62 Q50,10 82,62 Q72,58 64,66 Q58,56 50,64 Q42,56 36,66 Q28,58 18,62Z" fill="#f7ecd2" stroke="#d8c39a" stroke-width="3"/><g fill="#d8c39a"><circle cx="40" cy="44" r="2"/><circle cx="52" cy="38" r="2"/><circle cx="62" cy="46" r="2"/></g>` },
    { name: 'Vanillegipfeli', svg: `<path d="M14,58 Q50,8 86,58 Q74,46 50,44 Q26,46 14,58Z" fill="#f3d38a" stroke="#d1a650" stroke-width="3"/><g fill="#fff">${[[30, 44], [44, 34], [58, 34], [70, 44], [50, 40], [38, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4"/>`).join('')}</g>` },
    { name: 'Totebeinli', svg: `<g transform="rotate(-25 50 50)"><rect x="18" y="38" width="64" height="24" rx="6" fill="#d9a066" stroke="#a86b32" stroke-width="3"/><g fill="#fff5e0"><ellipse cx="34" cy="50" rx="6" ry="4"/><ellipse cx="52" cy="48" rx="6" ry="4"/><ellipse cx="68" cy="51" rx="6" ry="4"/></g></g>` },
    { name: 'Lebkueche', svg: `<rect x="16" y="22" width="68" height="56" rx="8" fill="#9c5a2b" stroke="#6d3f19" stroke-width="3"/><path d="M24,32 Q32,26 40,32 T56,32 T72,32" fill="none" stroke="#fff" stroke-width="3"/><path d="M24,68 Q32,62 40,68 T56,68 T72,68" fill="none" stroke="#fff" stroke-width="3"/><circle cx="50" cy="50" r="7" fill="#e53935"/><circle cx="36" cy="50" r="4" fill="#43a047"/><circle cx="64" cy="50" r="4" fill="#43a047"/>` },
    { name: 'Makrönli', svg: `<path d="M50,12 C72,12 90,28 88,50 C90,72 72,88 50,88 C28,88 10,72 12,50 C10,28 28,12 50,12Z" fill="#e8c9a0" stroke="#c49a63" stroke-width="3"/><g fill="#c49a63" opacity=".6"><circle cx="36" cy="36" r="4"/><circle cx="62" cy="40" r="3"/><circle cx="46" cy="62" r="4"/><circle cx="66" cy="64" r="3"/></g>` },
    { name: 'Grittibänz', svg: `<circle cx="50" cy="22" r="14" fill="#d9954a"/><path d="M34,36 H66 L80,52 L70,58 L64,50 V72 L72,90 H58 L50,76 L42,90 H28 L36,72 V50 L30,58 L20,52Z" fill="#d9954a" stroke="#a8682b" stroke-width="2" stroke-linejoin="round"/><g fill="#3e2723"><circle cx="45" cy="20" r="2.5"/><circle cx="55" cy="20" r="2.5"/><circle cx="50" cy="48" r="3"/><circle cx="50" cy="60" r="3"/></g>` },
    { name: 'Tannebäumli', svg: `<path d="M50,8 L78,46 H64 L84,76 H16 L36,46 H22Z" fill="#43a047" stroke="#1b5e20" stroke-width="3" stroke-linejoin="round"/><rect x="44" y="76" width="12" height="14" fill="#6d4c41"/><g><circle cx="42" cy="40" r="4" fill="#e53935"/><circle cx="58" cy="56" r="4" fill="#ffd54f"/><circle cx="38" cy="66" r="4" fill="#29b6f6"/><circle cx="64" cy="70" r="4" fill="#e53935"/></g>` },
    { name: 'Stärnli', svg: `<path d="${star(50, 52, 44, 18)}" fill="#ffd54f" stroke="#f9a825" stroke-width="3" stroke-linejoin="round"/><g fill="#e53935"><circle cx="50" cy="52" r="6"/></g><g fill="#fff"><circle cx="38" cy="42" r="2"/><circle cx="62" cy="42" r="2"/></g>` },
];

const game = {
    size: store.get('guetzliMemory.size', 8),
    mode: 'solo',         // solo | duo | online
    net: null,            // online session (host deals the cards and checks every flip)
    me: 0,
    names: ['Spieler 1', 'Spieler 2'],
    pending: [],          // flips from the host that arrived while the guest board was still busy
    cards: [],            // { type, el, state: 'down'|'open'|'done' }
    open: [],
    lock: false,
    moves: 0,
    pairs: 0,
    start: 0,
    elapsed: 0,
    timer: null,
    turn: 0,
    score: [0, 0],
};

function layout(n) {
    // columns x rows that best fits the stage
    const r = $('stage').getBoundingClientRect();
    const options = n === 16 ? [[4, 4], [8, 2]] : n === 20 ? [[4, 5], [5, 4]] : [[4, 6], [6, 4]];
    let best = null;
    for (const [c, rows] of options) {
        const gap = 8;
        const cw = Math.min((r.width - 16 - gap * (c - 1)) / c, ((r.height - 16 - gap * (rows - 1)) / rows) / 1.22);
        if (!best || cw > best.cw) best = { c, rows, cw };
    }
    return best;
}

function sizeBoard() {
    const n = game.cards.length || game.size * 2;
    const { c, cw } = layout(n);
    const board = $('board');
    board.style.gridTemplateColumns = `repeat(${c}, auto)`;
    board.style.setProperty('--cw', Math.floor(Math.min(cw, 130)) + 'px');
}

function newGame(mode, dealt) {
    Sound.unlock();
    game.mode = mode;
    if (mode !== 'online') { game.net = null; game.me = 0; game.names = ['Spieler 1', 'Spieler 2']; }
    let deck;
    if (dealt) deck = dealt.map(n => COOKIES.find(c => c.name === n));
    else {
        const types = shuffle([...COOKIES]).slice(0, game.size);
        deck = shuffle([...types, ...types]);
    }
    game.size = deck.length / 2;
    game.pending = [];
    const board = $('board');
    board.textContent = '';
    game.cards = deck.map((t, i) => {
        const el = document.createElement('div');
        el.className = 'card';
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', 'Charte');
        el.innerHTML = `<div class="inner"><div class="face cover">❄️</div><div class="face front"><svg viewBox="0 0 100 100" aria-hidden="true">${t.svg}</svg><span>${t.name}</span></div></div>`;
        const card = { type: t.name, el, state: 'down', i };
        el.addEventListener('click', () => clickCard(card));
        board.appendChild(el);
        return card;
    });
    Object.assign(game, { open: [], lock: false, moves: 0, pairs: 0, turn: 0, score: [0, 0], elapsed: 0, start: performance.now() });
    clearInterval(game.timer);
    game.timer = setInterval(tick, 250);
    sizeBoard();
    showOverlay(null);
    $('quitBtn').hidden = mode !== 'online';
    updateHud();
    if (mode === 'online' && game.net.host) game.net.send({ t: 'deal', deck: deck.map(c => c.name) });
}

function clickCard(card) {
    if (game.mode !== 'online') return flip(card);
    if (game.turn !== game.me || game.lock || card.state !== 'down' || game.open.length >= 2) return;
    if (game.net.host) { game.net.send({ t: 'flip', i: card.i }); flip(card); }
    else game.net.send({ t: 'try', i: card.i });
}

// the guest shows the host's flips in order, waiting while its own board is still turning cards back
function applyPending() {
    while (game.pending.length && !game.lock) flip(game.cards[game.pending.shift()]);
    if (game.pending.length) setTimeout(applyPending, 60);
}

function startOnline(net) {
    game.net = net;
    game.me = net.you;
    game.names = net.names.slice();
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'hello' || (m.t === 'again' && game.pairs === game.size)) newGame('online');
            else if (m.t === 'try' && game.mode === 'online' && game.turn === 1 && !game.lock && game.open.length < 2) {
                const card = game.cards[m.i];
                if (card && card.state === 'down') { net.send({ t: 'flip', i: m.i }); flip(card); }
            }
        } else if (m.t === 'deal' && Array.isArray(m.deck)) {
            newGame('online', m.deck);
        } else if (m.t === 'flip' && game.cards[m.i]) {
            game.pending.push(m.i);
            applyPending();
        }
    });
    if (net.host) { showOverlay(null); $('board').textContent = ''; Online.toast(`${net.other} chunnt…`); }
    else net.send({ t: 'hello' });
}

function quit() {
    clearInterval(game.timer);
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    game.mode = 'solo';
    $('quitBtn').hidden = true;
    renderChoices();
    updateHud();
    showOverlay($('titleOverlay'));
}

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function flip(card) {
    if (game.lock || card.state !== 'down') return;
    card.state = 'open';
    card.el.classList.add('open');
    Sound.note(660 + game.open.length * 220, 0, 0.08, 0.06, 'triangle');
    game.open.push(card);
    if (game.open.length < 2) return;

    game.moves++;
    const [a, b] = game.open;
    if (a.type === b.type) {
        game.lock = true;
        setTimeout(() => {
            for (const c of [a, b]) { c.state = 'done'; c.el.classList.remove('open'); c.el.classList.add('done'); }
            game.pairs++;
            if (game.mode !== 'solo') game.score[game.turn]++;
            game.open = [];
            game.lock = false;
            Sound.chime();
            vibrate(15);
            updateHud();
            if (game.pairs === game.size) finish();
        }, 350);
    } else {
        game.lock = true;
        setTimeout(() => {
            for (const c of [a, b]) { c.state = 'down'; c.el.classList.remove('open'); }
            game.open = [];
            game.lock = false;
            if (game.mode !== 'solo') game.turn ^= 1;
            updateHud();
        }, 900);
    }
    updateHud();
}

function tick() {
    game.elapsed = (performance.now() - game.start) / 1000;
    if (game.mode === 'solo') $('v1').textContent = time(game.elapsed);
}
const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function finish() {
    clearInterval(game.timer);
    tick();
    setTimeout(() => {
        if (game.mode === 'solo') {
            const key = `guetzliMemory.best.${game.size}`;
            const best = store.get(key, null);
            const record = !best || game.moves < best.moves || (game.moves === best.moves && game.elapsed < best.time);
            if (record) store.set(key, { moves: game.moves, time: Math.round(game.elapsed) });
            $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'Alli gfunde! 🎉';
            const pts = Math.max(1, Math.round(game.size * 250 - (game.moves - game.size) * 40 - game.elapsed * 2));
            $('overScore').textContent = `${fmt(pts)} Pünkt`;
            $('overText').textContent = `${game.moves} Züg in ${time(game.elapsed)}. ` + (game.moves <= game.size + 2 ? 'Es Gedächtnis wie en Elefant!'
                : game.moves <= game.size * 2 ? 'Super gmacht!' : 'Nomal für en neue Rekord?');
            Kit.Scores.show($('overScores'), 'guetzli-memory', pts, game.size);
        } else if (game.mode === 'online') {
            const [a, b] = game.score;
            const w = a === b ? -1 : a > b ? 0 : 1;
            $('overTitle').textContent = w < 0 ? 'Unentschiede! 🤝' : w === game.me ? 'Du häsch gwunne! 🏆' : `${game.names[w]} gwünnt! 🏆`;
            $('overScore').textContent = `${a} : ${b}`;
            $('overText').textContent = `${game.names[0]} gäge ${game.names[1]}`;
            $('overScores').textContent = '';
            $('overScores').className = '';
        } else {
            const [a, b] = game.score;
            $('overTitle').textContent = a === b ? 'Unentschiede! 🤝' : `Spieler ${a > b ? 1 : 2} gwünnt! 🏆`;
            $('overScore').textContent = `${a} : ${b}`;
            $('overText').textContent = 'Wer spielt di nächscht Rundi?';
            $('overScores').textContent = '';
            $('overScores').className = '';
        }
        Sound.jingle();
        showOverlay($('overOverlay'));
    }, 600);
}

function updateHud() {
    if (game.mode === 'solo') {
        $('l1').textContent = 'Zit';
        $('l2').textContent = 'Züg';
        $('v1').textContent = time(game.elapsed);
        $('v2').textContent = fmt(game.moves);
        $('v1').className = $('v2').className = 'value';
    } else {
        $('l1').textContent = game.mode === 'online' ? game.names[0] + (game.me === 0 ? ' (du)' : '') : 'Spieler 1';
        $('l2').textContent = game.mode === 'online' ? game.names[1] + (game.me === 1 ? ' (du)' : '') : 'Spieler 2';
        $('v1').textContent = game.score[0];
        $('v2').textContent = game.score[1];
        $('v1').className = 'value turn' + (game.turn === 0 ? ' active' : '');
        $('v2').className = 'value turn' + (game.turn === 1 ? ' active' : '');
    }
    $('v3').textContent = `${game.pairs}/${game.size}`;
}

function renderChoices() {
    $('sizeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.size));
    const best = store.get(`guetzliMemory.best.${game.size}`, null);
    $('record').textContent = best ? `Rekord (${game.size} Paar): ${best.moves} Züg · ${time(best.time)}` : '';
}

$('sizeSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.size = Number(b.dataset.v);
    store.set('guetzliMemory.size', game.size);
    renderChoices();
});
$('soloBtn').addEventListener('click', () => newGame('solo'));
$('duoBtn').addEventListener('click', () => newGame('duo'));
const onlineOpts = {
    game: 'guetzli-memory', title: 'Guetzli-Memory',
    onStart: startOnline,
    onEnd: () => { if (game.net) { game.net = null; quit(); } },
};
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('quitBtn').addEventListener('click', quit);
$('againBtn').addEventListener('click', () => {
    if (game.mode !== 'online') return newGame(game.mode);
    if (game.net.host) newGame('online');
    else { game.net.send({ t: 'again' }); $('overText').textContent = `Warte uf ${game.names[0]}…`; }
});
$('menuBtn').addEventListener('click', () => { if (game.net) return quit(); clearInterval(game.timer); renderChoices(); showOverlay($('titleOverlay')); });

Kit.init();
renderChoices();
updateHud();
new ResizeObserver(sizeBoard).observe($('stage'));
Online.autoJoin(onlineOpts);
