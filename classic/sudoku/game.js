// Stärne-Sudoku – generated sudokus with a unique solution, four levels, notes, undo, hints.
// The generator (before "UI") has no DOM so it can be checked in Node.
'use strict';

const LEVELS = [
    { name: 'Liecht', clues: 40, base: 1000, par: 6 },
    { name: 'Mittel', clues: 32, base: 2000, par: 12 },
    { name: 'Schwer', clues: 27, base: 3000, par: 20 },
    { name: 'Experte', clues: 23, base: 4000, par: 30 },
];

function rng(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const BOX = i => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3);
const PEERS = Array.from({ length: 81 }, (_, i) => {
    const s = new Set();
    for (let j = 0; j < 81; j++) if (j !== i && (Math.floor(j / 9) === Math.floor(i / 9) || j % 9 === i % 9 || BOX(j) === BOX(i))) s.add(j);
    return [...s];
});
const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

// counts solutions up to `limit`; fills `out` with the first one. Grid: array of 81, 0 = empty.
function solve(grid, limit = 2, out = null, r = null) {
    const g = grid.slice(), row = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0);
    for (let i = 0; i < 81; i++) if (g[i]) { const b = 1 << g[i]; if ((row[i / 9 | 0] | col[i % 9] | box[BOX(i)]) & b) return 0; row[i / 9 | 0] |= b; col[i % 9] |= b; box[BOX(i)] |= b; }
    let count = 0;
    (function rec() {
        let best = -1, bestFree = 0, bestN = 10;
        for (let i = 0; i < 81; i++) {
            if (g[i]) continue;
            const free = ~(row[i / 9 | 0] | col[i % 9] | box[BOX(i)]) & 0x3FE, n = bits(free);
            if (n < bestN) { best = i; bestFree = free; bestN = n; if (n <= 1) break; }
        }
        if (best < 0) { if (!count && out) for (let i = 0; i < 81; i++) out[i] = g[i]; count++; return; }
        const ds = [];
        for (let d = 1; d <= 9; d++) if (bestFree & (1 << d)) ds.push(d);
        if (r) for (let k = ds.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [ds[k], ds[j]] = [ds[j], ds[k]]; }
        const R = best / 9 | 0, C = best % 9, B = BOX(best);
        for (const d of ds) {
            const b = 1 << d;
            g[best] = d; row[R] |= b; col[C] |= b; box[B] |= b;
            rec();
            g[best] = 0; row[R] &= ~b; col[C] &= ~b; box[B] &= ~b;
            if (count >= limit) return;
        }
    })();
    return count;
}

function generate(seed, level) {
    const r = rng(seed);
    const solution = new Array(81).fill(0);
    solve(new Array(81).fill(0), 1, solution, r);
    const puzzle = solution.slice();
    const order = [...Array(81).keys()];
    for (let k = 80; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    let clues = 81;
    const target = LEVELS[level].clues;
    for (const i of order) {
        if (clues <= target) break;
        const keep = puzzle[i];
        puzzle[i] = 0;
        if (solve(puzzle, 2) !== 1) puzzle[i] = keep; else clues--;
    }
    return { puzzle, solution, clues };
}

if (typeof module !== 'undefined') module.exports = { generate, solve, LEVELS, PEERS };

// ---------- UI ----------
if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'sudoku';

    let G = null;     // { level, puzzle, solution, cells, notes, sel, notesMode, undo, mistakes, hints, time, done }

    function newGame(level) {
        const { puzzle, solution } = generate((Math.random() * 2 ** 31) | 0, level);
        G = { level, puzzle, solution, cells: puzzle.slice(), notes: Array.from({ length: 81 }, () => new Set()), sel: puzzle.findIndex(v => !v), notesMode: false, undo: [], mistakes: 0, hints: 0, time: 0, done: false };
        save();
        showOverlay(null);
        build();
        draw();
    }

    function save() {
        if (!G) return;
        store.set('sudoku.game', { ...G, notes: G.notes.map(s => [...s]), undo: [] });
    }
    function load() {
        const s = store.get('sudoku.game', null);
        if (!s || s.done || !Array.isArray(s.cells)) return null;
        return { ...s, notes: s.notes.map(a => new Set(a)), undo: [] };
    }

    const board = $('board');
    function build() {
        board.innerHTML = '';
        for (let i = 0; i < 81; i++) {
            const c = document.createElement('button');
            c.className = 'cell';
            if (i % 9 === 2 || i % 9 === 5) c.classList.add('br');
            if ((i / 9 | 0) === 2 || (i / 9 | 0) === 5) c.classList.add('bb');
            c.addEventListener('click', () => { G.sel = i; draw(); });
            board.appendChild(c);
        }
    }

    function conflicts(i) {
        const v = G.cells[i];
        return v && PEERS[i].some(j => G.cells[j] === v);
    }

    function draw() {
        if (!G) return;
        const selV = G.sel >= 0 ? G.cells[G.sel] : 0;
        const cells = board.children;
        for (let i = 0; i < 81; i++) {
            const c = cells[i], v = G.cells[i];
            c.classList.toggle('given', !!G.puzzle[i]);
            c.classList.toggle('sel', i === G.sel);
            c.classList.toggle('peer', G.sel >= 0 && i !== G.sel && PEERS[G.sel].includes(i));
            c.classList.toggle('same', !!selV && v === selV && i !== G.sel);
            c.classList.toggle('bad', !G.puzzle[i] && !!v && (v !== G.solution[i] || conflicts(i)));
            if (v) c.textContent = v;
            else if (G.notes[i].size) c.innerHTML = '<span class="notes">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i>${G.notes[i].has(d) ? d : ''}</i>`).join('') + '</span>';
            else c.textContent = '';
        }
        // numbers that are complete
        const counts = new Array(10).fill(0);
        G.cells.forEach(v => v && counts[v]++);
        for (const b of $('pad').querySelectorAll('[data-n]')) {
            const n = +b.dataset.n;
            b.classList.toggle('full', counts[n] >= 9);
            b.querySelector('small').textContent = 9 - counts[n] > 0 ? 9 - counts[n] : '';
        }
        $('notesBtn').classList.toggle('on', G.notesMode);
        $('notesBtn').textContent = G.notesMode ? '✏️ Notize: ii' : '✏️ Notize: uus';
        hud();
    }

    function hud() {
        $('hudLevel').textContent = G ? LEVELS[G.level].name : '–';
        $('hudTime').textContent = G ? clock(G.time) : '0:00';
        $('hudMist').textContent = G ? G.mistakes : 0;
        $('hudHints').textContent = G ? G.hints : 0;
    }
    const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

    function snapshot() { G.undo.push({ cells: G.cells.slice(), notes: G.notes.map(s => new Set(s)) }); if (G.undo.length > 200) G.undo.shift(); }

    function input(n) {
        if (!G || G.done || G.sel < 0 || G.puzzle[G.sel]) return;
        const i = G.sel;
        if (G.notesMode && n) {
            if (G.cells[i]) return;
            snapshot();
            if (G.notes[i].has(n)) G.notes[i].delete(n); else G.notes[i].add(n);
            Sound.note(660, 0, 0.04, 0.03, 'triangle');
        } else {
            if (G.cells[i] === n) return;
            snapshot();
            G.cells[i] = n;
            if (n) {
                G.notes[i].clear();
                if (n !== G.solution[i]) { G.mistakes++; Sound.note(196, 0, 0.2, 0.08, 'square', 130); vibrate([30, 30, 30]); }
                else {
                    for (const j of PEERS[i]) G.notes[j].delete(n);
                    Sound.note(520 + n * 30, 0, 0.08, 0.05, 'triangle');
                    checkUnits(i);
                }
            }
        }
        save();
        draw();
        if (G.cells.every((v, k) => v === G.solution[k])) win();
    }

    // little flash when a row, column or box is complete
    function checkUnits(i) {
        const R = i / 9 | 0, C = i % 9, B = BOX(i);
        const units = [[...Array(9).keys()].map(k => R * 9 + k), [...Array(9).keys()].map(k => k * 9 + C), [...Array(81).keys()].filter(k => BOX(k) === B)];
        for (const u of units) if (u.every(k => G.cells[k] === G.solution[k])) {
            u.forEach((k, n) => { const c = board.children[k]; setTimeout(() => { c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 400); }, n * 30); });
            Sound.chime();
        }
    }

    function hint() {
        if (!G || G.done) return;
        let i = G.sel;
        if (i < 0 || G.cells[i] === G.solution[i]) {
            const open = [...Array(81).keys()].filter(k => G.cells[k] !== G.solution[k]);
            // prefer the cell with the fewest candidates
            open.sort((a, b) => cands(a) - cands(b));
            i = open[0];
        }
        if (i === undefined) return;
        snapshot();
        G.cells[i] = G.solution[i]; G.notes[i].clear();
        for (const j of PEERS[i]) G.notes[j].delete(G.solution[i]);
        G.hints++; G.sel = i;
        save(); draw();
        if (G.cells.every((v, k) => v === G.solution[k])) win();
    }
    function cands(i) { const s = new Set(PEERS[i].map(j => G.cells[j])); return 9 - [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => s.has(d)).length; }

    function autoNotes() {
        if (!G || G.done) return;
        snapshot();
        for (let i = 0; i < 81; i++) {
            if (G.cells[i]) continue;
            const s = new Set(PEERS[i].map(j => G.cells[j]));
            G.notes[i] = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => !s.has(d)));
        }
        save(); draw();
    }

    function undo() {
        if (!G || G.done || !G.undo.length) return;
        const u = G.undo.pop();
        G.cells = u.cells; G.notes = u.notes;
        save(); draw();
    }

    function score() {
        const L = LEVELS[G.level];
        const over = Math.max(0, G.time / 60 - L.par);
        return Math.max(100, Math.round(L.base - over * L.base / 40 - G.mistakes * 100 - G.hints * 150));
    }

    function win() {
        G.done = true;
        save();
        const s = score();
        const bestKey = 'sudoku.best' + G.level;
        const rec = s > store.get(bestKey, 0);
        if (rec) store.set(bestKey, s);
        Sound.jingle(); vibrate([40, 40, 80]);
        $('overTitle').textContent = rec ? '🌟 Glöst – neue Rekord!' : '🌟 Glöst!';
        $('overScore').textContent = `${fmt(s)} Pünkt`;
        $('overText').textContent = `${LEVELS[G.level].name} · Zyt ${clock(G.time)} · ${G.mistakes} Fehler · ${G.hints} Tipps`;
        Kit.Scores.show($('overScores'), GAME, s, G.level + 1);
        setTimeout(() => showOverlay($('overOverlay')), 700);
    }

    function menu() {
        const saved = load();
        $('resumeBtn').hidden = !saved;
        if (saved) $('resumeBtn').textContent = `▶ Wiiterspiele (${LEVELS[saved.level].name}, ${clock(saved.time)})`;
        $('record').textContent = LEVELS.map((L, k) => store.get('sudoku.best' + k, 0) ? `${L.name}: ${fmt(store.get('sudoku.best' + k, 0))}` : '').filter(Boolean).join(' · ');
        showOverlay($('titleOverlay'));
    }

    // pad
    const pad = $('pad');
    for (let n = 1; n <= 9; n++) {
        const b = document.createElement('button');
        b.className = 'num'; b.dataset.n = n;
        b.innerHTML = `${n}<small></small>`;
        b.addEventListener('click', () => input(n));
        pad.appendChild(b);
    }
    $('eraseBtn').addEventListener('click', () => { if (G && !G.notesMode) input(0); else if (G && G.sel >= 0 && !G.puzzle[G.sel]) { snapshot(); G.notes[G.sel].clear(); G.cells[G.sel] = 0; save(); draw(); } });
    $('notesBtn').addEventListener('click', () => { if (G) { G.notesMode = !G.notesMode; draw(); } });
    $('undoBtn').addEventListener('click', undo);
    $('hintBtn').addEventListener('click', hint);
    $('autoBtn').addEventListener('click', autoNotes);
    $('menuBtn').addEventListener('click', menu);
    $('againBtn').addEventListener('click', menu);
    $('resumeBtn').addEventListener('click', () => { G = load(); build(); showOverlay(null); draw(); });
    document.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => newGame(+b.dataset.level)));

    document.addEventListener('keydown', e => {
        if (!G || G.done || e.target.tagName === 'INPUT') return;
        const k = e.key;
        if (k >= '1' && k <= '9') input(+k);
        else if (k === '0' || k === 'Backspace' || k === 'Delete') input(0);
        else if (k === 'n' || k === 'N') { G.notesMode = !G.notesMode; draw(); }
        else if (k === 'z' || k === 'Z') undo();
        else if (k.startsWith('Arrow')) {
            e.preventDefault();
            let r = G.sel < 0 ? 0 : G.sel / 9 | 0, c = G.sel < 0 ? 0 : G.sel % 9;
            if (k === 'ArrowUp') r = (r + 8) % 9; if (k === 'ArrowDown') r = (r + 1) % 9;
            if (k === 'ArrowLeft') c = (c + 8) % 9; if (k === 'ArrowRight') c = (c + 1) % 9;
            G.sel = r * 9 + c; draw();
        }
    });

    let last = performance.now(), saveT = 0;
    function frame(t) {
        const dt = Math.min(0.5, (t - last) / 1000); last = t;
        if (G && !G.done && !document.hidden && !document.querySelector('.overlay.show')) {
            G.time += dt;
            $('hudTime').textContent = clock(G.time);
            if ((saveT += dt) > 5) { saveT = 0; save(); }
        }
        requestAnimationFrame(frame);
    }

    Kit.init();
    build();
    menu();
    requestAnimationFrame(frame);
})();
