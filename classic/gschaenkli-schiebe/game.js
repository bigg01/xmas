// Gschänkli-Schiebe – push every gift parcel onto a sleigh spot (box-pushing puzzle, original levels).
// Map rows: '#' wall, ' ' floor, '.' sleigh spot, '$' parcel, '*' parcel on spot, '@' Wichtel, '+' Wichtel on spot.
// opt = fewest moves (BFS solver, checked when the levels were made); score per level = 1000 − 20 per move over opt.
'use strict';

const LEVELS = [
    { name: "Eifach schiebe", opt: 3, map: [
        "########",
        "#      #",
        "# @ $ .#",
        "#      #",
        "########",
    ] },
    { name: "Zwöi Päckli", opt: 8, map: [
        "########",
        "#  .   #",
        "# $ #  #",
        "#@ $  .#",
        "########",
    ] },
    { name: "D Stube", opt: 11, map: [
        "#######",
        "#  #  #",
        "#   $+#",
        "##.$ ##",
        "#     #",
        "#######",
    ] },
    { name: "Dreierlei", opt: 13, map: [
        "#######",
        "#.  ..#",
        "# $$$ #",
        "#  @  #",
        "#######",
    ] },
    { name: "De Gang", opt: 14, map: [
        "#########",
        "#   #   #",
        "# $   $ #",
        "#.# @ #.#",
        "#########",
    ] },
    { name: "Schlitte-Garage", opt: 16, map: [
        "#########",
        "#.  #   #",
        "# $$   .#",
        "## # # ##",
        "# @ $ . #",
        "#   #   #",
        "#########",
    ] },
    { name: "Lagerhalle", opt: 17, map: [
        "##########",
        "#.$ $  . #",
        "# $@##   #",
        "# .#  #  #",
        "#.$      #",
        "#  #  #  #",
        "##########",
    ] },
    { name: "Um d Egge", opt: 18, map: [
        "  ######",
        "  #   .#",
        "### $# #",
        "#. @ $ #",
        "# #  ###",
        "#    #",
        "######",
    ] },
    { name: "Im Lager", opt: 20, map: [
        "  ######",
        "  #.$@ #",
        "###. # #",
        "#    $ #",
        "# # #  #",
        "# $  . #",
        "########",
    ] },
    { name: "D Chuchi", opt: 21, map: [
        " #######",
        " # @   #",
        "## # # #",
        "# $..$ #",
        "#  # $##",
        "#  # .#",
        "#######",
    ] },
    { name: "Vierer-Tanz", opt: 26, map: [
        "########",
        "#  ..  #",
        "# $##$ #",
        "#  @   #",
        "# $##$ #",
        "#  ..  #",
        "########",
    ] },
    { name: "Wichtel-Werkstatt", opt: 31, map: [
        " ########",
        " #  .   #",
        "## $##$ #",
        "#.  @   #",
        "# $## $##",
        "#   .  .#",
        "#########",
    ] },
];

const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

function parseLevel(i) {
    const rows = LEVELS[i].map, h = rows.length, w = Math.max(...rows.map(r => r.length));
    const wall = [], goal = [], box = [];
    let px = 0, py = 0;
    rows.forEach((r, y) => [...r.padEnd(w, ' ')].forEach((c, x) => {
        const k = y * w + x;
        wall[k] = c === '#'; goal[k] = '.*+'.includes(c); box[k] = '$*'.includes(c);
        if (c === '@' || c === '+') { px = x; py = y; }
    }));
    // floor = what the Wichtel can reach (so the outside of the room is not drawn)
    const floor = new Array(w * h).fill(false), stack = [py * w + px];
    while (stack.length) {
        const k = stack.pop();
        if (floor[k] || wall[k]) continue;
        floor[k] = true;
        const x = k % w, y = (k / w) | 0;
        if (x > 0) stack.push(k - 1); if (x < w - 1) stack.push(k + 1); if (y > 0) stack.push(k - w); if (y < h - 1) stack.push(k + w);
    }
    return { w, h, wall, goal, box, floor, px, py };
}

if (typeof module !== 'undefined') module.exports = { LEVELS, parseLevel };

if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'gschaenkli-schiebe';
    const cv = $('game'), g = cv.getContext('2d');
    let L = null, idx = 0, moves = 0, pushes = 0, history = [], won = false;
    let anim = null, view = { k: 1, tile: 32, ox: 0, oy: 0, scale: 1 }, facing = 1, queue = [];

    const best = () => store.get('schiebe.best', {});
    const unlocked = () => store.get('schiebe.unlocked', 1);
    const levelScore = m => Math.max(100, 1000 - 20 * Math.max(0, m - LEVELS[idx].opt));
    const totalScore = () => Object.values(best()).reduce((a, b) => a + b, 0);

    function start(i) {
        idx = i; L = parseLevel(i); moves = 0; pushes = 0; history = []; won = false; anim = null; queue = [];
        $('hudLevel').textContent = `${i + 1}/${LEVELS.length}`;
        $('lvlName').textContent = LEVELS[i].name;
        showOverlay(null);
        layout(); hud();
    }

    function hud() {
        $('hudMoves').textContent = moves;
        $('hudPushes').textContent = pushes;
        const left = L ? L.box.filter((b, k) => b && !L.goal[k]).length : 0;
        $('hudLeft').textContent = left;
        $('hudTotal').textContent = fmt(totalScore());
    }

    function move(dir) {
        if (!L || won) return false;
        const [dx, dy] = DIRS[dir];
        if (dx) facing = dx;
        const { w } = L, nx = L.px + dx, ny = L.py + dy, k = ny * w + nx;
        if (L.wall[k] || !L.floor[k]) return false;
        let pushed = false;
        if (L.box[k]) {
            const t = k + dy * w + dx;
            if (L.wall[t] || L.box[t] || !L.floor[t]) { Sound.note(140, 0, 0.06, 0.05, 'square'); return false; }
            history.push({ px: L.px, py: L.py, from: k, to: t, moves, pushes });
            L.box[k] = false; L.box[t] = true; pushes++; pushed = true;
            anim = { box: t, bx: nx, by: ny, t: 0 };
            if (L.goal[t]) Sound.bell(1318.5, 0, 0.2, 0.08); else Sound.note(330, 0, 0.05, 0.05, 'triangle');
        } else {
            history.push({ px: L.px, py: L.py, from: -1, to: -1, moves, pushes });
            anim = { t: 0 };
        }
        anim.px = L.px; anim.py = L.py;
        L.px = nx; L.py = ny; moves++;
        hud();
        if (pushed && L.box.every((b, i) => !b || L.goal[i])) win();
        return true;
    }

    function undo() {
        if (!L || won || !history.length) return;
        const h = history.pop();
        if (h.from >= 0) { L.box[h.to] = false; L.box[h.from] = true; }
        L.px = h.px; L.py = h.py; moves = h.moves; pushes = h.pushes; anim = null; queue = [];
        Sound.note(520, 0, 0.05, 0.04, 'sine', 390);
        hud();
    }

    function win() {
        won = true; queue = [];
        const pts = levelScore(moves), b = best(), prev = b[idx] || 0;
        if (pts > prev) { b[idx] = pts; store.set('schiebe.best', b); }
        if (idx + 1 >= unlocked() && idx + 1 < LEVELS.length) store.set('schiebe.unlocked', idx + 2);
        Sound.jingle(); vibrate([30, 40, 30]);
        setTimeout(() => {
            const opt = LEVELS[idx].opt;
            $('winTitle').textContent = moves <= opt ? 'Perfekt! 🌟' : 'Alli Päckli am Platz! 🎁';
            $('winText').textContent = `${moves} Schritt (bescht mögli: ${opt}) – ${fmt(pts)} Pünkt` + (pts > prev && prev ? ' – neue Level-Rekord!' : '');
            $('winTotal').textContent = `Gsamt (beschti Resultat pro Level): ${fmt(totalScore())} Pünkt`;
            $('nextBtn').hidden = idx + 1 >= LEVELS.length;
            Kit.Scores.show($('winScores'), GAME, totalScore(), Object.keys(best()).length);
            showOverlay($('winOverlay'));
            hud();
        }, 650);
    }

    // walk to a tapped floor cell (no pushing), or push when tapping a neighbouring parcel
    function pathTo(tx, ty) {
        const { w } = L, goal = ty * w + tx, startK = L.py * w + L.px;
        const prev = new Map([[startK, null]]), q = [startK];
        while (q.length) {
            const k = q.shift();
            if (k === goal) break;
            for (const [d, [dx, dy]] of Object.entries(DIRS)) {
                const n = k + dy * w + dx;
                if (prev.has(n) || L.wall[n] || !L.floor[n] || L.box[n]) continue;
                prev.set(n, [k, d]); q.push(n);
            }
        }
        if (!prev.has(goal)) return null;
        const path = [];
        for (let k = goal; prev.get(k); k = prev.get(k)[0]) path.unshift(prev.get(k)[1]);
        return path;
    }
    cv.addEventListener('pointerdown', e => {
        e.preventDefault(); Sound.unlock();
        if (!L || won) return;
        const r = cv.getBoundingClientRect();
        const x = Math.floor(((e.clientX - r.left) * (cv.width / r.width) / view.dpr - view.ox) / view.tile);
        const y = Math.floor(((e.clientY - r.top) * (cv.height / r.height) / view.dpr - view.oy) / view.tile);
        swipe = { x: e.clientX, y: e.clientY, cx: x, cy: y };
    });
    let swipe = null;
    cv.addEventListener('pointerup', e => {
        if (!swipe || !L || won) return;
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        const { cx, cy } = swipe; swipe = null;
        if (Math.hypot(dx, dy) > 24) { queue = [Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')]; return; }
        if (cx < 0 || cy < 0 || cx >= L.w || cy >= L.h) return;
        const k = cy * L.w + cx, md = Math.abs(cx - L.px) + Math.abs(cy - L.py);
        if (md === 1 && L.box[k]) { queue = [cx > L.px ? 'right' : cx < L.px ? 'left' : cy > L.py ? 'down' : 'up']; return; }
        if (L.floor[k] && !L.box[k]) { const p = pathTo(cx, cy); if (p) queue = p; }
    });
    document.addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT') return;
        const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
        if (map[e.key]) { e.preventDefault(); Sound.unlock(); queue = [map[e.key]]; }
        else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') { e.preventDefault(); undo(); }
        else if (e.key === 'r' || e.key === 'R') { if (L && !won) start(idx); }
        else if (e.key === 'Enter' && won && idx + 1 < LEVELS.length) start(idx + 1);
    });
    for (const b of document.querySelectorAll('[data-dir]')) b.addEventListener('pointerdown', e => { e.preventDefault(); Sound.unlock(); queue = [b.dataset.dir]; });
    $('undoBtn').addEventListener('click', undo);
    $('resetBtn').addEventListener('click', () => { if (L) start(idx); });
    $('nextBtn').addEventListener('click', () => start(idx + 1));
    $('replayBtn').addEventListener('click', () => start(idx));
    $('menuBtn').addEventListener('click', showMenu);
    $('levelsBtn').addEventListener('click', showMenu);

    // ---------- drawing ----------
    function layout() {
        if (!L) return;
        const r = $('stage').getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const tile = Math.max(16, Math.floor(Math.min((r.width - 8) / L.w, (r.height - 8) / L.h, 72)));
        cv.style.width = tile * L.w + 'px'; cv.style.height = tile * L.h + 'px';
        cv.width = Math.round(tile * L.w * dpr); cv.height = Math.round(tile * L.h * dpr);
        view = { tile, dpr, ox: 0, oy: 0 };
    }
    function rr(x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
    function drawParcel(x, y, s, onGoal) {
        const p = s * 0.12;
        g.fillStyle = 'rgba(0,0,0,0.25)'; rr(x + p + 2, y + p + 3, s - 2 * p, s - 2 * p, s * 0.08); g.fill();
        g.fillStyle = onGoal ? '#2e7d32' : '#c62828'; rr(x + p, y + p, s - 2 * p, s - 2 * p, s * 0.08); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + p, y + p, s - 2 * p, (s - 2 * p) * 0.3);
        g.fillStyle = '#ffd54f'; g.fillRect(x + s / 2 - s * 0.06, y + p, s * 0.12, s - 2 * p); g.fillRect(x + p, y + s / 2 - s * 0.06, s - 2 * p, s * 0.12);
        g.beginPath(); g.ellipse(x + s / 2 - s * 0.1, y + p + s * 0.02, s * 0.11, s * 0.07, -0.5, 0, 7); g.ellipse(x + s / 2 + s * 0.1, y + p + s * 0.02, s * 0.11, s * 0.07, 0.5, 0, 7); g.fill();
        if (onGoal) { g.strokeStyle = '#69f0ae'; g.lineWidth = Math.max(2, s * 0.05); rr(x + p, y + p, s - 2 * p, s - 2 * p, s * 0.08); g.stroke(); }
    }
    function drawWichtel(x, y, s) {
        const cx = x + s / 2, f = facing;
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(cx, y + s * 0.88, s * 0.25, s * 0.07, 0, 0, 7); g.fill();
        g.fillStyle = '#2e7d32'; rr(cx - s * 0.2, y + s * 0.5, s * 0.4, s * 0.34, s * 0.1); g.fill();
        g.fillStyle = '#4e342e'; g.fillRect(cx - s * 0.17, y + s * 0.8, s * 0.13, s * 0.08); g.fillRect(cx + s * 0.04, y + s * 0.8, s * 0.13, s * 0.08);
        g.fillStyle = '#ffccbc'; g.beginPath(); g.arc(cx, y + s * 0.42, s * 0.15, 0, 7); g.fill();
        g.fillStyle = '#f4f8ff'; g.beginPath(); g.ellipse(cx, y + s * 0.52, s * 0.13, s * 0.08, 0, 0, Math.PI); g.fill();
        g.fillStyle = '#3e2723'; g.beginPath(); g.arc(cx + f * s * 0.06, y + s * 0.4, s * 0.025, 0, 7); g.fill();
        g.fillStyle = '#d32f2f'; g.beginPath(); g.moveTo(cx - s * 0.18, y + s * 0.34); g.lineTo(cx + s * 0.18, y + s * 0.34); g.lineTo(cx - f * s * 0.05, y + s * 0.05); g.closePath(); g.fill();
        g.fillStyle = '#f4f8ff'; g.beginPath(); g.arc(cx - f * s * 0.05, y + s * 0.05, s * 0.05, 0, 7); g.fill();
        g.fillRect(cx - s * 0.19, y + s * 0.32, s * 0.38, s * 0.05);
    }
    function draw(dt) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
        if (!L) return;
        const s = view.tile, { w, h } = L;
        g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const k = y * w + x, X = x * s, Y = y * s;
            if (L.wall[k]) {
                const near = [k - 1, k + 1, k - w, k + w, k - w - 1, k - w + 1, k + w - 1, k + w + 1].some(n => L.floor[n]);
                if (!near) continue;
                g.fillStyle = '#7b8fb5'; g.fillRect(X, Y, s, s);
                g.fillStyle = '#a7b8d8'; g.fillRect(X + 1, Y + 1, s - 2, s * 0.45 - 1); g.fillRect(X + 1, Y + s * 0.5, s * 0.45, s * 0.5 - 1); g.fillRect(X + s * 0.5, Y + s * 0.5, s * 0.5 - 1, s * 0.5 - 1);
                g.fillStyle = '#f4f8ff'; g.fillRect(X, Y, s, s * 0.12);
            } else if (L.floor[k]) {
                g.fillStyle = (x + y) % 2 ? '#a1694a' : '#9a6243'; g.fillRect(X, Y, s, s);
                g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(X, Y + s - 2, s, 2);
                if (L.goal[k]) {
                    g.fillStyle = 'rgba(255,213,79,0.25)'; g.beginPath(); g.arc(X + s / 2, Y + s / 2, s * 0.36, 0, 7); g.fill();
                    g.strokeStyle = '#ffd54f'; g.lineWidth = Math.max(1.5, s * 0.04); g.setLineDash([s * 0.08, s * 0.06]); g.stroke(); g.setLineDash([]);
                    g.fillStyle = '#ffd54f'; g.font = `${s * 0.36}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', X + s / 2, Y + s / 2 + 1);
                }
            }
        }
        const p = anim ? Math.min(1, anim.t / 0.09) : 1;
        if (anim) { anim.t += dt; if (p >= 1) anim = null; }
        for (let k = 0; k < w * h; k++) {
            if (!L.box[k]) continue;
            let x = k % w, y = (k / w) | 0;
            if (anim && anim.box === k) { x = anim.bx + (x - anim.bx) * p; y = anim.by + (y - anim.by) * p; }
            drawParcel(x * s, y * s, s, L.goal[k] && !(anim && anim.box === k && p < 1));
        }
        let px = L.px, py = L.py;
        if (anim && anim.px !== undefined) { px = anim.px + (L.px - anim.px) * p; py = anim.py + (L.py - anim.py) * p; }
        drawWichtel(px * s, py * s, s);
    }

    let last = performance.now();
    function frame(t) {
        const dt = Math.min(0.1, (t - last) / 1000); last = t;
        if (!anim && queue.length) { const d = queue.shift(); if (!move(d)) queue = []; }
        draw(dt);
        requestAnimationFrame(frame);
    }

    function showMenu() {
        const box = $('levelGrid'), b = best();
        box.textContent = '';
        LEVELS.forEach((lv, i) => {
            const btn = document.createElement('button');
            const open = i < unlocked();
            btn.className = 'lvl' + (b[i] ? ' done' : '') + (open ? '' : ' locked');
            btn.disabled = !open;
            btn.innerHTML = `<b>${i + 1}</b><span>${open ? lv.name : '🔒'}</span><small>${b[i] ? fmt(b[i]) + ' P.' : ''}</small>`;
            btn.addEventListener('click', () => start(i));
            box.appendChild(btn);
        });
        $('menuTotal').textContent = `Gsamt-Pünkt: ${fmt(totalScore())} (beschts Resultat pro Level)`;
        showOverlay($('titleOverlay'));
    }

    addEventListener('resize', layout);
    if (window.ResizeObserver) new ResizeObserver(layout).observe($('stage'));
    Kit.init();
    start(Math.min(unlocked(), LEVELS.length) - 1);
    showMenu();
    requestAnimationFrame(frame);
})();
