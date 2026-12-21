// Logik-Test: Wie geht's weiter? – aptitude-test style series: picture series, number and letter series, 3×3 matrices.
// Every puzzle is generated (seeded), has exactly one right option and an explanation of the rule.
// The generators (before "UI") have no DOM access so they can be checked headless.
'use strict';

const ROUND = 12, TIME = 40;

function rng(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, a) => a[Math.floor(r() * a.length)];
function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- figures ----------
const SHAPES = ['circle', 'square', 'triangle', 'star', 'hexagon', 'diamond'];
const ROT_SHAPES = ['arrow', 'triangle', 'flag'];
const FILLS = ['empty', 'half', 'full'];
const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa'];
const COLOR_NAMES = { '#e53935': 'rot', '#1e88e5': 'blau', '#43a047': 'grün', '#fb8c00': 'orange', '#8e24aa': 'violett' };
const SHAPE_NAMES = { circle: 'Kreis', square: 'Quadrat', triangle: 'Dreieck', star: 'Stern', hexagon: 'Sechseck', diamond: 'Raute', arrow: 'Pfeil', flag: 'Fahne' };
const FILL_NAMES = { empty: 'leer', half: 'halb', full: 'voll' };
const CORNERS = ['oben links', 'oben rechts', 'unten rechts', 'unten links'];
const figKey = f => [f.shape, f.count, f.rot % 360, f.fill, f.color, f.dot].join('|');

// progression of one attribute over the panels: returns value(i)
function progression(attr, r, hard, base, shown) {
    switch (attr) {
        case 'count': {
            const up = r() < 0.65, start = up ? (shown === 3 ? int(r, 1, 2) : 1) : 5;
            return { f: i => start + (up ? i : -i), text: up ? 'Die Anzahl nimmt pro Bild um 1 zu.' : 'Die Anzahl nimmt pro Bild um 1 ab.' };
        }
        case 'rot': {
            const step = hard && base.shape === 'arrow' && r() < 0.5 ? 45 : 90, dir = r() < 0.5 ? 1 : -1, start = int(r, 0, 3) * 90;
            return { f: i => ((start + dir * step * i) % 360 + 360) % 360, text: `Die Figur dreht sich pro Bild um ${step}° ${dir > 0 ? 'im' : 'gegen den'} Uhrzeigersinn.` };
        }
        case 'fill': {
            if (!hard) { const a = shuffle(FILLS.slice(), r).slice(0, 2); return { f: i => a[i % 2], text: `Die Füllung wechselt ab: ${FILL_NAMES[a[0]]}, ${FILL_NAMES[a[1]]}, ${FILL_NAMES[a[0]]} …` }; }
            const a = shuffle(FILLS.slice(), r);
            return { f: i => a[i % 3], text: `Die Füllung wiederholt sich: ${a.map(x => FILL_NAMES[x]).join(' → ')}, dann wieder von vorn.` };
        }
        case 'color': {
            const n = hard ? 3 : 2, a = shuffle(COLORS.slice(), r).slice(0, n);
            return { f: i => a[i % n], text: `Die Farbe wiederholt sich: ${a.map(c => COLOR_NAMES[c]).join(' → ')}${n === 3 ? ', dann wieder von vorn' : ' im Wechsel'}.` };
        }
        case 'shape': {
            const n = hard ? 3 : 2, a = shuffle(SHAPES.slice(), r).slice(0, n);
            return { f: i => a[i % n], text: `Die Form wiederholt sich: ${a.map(s => SHAPE_NAMES[s]).join(' → ')}${n === 3 ? ', dann wieder von vorn' : ' im Wechsel'}.` };
        }
        case 'dot': {
            const step = hard && r() < 0.4 ? 2 : 1, dir = r() < 0.5 ? 1 : -1, start = int(r, 0, 3);
            return { f: i => ((start + dir * step * i) % 4 + 4) % 4, text: step === 2 ? 'Der Punkt springt pro Bild in die gegenüberliegende Ecke.' : `Der Punkt wandert pro Bild eine Ecke weiter, ${dir > 0 ? 'im' : 'gegen den'} Uhrzeigersinn.` };
        }
    }
}

function figureSeries(r, level) {
    const k = level === 0 ? 1 : level === 1 ? 2 : 3;
    const hard = level >= 1;
    let pool = ['count', 'rot', 'fill', 'color', 'shape', 'dot'];
    const changing = [];
    while (changing.length < k) {
        const a = pick(r, pool);
        changing.push(a);
        pool = pool.filter(x => x !== a && !(a === 'rot' && x === 'shape') && !(a === 'shape' && x === 'rot'));
    }
    const base = {
        shape: changing.includes('rot') ? pick(r, ROT_SHAPES) : pick(r, SHAPES), count: int(r, 1, 3), rot: 0,
        fill: pick(r, FILLS), color: pick(r, COLORS), dot: r() < 0.3 ? int(r, 0, 3) : -1,
    };
    if (base.shape === 'flag' || base.shape === 'arrow') base.count = Math.min(base.count, 2);
    const shown = level === 0 ? 3 : 4;
    const progs = {};
    for (const a of changing) progs[a] = progression(a, r, hard, base, shown);
    const panel = i => { const f = { ...base }; for (const a of changing) f[a] = progs[a].f(i); return f; };
    const panels = Array.from({ length: shown }, (_, i) => panel(i));
    const answer = panel(shown);
    // distractors: one changing attribute "not moved" or "moved too far", or a constant one changed
    const cands = [];
    for (const a of changing) { cands.push({ ...answer, [a]: progs[a].f(shown - 1) }); cands.push({ ...answer, [a]: progs[a].f(shown + 1) }); }
    for (const a of ['color', 'fill', 'count', 'dot', 'rot']) {
        if (changing.includes(a)) continue;
        if (a === 'color') cands.push({ ...answer, color: pick(r, COLORS.filter(c => c !== answer.color)) });
        if (a === 'fill') cands.push({ ...answer, fill: pick(r, FILLS.filter(c => c !== answer.fill)) });
        if (a === 'count' && answer.count < 5) cands.push({ ...answer, count: answer.count + 1 });
        if (a === 'dot') cands.push({ ...answer, dot: answer.dot < 0 ? int(r, 0, 3) : (answer.dot + 2) % 4 });
        if (a === 'rot' && ROT_SHAPES.includes(answer.shape)) cands.push({ ...answer, rot: (answer.rot + 180) % 360 });
    }
    // mixes of two changes for the hard ones
    if (changing.length > 1) cands.push({ ...answer, [changing[0]]: progs[changing[0]].f(shown - 1), [changing[1]]: progs[changing[1]].f(shown + 1) });
    const options = uniqueOptions(answer, shuffle(cands, r), figKey, 3, r);
    return { kind: 'figures', prompt: 'Welches Bild setzt die Reihe fort?', panels, ...options, explain: changing.map(a => progs[a].text).join(' ') + (changing.length < 6 ? ' Alles andere bleibt gleich.' : '') };
}

function uniqueOptions(answer, cands, key, n, r) {
    const seen = new Set([key(answer)]), out = [];
    for (const c of cands) {
        if (c.count !== undefined && (c.count < 1 || c.count > 5)) continue;
        const k = key(c);
        if (seen.has(k)) continue;
        seen.add(k); out.push(c);
        if (out.length === n) break;
    }
    const opts = shuffle([answer, ...out], r);
    return { options: opts, right: opts.indexOf(answer) };
}

// ---------- matrix ----------
function matrix(r, level) {
    const shapes = shuffle(SHAPES.slice(), r).slice(0, 3);
    const colRule = pick(r, level === 0 ? ['count'] : ['count', 'fill']);
    const counts = r() < 0.5 ? [1, 2, 3] : [3, 2, 1];
    const fills = shuffle(FILLS.slice(), r);
    const colors = shuffle(COLORS.slice(), r).slice(0, 3);
    const latin = level === 2;                // colours as a Latin square: every colour once per row and column
    const shift = r() < 0.5 ? 1 : 2;
    const fixedColor = colors[0], fixedFill = pick(r, ['full', 'empty']), fixedCount = int(r, 1, 2);
    const cell = (row, col) => ({
        shape: shapes[row], rot: 0, dot: -1,
        count: colRule === 'count' ? counts[col] : fixedCount,
        fill: colRule === 'fill' ? fills[col] : fixedFill,
        color: latin ? colors[(row * shift + col) % 3] : fixedColor,
    });
    const grid = [0, 1, 2].map(row => [0, 1, 2].map(col => cell(row, col)));
    const answer = grid[2][2];
    const cands = [cell(2, 1), cell(1, 2), cell(2, 0), { ...answer, shape: shapes[0] }, { ...answer, color: latin ? colors[(2 * shift + 1) % 3] : colors[1] }];
    if (colRule === 'count') cands.push({ ...answer, count: answer.count === 3 ? 4 : answer.count + 1 });
    else cands.push({ ...answer, fill: fills[(fills.indexOf(answer.fill) + 1) % 3] });
    const options = uniqueOptions(answer, shuffle(cands, r), figKey, 3, r);
    const colText = colRule === 'count'
        ? `von links nach rechts ${counts[0] === 1 ? 'nimmt die Anzahl um 1 zu' : 'nimmt die Anzahl um 1 ab'}`
        : `von links nach rechts ist die Füllung ${fills.map(f => FILL_NAMES[f]).join(' → ')}`;
    return {
        kind: 'matrix', prompt: 'Welches Bild fehlt unten rechts?', grid, ...options,
        explain: `In jeder Zeile bleibt die Form gleich, ${colText}.` + (latin ? ' Jede Farbe kommt in jeder Zeile und jeder Spalte genau einmal vor.' : ''),
    };
}

// ---------- numbers ----------
function numberSeries(r, level) {
    const types = level === 0 ? ['arith', 'geom', 'grow'] : level === 1 ? ['grow', 'alt', 'interleave', 'fib', 'geom'] : ['alt2', 'interleave', 'fib', 'square', 'mulAdd', 'grow2'];
    const type = pick(r, types);
    let seq = [], explain = '', alt = [];
    const n = 6;
    switch (type) {
        case 'arith': { const a = int(r, 1, 20), d = pick(r, [2, 3, 4, 5, 6, 7, 9, 11, -3, -4]) ; const s = d < 0 ? a + 40 : a; seq = Array.from({ length: n }, (_, i) => s + d * i); explain = `Jede Zahl ist um ${Math.abs(d)} ${d > 0 ? 'grösser' : 'kleiner'} als die vorherige.`; alt = [seq[5] + d, seq[5] - 1, seq[5] + 1]; break; }
        case 'geom': { const a = int(r, 1, 4), q = pick(r, [2, 3]); seq = Array.from({ length: n }, (_, i) => a * q ** i); explain = `Jede Zahl wird mit ${q} malgenommen.`; alt = [seq[4] + seq[4], seq[5] + seq[4] - seq[3], seq[5] + q]; break; }
        case 'grow': { const a = int(r, 1, 10), d0 = int(r, 1, 3); seq = [a]; for (let i = 1; i < n; i++) seq.push(seq[i - 1] + d0 + i - 1); explain = `Die Abstände werden jedes Mal um 1 grösser: +${d0}, +${d0 + 1}, +${d0 + 2} …`; alt = [seq[5] - 1, seq[5] + 1, seq[4] * 2 - seq[3]]; break; }
        case 'grow2': { const a = int(r, 1, 10), d0 = int(r, 1, 3), k = 2; seq = [a]; for (let i = 1; i < n; i++) seq.push(seq[i - 1] + d0 + k * (i - 1)); explain = `Die Abstände werden jedes Mal um ${k} grösser: +${d0}, +${d0 + k}, +${d0 + 2 * k} …`; alt = [seq[5] - k, seq[5] + 1, seq[4] * 2 - seq[3]]; break; }
        case 'alt': { const a = int(r, 2, 12), p = int(r, 3, 9), m = int(r, 1, p - 1); seq = [a]; for (let i = 1; i < n; i++) seq.push(seq[i - 1] + (i % 2 ? p : -m)); explain = `Abwechselnd +${p} und −${m}.`; alt = [seq[4] + p, seq[4] - m - 1, seq[5] + 1]; break; }
        case 'alt2': { const a = int(r, 1, 6), p = int(r, 1, 5); seq = [a]; for (let i = 1; i < n; i++) seq.push(i % 2 ? seq[i - 1] * 2 : seq[i - 1] + p); explain = `Abwechselnd ×2 und +${p}.`; alt = [seq[4] + p, seq[4] * 2 + 1, seq[5] - 1]; break; }
        case 'interleave': { const a = int(r, 1, 20), b = int(r, 20, 40), d = int(r, 2, 6), e = -int(r, 1, 4); seq = Array.from({ length: n }, (_, i) => i % 2 ? b + e * ((i - 1) / 2) : a + d * (i / 2)); explain = `Zwei Reihen sind ineinander verschachtelt: an den Plätzen 1, 3, 5 … jeweils +${d}, an den Plätzen 2, 4, 6 … jeweils −${-e}.`; alt = [seq[4] + d + 1, seq[5] + e, seq[4] - d]; break; }
        case 'fib': { const a = int(r, 1, 4), b = int(r, 1, 5); seq = [a, b]; for (let i = 2; i < n; i++) seq.push(seq[i - 1] + seq[i - 2]); explain = 'Jede Zahl ist die Summe der zwei Zahlen davor.'; alt = [seq[4] * 2, seq[4] + seq[3] + 1, seq[3] + seq[2] + seq[4] - 1]; break; }
        case 'square': { const s = int(r, 1, 4), c = pick(r, [0, 0, 1, -1]); seq = Array.from({ length: n }, (_, i) => (s + i) ** 2 + c); explain = `Das sind Quadratzahlen${c ? (c > 0 ? ' plus 1' : ' minus 1') : ''}: ${s}², ${s + 1}², ${s + 2}² …`; alt = [(s + 6) ** 2 + c + 1, (s + 6) ** 2 + c - 2, (s + 6) ** 2 + c + (s + 6)]; break; }
        case 'mulAdd': { const a = int(r, 1, 4), k = pick(r, [1, -1]); seq = [a]; for (let i = 1; i < n; i++) seq.push(seq[i - 1] * 2 + k); explain = `Jede Zahl wird verdoppelt und dann ${k > 0 ? '1 dazugezählt' : '1 abgezogen'}.`; alt = [seq[5] * 2, seq[5] * 2 - k, seq[5] + seq[4]]; break; }
    }
    const shown = seq.slice(0, 5), answer = seq[5];
    if (type === 'arith' || type === 'grow' || type === 'grow2' || type === 'geom') { /* sixth number is the answer */ }
    const cands = shuffle([...alt, answer + 2, answer - 2, answer + 10].filter(x => Number.isFinite(x)), r);
    const opts = uniqueOptions(answer, cands, x => String(x), 3, r);
    return { kind: 'numbers', prompt: 'Welche Zahl kommt als Nächstes?', items: shown, ...opts, explain };
}

// ---------- letters ----------
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function letterSeries(r, level) {
    const type = level === 0 ? pick(r, ['step', 'back']) : pick(r, ['step', 'back', 'interleave', 'grow']);
    let idx = [], explain = '';
    const n = 6;
    if (type === 'step' || type === 'back') {
        const k = level === 0 ? int(r, 1, 2) : int(r, 2, 4), dir = type === 'back' ? -1 : 1;
        const s = dir > 0 ? int(r, 0, 25 - k * 5) : int(r, k * 5, 25);
        idx = Array.from({ length: n }, (_, i) => s + dir * k * i);
        explain = k === 1 ? `Das Alphabet ${dir > 0 ? 'vorwärts' : 'rückwärts'}, Buchstabe für Buchstabe.` : `Im Alphabet jeweils ${k} Schritte ${dir > 0 ? 'vorwärts' : 'rückwärts'} (${k - 1} Buchstabe${k - 1 > 1 ? 'n' : ''} übersprungen).`;
    } else if (type === 'interleave') {
        const a = int(r, 0, 8), b = int(r, 17, 25);
        idx = Array.from({ length: n }, (_, i) => i % 2 ? b - (i - 1) / 2 : a + i);
        explain = 'Zwei Reihen sind verschachtelt: an den Plätzen 1, 3, 5 … geht es je 2 Buchstaben vorwärts, an den Plätzen 2, 4, 6 … je 1 rückwärts.';
    } else {
        const s = int(r, 0, 6);
        idx = [s]; for (let i = 1; i < n; i++) idx.push(idx[i - 1] + i);
        explain = 'Die Sprünge im Alphabet werden jedes Mal um 1 grösser: +1, +2, +3 …';
    }
    const letters = idx.map(i => ABC[i]);
    const answer = letters[5], ai = idx[5];
    const cands = [...shuffle([ai - 1, ai + 1, ai + 2, ai - 2, idx[4]], r), ai + 3, ai - 3, ai + 4, ai - 4].filter(i => i >= 0 && i < 26).map(i => ABC[i]);
    const opts = uniqueOptions(answer, cands, x => x, 3, r);
    return { kind: 'letters', prompt: 'Welcher Buchstabe kommt als Nächstes?', items: letters.slice(0, 5), ...opts, explain };
}

// question i of a round (0-based): difficulty grows in thirds, the kinds rotate
const PLAN = ['fig', 'num', 'fig', 'let', 'fig', 'mat', 'num', 'fig', 'mat', 'fig', 'num', 'fig'];
function makeQuestion(seed, i) {
    const r = rng(seed * 131 + i * 977);
    const level = i < 4 ? 0 : i < 8 ? 1 : 2;
    const kind = PLAN[i % PLAN.length];
    const q = kind === 'fig' ? figureSeries(r, level) : kind === 'num' ? numberSeries(r, level) : kind === 'let' ? letterSeries(r, level) : matrix(r, level);
    q.level = level;
    return q;
}

if (typeof module !== 'undefined') module.exports = { makeQuestion, figureSeries, matrix, numberSeries, letterSeries, figKey, rng, ROUND };

// ---------- UI ----------
if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'logik-test';
    let uid = 0;

    function shapeEl(shape, s) {
        const h = s / 2;
        const poly = pts => `<polygon points="${pts.map(p => p.map(v => (v * h).toFixed(2)).join(',')).join(' ')}"/>`;
        switch (shape) {
            case 'circle': return `<circle r="${h}"/>`;
            case 'square': return `<rect x="${-h * 0.9}" y="${-h * 0.9}" width="${h * 1.8}" height="${h * 1.8}"/>`;
            case 'diamond': return poly([[0, -1], [1, 0], [0, 1], [-1, 0]]);
            case 'triangle': return poly([[0, -1], [0.95, 0.8], [-0.95, 0.8]]);
            case 'hexagon': return poly([0, 1, 2, 3, 4, 5].map(k => [Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3)]));
            case 'star': return poly([...Array(10)].map((_, k) => { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 0.42 : 1; return [Math.cos(a) * q, Math.sin(a) * q]; }));
            case 'arrow': return poly([[0, -1], [0.7, -0.2], [0.25, -0.2], [0.25, 1], [-0.25, 1], [-0.25, -0.2], [-0.7, -0.2]]);
            case 'flag': return poly([[-0.6, -1], [0.8, -0.55], [-0.35, -0.1], [-0.35, 1], [-0.6, 1]]);
        }
    }
    const SPOTS = { 1: [[50, 50]], 2: [[29, 50], [71, 50]], 3: [[50, 29], [29, 69], [71, 69]], 4: [[31, 31], [69, 31], [31, 69], [69, 69]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]] };
    const DOTS = [[11, 11], [89, 11], [89, 89], [11, 89]];
    function figSVG(f) {
        const size = f.count === 1 ? 50 : f.count === 2 ? 32 : 25;
        let out = '';
        for (const [x, y] of SPOTS[f.count]) {
            const el = shapeEl(f.shape, size), id = `c${++uid}`;
            out += `<g transform="translate(${x} ${y}) rotate(${f.rot})">`;
            if (f.fill === 'full') out += `<g fill="${f.color}" stroke="${f.color}" stroke-width="2.5">${el}</g>`;
            else {
                if (f.fill === 'half') out += `<clipPath id="${id}"><rect x="${-size}" y="${-size}" width="${size}" height="${size * 2}"/></clipPath><g clip-path="url(#${id})" fill="${f.color}">${el}</g>`;
                out += `<g fill="none" stroke="${f.color}" stroke-width="3" stroke-linejoin="round">${el}</g>`;
            }
            out += '</g>';
        }
        if (f.dot >= 0) out += `<circle cx="${DOTS[f.dot][0]}" cy="${DOTS[f.dot][1]}" r="6" fill="#263238"/>`;
        return `<svg viewBox="0 0 100 100" class="fig" aria-hidden="true">${out}</svg>`;
    }

    let game = null;
    const best = () => store.get('logik.best', 0);

    function start() {
        game = { seed: (Math.random() * 2 ** 31) | 0, i: 0, score: 0, right: 0, streak: 0, bestStreak: 0, q: null, time: TIME, answered: false, log: [] };
        showOverlay(null);
        ask();
    }

    function ask() {
        const q = game.q = makeQuestion(game.seed, game.i);
        game.answered = false; game.time = TIME;
        $('qNum').textContent = `Frage ${game.i + 1} von ${ROUND}`;
        $('qLevel').textContent = ['leicht', 'mittel', 'schwer'][q.level];
        $('qPrompt').textContent = q.prompt;
        const show = $('show');
        show.className = 'show ' + q.kind;
        if (q.kind === 'figures') show.innerHTML = q.panels.map(p => `<div class="cell">${figSVG(p)}</div>`).join('') + '<div class="cell ask">?</div>';
        else if (q.kind === 'matrix') show.innerHTML = q.grid.flat().map((p, k) => k === 8 ? '<div class="cell ask">?</div>' : `<div class="cell">${figSVG(p)}</div>`).join('');
        else show.innerHTML = q.items.map(x => `<div class="cell txt">${x}</div>`).join('') + '<div class="cell ask">?</div>';
        const box = $('opts');
        box.className = 'opts ' + (q.kind === 'figures' || q.kind === 'matrix' ? 'pics' : 'words');
        box.innerHTML = '';
        q.options.forEach((o, k) => {
            const b = document.createElement('button');
            b.className = 'opt';
            b.innerHTML = `<span class="key">${'ABCD'[k]}</span>` + (typeof o === 'object' ? figSVG(o) : `<span class="val">${o}</span>`);
            b.addEventListener('click', () => answer(k));
            box.appendChild(b);
        });
        $('explain').hidden = true;
        $('nextBtn').hidden = true;
        hud();
    }

    function answer(k) {
        if (!game || game.answered) return;
        game.answered = true;
        const q = game.q, ok = k === q.right;
        const btns = [...$('opts').children];
        btns.forEach((b, j) => { b.disabled = true; if (j === q.right) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); });
        let pts = 0;
        if (ok) {
            game.right++; game.streak++; game.bestStreak = Math.max(game.bestStreak, game.streak);
            pts = [100, 150, 200][q.level] + Math.ceil(game.time) * 3 + (game.streak > 1 ? 20 * (game.streak - 1) : 0);
            game.score += pts;
            Sound.chime(); vibrate(20);
        } else {
            game.streak = 0;
            Sound.note(196, 0, 0.25, 0.1, 'square', 130); vibrate([40, 40, 40]);
        }
        game.log.push(ok);
        const ex = $('explain');
        ex.hidden = false;
        ex.className = 'explain ' + (ok ? 'ok' : 'bad');
        ex.innerHTML = `<b>${k < 0 ? '⏰ Zeit abgelaufen!' : ok ? `✅ Richtig! +${fmt(pts)}` : '❌ Leider falsch.'}</b> ${q.explain}`;
        $('nextBtn').hidden = false;
        $('nextBtn').textContent = game.i + 1 < ROUND ? 'Weiter ➜' : 'Auswertung ➜';
        $('nextBtn').focus({ preventScroll: true });
        hud();
    }

    function next() {
        if (!game || !game.answered) return;
        game.i++;
        if (game.i >= ROUND) return finish();
        ask();
    }

    function finish() {
        const rec = game.score > best();
        if (rec) store.set('logik.best', game.score);
        const pct = game.right / ROUND;
        const title = pct === 1 ? 'Logik-Genie! 🧠✨' : pct >= 0.75 ? 'Sehr stark! 🚀' : pct >= 0.5 ? 'Gut gemacht! 👍' : 'Weiter üben! 💪';
        $('overTitle').textContent = rec && game.score > 0 ? `${title} Neuer Rekord!` : title;
        $('overScore').textContent = `${fmt(game.score)} Punkte`;
        $('overText').textContent = `${game.right} von ${ROUND} richtig · längste Serie: ${game.bestStreak} · ` + game.log.map(x => x ? '🟩' : '🟥').join('');
        Kit.Scores.show($('overScores'), GAME, game.score, game.right);
        showOverlay($('overOverlay'));
        game.answered = true;
        hud();
    }

    function hud() {
        $('hudScore').textContent = fmt(game ? game.score : 0);
        $('hudRight').textContent = game ? `${game.right}/${game.i + (game.answered ? 1 : 0)}` : '0/0';
        $('hudStreak').textContent = game ? game.streak : 0;
        $('hudBest').textContent = fmt(best());
        const t = game ? Math.max(0, game.time) : TIME;
        $('timeBar').style.width = `${(t / TIME) * 100}%`;
        $('timeBar').classList.toggle('low', t < 10);
    }

    $('playBtn').addEventListener('click', start);
    $('againBtn').addEventListener('click', start);
    $('nextBtn').addEventListener('click', next);
    document.addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT') return;
        const k = 'abcd'.indexOf(e.key.toLowerCase()), n = '1234'.indexOf(e.key);
        if (game && !game.answered && (k >= 0 || n >= 0)) answer(k >= 0 ? k : n);
        else if ((e.key === 'Enter' || e.key === ' ') && game && game.answered && game.i < ROUND) { e.preventDefault(); next(); }
    });

    let last = performance.now();
    function frame(t) {
        const dt = Math.min(0.2, (t - last) / 1000); last = t;
        if (game && !game.answered && game.i < ROUND) {
            game.time -= dt;
            if (game.time <= 0) { game.time = 0; answer(-1); }
            $('timeBar').style.width = `${(game.time / TIME) * 100}%`;
            $('timeBar').classList.toggle('low', game.time < 10);
        }
        requestAnimationFrame(frame);
    }

    Kit.init();
    $('record').textContent = best() ? `Dein Rekord: ${fmt(best())} Punkte` : '';
    hud();
    requestAnimationFrame(frame);
})();
