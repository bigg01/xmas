// Wiehnachts-Chrüzworträtsel – a daily Christmas crossword in Swiss German.
// Every day (from 1 Dec 2026) builds a new grid from WORDS with a seeded generator, so everybody gets the same puzzle;
// "Nöis Rätsel" builds a random one for practice. Progress is kept in localStorage. Game id stays wiehnachts-woertli.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const MAXW = 11, MAXH = 11;               // grid limits (fit a phone screen)
const TARGET_WORDS = 11;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ';
const START = new Date(2026, 11, 1);
const WORDS = [
    ['STERN', 'Lüüchtet zoberst uf em Christbaum'],
    ['ENGEL', 'Hät Flügel und verchündet di frohi Botschaft'],
    ['CHERZE', 'Brännt uf em Adväntschranz'],
    ['KRIPPE', 'Det drin isch s Jesuschind gläge'],
    ['CHUGLE', 'Glänzigi Dekoration am Baum'],
    ['SCHLITTE', 'Mit dem sausisch de Hang ab'],
    ['GLOGGE', 'Lüütet am Heiligabig vom Chileturm'],
    ['ADVENT', 'Di vier Wuche vor Wiehnachte'],
    ['CHRANZ', 'Us Tannezwiig, mit vier Cherze'],
    ['TANNE', 'Dä Baum wird gschmückt'],
    ['CHLAUS', 'Chunnt am 6. Dezämber mit em Sack'],
    ['SCHMUTZLI', 'De Begleiter vom Samichlaus'],
    ['SCHNEE', 'Wiiss und chalt, fallt vom Himmel'],
    ['RENTIER', 'Ziet de Schlitte dur d Luft'],
    ['GUETZLI', 'Im Dezämber wärded di bache'],
    ['BRUNSLI', 'Schoggi-Mandel-Guetzli us Basel'],
    ['CHRÄBELI', 'Anis-Guetzli mit Füessli'],
    ['MAILÄNDERLI', 'Usgstochnigs Butterguetzli'],
    ['ZIMTSTERN', 'Guetzli mit Zimt, Mandle und Zuckerguss'],
    ['FONDUE', 'Gschmolzne Chäs im Caquelon'],
    ['RACLETTE', 'Chäs mit Gschwellti'],
    ['HIRTE', 'Hät uf em Fäld d Schaf ghüetet'],
    ['MYRRHE', 'Gschänk vo de Weise – nöd Gold und nöd Weihrauch'],
    ['GOLD', 'Glänzigs Gschänk vo de drei Könige'],
    ['STALL', 'Det wohned Ochs und Esel'],
    ['ESEL', 'Hät d Maria uf Bethlehem treit'],
    ['LAMETTA', 'Silbrigi Fäde am Baum'],
    ['ZAPFE', 'Wachst a de Tanne'],
    ['SCHAL', 'Hebt im Winter de Hals warm'],
    ['KAPPE', 'Wärmt im Winter de Chopf'],
    ['PÄCKLI', 'Gschänk mit Papier und Masche'],
    ['ORGEL', 'Grosses Instrument i de Chile'],
    ['KAMIN', 'Det dure chunnt de Wiehnachtsmaa abe'],
    ['RUETE', 'Treit de Schmutzli für di Unartige'],
    ['ZUCKER', 'Macht d Guetzli süess'],
    ['WUNSCH', 'Chunnt uf de Zettel fürs Christchindli'],
    ['FLOCKE', 'Es einzelns Stückli Schnee'],
    ['IISZAPFE', 'Hanget gfrore am Dach'],
    ['MANDARINE', 'Orangschi Frucht im Chlaussack'],
    ['GRITTIBÄNZ', 'Brotmanndli zum Samichlaus'],
    ['NÜSS', 'Im Chlaussack näbe de Mandarine'],
    ['GLÜEHWII', 'Heiss und gwürzt am Wiehnachtsmärt'],
    ['MÄRT', 'Wiehnachts-… mit Ständ und Liechtli'],
    ['BETHLEHEM', 'Det isch Jesus gebore'],
    ['SKI', 'Zwei Brätter für de Schnee'],
    ['LEBKUECHE', 'Brun, süess, mit Zuckergussbildli'],
    ['STECHPALME', 'Grüeni Pflanze mit rote Beeri'],
    ['SILVESTER', 'De letscht Tag im Jahr'],
    ['KÖNIG', 'Drei devo chömed us em Morgeland'],
    ['FÜÜRWERCH', 'Chlöpft und lüüchtet a Silvester'],
    ['ZIMT', 'Gwürz im Zimtstern'],
    ['ANIS', 'Gwürz i de Chräbeli'],
    ['MANDLE', 'Stecked im Brunsli und im Zimtstern'],
    ['SCHOGGI', 'Brun und süess, us Kakao'],
    ['MÜTZE', 'Rot mit wiissem Bommel'],
    ['HANDSCHUE', 'Wärmed d Händ'],
    ['SCHNEEMAA', 'Us drü Schneechugle baut'],
    ['STRUMPF', 'Hanget am Kamin für d Gschänkli'],
    ['LIEDLI', 'Mer singed s under em Baum'],
    ['STILLI', '… Nacht, heiligi Nacht'],
    ['HEILIGABIG', 'De 24. Dezämber am Abig'],
    ['CHRISTBAUM', 'Gschmückte Baum i de Stube'],
    ['NORDPOL', 'Det wohnt de Wiehnachtsmaa'],
    ['WINTER', 'D Jahresziit vo de Wiehnacht'],
    ['SCHLITTLE', 'Mit em Schlitte de Hang ab fahre'],
    ['MANDARINLI', 'Chlini Zitrusfrucht im Dezämber'],
    ['KRANZ', 'Hanget a de Hustür'],
    ['BÄNZ', 'Churz für de Grittibänz'],
    ['ROSINE', 'Augen vom Grittibänz'],
    ['ZÜRICH', 'Det isch de Wiehnachtsmärt im Hauptbahnhof'],
].filter(([w]) => w.length <= Math.max(MAXW, MAXH));

const dayNumber = (d = new Date()) => Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - START) / 86400000);

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------
function rng(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function tryLayout(rand) {
    const pool = WORDS.map(w => [...w]).sort(() => rand() - 0.5);
    const cells = new Map();                 // "x,y" -> letter
    const placed = [];
    const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
    const at = (x, y) => cells.get(x + ',' + y);
    const fits = (word, x, y, dx, dy) => {
        let cross = 0;
        if (at(x - dx, y - dy) || at(x + dx * word.length, y + dy * word.length)) return -1;
        let x0 = box.x0, y0 = box.y0, x1 = box.x1, y1 = box.y1;
        for (let i = 0; i < word.length; i++) {
            const cx = x + dx * i, cy = y + dy * i, c = at(cx, cy);
            if (c) { if (c !== word[i]) return -1; cross++; continue; }
            // an empty cell must not touch other letters sideways
            if (at(cx + dy, cy + dx) || at(cx - dy, cy - dx)) return -1;
            x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy);
        }
        if (x1 - x0 + 1 > MAXW || y1 - y0 + 1 > MAXH) return -1;
        if (cross === word.length) return -1;
        return cross;
    };
    const put = (w, x, y, dx, dy) => {
        for (let i = 0; i < w[0].length; i++) {
            const cx = x + dx * i, cy = y + dy * i;
            cells.set(cx + ',' + cy, w[0][i]);
            box.x0 = Math.min(box.x0, cx); box.y0 = Math.min(box.y0, cy); box.x1 = Math.max(box.x1, cx); box.y1 = Math.max(box.y1, cy);
        }
        placed.push({ word: w[0], clue: w[1], x, y, dir: dx ? 'a' : 'd' });
    };
    // start with a longish word across
    const first = pool.findIndex(([w]) => w.length >= 7 && w.length <= MAXW);
    const [w0] = pool.splice(first, 1);
    put(w0, 0, 0, 1, 0);
    box.x1 = w0[0].length - 1;
    for (let pass = 0; pass < 2 && placed.length < TARGET_WORDS; pass++) {
        for (let k = 0; k < pool.length && placed.length < TARGET_WORDS; k++) {
            const w = pool[k];
            if (!w) continue;
            let best = null;
            for (const [key, letter] of cells) {
                const [cx, cy] = key.split(',').map(Number);
                for (let i = 0; i < w[0].length; i++) {
                    if (w[0][i] !== letter) continue;
                    for (const [dx, dy] of [[1, 0], [0, 1]]) {
                        const x = cx - dx * i, y = cy - dy * i;
                        const cross = fits(w[0], x, y, dx, dy);
                        if (cross < 1) continue;
                        const score = cross * 10 + rand() * 5;
                        if (!best || score > best.score) best = { x, y, dx, dy, score };
                    }
                }
            }
            if (best) { put(w, best.x, best.y, best.dx, best.dy); pool[k] = null; }
        }
    }
    return { placed, box, cross: [...cells.keys()].length };
}

function generate(seed) {
    const rand = rng(seed);
    let best = null;
    for (let t = 0; t < 24; t++) {
        const l = tryLayout(rand);
        const q = l.placed.length * 1000 - l.cross;          // most words, densest grid
        if (!best || q > best.q) best = { ...l, q };
    }
    const { placed, box } = best;
    const w = box.x1 - box.x0 + 1, h = box.y1 - box.y0 + 1;
    const sol = Array.from({ length: h }, () => Array(w).fill(null));
    for (const p of placed) {
        p.x -= box.x0; p.y -= box.y0;
        for (let i = 0; i < p.word.length; i++) sol[p.y + (p.dir === 'd' ? i : 0)][p.x + (p.dir === 'a' ? i : 0)] = p.word[i];
    }
    // number the word starts in reading order
    const starts = [...new Set(placed.map(p => p.y * 100 + p.x))].sort((a, b) => a - b);
    for (const p of placed) p.num = starts.indexOf(p.y * 100 + p.x) + 1;
    placed.sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === 'a' ? -1 : 1));
    return { w, h, sol, words: placed };
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const game = {
    mode: 'daily', id: '', puzzle: null, fill: [], sel: { x: 0, y: 0, dir: 'a' },
    hints: 0, secs: 0, done: false, timer: 0,
    stats: store.get('kreuz.stats', { solved: 0, streak: 0, best: 0, lastDay: null }),
};

const cellsOf = w => Array.from({ length: w.word.length }, (_, i) => [w.x + (w.dir === 'a' ? i : 0), w.y + (w.dir === 'd' ? i : 0)]);
const wordAt = (x, y, dir) => game.puzzle.words.find(w => w.dir === dir && cellsOf(w).some(([cx, cy]) => cx === x && cy === y));
const isSolved = w => cellsOf(w).every(([x, y]) => game.fill[y][x] === game.puzzle.sol[y][x]);

function load(mode, seed) {
    game.mode = mode;
    game.id = mode === 'daily' ? `d${seed}` : `p${seed}`;
    game.puzzle = generate(mode === 'daily' ? 1000 + seed : seed);
    const saved = store.get('kreuz.save', null);
    const { w, h } = game.puzzle;
    if (saved && saved.id === game.id && saved.fill.length === h) Object.assign(game, { fill: saved.fill, hints: saved.hints, secs: saved.secs, done: saved.done });
    else Object.assign(game, { fill: Array.from({ length: h }, () => Array(w).fill('')), hints: 0, secs: 0, done: false });
    const first = game.puzzle.words[0];
    game.sel = { x: first.x, y: first.y, dir: first.dir };
    build();
    if (game.done) setTimeout(showResult, 300);
}

function save() { store.set('kreuz.save', { id: game.id, fill: game.fill, hints: game.hints, secs: game.secs, done: game.done }); }

function startDaily() { load('daily', dayNumber()); showOverlay(null); }
function startPractice() { load('practice', Math.floor(Math.random() * 1e9)); showOverlay(null); message('🎲 Übigsrätsel – zählt nöd für d Bestenliste'); }

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------
function build() {
    const { w, h, sol, words } = game.puzzle;
    const grid = $('grid');
    grid.textContent = '';
    grid.style.setProperty('--w', w);
    grid.style.setProperty('--h', h);
    const nums = {};
    for (const wd of words) nums[wd.y * 100 + wd.x] = wd.num;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const el = document.createElement('div');
        el.dataset.x = x; el.dataset.y = y;
        if (!sol[y][x]) { el.className = 'cell block'; grid.appendChild(el); continue; }
        el.className = 'cell';
        if (nums[y * 100 + x]) { const n = document.createElement('span'); n.className = 'num'; n.textContent = nums[y * 100 + x]; el.appendChild(n); }
        const l = document.createElement('span');
        l.className = 'let';
        el.appendChild(l);
        el.addEventListener('pointerdown', e => { e.preventDefault(); tapCell(x, y); });
        grid.appendChild(el);
    }
    sizeGrid();
    paint();
    updateHud();
}

function sizeGrid() {
    if (!game.puzzle) return;
    const { w, h } = game.puzzle;
    const st = $('stage').getBoundingClientRect();
    const other = $('keys').getBoundingClientRect().height + $('clue').getBoundingClientRect().height + $('msg').getBoundingClientRect().height + 36;
    const t = Math.floor(Math.min((st.width - 16 - (w - 1) * 2) / w, (st.height - other - (h - 1) * 2) / h, 46));
    $('grid').style.setProperty('--t', Math.max(18, t) + 'px');
}

function paint() {
    const active = wordAt(game.sel.x, game.sel.y, game.sel.dir);
    const inWord = new Set(active ? cellsOf(active).map(([x, y]) => x + ',' + y) : []);
    const solved = new Set();
    for (const w of game.puzzle.words) if (isSolved(w)) cellsOf(w).forEach(([x, y]) => solved.add(x + ',' + y));
    for (const el of $('grid').children) {
        if (el.classList.contains('block')) continue;
        const x = +el.dataset.x, y = +el.dataset.y, k = x + ',' + y;
        el.querySelector('.let').textContent = game.fill[y][x];
        el.classList.toggle('word', inWord.has(k));
        el.classList.toggle('sel', x === game.sel.x && y === game.sel.y && !game.done);
        el.classList.toggle('ok', solved.has(k));
    }
    if (active) {
        $('clueNum').textContent = `${active.num} ${active.dir === 'a' ? '➡' : '⬇'}`;
        $('clueText').textContent = `${active.clue} (${active.word.length})`;
    }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function tapCell(x, y) {
    if (game.done) return;
    Sound.unlock();
    const s = game.sel;
    if (s.x === x && s.y === y) {
        const other = s.dir === 'a' ? 'd' : 'a';
        if (wordAt(x, y, other)) s.dir = other;
    } else {
        s.x = x; s.y = y;
        if (!wordAt(x, y, s.dir)) s.dir = s.dir === 'a' ? 'd' : 'a';
    }
    paint();
}

function step(n) {
    // move inside the current word
    const w = wordAt(game.sel.x, game.sel.y, game.sel.dir);
    if (!w) return;
    const cs = cellsOf(w);
    const i = cs.findIndex(([x, y]) => x === game.sel.x && y === game.sel.y);
    const j = Math.max(0, Math.min(cs.length - 1, i + n));
    [game.sel.x, game.sel.y] = cs[j];
}

function nextWord(n) {
    const ws = game.puzzle.words;
    const cur = wordAt(game.sel.x, game.sel.y, game.sel.dir);
    let i = ws.indexOf(cur);
    for (let k = 0; k < ws.length; k++) {
        i = (i + n + ws.length) % ws.length;
        if (!isSolved(ws[i]) || k === ws.length - 1) break;
    }
    const w = ws[i];
    const empty = cellsOf(w).find(([x, y]) => !game.fill[y][x]) || [w.x, w.y];
    game.sel = { x: empty[0], y: empty[1], dir: w.dir };
    paint();
}

function typeLetter(k) {
    if (game.done) return;
    Sound.unlock();
    const { x, y } = game.sel;
    const before = wordAt(x, y, game.sel.dir);
    const wasSolved = before && isSolved(before);
    game.fill[y][x] = k;
    Sound.note(500 + Math.random() * 200, 0, 0.04, 0.04, 'triangle');
    // which words did this letter complete?
    const nowSolved = [game.sel.dir, game.sel.dir === 'a' ? 'd' : 'a'].map(d => wordAt(x, y, d)).filter(w => w && isSolved(w));
    if (nowSolved.length && !(wasSolved && nowSolved.length === 1)) { Sound.chime([784, 988, 1175]); vibrate(15); }
    const cs = before ? cellsOf(before) : [];
    const i = cs.findIndex(([cx, cy]) => cx === x && cy === y);
    // always the next cell (people type whole words, crossing letters included)
    if (i < cs.length - 1) step(1);
    else if (before && isSolved(before)) nextWord(1);
    afterChange();
}

function backspace() {
    if (game.done) return;
    const { x, y } = game.sel;
    if (game.fill[y][x]) game.fill[y][x] = '';
    else { step(-1); game.fill[game.sel.y][game.sel.x] = ''; }
    afterChange();
}

function hint() {
    if (game.done) return;
    Sound.unlock();
    const w = wordAt(game.sel.x, game.sel.y, game.sel.dir);
    let target = [game.sel.x, game.sel.y];
    const sol = game.puzzle.sol;
    if (game.fill[target[1]][target[0]] === sol[target[1]][target[0]] && w) {
        target = cellsOf(w).find(([x, y]) => game.fill[y][x] !== sol[y][x]) || target;
    }
    const [x, y] = target;
    if (game.fill[y][x] === sol[y][x]) { message('Das Wort stimmt scho ✔️'); return; }
    game.fill[y][x] = sol[y][x];
    game.hints++;
    Sound.bell(1046, 0, 0.3, 0.08);
    message(`💡 Hiiwiis – ${game.hints}× bruucht`);
    afterChange();
}

function check() {
    // briefly mark wrong letters
    let wrong = 0;
    for (const el of $('grid').children) {
        if (el.classList.contains('block')) continue;
        const x = +el.dataset.x, y = +el.dataset.y;
        if (game.fill[y][x] && game.fill[y][x] !== game.puzzle.sol[y][x]) {
            wrong++;
            el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad');
        }
    }
    game.secs += 15;          // a check costs a little time
    message(wrong ? `${wrong} Buechstabe stimmed nöd (+15 s)` : 'Bis jetzt alles richtig! 👍 (+15 s)');
    if (wrong) vibrate(40);
    updateHud();
    save();
}

function afterChange() {
    paint();
    save();
    const full = game.puzzle.sol.every((row, y) => row.every((c, x) => !c || game.fill[y][x] === c));
    if (full) finish();
}

function finish() {
    game.done = true;
    save();
    paint();
    if (game.mode === 'daily') {
        const st = game.stats, day = dayNumber();
        if (st.lastDay !== day) {
            st.solved++;
            st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1;
            st.best = Math.max(st.best, st.streak);
            st.lastDay = day;
            store.set('kreuz.stats', st);
        }
    }
    Sound.jingle();
    message('Glöst! 🎉', 0);
    updateHud();
    setTimeout(showResult, 1200);
}

function points() {
    const letters = game.puzzle.sol.flat().filter(Boolean).length;
    return Math.max(50, 1000 + letters * 20 - game.hints * 60 - Math.floor(game.secs / 2));
}

const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function showResult() {
    const daily = game.mode === 'daily';
    $('overTitle').textContent = 'Glöst! 🎉';
    $('overScore').textContent = `${fmt(points())} Pünkt`;
    $('overText').textContent = `${clock(game.secs)} · ${game.hints} Hiiwiis` + (daily ? ` · Rätsel Nr. ${dayNumber() + 1} – morn gits es neus` : ' · Übigsrätsel');
    const st = game.stats;
    $('stats').innerHTML = `<div><b>${st.solved}</b><span>glöst</span></div><div><b>${st.streak}</b><span>Serie</span></div><div><b>${st.best}</b><span>beschti Serie</span></div>`;
    if (daily && store.get('kreuz.submitted', '') !== game.id) Kit.Scores.show($('overScores'), 'wiehnachts-woertli', points(), game.hints);
    else $('overScores').textContent = '';
    $('shareBtn').hidden = !daily;
    showOverlay($('overOverlay'));
}

function share() {
    const text = `🎄 Wiehnachts-Chrüzworträtsel Nr. ${dayNumber() + 1}: glöst in ${clock(game.secs)} mit ${game.hints} Hiiwiis – ${fmt(points())} Pünkt`;
    if (navigator.share) navigator.share({ text, url: location.href }).catch(() => {});
    else navigator.clipboard?.writeText(text).then(() => message('Resultat kopiert 📋'), () => message(text, 6000));
}

function message(t, ms = 2200) {
    $('msg').textContent = t;
    clearTimeout(message.timer);
    if (ms) message.timer = setTimeout(() => { $('msg').textContent = ''; }, ms);
}

function updateHud() {
    $('hudDay').textContent = game.mode === 'daily' ? `Nr. ${dayNumber() + 1}` : '🎲';
    $('hudTime').textContent = clock(game.secs);
    $('hudHints').textContent = game.hints;
}

function buildKeys() {
    const rows = ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', ['HINT', ...'YXCVBNM', 'BACK']];
    const box = $('keys');
    for (const row of rows) {
        const div = document.createElement('div');
        div.className = 'krow';
        for (const k of row) {
            const b = document.createElement('button');
            b.className = 'key' + (k.length > 1 ? ' wide' : '');
            b.tabIndex = -1;
            b.textContent = k === 'HINT' ? '💡' : k === 'BACK' ? '⌫' : k;
            b.setAttribute('aria-label', k === 'HINT' ? 'Hiiwiis' : k === 'BACK' ? 'Lösche' : k);
            b.addEventListener('pointerdown', e => {
                e.preventDefault();
                if (k === 'HINT') hint(); else if (k === 'BACK') backspace(); else typeLetter(k);
            });
            div.appendChild(b);
        }
        box.appendChild(div);
    }
}

// ---------------------------------------------------------------------------
document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (document.querySelector('.overlay.show') || game.done) return;
    const k = e.key;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[k]) {
        e.preventDefault();
        const [dx, dy] = arrows[k], dir = dx ? 'a' : 'd';
        if (game.sel.dir !== dir && wordAt(game.sel.x, game.sel.y, dir)) { game.sel.dir = dir; paint(); return; }
        let x = game.sel.x + dx, y = game.sel.y + dy;
        while (y >= 0 && y < game.puzzle.h && x >= 0 && x < game.puzzle.w && !game.puzzle.sol[y][x]) { x += dx; y += dy; }
        if (y >= 0 && y < game.puzzle.h && x >= 0 && x < game.puzzle.w) {
            game.sel.x = x; game.sel.y = y;
            if (!wordAt(x, y, game.sel.dir)) game.sel.dir = game.sel.dir === 'a' ? 'd' : 'a';
            paint();
        }
    } else if (k === 'Tab' || k === 'Enter') { e.preventDefault(); nextWord(e.shiftKey ? -1 : 1); }
    else if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); backspace(); }
    else if (k === ' ') { e.preventDefault(); tapCell(game.sel.x, game.sel.y); }
    else { const u = k.toUpperCase(); if (u.length === 1 && LETTERS.includes(u)) typeLetter(u); }
});
$('prevBtn').addEventListener('click', () => nextWord(-1));
$('nextBtn').addEventListener('click', () => nextWord(1));
$('clueText').addEventListener('click', () => tapCell(game.sel.x, game.sel.y));
$('checkBtn').addEventListener('click', check);
$('startBtn').addEventListener('click', () => { store.set('kreuz.seen', true); showOverlay(null); });
$('helpBtn').addEventListener('click', () => showOverlay($('titleOverlay')));
$('shareBtn').addEventListener('click', share);
$('practiceBtn').addEventListener('click', startPractice);
$('dailyBtn').addEventListener('click', startDaily);
$('closeBtn').addEventListener('click', () => showOverlay(null));
// remember that today's puzzle went to the leaderboard (Kit.Scores posts from its own form)
document.addEventListener('submit', () => { if (game.mode === 'daily') store.set('kreuz.submitted', game.id); }, true);

// clock runs only while the puzzle is visible and unsolved
setInterval(() => {
    if (game.done || document.hidden || document.querySelector('.overlay.show')) return;
    game.secs++;
    $('hudTime').textContent = clock(game.secs);
    if (game.secs % 5 === 0) save();
}, 1000);

Kit.init();
buildKeys();
load('daily', dayNumber());
if (!store.get('kreuz.seen', false)) showOverlay($('titleOverlay'));
new ResizeObserver(sizeGrid).observe($('stage'));
