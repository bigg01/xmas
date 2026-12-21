// Tierrätsel: Wer bin ich? – an animal picture (from the system emoji font) starts as a few big pixels
// and gets sharper step by step; guess early for more points.
'use strict';

// [emoji, name, group, difficulty 1..3]
const ANIMALS = [
    ['🐶', 'Hund', 'huus', 1], ['🐱', 'Chatz', 'huus', 1], ['🐭', 'Muus', 'huus', 1], ['🐹', 'Hamschter', 'huus', 2],
    ['🐰', 'Haas', 'huus', 1], ['🦜', 'Papagei', 'vogel', 2], ['🐢', 'Schildchrott', 'huus', 2],
    ['🐮', 'Chue', 'puur', 1], ['🐷', 'Säuli', 'puur', 1], ['🐔', 'Huen', 'puur', 1], ['🐓', 'Güggel', 'puur', 2],
    ['🐴', 'Ross', 'puur', 1], ['🐑', 'Schaf', 'puur', 2], ['🐐', 'Geiss', 'puur', 2], ['🦆', 'Änte', 'vogel', 1],
    ['🦃', 'Truthahn', 'puur', 3], ['🦙', 'Lama', 'puur', 3],
    ['🦊', 'Fuchs', 'wald', 1], ['🐻', 'Bär', 'wald', 1], ['🐺', 'Wolf', 'wald', 2], ['🐗', 'Wildsau', 'wald', 2],
    ['🦌', 'Hirsch', 'wald', 2], ['🦉', 'Üle', 'vogel', 1], ['🐿️', 'Eichhörnli', 'wald', 2], ['🦔', 'Igel', 'wald', 2],
    ['🦇', 'Fledermuus', 'wald', 2], ['🦡', 'Dachs', 'wald', 3], ['🦫', 'Biber', 'wald', 3], ['🦨', 'Stinktier', 'wald', 3],
    ['🦦', 'Otter', 'wasser', 3],
    ['🦁', 'Leu', 'wild', 1], ['🐯', 'Tiger', 'wild', 1], ['🐼', 'Panda', 'wild', 1], ['🐨', 'Koala', 'wild', 2],
    ['🐵', 'Aff', 'wild', 1], ['🦍', 'Gorilla', 'wild', 2], ['🐘', 'Elefant', 'wild', 1], ['🦒', 'Giraffe', 'wild', 1],
    ['🦓', 'Zebra', 'wild', 1], ['🦛', 'Nilpferd', 'wild', 2], ['🦏', 'Nashorn', 'wild', 2], ['🐪', 'Dromedar', 'wild', 3],
    ['🐫', 'Kamel', 'wild', 2], ['🦘', 'Känguru', 'wild', 2], ['🐆', 'Leopard', 'wild', 3], ['🦥', 'Faultier', 'wild', 3],
    ['🐊', 'Krokodil', 'wild', 2], ['🦎', 'Eidechse', 'wild', 2], ['🐍', 'Schlange', 'wild', 1], ['🦬', 'Bison', 'wild', 3],
    ['🐧', 'Pinguin', 'vogel', 1], ['🦅', 'Adler', 'vogel', 2], ['🦚', 'Pfau', 'vogel', 2], ['🦢', 'Schwan', 'vogel', 2],
    ['🦩', 'Flamingo', 'vogel', 2], ['🐦‍⬛', 'Chrääie', 'vogel', 3],
    ['🐬', 'Delfin', 'wasser', 1], ['🐳', 'Wal', 'wasser', 1], ['🦈', 'Hai', 'wasser', 1], ['🐙', 'Krake', 'wasser', 1],
    ['🦀', 'Krabbe', 'wasser', 2], ['🦞', 'Hummer', 'wasser', 3], ['🦐', 'Garnele', 'wasser', 3], ['🐡', 'Kugelfisch', 'wasser', 3],
    ['🐠', 'Tropefisch', 'wasser', 2], ['🦭', 'Robbe', 'wasser', 2], ['🦑', 'Tintefisch', 'wasser', 3], ['🐸', 'Frosch', 'wasser', 1],
    ['🐝', 'Biili', 'chrabbel', 1], ['🦋', 'Summervogel', 'chrabbel', 1], ['🐌', 'Schnägg', 'chrabbel', 1],
    ['🐞', 'Himmelsgüegeli', 'chrabbel', 1], ['🐛', 'Raupe', 'chrabbel', 2], ['🐜', 'Ameisi', 'chrabbel', 2],
    ['🕷️', 'Spinne', 'chrabbel', 2], ['🦂', 'Skorpion', 'chrabbel', 3], ['🦗', 'Heugümper', 'chrabbel', 3],
];

const ROUND = 10;
const PLAN = [1, 1, 1, 2, 2, 2, 2, 3, 3, 3];    // difficulty of each picture in a round
const GRIDS = [3, 4, 5, 6, 8, 10, 13, 16, 22, 30, 44, 0];   // pixels per side per step, 0 = sharp
const STEP_TIME = 1.6;          // seconds per step
const EXTRA_TIME = 6;           // seconds after the picture is sharp
const SIZE = 240;               // internal picture size

if (typeof module !== 'undefined') module.exports = { ANIMALS, PLAN, GRIDS };

if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'tier-raetsel';
    const FONT = 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla","EmojiOne Color",sans-serif';
    const PASTELS = ['#cfe8ff', '#ffe0b2', '#dcedc8', '#f8bbd0', '#e1bee7', '#fff59d', '#b2ebf2', '#ffccbc'];

    // render an emoji into a SIZE×SIZE canvas on a pastel background, cropped and centred;
    // null if the device cannot show it in colour (missing glyph, box or black-and-white fallback)
    const raw = document.createElement('canvas');
    raw.width = raw.height = 320;
    const rctx = raw.getContext('2d', { willReadFrequently: true });
    function renderAnimal(emoji, bg) {
        rctx.clearRect(0, 0, 320, 320);
        rctx.font = '220' + FONT;
        rctx.textAlign = 'center';
        rctx.textBaseline = 'middle';
        rctx.fillText(emoji, 160, 170);
        const d = rctx.getImageData(0, 0, 320, 320).data;
        let x0 = 320, y0 = 320, x1 = -1, y1 = -1, colour = 0, n = 0;
        for (let y = 0; y < 320; y++) for (let x = 0; x < 320; x++) {
            const i = (y * 320 + x) * 4;
            if (d[i + 3] < 30) continue;
            n++;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
            if (mx - mn > 40) colour++;
        }
        if (n < 500 || colour < n * 0.15) return null;
        const c = document.createElement('canvas');
        c.width = c.height = SIZE;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(SIZE / 2, SIZE / 2, 10, SIZE / 2, SIZE / 2, SIZE * 0.75);
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, bg);
        x.fillStyle = g; x.fillRect(0, 0, SIZE, SIZE);
        const w = x1 - x0 + 1, h = y1 - y0 + 1, s = (SIZE * 0.84) / Math.max(w, h);
        x.drawImage(raw, x0, y0, w, h, (SIZE - w * s) / 2, (SIZE - h * s) / 2, w * s, h * s);
        return c;
    }

    let pool = null;     // animals the device can draw
    function usable() {
        if (!pool) pool = ANIMALS.filter(a => renderAnimal(a[0], '#fff'));
        return pool;
    }

    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    const canvas = $('pic'), ctx = canvas.getContext('2d');
    const small = document.createElement('canvas'), sctx = small.getContext('2d');
    canvas.width = canvas.height = SIZE;

    function drawPixelated(src, grid) {
        ctx.imageSmoothingEnabled = false;
        if (!grid) { ctx.drawImage(src, 0, 0); return; }
        small.width = small.height = grid;
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        // shrink in halves so each big pixel is the average of its area
        let cur = src, size = SIZE;
        while (size / 2 > grid) {
            const t = document.createElement('canvas');
            t.width = t.height = Math.ceil(size / 2);
            const tc = t.getContext('2d');
            tc.imageSmoothingQuality = 'high';
            tc.drawImage(cur, 0, 0, t.width, t.height);
            cur = t; size = t.width;
        }
        sctx.clearRect(0, 0, grid, grid);
        sctx.drawImage(cur, 0, 0, grid, grid);
        ctx.drawImage(small, 0, 0, grid, grid, 0, 0, SIZE, SIZE);
        // thin grid lines make the "big pixels" readable
        if (grid <= 16) {
            ctx.strokeStyle = 'rgba(255,255,255,0.18)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let k = 1; k < grid; k++) { const p = Math.round(k * SIZE / grid) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, SIZE); ctx.moveTo(0, p); ctx.lineTo(SIZE, p); }
            ctx.stroke();
        }
    }

    // Swiss German indefinite article: «en» before a vowel
    const art = n => (/^[AEIOUÄÖÜ]/.test(n) ? 'en ' : 'e ') + n;

    let game = null;
    const best = () => store.get('tierRaetsel.best', 0);

    function pickRound() {
        const list = usable(), used = new Set(), out = [];
        for (const d of PLAN) {
            let c = shuffle(list.filter(a => a[3] === d && !used.has(a[1])));
            if (!c.length) c = shuffle(list.filter(a => !used.has(a[1])));
            used.add(c[0][1]); out.push(c[0]);
        }
        return out;
    }

    function options(a) {
        const list = usable().filter(x => x[1] !== a[1]);
        const same = shuffle(list.filter(x => x[2] === a[2])).slice(0, 2);
        const rest = shuffle(list.filter(x => !same.includes(x))).slice(0, 3 - same.length);
        return shuffle([a, ...same, ...rest]);
    }

    function start() {
        if (usable().length < 20) { $('overTitle').textContent = 'Oje!'; $('overScore').textContent = ''; $('overText').textContent = 'Dis Grät cha leider z wenig Tier-Bildli aazeige.'; showOverlay($('overOverlay')); return; }
        game = { list: pickRound(), i: -1, score: 0, right: 0, streak: 0, log: [] };
        showOverlay(null);
        next();
    }

    function next() {
        game.i++;
        if (game.i >= ROUND) return finish();
        const a = game.list[game.i];
        game.cur = { a, img: renderAnimal(a[0], PASTELS[Math.floor(Math.random() * PASTELS.length)]), t: 0, step: 0, done: false, wrong: 0, opts: options(a) };
        $('qNum').textContent = `Tier ${game.i + 1} vo ${ROUND}`;
        $('qLevel').textContent = ['', 'liecht', 'mittel', 'schwierig'][a[3]];
        const box = $('opts');
        box.innerHTML = '';
        game.cur.opts.forEach((o, k) => {
            const b = document.createElement('button');
            b.className = 'opt';
            b.innerHTML = `<span class="key">${'ABCD'[k]}</span>${o[1]}`;
            b.addEventListener('click', () => guess(k));
            box.appendChild(b);
        });
        $('result').textContent = '';
        $('result').className = 'result';
        $('nextBtn').hidden = true;
        drawPixelated(game.cur.img, GRIDS[0]);
        hud();
    }

    function potential() {
        const c = game.cur;
        if (!c || c.done) return 0;
        const sharp = GRIDS.length - 1;
        const v = 100 - Math.round(80 * Math.min(1, c.t / (sharp * STEP_TIME))) - 25 * c.wrong;
        return Math.max(10, v);
    }

    function guess(k) {
        const c = game && game.cur;
        if (!c || c.done) return;
        const btn = $('opts').children[k];
        if (!btn || btn.disabled) return;
        if (c.opts[k] === c.a) {
            const pts = potential() + (game.streak ? 10 * game.streak : 0);
            game.score += pts; game.right++; game.streak++;
            btn.classList.add('right');
            reveal(true, `✅ Richtig, es isch ${art(c.a[1])}! +${pts}`);
            Sound.chime(); vibrate(20);
        } else {
            c.wrong++;
            btn.disabled = true; btn.classList.add('wrong');
            c.t = Math.min(c.t + 2 * STEP_TIME, (GRIDS.length - 1) * STEP_TIME);
            game.streak = 0;
            Sound.note(196, 0, 0.2, 0.1, 'square', 130); vibrate([30, 30, 30]);
            if (c.wrong >= 3) reveal(false, `❌ Es isch ${art(c.a[1])} gsi.`);
        }
        hud();
    }

    function reveal(ok, text) {
        const c = game.cur;
        c.done = true;
        game.log.push(ok);
        if (!ok) game.streak = 0;
        drawPixelated(c.img, 0);
        [...$('opts').children].forEach((b, j) => { b.disabled = true; if (c.opts[j] === c.a) b.classList.add('right'); });
        $('result').textContent = text;
        $('result').className = 'result ' + (ok ? 'ok' : 'bad');
        $('nextBtn').hidden = false;
        $('nextBtn').textContent = game.i + 1 < ROUND ? 'Nächschts Tier ➜' : 'Uswertig ➜';
        $('nextBtn').focus({ preventScroll: true });
    }

    function finish() {
        const rec = game.score > best();
        if (rec) store.set('tierRaetsel.best', game.score);
        const t = game.right === ROUND ? 'Tier-Profi! 🦉✨' : game.right >= 7 ? 'Super gmacht! 🐾' : game.right >= 4 ? 'Guet! 🐶' : 'Nomal probiere! 🐌';
        $('overTitle').textContent = rec && game.score > 0 ? `${t} Neue Rekord!` : t;
        $('overScore').textContent = `${fmt(game.score)} Pünkt`;
        $('overText').textContent = `${game.right} vo ${ROUND} erraate · ` + game.list.map((a, k) => `${a[0]}${game.log[k] ? '' : '✗'}`).join(' ');
        Kit.Scores.show($('overScores'), GAME, game.score, game.right);
        game.cur = null;
        showOverlay($('overOverlay'));
        hud();
    }

    function hud() {
        $('hudScore').textContent = fmt(game ? game.score : 0);
        $('hudRight').textContent = game ? `${game.right}/${Math.max(0, game.i + (game.cur && game.cur.done ? 1 : 0))}` : '0/0';
        $('hudStreak').textContent = game ? game.streak : 0;
        $('hudBest').textContent = fmt(best());
        $('pot').textContent = game && game.cur && !game.cur.done ? `${potential()} Pünkt` : '';
    }

    $('playBtn').addEventListener('click', start);
    $('againBtn').addEventListener('click', start);
    $('nextBtn').addEventListener('click', () => { if (game && game.cur && game.cur.done) next(); });
    document.addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT') return;
        const k = 'abcd'.indexOf(e.key.toLowerCase()), n = '1234'.indexOf(e.key);
        if (game && game.cur && !game.cur.done && (k >= 0 || n >= 0)) guess(k >= 0 ? k : n);
        else if ((e.key === 'Enter' || e.key === ' ') && game && game.cur && game.cur.done) { e.preventDefault(); next(); }
    });

    let last = performance.now();
    function frame(t) {
        const dt = Math.min(0.2, (t - last) / 1000); last = t;
        const c = game && game.cur;
        if (c && !c.done) {
            c.t += dt;
            const step = Math.min(GRIDS.length - 1, Math.floor(c.t / STEP_TIME));
            if (step !== c.step) { c.step = step; drawPixelated(c.img, GRIDS[step]); if (step < GRIDS.length - 1) Sound.note(520 + step * 40, 0, 0.05, 0.03, 'triangle'); }
            const bar = 1 - c.t / ((GRIDS.length - 1) * STEP_TIME + EXTRA_TIME);
            $('timeBar').style.width = `${Math.max(0, bar) * 100}%`;
            if (bar <= 0) { game.streak = 0; reveal(false, `⏰ Zyt um! Es isch ${art(c.a[1])} gsi.`); }
            $('pot').textContent = c.done ? '' : `${potential()} Pünkt`;
        }
        requestAnimationFrame(frame);
    }

    Kit.init();
    $('record').textContent = best() ? `Din Rekord: ${fmt(best())} Pünkt` : '';
    ctx.fillStyle = '#1b2a4a'; ctx.fillRect(0, 0, SIZE, SIZE);
    const demo = renderAnimal('🦊', '#ffe0b2');
    if (demo) drawPixelated(demo, 6);
    hud();
    requestAnimationFrame(frame);
})();
