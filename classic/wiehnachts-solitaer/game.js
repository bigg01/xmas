// Wiehnachts-Solitär – Klondike patience. Tap a card to move it to the best place, or drag it.
// Piles: stock, waste, four foundations (ace to king per suit) and seven tableau columns
// (descending, alternating colours, only kings on empty columns). Standard-style scoring, undo, hints, auto-finish.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'];
const isRed = s => s === 1 || s === 2;

const game = {
    draw: store.get('solitaer.draw', 1),
    stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []],
    score: 0, moves: 0, start: 0, elapsed: 0, running: false, won: false, history: [], timer: null,
};
let cards = [];       // all 52 { id, s, r, up, el }
let geo = {};

// ---------------------------------------------------------------------------
function deal() {
    Sound.unlock();
    const deck = [];
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ id: s * 13 + r - 1, s, r, up: false });
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    game.tab = [[], [], [], [], [], [], []];
    for (let c = 0; c < 7; c++) for (let k = 0; k <= c; k++) { const card = deck.pop(); card.up = k === c; game.tab[c].push(card); }
    game.stock = deck;
    game.waste = [];
    game.found = [[], [], [], []];
    Object.assign(game, { score: 0, moves: 0, elapsed: 0, start: performance.now(), running: true, won: false, history: [] });
    clearInterval(game.timer);
    game.timer = setInterval(tick, 500);
    cards = [...game.stock, ...game.tab.flat()].sort((a, b) => a.id - b.id);
    buildElements();
    showOverlay(null);
    render();
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
const peek = pile => pile[pile.length - 1];

function canPlace(moving, target) {
    const c = moving[0];
    if (target.t === 'found') {
        const f = game.found[target.i];
        return moving.length === 1 && (f.length ? peek(f).s === c.s && c.r === peek(f).r + 1 : c.r === 1);
    }
    if (target.t === 'tab') {
        const col = game.tab[target.i];
        if (!col.length) return c.r === 13;
        const t = peek(col);
        return t.up && isRed(t.s) !== isRed(c.s) && c.r === t.r - 1;
    }
    return false;
}

function pileOf(card) {
    if (game.waste.includes(card)) return { t: 'waste', pile: game.waste };
    if (game.stock.includes(card)) return { t: 'stock', pile: game.stock };
    for (let i = 0; i < 4; i++) if (game.found[i].includes(card)) return { t: 'found', i, pile: game.found[i] };
    for (let i = 0; i < 7; i++) if (game.tab[i].includes(card)) return { t: 'tab', i, pile: game.tab[i] };
    return null;
}

// the cards that would move when this card is picked up (null if it cannot be picked up)
function pickUp(card) {
    const from = pileOf(card);
    if (!from || !card.up) return null;
    if (from.t === 'tab') return { from, cards: from.pile.slice(from.pile.indexOf(card)) };
    if (card !== peek(from.pile)) return null;
    return { from, cards: [card] };
}

function snapshot() {
    const ids = p => p.map(c => c.id + (c.up ? 100 : 0));
    return JSON.stringify({ stock: ids(game.stock), waste: ids(game.waste), found: game.found.map(ids), tab: game.tab.map(ids), score: game.score, moves: game.moves });
}
function restore(json) {
    const d = JSON.parse(json);
    const get = v => { const c = cards[v % 100]; c.up = v >= 100; return c; };
    game.stock = d.stock.map(get); game.waste = d.waste.map(get);
    game.found = d.found.map(p => p.map(get)); game.tab = d.tab.map(p => p.map(get));
    game.score = d.score; game.moves = d.moves;
}

function move(pick, target, auto) {
    game.history.push(snapshot());
    if (game.history.length > 300) game.history.shift();
    pick.from.pile.splice(pick.from.pile.length - pick.cards.length);
    const dest = target.t === 'found' ? game.found[target.i] : game.tab[target.i];
    dest.push(...pick.cards);
    game.moves++;
    // scoring
    if (target.t === 'found') game.score += 10;
    else if (pick.from.t === 'waste') game.score += 5;
    else if (pick.from.t === 'found') game.score -= 15;
    if (pick.from.t === 'tab' && pick.from.pile.length && !peek(pick.from.pile).up) { peek(pick.from.pile).up = true; game.score += 5; }
    game.score = Math.max(0, game.score);
    target.t === 'found' ? Sound.note(660 + game.found[target.i].length * 30, 0, 0.08, 0.06, 'triangle') : Sound.note(420, 0, 0.05, 0.05, 'triangle');
    if (!auto) checkWin();
}

function drawStock() {
    if (!game.running) return;
    game.history.push(snapshot());
    if (game.stock.length) {
        for (let k = 0; k < game.draw && game.stock.length; k++) { const c = game.stock.pop(); c.up = true; game.waste.push(c); }
        Sound.note(300, 0, 0.04, 0.05, 'square');
    } else if (game.waste.length) {
        while (game.waste.length) { const c = game.waste.pop(); c.up = false; game.stock.push(c); }
        game.score = Math.max(0, game.score - (game.draw === 1 ? 100 : 20));
        Sound.noise(0.15, 0.08, 1200);
    } else { game.history.pop(); return; }
    game.moves++;
    render();
}

// best target for a tap: foundation first, then a non-empty column, then an empty column
function bestTarget(pick) {
    if (pick.cards.length === 1 && pick.from.t !== 'found') for (let i = 0; i < 4; i++) if (canPlace(pick.cards, { t: 'found', i })) return { t: 'found', i };
    const cols = [...Array(7).keys()].filter(i => !(pick.from.t === 'tab' && pick.from.i === i));
    for (const i of cols) if (game.tab[i].length && canPlace(pick.cards, { t: 'tab', i })) return { t: 'tab', i };
    // moving a king from an already empty column base is pointless
    if (!(pick.from.t === 'tab' && pick.from.pile.indexOf(pick.cards[0]) === 0)) for (const i of cols) if (!game.tab[i].length && canPlace(pick.cards, { t: 'tab', i })) return { t: 'tab', i };
    return null;
}

function allMoves() {
    const out = [];
    const sources = [peek(game.waste), ...game.found.map(peek), ...game.tab.flatMap(col => col.filter(c => c.up))].filter(Boolean);
    for (const c of sources) {
        const pick = pickUp(c);
        if (!pick) continue;
        const t = bestTarget(pick);
        if (!t) continue;
        if (pick.from.t === 'found' && t.t === 'tab') continue;     // not useful as a hint
        if (pick.from.t === 'tab' && t.t === 'tab' && pick.from.pile.indexOf(c) > 0 && pick.from.pile[pick.from.pile.indexOf(c) - 1].up) continue;   // shuffling between equal stacks
        out.push({ pick, t, c });
    }
    return out;
}

function checkWin() {
    if (game.found.every(f => f.length === 13)) {
        game.running = false;
        game.won = true;
        clearInterval(game.timer);
        tick();
        const bonus = Math.round(700000 / Math.max(30, game.elapsed));
        game.score += bonus;
        render();
        celebrate();
        setTimeout(() => {
            $('overTitle').textContent = 'Gwunne! 🎉';
            $('overScore').textContent = `${fmt(game.score)} Pünkt`;
            $('overText').textContent = `${game.moves} Züg in ${clock(game.elapsed)} · Zitbonus ${fmt(bonus)}`;
            Kit.Scores.show($('overScores'), 'wiehnachts-solitaer', game.score, game.draw);
            showOverlay($('overOverlay'));
        }, 1800);
        Sound.jingle();
    }
}

function celebrate() {
    // cards hop one after the other
    cards.forEach((c, i) => setTimeout(() => { c.el.style.transform = 'translateY(-24px) rotate(-8deg)'; setTimeout(() => { c.el.style.transform = ''; }, 200); }, i * 25));
}

function canAutoFinish() { return game.running && !game.stock.length && !game.waste.length && game.tab.every(col => col.every(c => c.up)); }

function autoFinish() {
    if (!canAutoFinish()) return;
    const step = () => {
        for (const col of game.tab) {
            const c = peek(col);
            if (!c) continue;
            for (let i = 0; i < 4; i++) if (canPlace([c], { t: 'found', i })) { move({ from: pileOf(c), cards: [c] }, { t: 'found', i }, true); render(); setTimeout(step, 70); return; }
        }
        checkWin();
    };
    game.history = [];
    step();
}

// ---------------------------------------------------------------------------
// Rendering: card elements are created once and positioned absolutely
// ---------------------------------------------------------------------------
function buildElements() {
    const table = $('table');
    table.querySelectorAll('.card').forEach(e => e.remove());
    for (const c of cards) {
        const el = document.createElement('div');
        el.className = 'card';
        el.innerHTML = `<div class="tl">${RANKS[c.r]}<small>${SUITS[c.s]}</small></div><div class="mid">${c.r > 10 ? ['🧝', '👸', '🎅'][c.r - 11] : SUITS[c.s]}</div><div class="holly">${c.r === 1 ? '⭐' : '🌿'}</div>`;
        el.addEventListener('pointerdown', e => pointerDown(e, c));
        table.appendChild(el);
        c.el = el;
    }
}

function layout() {
    const r = $('stage').getBoundingClientRect();
    const gap = Math.max(4, Math.min(12, r.width * 0.015));
    const cw = Math.floor(Math.min(96, (r.width - 8 * gap) / 7));
    const ch = Math.round(cw * 1.4);
    const tw = cw * 7 + gap * 6;
    geo = { gap, cw, ch, tw, top: gap, tabY: gap * 2 + ch, h: r.height };
    const t = $('table');
    t.style.setProperty('--cw', cw + 'px');
    t.style.setProperty('--ch', ch + 'px');
    t.style.setProperty('--tw', tw + 'px');
}

const colX = i => i * (geo.cw + geo.gap);

function slotEls() {
    const t = $('table');
    if (t.querySelector('.slot')) return;
    const mk = (cls, txt) => { const d = document.createElement('div'); d.className = 'slot ' + cls; d.textContent = txt; t.appendChild(d); return d; };
    mk('stock', '↻').addEventListener('click', drawStock);
    mk('waste', '');
    for (let i = 0; i < 4; i++) mk('found f' + i, '⭐');
    for (let i = 0; i < 7; i++) mk('tabslot t' + i, 'K');
}

function render() {
    layout();
    slotEls();
    const t = $('table');
    const place = (sel, x, y) => { const el = t.querySelector(sel); el.style.left = x + 'px'; el.style.top = y + 'px'; };
    place('.slot.stock', colX(0), geo.top);
    place('.slot.waste', colX(1), geo.top);
    for (let i = 0; i < 4; i++) place('.slot.f' + i, colX(3 + i), geo.top);
    for (let i = 0; i < 7; i++) place('.slot.t' + i, colX(i), geo.tabY);
    let z = 1;
    const put = (c, x, y) => {
        c.el.style.left = x + 'px';
        c.el.style.top = y + 'px';
        c.el.style.zIndex = z++;
        c.el.className = 'card ' + (c.up ? 'up' : 'down') + (c.up && isRed(c.s) ? ' red' : '');
    };
    game.stock.forEach((c, k) => put(c, colX(0) - Math.min(k, 6) * 0.4, geo.top - Math.min(k, 6) * 0.4));
    const shown = game.draw === 3 ? 3 : 1;
    game.waste.forEach((c, k) => { const off = Math.max(0, k - (game.waste.length - shown)); put(c, colX(1) + off * geo.cw * 0.28, geo.top); });
    game.found.forEach((f, i) => f.forEach(c => put(c, colX(3 + i), geo.top)));
    game.tab.forEach((col, i) => {
        // squeeze the fan when the column would run off the table
        const avail = geo.h - geo.tabY - geo.ch - 8;
        const downs = col.filter(c => !c.up).length, ups = col.length - downs;
        let dOff = geo.ch * 0.13, uOff = geo.ch * 0.27;
        const need = downs * dOff + Math.max(0, ups - 1) * uOff;
        if (need > avail && need > 0) { const k = avail / need; dOff *= k; uOff *= k; }
        let y = geo.tabY;
        col.forEach(c => { put(c, colX(i), y); y += c.up ? uOff : dOff; });
    });
    $('autoBtn').hidden = !canAutoFinish();
    $('undoBtn').disabled = !game.history.length || !game.running;
    updateHud();
}

function tick() {
    if (game.running) game.elapsed = (performance.now() - game.start) / 1000;
    updateHud();
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudTime').textContent = clock(game.elapsed);
    $('hudMoves').textContent = game.moves;
}

// ---------------------------------------------------------------------------
// Input: tap = auto move, drag = move to the pile under the pointer
// ---------------------------------------------------------------------------
let drag = null;
function pointerDown(e, card) {
    if (!game.running) return;
    e.preventDefault();
    Sound.unlock();
    const from = pileOf(card);
    if (from.t === 'stock') { drawStock(); return; }
    if (from.t === 'tab' && !card.up && card === peek(from.pile)) { game.history.push(snapshot()); card.up = true; game.score += 5; Sound.note(500, 0, 0.05, 0.05, 'triangle'); render(); return; }
    const pick = pickUp(card);
    if (!pick) return;
    drag = { pick, x0: e.clientX, y0: e.clientY, moved: false, starts: pick.cards.map(c => ({ c, x: parseFloat(c.el.style.left), y: parseFloat(c.el.style.top) })) };
    document.addEventListener('pointermove', pointerMove);
    document.addEventListener('pointerup', pointerUp, { once: true });
}

function pointerMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    drag.starts.forEach(({ c, x, y }, k) => { c.el.classList.add('drag'); c.el.style.zIndex = 1000 + k; c.el.style.left = x + dx + 'px'; c.el.style.top = y + dy + 'px'; });
}

function pointerUp(e) {
    document.removeEventListener('pointermove', pointerMove);
    const d = drag;
    drag = null;
    if (!d) return;
    d.pick.cards.forEach(c => c.el.classList.remove('drag'));
    let target = null;
    if (!d.moved) target = bestTarget(d.pick);
    else {
        // the pile under the centre of the dragged card
        const tr = $('table').getBoundingClientRect();
        const first = d.starts[0];
        const cx = first.x + (e.clientX - d.x0) + geo.cw / 2, cy = first.y + (e.clientY - d.y0) + geo.ch / 2;
        const col = Math.floor(cx / (geo.cw + geo.gap));
        if (col >= 0 && col < 7) {
            if (cy < geo.tabY - geo.gap / 2 && col >= 3) target = { t: 'found', i: col - 3 };
            else if (cy >= geo.tabY - geo.gap) target = { t: 'tab', i: col };
        }
        void tr;
        if (target && !canPlace(d.pick.cards, target)) target = null;
        if (target && target.t === d.pick.from.t && target.i === d.pick.from.i) target = null;
    }
    if (target) move(d.pick, target);
    else if (!d.moved) { d.pick.cards[0].el.classList.add('shake'); setTimeout(() => d.pick.cards[0].el.classList.remove('shake'), 400); Sound.note(180, 0, 0.06, 0.04, 'square'); }
    render();
}

function hint() {
    const m = allMoves();
    let el = m.length ? m[0].c.el : null;
    if (!el && (game.stock.length || game.waste.length)) { el = $('table').querySelector('.slot.stock'); if (game.stock.length) el = peek(game.stock).el; }
    if (!el) { Sound.sad(); return; }
    el.classList.add('hint');
    setTimeout(() => el.classList.remove('hint'), 1100);
}

function undo() {
    if (!game.history.length || !game.running) return;
    restore(game.history.pop());
    game.score = Math.max(0, game.score - 5);
    render();
}

function renderChoices() { $('drawSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.draw)); }
$('drawSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.draw = Number(b.dataset.v);
    store.set('solitaer.draw', game.draw);
    renderChoices();
});
$('playBtn').addEventListener('click', deal);
$('againBtn').addEventListener('click', deal);
$('menuBtn').addEventListener('click', () => { renderChoices(); showOverlay($('titleOverlay')); });
$('newBtn').addEventListener('click', () => { renderChoices(); showOverlay($('titleOverlay')); });
$('undoBtn').addEventListener('click', undo);
$('hintBtn').addEventListener('click', hint);
$('autoBtn').addEventListener('click', autoFinish);
document.addEventListener('keydown', e => {
    if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key === 'Backspace') { e.preventDefault(); undo(); }
    else if (e.key === 'h') hint();
    else if (e.key === ' ' && game.running) { e.preventDefault(); drawStock(); }
});

Kit.init();
renderChoices();
render();
new ResizeObserver(render).observe($('stage'));
