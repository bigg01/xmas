// Wiehnachts-Suechbild – spot the differences between two Christmas pictures.
// Scenes are lists of items drawn with canvas shapes (T = item types); makeDiffs changes a few uncovered items
// in one of the two copies (colour, removed, mirrored, size, a detail, rotation). Endless: every picture
// has more differences and less time; wrong taps and hints cost seconds, time left becomes bonus points.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const GAME = 'wiehnachts-suechbild';
const W = 400, H = 300;                 // virtual size of one picture
const WRONG_COST = 5, HINT_COST = 10;   // seconds

const sceneTime = level => Math.max(40, 95 - 7 * (level - 1));
const diffCount = level => Math.min(8, 4 + level);

// ---------- seeded random ----------
function rng(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
function shuffle(a, r) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

// ---------- palettes ----------
const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#f4f8ff', '#ec407a', '#6d4c41'];
const WALLS = ['#d7ccc8', '#ffcc80', '#ef9a9a', '#a5d6a7', '#90caf9', '#fff59d', '#ce93d8'];
const ROOFS = ['#8d1f1f', '#37474f', '#1b5e20', '#283593', '#6d4c41'];
const WOODS = ['#8d6e63', '#4e342e', '#c62828', '#1565c0', '#2e7d32', '#ffb300'];
const CATS = ['#ff9800', '#424242', '#bdbdbd', '#8d6e63', '#fafafa'];
const ICING = ['#fffdf5', '#f48fb1', '#4fc3f7', '#ffee58', '#9ccc65', '#e53935'];
const JAMS = ['#c62828', '#f9a825', '#6a1b9a', '#ef6c00', '#2e7d32'];

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const colorDist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
function farColor(cur, pal, r) {
    const ok = pal.filter(c => colorDist(c, cur) > 130);
    return ok.length ? pick(r, ok) : null;
}

// ---------- drawing helpers (unit coordinates) ----------
const TAU = Math.PI * 2;
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function ellipse(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); }
function shade(g, x, y, r) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.05, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.45)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gr; circle(g, x, y, r); g.fill();
}
function starPath(g, R, r, rot = 0, n = 5) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + rot + i * Math.PI / n, q = i % 2 ? r : R;
        g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    g.closePath();
}
function heartPath(g) {
    g.beginPath();
    g.moveTo(0, 0.45);
    g.bezierCurveTo(-0.55, 0.05, -0.55, -0.4, -0.25, -0.42);
    g.bezierCurveTo(-0.1, -0.43, 0, -0.33, 0, -0.22);
    g.bezierCurveTo(0, -0.33, 0.1, -0.43, 0.25, -0.42);
    g.bezierCurveTo(0.55, -0.4, 0.55, 0.05, 0, 0.45);
    g.closePath();
}
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); }

// ---------- item types ----------
// box: [x0, y0, x1, y1] in units of it.s around (it.x, it.y); hit: optional smaller tap area; mods: allowed changes.
const T = {
    ball: {
        box: [-0.5, -0.68, 0.5, 0.5], mods: ['color', 'remove', 'size', 'd'],
        draw(g, it) {
            g.fillStyle = '#c9a227'; g.fillRect(-0.13, -0.68, 0.26, 0.2);
            g.fillStyle = it.c; circle(g, 0, 0, 0.5); g.fill();
            shade(g, 0, 0, 0.5);
            if (it.d) {
                g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 0.1;
                g.beginPath(); g.moveTo(-0.47, -0.05); g.quadraticCurveTo(0, 0.2, 0.47, -0.05); g.stroke();
            }
        },
    },
    star: {
        box: [-0.5, -0.5, 0.5, 0.5], mods: ['color', 'remove', 'size', 'rot'],
        draw(g, it) {
            starPath(g, 0.5, 0.21, it.rot || 0);
            g.fillStyle = it.c; g.fill();
            g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.04; g.stroke();
            g.fillStyle = 'rgba(255,255,255,0.5)'; circle(g, -0.06, -0.08, 0.07); g.fill();
        },
    },
    gift: {
        box: it => [-it.a / 2 - 0.06, -1.25, it.a / 2 + 0.06, 0], mods: ['color', 'c2', 'remove', 'size'],
        draw(g, it) {
            const a = it.a;
            g.fillStyle = it.c; g.fillRect(-a / 2, -0.82, a, 0.82);
            g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0.08, -0.82, a / 2 - 0.08, 0.82);
            g.fillStyle = it.c; g.fillRect(-a / 2 - 0.05, -1, a + 0.1, 0.2);
            g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-a / 2 - 0.05, -1, a + 0.1, 0.2);
            g.fillStyle = it.c2; g.fillRect(-0.07, -1, 0.14, 1); g.fillRect(-a / 2, -0.5, a, 0.12);
            g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.03;
            for (const sx of [-1, 1]) { ellipse(g, sx * 0.14, -1.09, 0.15, 0.09, sx * 0.5); g.fill(); g.stroke(); }
        },
    },
    tree: {
        box: [-0.43, -1, 0.43, 0], mods: ['remove', 'size'],
        draw(g, it) {
            g.fillStyle = '#5d4037'; g.fillRect(-0.06, -0.13, 0.12, 0.13);
            const layers = [[-1, -0.55, 0.25], [-0.8, -0.33, 0.34], [-0.6, -0.1, 0.42]];
            for (const [top, base, hw] of layers) {
                g.fillStyle = it.c; poly(g, [[0, top], [hw, base], [-hw, base]]); g.fill();
                g.fillStyle = 'rgba(0,0,0,0.15)'; poly(g, [[0, top], [hw, base], [0, base]]); g.fill();
                if (it.snow) { g.fillStyle = '#f4f8ff'; poly(g, [[0, top], [hw * 0.35, top + (base - top) * 0.35], [-hw * 0.35, top + (base - top) * 0.35]]); g.fill(); }
            }
        },
    },
    house: {
        box: [-0.6, -1.42, 0.6, 0], mods: ['color', 'c2', 'd'], pal: WALLS, pal2: ROOFS,
        draw(g, it) {
            g.fillStyle = it.c; g.fillRect(-0.45, -0.75, 0.9, 0.75);
            g.fillStyle = '#6d4c41'; g.fillRect(0.18, -1.3, 0.12, 0.4);
            g.fillStyle = it.c2; poly(g, [[-0.58, -0.72], [0, -1.25], [0.58, -0.72]]); g.fill();
            g.strokeStyle = '#f4f8ff'; g.lineWidth = 0.08; g.lineJoin = 'round';
            g.beginPath(); g.moveTo(-0.6, -0.74); g.lineTo(0, -1.28); g.lineTo(0.6, -0.74); g.stroke();
            g.fillStyle = '#f4f8ff'; g.fillRect(0.16, -1.34, 0.16, 0.06);
            g.fillStyle = '#5d4037'; g.fillRect(-0.1, -0.38, 0.2, 0.38);
            for (const wx of [-0.32, 0.16]) {
                if (it.d) { g.fillStyle = 'rgba(255,213,79,0.3)'; circle(g, wx + 0.08, -0.52, 0.15); g.fill(); }
                g.fillStyle = it.d ? '#ffd54f' : '#263238'; g.fillRect(wx, -0.6, 0.16, 0.16);
                g.strokeStyle = '#3e2723'; g.lineWidth = 0.03; g.strokeRect(wx, -0.6, 0.16, 0.16);
                g.beginPath(); g.moveTo(wx + 0.08, -0.6); g.lineTo(wx + 0.08, -0.44); g.moveTo(wx, -0.52); g.lineTo(wx + 0.16, -0.52); g.stroke();
            }
        },
    },
    snowman: {
        box: [-0.32, -1.12, 0.32, 0], mods: ['color', 'd', 'flip', 'remove', 'size'],
        draw(g, it) {
            g.strokeStyle = '#5d4037'; g.lineWidth = 0.03;
            g.beginPath(); g.moveTo(-0.13, -0.55); g.lineTo(-0.3, -0.7); g.moveTo(0.13, -0.55); g.lineTo(0.3, -0.68); g.stroke();
            for (const [y, r] of [[-0.2, 0.2], [-0.52, 0.15], [-0.78, 0.11]]) {
                g.fillStyle = '#f7fbff'; circle(g, 0, y, r); g.fill();
                g.strokeStyle = 'rgba(120,144,170,0.6)'; g.lineWidth = 0.02; g.stroke();
            }
            g.fillStyle = '#212121';
            for (const [x, y] of [[-0.04, -0.81], [0.04, -0.81], [0, -0.5], [0, -0.42], [0, -0.22], [0, -0.13]]) { circle(g, x, y, 0.022); g.fill(); }
            g.fillStyle = '#ff7043'; poly(g, [[0.02, -0.79], [0.18, -0.765], [0.02, -0.74]]); g.fill();
            g.fillStyle = it.c; g.fillRect(-0.13, -0.69, 0.26, 0.06); g.fillRect(0.04, -0.69, 0.07, 0.17);
            if (it.d) {
                g.fillStyle = '#212121'; g.fillRect(-0.14, -0.9, 0.28, 0.035); g.fillRect(-0.085, -1.1, 0.17, 0.21);
                g.fillStyle = '#c62828'; g.fillRect(-0.085, -0.94, 0.17, 0.035);
            }
        },
    },
    candle: {
        box: [-0.14, -1.1, 0.14, 0], mods: ['color', 'd', 'remove', 'size'],
        draw(g, it) {
            if (it.d) {
                const gr = g.createRadialGradient(0, -0.92, 0, 0, -0.92, 0.3);
                gr.addColorStop(0, 'rgba(255,224,130,0.55)'); gr.addColorStop(1, 'rgba(255,224,130,0)');
                g.fillStyle = gr; circle(g, 0, -0.92, 0.3); g.fill();
            }
            g.fillStyle = it.c; g.fillRect(-0.1, -0.8, 0.2, 0.8);
            g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(-0.07, -0.8, 0.05, 0.8);
            g.strokeStyle = '#212121'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(0, -0.8); g.lineTo(0, -0.86); g.stroke();
            if (it.d) {
                g.fillStyle = '#ff9800'; ellipse(g, 0, -0.95, 0.07, 0.14); g.fill();
                g.fillStyle = '#fff59d'; ellipse(g, 0, -0.92, 0.035, 0.07); g.fill();
            }
        },
    },
    stocking: {
        box: [-0.27, -1, 0.5, 0], mods: ['color', 'flip', 'remove'],
        draw(g, it) {
            g.fillStyle = it.c;
            g.beginPath(); g.moveTo(-0.2, -0.82); g.lineTo(0.2, -0.82); g.lineTo(0.2, -0.32);
            g.quadraticCurveTo(0.48, -0.3, 0.47, -0.13); g.quadraticCurveTo(0.45, 0, 0.25, 0); g.lineTo(0, 0);
            g.quadraticCurveTo(-0.2, 0, -0.2, -0.25); g.closePath(); g.fill();
            g.fillStyle = 'rgba(255,255,255,0.85)';
            for (const y of [-0.62, -0.46]) g.fillRect(-0.2, y, 0.4, 0.06);
            g.fillStyle = '#f4f8ff'; g.fillRect(-0.25, -1, 0.5, 0.2);
        },
    },
    bird: {
        box: [-0.6, -0.64, 0.5, 0], mods: ['color', 'flip', 'remove', 'size'],
        draw(g, it) {
            g.fillStyle = '#37474f'; poly(g, [[-0.25, -0.3], [-0.6, -0.4], [-0.57, -0.24]]); g.fill();
            g.fillStyle = '#90a4ae'; ellipse(g, 0, -0.27, 0.32, 0.24); g.fill();
            g.fillStyle = '#455a64'; ellipse(g, -0.08, -0.3, 0.2, 0.12, -0.2); g.fill();
            g.fillStyle = it.c; ellipse(g, 0.12, -0.21, 0.2, 0.17); g.fill();
            g.fillStyle = it.c; circle(g, 0.26, -0.46, 0.16); g.fill();
            g.fillStyle = '#212121'; g.beginPath(); g.arc(0.26, -0.46, 0.165, Math.PI * 1.02, Math.PI * 1.98); g.closePath(); g.fill();
            g.fillStyle = '#212121'; circle(g, 0.33, -0.43, 0.03); g.fill();
            g.fillStyle = '#263238'; poly(g, [[0.4, -0.48], [0.5, -0.43], [0.4, -0.39]]); g.fill();
            g.strokeStyle = '#4e342e'; g.lineWidth = 0.03;
            g.beginPath(); g.moveTo(-0.04, -0.05); g.lineTo(-0.04, 0); g.moveTo(0.07, -0.05); g.lineTo(0.07, 0); g.stroke();
        },
    },
    heart: {
        box: it => [-0.5, it.h ? -1.2 : -0.45, 0.5, 0.47], hit: [-0.5, -0.45, 0.5, 0.47], mods: ['color', 'remove', 'size'], pal: ICING,
        draw(g, it) {
            if (it.h) { g.strokeStyle = '#d7ccc8'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(0, -0.25); g.lineTo(0, -1.2); g.stroke(); }
            heartPath(g); g.fillStyle = '#8d4a24'; g.fill();
            g.save(); g.scale(0.78, 0.78); heartPath(g); g.restore();
            g.strokeStyle = it.c; g.lineWidth = 0.06; g.setLineDash([0.08, 0.05]); g.stroke(); g.setLineDash([]);
            g.fillStyle = it.c; for (const x of [-0.14, 0, 0.14]) { circle(g, x, 0.02, 0.045); g.fill(); }
        },
    },
    cookie: {
        box: [-0.5, -0.5, 0.5, 0.5], mods: ['color', 'd', 'remove', 'size'], pal: JAMS,
        draw(g, it) {
            g.fillStyle = '#f0d9a6'; circle(g, 0, 0, 0.5); g.fill();
            g.strokeStyle = '#c9a46b'; g.lineWidth = 0.05; g.stroke();
            g.fillStyle = it.c;
            if (it.d) { for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * TAU / 3; circle(g, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.09); g.fill(); } }
            else { circle(g, 0, 0, 0.17); g.fill(); }
            g.fillStyle = 'rgba(255,255,255,0.5)'; circle(g, -0.2, -0.22, 0.05); g.fill();
        },
    },
    zimtstern: {
        box: [-0.5, -0.5, 0.5, 0.5], mods: ['color', 'remove', 'size', 'rot'], pal: ICING,
        draw(g, it) {
            starPath(g, 0.5, 0.28, it.rot || 0); g.fillStyle = '#a1683a'; g.fill();
            starPath(g, 0.41, 0.22, it.rot || 0); g.fillStyle = it.c; g.fill();
        },
    },
    moon: {
        box: [-0.02, -0.5, 0.5, 0.5], mods: ['flip', 'size'],
        draw(g) {
            g.beginPath(); g.arc(0, 0, 0.5, -Math.PI / 2, Math.PI / 2, false);
            g.ellipse(0, 0, 0.14, 0.5, 0, Math.PI / 2, -Math.PI / 2, true);
            g.fillStyle = '#fff6c2'; g.fill();
        },
    },
    clock: {
        box: [-0.5, -0.5, 0.5, 0.5], mods: ['color', 'time'], pal: WOODS,
        draw(g, it) {
            g.fillStyle = it.c; circle(g, 0, 0, 0.5); g.fill();
            g.fillStyle = '#fffdf5'; circle(g, 0, 0, 0.4); g.fill();
            g.strokeStyle = '#37474f';
            for (let k = 0; k < 12; k++) {
                const a = k * TAU / 12; g.lineWidth = k % 3 ? 0.025 : 0.05;
                g.beginPath(); g.moveTo(Math.cos(a) * 0.32, Math.sin(a) * 0.32); g.lineTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38); g.stroke();
            }
            g.lineCap = 'round';
            const ha = it.d / 12 * TAU - Math.PI / 2;
            g.lineWidth = 0.07; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ha) * 0.21, Math.sin(ha) * 0.21); g.stroke();
            g.lineWidth = 0.04; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.32); g.stroke();
            g.fillStyle = '#c62828'; circle(g, 0, 0, 0.04); g.fill();
        },
    },
    frame: {
        box: [-0.62, -0.48, 0.62, 0.48], mods: ['color', 'd'], pal: WOODS,
        draw(g, it) {
            g.fillStyle = it.c; g.fillRect(-0.62, -0.48, 1.24, 0.96);
            const gr = g.createLinearGradient(0, -0.38, 0, 0.38);
            gr.addColorStop(0, '#81d4fa'); gr.addColorStop(1, '#e1f5fe');
            g.fillStyle = gr; g.fillRect(-0.52, -0.38, 1.04, 0.76);
            if (it.d) { g.fillStyle = '#ffca28'; circle(g, -0.32, -0.2, 0.08); g.fill(); }
            g.fillStyle = '#78909c'; poly(g, [[-0.42, 0.3], [0.02, -0.3], [0.1, -0.16], [0.52, 0.3]]); g.fill();
            g.fillStyle = '#f4f8ff'; poly(g, [[-0.08, -0.16], [0.02, -0.3], [0.1, -0.16], [0.04, -0.2]]); g.fill();
            g.fillStyle = '#66bb6a'; g.fillRect(-0.52, 0.24, 1.04, 0.14);
        },
    },
    sled: {
        box: [-0.62, -0.45, 0.68, 0], mods: ['color', 'flip', 'remove', 'size'],
        draw(g, it) {
            g.strokeStyle = '#455a64'; g.lineWidth = 0.05; g.lineCap = 'round';
            g.beginPath(); g.moveTo(-0.55, -0.02); g.lineTo(0.45, -0.02); g.quadraticCurveTo(0.68, -0.02, 0.6, -0.2); g.stroke();
            g.beginPath(); g.moveTo(-0.35, -0.02); g.lineTo(-0.35, -0.22); g.moveTo(0.3, -0.02); g.lineTo(0.3, -0.22); g.stroke();
            g.fillStyle = it.c; g.fillRect(-0.52, -0.32, 0.97, 0.12);
            g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(-0.52, -0.23, 0.97, 0.03);
            g.strokeStyle = '#a1887f'; g.lineWidth = 0.025;
            g.beginPath(); g.moveTo(0.45, -0.28); g.quadraticCurveTo(0.6, -0.45, 0.66, -0.3); g.stroke();
        },
    },
    cat: {
        box: [-0.5, -1, 0.3, 0], mods: ['color', 'flip', 'remove', 'size'], pal: CATS,
        draw(g, it) {
            g.strokeStyle = it.c; g.lineWidth = 0.09; g.lineCap = 'round';
            g.beginPath(); g.moveTo(-0.18, -0.06); g.quadraticCurveTo(-0.5, -0.05, -0.42, -0.4); g.stroke();
            g.fillStyle = it.c; ellipse(g, 0, -0.3, 0.26, 0.3); g.fill();
            circle(g, 0, -0.72, 0.2); g.fill();
            poly(g, [[-0.19, -0.78], [-0.15, -1], [-0.03, -0.88]]); g.fill();
            poly(g, [[0.03, -0.88], [0.15, -1], [0.19, -0.78]]); g.fill();
            g.fillStyle = 'rgba(0,0,0,0.12)'; ellipse(g, 0.08, -0.25, 0.12, 0.22); g.fill();
            g.fillStyle = '#c6ff00'; for (const x of [-0.08, 0.08]) { ellipse(g, x, -0.74, 0.04, 0.05); g.fill(); }
            g.fillStyle = '#212121'; for (const x of [-0.08, 0.08]) { ellipse(g, x, -0.74, 0.012, 0.04); g.fill(); }
            g.fillStyle = '#f48fb1'; poly(g, [[-0.03, -0.66], [0.03, -0.66], [0, -0.63]]); g.fill();
        },
    },
    lamp: {
        box: [-0.17, -1.33, 0.17, 0], mods: ['d', 'remove'],
        draw(g, it) {
            if (it.d) {
                const gr = g.createRadialGradient(0, -1.15, 0, 0, -1.15, 0.4);
                gr.addColorStop(0, 'rgba(255,224,130,0.5)'); gr.addColorStop(1, 'rgba(255,224,130,0)');
                g.fillStyle = gr; circle(g, 0, -1.15, 0.4); g.fill();
            }
            g.fillStyle = '#37474f'; g.fillRect(-0.03, -1.05, 0.06, 1.05); g.fillRect(-0.08, -0.05, 0.16, 0.05);
            g.fillStyle = '#263238'; poly(g, [[-0.12, -1.04], [0.12, -1.04], [0.1, -1.26], [-0.1, -1.26]]); g.fill();
            g.fillStyle = it.d ? '#ffe082' : '#546e7a'; poly(g, [[-0.08, -1.07], [0.08, -1.07], [0.07, -1.23], [-0.07, -1.23]]); g.fill();
            g.fillStyle = '#263238'; poly(g, [[-0.15, -1.25], [0, -1.33], [0.15, -1.25]]); g.fill();
        },
    },
    mug: {
        box: [-0.3, -0.8, 0.42, 0], mods: ['color', 'd', 'flip', 'remove'],
        draw(g, it) {
            g.strokeStyle = it.c; g.lineWidth = 0.08;
            g.beginPath(); g.arc(0.24, -0.23, 0.11, -Math.PI / 2, Math.PI / 2); g.stroke();
            g.fillStyle = it.c; g.fillRect(-0.22, -0.45, 0.44, 0.45);
            g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(-0.22, -0.3, 0.44, 0.06);
            g.fillStyle = '#6d1b1b'; ellipse(g, 0, -0.45, 0.22, 0.05); g.fill();
            if (it.d) {
                g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.04;
                for (const x of [-0.08, 0.08]) { g.beginPath(); g.moveTo(x, -0.52); g.bezierCurveTo(x - 0.08, -0.6, x + 0.08, -0.68, x, -0.78); g.stroke(); }
            }
        },
    },
    stall: {
        box: [-0.56, -1.05, 0.56, 0], hit: [-0.56, -1.05, 0.56, -0.75], mods: ['color'], noOcc: true,
        draw(g, it) {
            g.fillStyle = 'rgba(40,24,20,0.75)'; g.fillRect(-0.45, -0.85, 0.9, 0.5);
            g.fillStyle = '#5d4037'; g.fillRect(-0.49, -0.9, 0.05, 0.9); g.fillRect(0.44, -0.9, 0.05, 0.9);
            g.fillStyle = '#8d6e63'; g.fillRect(-0.52, -0.4, 1.04, 0.4);
            g.fillStyle = '#a1887f'; g.fillRect(-0.55, -0.43, 1.1, 0.06);
            const n = 8, w = 1.1 / n;
            for (let k = 0; k < n; k++) {
                g.fillStyle = k % 2 ? '#fafafa' : it.c;
                g.fillRect(-0.55 + k * w, -1.02, w, 0.2);
                g.beginPath(); g.arc(-0.55 + (k + 0.5) * w, -0.82, w / 2, 0, Math.PI); g.fill();
            }
            g.fillStyle = '#f4f8ff'; g.fillRect(-0.57, -1.05, 1.14, 0.045);
        },
    },
    flake: {
        box: [-0.5, -0.5, 0.5, 0.5], mods: ['remove', 'size'],
        draw(g, it) {
            g.strokeStyle = it.c; g.lineWidth = 0.08; g.lineCap = 'round';
            for (let k = 0; k < 6; k++) {
                const a = k * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
                g.beginPath(); g.moveTo(0, 0); g.lineTo(c * 0.48, s * 0.48);
                for (const [d, b] of [[0.28, 0.14]]) {
                    const px = c * d, py = s * d;
                    g.moveTo(px, py); g.lineTo(px + Math.cos(a + 0.8) * b, py + Math.sin(a + 0.8) * b);
                    g.moveTo(px, py); g.lineTo(px + Math.cos(a - 0.8) * b, py + Math.sin(a - 0.8) * b);
                }
                g.stroke();
            }
        },
    },
};

const I = (t, x, y, s, p = {}) => ({ t, x, y, s, ...p });

function rawBox(it, key) {
    const t = T[it.t];
    const src = (key === 'hit' && t.hit) || t.box;
    const b = typeof src === 'function' ? src(it) : src;
    const x0 = it.f ? -b[2] : b[0], x1 = it.f ? -b[0] : b[2];
    return [it.x + x0 * it.s, it.y + b[1] * it.s, it.x + x1 * it.s, it.y + b[3] * it.s];
}
const boxOf = it => rawBox(it, 'box');
const hitOf = it => rawBox(it, 'hit');
const overlap = (a, b, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

function drawItem(g, it) {
    if (it.hidden) return;
    g.save();
    g.translate(it.x, it.y);
    g.scale(it.f ? -it.s : it.s, it.s);
    T[it.t].draw(g, it);
    g.restore();
}

// place an item only where it touches no other item; returns true if placed
function placeFree(items, r, make, tries = 40) {
    for (let k = 0; k < tries; k++) {
        const it = make();
        const b = boxOf(it);
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2) continue;
        if (items.some(o => overlap(b, boxOf(o), 4))) continue;
        items.push(it);
        return true;
    }
    return false;
}

// ---------- scenes ----------
function genStube(r) {
    const flakes = Array.from({ length: 16 }, () => [214 + r() * 82, 40 + r() * 92, 0.7 + r() * 1.3]);
    const items = [I('tree', 100, 226, 190, { c: '#2e7d32', fixed: true })];
    const balls = [];
    for (let k = 0; k < 400 && balls.length < 9; k++) {
        const y = 66 + r() * 128, u = (y - 226) / 190, hw = 0.42 * (u + 1) / 0.9 * 190 * 0.62;
        const x = 100 + (r() * 2 - 1) * hw;
        if (balls.some(([bx, by]) => Math.hypot(bx - x, by - y) < 21)) continue;
        balls.push([x, y]);
    }
    for (const [x, y] of balls) items.push(I('ball', x, y, 12 + r() * 4, { c: pick(r, COLORS), d: r() < 0.3 }));
    items.push(I('star', 100, 38, 30, { c: '#ffd54f' }));
    let cx = 20;
    for (let k = 0; k < 4; k++) {
        const a = 0.8 + r() * 0.6, s = 26 + r() * 14, w = a * s;
        if (cx + w > 205) break;
        const c = pick(r, COLORS);
        items.push(I('gift', cx + w / 2 + 3, 262 + r() * 8, s, { a, c, c2: farColor(c, COLORS, r) || '#fdd835' }));
        cx += w + 10 + r() * 6;
    }
    items.push(I('moon', 232 + r() * 14, 62, 26, { f: r() < 0.3 }));
    items.push(I('bird', 268 + r() * 18, 139, 26, { c: '#e53935', f: r() < 0.5 }));
    items.push(I('frame', 255, 180, 52, { c: pick(r, WOODS), d: r() < 0.5 }));
    items.push(I('clock', 357, 62, 42, { c: pick(r, WOODS), d: Math.floor(r() * 12) }));
    items.push(I('candle', 318, 120, 32, { c: pick(r, COLORS), d: r() < 0.7 }));
    items.push(I('candle', 392, 120, 32, { c: pick(r, COLORS), d: r() < 0.7 }));
    items.push(I('stocking', 330, 166, 36, { c: pick(r, COLORS) }));
    items.push(I('stocking', 362, 166, 36, { c: pick(r, COLORS) }));
    items.push(I('cat', 300, 268, 42, { c: pick(r, CATS), f: r() < 0.5 }));
    return { name: 'D Stube', items, bg: g => bgStube(g, flakes) };
}

function bgStube(g, flakes) {
    g.fillStyle = '#7a1d22'; g.fillRect(0, 0, W, 216);
    g.fillStyle = 'rgba(255,255,255,0.045)'; for (let x = 0; x < W; x += 22) g.fillRect(x, 0, 11, 216);
    windowPane(g, 212, 38, 86, 100, flakes);
    // fireplace
    g.fillStyle = '#8d3b2a'; g.fillRect(316, 128, 78, 88);
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1;
    for (let y = 128, row = 0; y < 216; y += 9, row++) {
        g.beginPath(); g.moveTo(316, y); g.lineTo(394, y);
        for (let x = 316 + (row % 2) * 9; x < 394; x += 18) { g.moveTo(x, y); g.lineTo(x, y + 9); }
        g.stroke();
    }
    g.fillStyle = '#1a0d08'; g.beginPath(); g.moveTo(333, 216); g.lineTo(333, 174); g.arc(355, 174, 22, Math.PI, 0); g.lineTo(377, 216); g.closePath(); g.fill();
    g.fillStyle = '#5d4037'; g.fillRect(338, 206, 34, 6);
    g.fillStyle = '#ff6f00'; poly(g, [[340, 207], [346, 186], [352, 198], [356, 180], [362, 197], [368, 188], [370, 207]]); g.fill();
    g.fillStyle = '#ffd54f'; poly(g, [[347, 207], [351, 195], [355, 201], [358, 190], [362, 207]]); g.fill();
    g.fillStyle = '#5d4037'; g.fillRect(308, 120, 92, 10);
    // floor and rug
    g.fillStyle = '#4e2a14'; g.fillRect(0, 210, W, 6);
    g.fillStyle = '#8a5a34'; g.fillRect(0, 216, W, 84);
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1;
    [236, 258, 282].forEach((y, i) => {
        g.beginPath(); g.moveTo(0, y); g.lineTo(W, y);
        for (let x = (i * 37) % 90; x < W; x += 90) { g.moveTo(x, y - (i ? 22 : 20)); g.lineTo(x, y); }
        g.stroke();
    });
    g.fillStyle = '#1b5e20'; ellipse(g, 300, 266, 74, 22); g.fill();
    g.strokeStyle = '#ffd54f'; g.lineWidth = 2; ellipse(g, 300, 266, 65, 18); g.stroke();
}

function windowPane(g, x, y, w, h, flakes) {
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#0d1b4a'); gr.addColorStop(1, '#3d5a9e');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [fx, fy, fr] of flakes) { circle(g, fx, fy, fr); g.fill(); }
    g.fillStyle = '#e3f2fd'; g.beginPath(); g.moveTo(x, y + h); g.quadraticCurveTo(x + w * 0.3, y + h - 12, x + w * 0.65, y + h - 6);
    g.quadraticCurveTo(x + w * 0.85, y + h - 10, x + w, y + h - 4); g.lineTo(x + w, y + h); g.closePath(); g.fill();
    g.strokeStyle = '#efebe9'; g.lineWidth = 6; g.strokeRect(x - 3, y - 3, w + 6, h + 6);
    g.lineWidth = 3; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
    g.fillStyle = '#d7ccc8'; g.fillRect(x - 9, y + h, w + 18, 7);
}

function genDorf(r) {
    const stars = Array.from({ length: 50 }, () => [r() * W, r() * 165, 0.4 + r() * 1.1, 0.4 + r() * 0.6]);
    const items = [];
    items.push(I('moon', 40 + r() * 35, 48 + r() * 14, 50, { f: r() < 0.3 }));
    items.push(I('tree', 40, 200, 64, { c: '#1b5e20', snow: true }));
    items.push(I('tree', 95, 206, 48, { c: '#2e7d32', snow: true }));
    items.push(I('tree', 372, 222, 76, { c: '#1b5e20', snow: true }));
    const walls = shuffle(WALLS.slice(), r), roofs = shuffle(ROOFS.slice(), r);
    [148, 232, 316].forEach((x, k) => items.push(I('house', x, 208 + r() * 6, 62 + r() * 8, { c: walls[k], c2: roofs[k], d: r() < 0.6 })));
    items.push(I('lamp', 25, 285, 60, { d: r() < 0.7 }));
    items.push(I('snowman', 118, 272, 58, { c: pick(r, COLORS), d: r() < 0.7, f: r() < 0.5 }));
    items.push(I('sled', 207, 287, 44, { c: pick(r, COLORS), f: r() < 0.5 }));
    if (r() < 0.6) items.push(I('snowman', 290, 282, 40, { c: pick(r, COLORS), d: r() < 0.5, f: r() < 0.5 }));
    items.push(I('tree', 348, 290, 60, { c: '#2e7d32', snow: true }));
    for (let k = 0; k < 5; k++) placeFree(items, r, () => I('flake', 100 + r() * 290, 14 + r() * 95, 10 + r() * 5, { c: '#e3f2fd' }));
    for (let k = 0; k < 3; k++) placeFree(items, r, () => I('star', 100 + r() * 290, 14 + r() * 95, 12 + r() * 5, { c: '#ffd54f' }));
    return { name: 'Ds Dorf', items, bg: g => bgDorf(g, stars) };
}

function bgDorf(g, stars) {
    const gr = g.createLinearGradient(0, 0, 0, 230);
    gr.addColorStop(0, '#0a1538'); gr.addColorStop(1, '#2f4a86');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (const [x, y, rr, a] of stars) { g.fillStyle = `rgba(255,255,255,${a})`; circle(g, x, y, rr); g.fill(); }
    g.fillStyle = '#41598f';
    poly(g, [[0, 200], [0, 165], [60, 135], [110, 172], [170, 108], [215, 160], [280, 128], [340, 168], [400, 148], [400, 200]]); g.fill();
    g.fillStyle = '#e8eef8';
    for (const [px, py] of [[60, 135], [170, 108], [280, 128]]) { poly(g, [[px, py], [px + 12, py + 12], [px + 4, py + 9], [px - 3, py + 14], [px - 11, py + 10]]); g.fill(); }
    g.fillStyle = '#c5d3ea';
    g.beginPath(); g.moveTo(0, 200); g.bezierCurveTo(90, 172, 170, 196, 250, 186); g.bezierCurveTo(320, 177, 370, 190, 400, 182);
    g.lineTo(400, H); g.lineTo(0, H); g.closePath(); g.fill();
    g.fillStyle = '#eef4fb';
    g.beginPath(); g.moveTo(0, 232); g.quadraticCurveTo(120, 208, 230, 228); g.quadraticCurveTo(320, 246, 400, 226);
    g.lineTo(400, H); g.lineTo(0, H); g.closePath(); g.fill();
}

function genMaert(r) {
    const sil = [];
    for (let x = -10; x < W; ) { const w = 30 + r() * 40; sil.push([x, w, 40 + r() * 70, r() < 0.5]); x += w - 4; }
    const items = [];
    for (let k = 0; k < 9; k++) {
        const t = (k + 0.5) / 9;
        items.push(I('ball', 400 * t, 20 + 80 * t * (1 - t) + 7, 10, { c: pick(r, COLORS) }));
    }
    const roofsC = shuffle(['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00'], r);
    const xs = [72, 200, 328];
    xs.forEach((x, k) => items.push(I('stall', x, 240, 112, { c: roofsC[k] })));
    const goods = [
        x => I('candle', x, 193, 26, { c: pick(r, COLORS), d: r() < 0.7 }),
        x => I('mug', x, 193, 28, { c: pick(r, COLORS), d: r() < 0.6, f: r() < 0.5 }),
        x => I('cookie', x, 184, 18, { c: pick(r, JAMS), d: r() < 0.4 }),
        x => I('zimtstern', x, 183, 20, { c: pick(r, ICING) }),
        x => { const c = pick(r, COLORS); return I('gift', x, 193, 22, { a: 0.9, c, c2: farColor(c, COLORS, r) || '#fdd835' }); },
    ];
    for (const x of xs) {
        for (const dx of [-42, 42]) { const s = 20 + r() * 4; items.push(I('heart', x + dx, 150 + 1.2 * s, s, { h: true, c: pick(r, ICING) })); }
        for (const dx of [-13, 15]) items.push(pick(r, goods)(x + dx));
    }
    items.push(I('bird', pick(r, xs) + (r() * 50 - 25), 123, 24, { c: '#e53935', f: r() < 0.5 }));
    for (let k = 0; k < 3; k++) placeFree(items, r, () => I('flake', 20 + r() * 360, 72 + r() * 34, 11 + r() * 4, { c: '#e3f2fd' }));
    return { name: 'De Wiehnachtsmärt', items, bg: g => bgMaert(g, sil) };
}

function bgMaert(g, sil) {
    const gr = g.createLinearGradient(0, 0, 0, 236);
    gr.addColorStop(0, '#160c38'); gr.addColorStop(1, '#5a2a6a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#24164a';
    for (const [x, w, h, peak] of sil) {
        g.fillRect(x, 236 - h, w, h);
        if (peak) { poly(g, [[x - 2, 236 - h], [x + w / 2, 236 - h - w * 0.5], [x + w + 2, 236 - h]]); g.fill(); }
    }
    g.fillStyle = 'rgba(255,213,79,0.35)';
    sil.forEach(([x, w, h], i) => { if (i % 2) g.fillRect(x + w / 2 - 3, 236 - h + 14, 6, 8); });
    g.fillStyle = '#4a4352'; g.fillRect(0, 236, W, 64);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    for (let y = 244, row = 0; y < H; y += 12, row++) for (let x = (row % 2) * 10; x < W; x += 20) { ellipse(g, x, y, 8, 4); g.fill(); }
    g.strokeStyle = '#1b5e20'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 20); g.quadraticCurveTo(200, 60, 400, 20); g.stroke();
}

function genBack(r) {
    const flakes = Array.from({ length: 14 }, () => [20 + r() * 86, 24 + r() * 84, 0.7 + r() * 1.2]);
    const items = [];
    items.push(I('moon', 38 + r() * 10, 48, 24, { f: r() < 0.3 }));
    items.push(I('bird', 82 + r() * 12, 111, 26, { c: '#e53935', f: r() < 0.5 }));
    items.push(I('clock', 300, 58, 46, { c: pick(r, WOODS), d: Math.floor(r() * 12) }));
    items.push(I('frame', 368, 60, 40, { c: pick(r, WOODS), d: r() < 0.5 }));
    items.push(I('mug', 170, 125, 34, { c: pick(r, COLORS), d: r() < 0.6, f: r() < 0.5 }));
    const gc = pick(r, COLORS);
    items.push(I('gift', 215, 125, 30, { a: 1, c: gc, c2: farColor(gc, COLORS, r) || '#fdd835' }));
    items.push(I('candle', 255, 125, 32, { c: pick(r, COLORS), d: r() < 0.7 }));
    items.push(I('snowman', 300, 125, 36, { c: pick(r, COLORS), d: r() < 0.6, f: r() < 0.5 }));
    items.push(I('cat', 360, 125, 40, { c: pick(r, CATS), f: r() < 0.5 }));
    for (const x0 of [42, 232]) for (const y of [228, 268]) for (let c = 0; c < 4; c++) {
        const x = x0 + c * 42, s = 24 + r() * 4, k = r();
        if (k < 0.34) items.push(I('heart', x, y, s, { c: pick(r, ICING) }));
        else if (k < 0.67) items.push(I('cookie', x, y, s, { c: pick(r, JAMS), d: r() < 0.4 }));
        else items.push(I('zimtstern', x, y, s, { c: pick(r, ICING), rot: r() < 0.25 ? Math.PI / 5 : 0 }));
    }
    return { name: 'D Bachstube', items, bg: g => bgBack(g, flakes) };
}

function bgBack(g, flakes) {
    g.fillStyle = '#e8f1f8'; g.fillRect(0, 0, W, 190);
    g.strokeStyle = 'rgba(120,160,200,0.35)'; g.lineWidth = 1; g.beginPath();
    for (let x = 0; x <= W; x += 20) { g.moveTo(x, 0); g.lineTo(x, 190); }
    for (let y = 0; y <= 190; y += 20) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    windowPane(g, 20, 24, 86, 84, flakes);
    g.fillStyle = '#8d6e63'; g.fillRect(148, 125, 248, 7);
    g.fillStyle = '#6d4c41'; g.fillRect(162, 132, 5, 12); g.fillRect(376, 132, 5, 12);
    g.fillStyle = '#b08968'; g.fillRect(0, 188, W, 112);
    g.fillStyle = '#7f5539'; g.fillRect(0, 186, W, 6);
    g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 1;
    for (let y = 200; y < H; y += 14) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(120, y + 4, 260, y - 4, W, y + 2); g.stroke(); }
    for (const tx of [16, 206]) {
        g.fillStyle = '#78909c'; g.fillRect(tx, 202, 178, 92);
        g.fillStyle = '#b0bec5'; g.fillRect(tx + 5, 207, 168, 82);
    }
}

const THEMES = [genStube, genDorf, genMaert, genBack];

// ---------- differences ----------
function applyMod(it, m, r) {
    const t = T[it.t];
    switch (m) {
        case 'color': { const c = farColor(it.c, t.pal || COLORS, r); if (!c) return false; it.c = c; return true; }
        case 'c2': { const c = farColor(it.c2, t.pal2 || COLORS, r); if (!c) return false; it.c2 = c; return true; }
        case 'd': it.d = !it.d; return true;
        case 'time': it.d = (it.d + 3 + Math.floor(r() * 6)) % 12; return true;
        case 'flip': it.f = !it.f; return true;
        case 'size': it.s *= r() < 0.5 ? 0.7 : 1.32; return true;
        case 'rot': it.rot = (it.rot || 0) + Math.PI / 5; return true;
        case 'remove': it.hidden = true; return true;
    }
    return false;
}

function makeDiffs(items, n, r, level) {
    const A = items.map(it => ({ ...it })), B = items.map(it => ({ ...it }));
    const coveredBy = (b, i) => items.some((o, j) => j > i && overlap(b, boxOf(o), 1));
    const cands = items.map((_, i) => i).filter(i => !items[i].fixed && T[items[i].t].mods && (T[items[i].t].noOcc || !coveredBy(boxOf(items[i]), i)));
    // early pictures prefer big items, later ones small ones
    const exp = Math.max(-0.3, 0.7 - 0.25 * (level - 1));
    const diffs = [];
    while (diffs.length < n && cands.length) {
        const w = cands.map(i => { const b = hitOf(items[i]); return Math.pow(Math.max(60, (b[2] - b[0]) * (b[3] - b[1])), exp); });
        let s = w.reduce((a, b) => a + b, 0) * r(), k = 0;
        while (k < w.length - 1 && (s -= w[k]) > 0) k++;
        const i = cands.splice(k, 1)[0];
        for (const m of shuffle(T[items[i].t].mods.slice(), r)) {
            const side = r() < 0.5 ? A : B, before = side[i];
            side[i] = { ...before };
            if (!applyMod(side[i], m, r)) { side[i] = before; continue; }
            const a = hitOf(A[i]), b = hitOf(B[i]);
            const u = [Math.min(a[0], b[0]) - 5, Math.min(a[1], b[1]) - 5, Math.max(a[2], b[2]) + 5, Math.max(a[3], b[3]) + 5];
            for (const [lo, hi] of [[0, 2], [1, 3]]) {
                const grow = Math.max(0, 26 - (u[hi] - u[lo])) / 2;
                u[lo] -= grow; u[hi] += grow;
            }
            let bad = diffs.some(d => overlap(d.box, u, 4));
            if (!bad && m === 'size' && !T[items[i].t].noOcc) bad = coveredBy(boxOf(side[i]), i);
            if (bad) { side[i] = before; continue; }
            diffs.push({ box: u, cx: (u[0] + u[2]) / 2, cy: (u[1] + u[3]) / 2, rx: (u[2] - u[0]) / 2, ry: (u[3] - u[1]) / 2, found: false, at: 0 });
            break;
        }
    }
    return { A, B, diffs };
}

// ---------- game state ----------
const game = {
    state: 'title', level: 1, score: 0, time: 0, total: 0, foundAll: 0,
    scene: null, A: null, B: null, diffs: [], hint: -1, hintUsed: false,
    marks: [], clock: 0, themeStart: 0, seed: 0, lockUntil: 0, lastBeep: 0,
};
let view = { scale: 1, k: 1 };
const sides = [
    { cv: $('picA'), cache: document.createElement('canvas'), key: 'A' },
    { cv: $('picB'), cache: document.createElement('canvas'), key: 'B' },
];
const best = () => store.get('suechbild.best', 0);

function buildScene() {
    const r = rng(game.seed + game.level * 7919);
    const sc = THEMES[(game.themeStart + game.level - 1) % THEMES.length](r);
    const { A, B, diffs } = makeDiffs(sc.items, diffCount(game.level), r, game.level);
    Object.assign(game, { scene: sc, A, B, diffs, hint: -1, hintUsed: false, marks: [], time: sceneTime(game.level), total: sceneTime(game.level) });
    renderCaches();
    hud();
}

function renderCaches() {
    if (!game.scene) return;
    for (const s of sides) {
        const g = s.cache.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, s.cache.width, s.cache.height);
        g.setTransform(view.k, 0, 0, view.k, 0, 0);
        g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
        game.scene.bg(g);
        for (const it of game[s.key]) drawItem(g, it);
        g.restore();
    }
}

function layout() {
    const st = $('stage').getBoundingClientRect();
    const gap = 16, m = 12;
    const sr = Math.min((st.width - gap - m * 2) / (2 * W), (st.height - m * 2) / H);
    const sc = Math.min((st.width - m * 2) / W, (st.height - gap - m * 2) / (2 * H));
    const row = sr >= sc;
    const scale = Math.max(0.3, row ? sr : sc);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    $('pics').style.flexDirection = row ? 'row' : 'column';
    for (const s of sides) {
        s.cv.style.width = Math.round(W * scale) + 'px';
        s.cv.style.height = Math.round(H * scale) + 'px';
        s.cv.width = s.cache.width = Math.round(W * scale * dpr);
        s.cv.height = s.cache.height = Math.round(H * scale * dpr);
    }
    view = { scale, k: scale * dpr };
    renderCaches();
}

function hud() {
    $('hudLevel').textContent = game.level;
    const t = Math.max(0, Math.ceil(game.time));
    $('hudTime').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    $('hudTime').classList.toggle('low', game.state === 'play' && game.time < 10);
    $('hudFound').textContent = `${game.diffs.filter(d => d.found).length}/${game.diffs.length}`;
    $('hudScore').textContent = fmt(game.score);
    $('hintBtn').disabled = game.state !== 'play' || game.hintUsed;
}

// ---------- input ----------
function tap(side, e) {
    e.preventDefault();
    Sound.unlock();
    if (game.state !== 'play' || game.clock < game.lockUntil) return;
    const rect = side.cv.getBoundingClientRect();
    const x = (e.clientX - rect.left) / view.scale, y = (e.clientY - rect.top) / view.scale;
    const tol = 8 / view.scale;
    const inside = d => x > d.box[0] - tol && x < d.box[2] + tol && y > d.box[1] - tol && y < d.box[3] + tol;
    const hit = game.diffs.find(d => !d.found && inside(d));
    if (hit) {
        hit.found = true; hit.at = game.clock;
        if (game.diffs.indexOf(hit) === game.hint) game.hint = -1;
        game.score += 100 * game.level;
        game.foundAll++;
        Sound.chime([880, 1174.7, 1568]);
        vibrate(25);
        if (game.diffs.every(d => d.found)) clearScene();
    } else if (!game.diffs.some(d => d.found && inside(d))) {
        game.time = Math.max(0, game.time - WRONG_COST);
        game.marks.push({ side: side.key, x, y, at: game.clock });
        game.lockUntil = game.clock + 0.3;
        Sound.note(196, 0, 0.18, 0.12, 'square', 130);
        vibrate([40, 40, 40]);
        flash();
    }
    hud();
}
for (const s of sides) s.cv.addEventListener('pointerdown', e => tap(s, e));

function flash() {
    const el = $('hudTime');
    el.classList.remove('hurt'); void el.offsetWidth; el.classList.add('hurt');
}

function useHint() {
    if (game.state !== 'play' || game.hintUsed) return;
    const open = game.diffs.map((d, i) => i).filter(i => !game.diffs[i].found);
    if (!open.length) return;
    game.hintUsed = true;
    game.hint = open[Math.floor(Math.random() * open.length)];
    game.time = Math.max(1, game.time - HINT_COST);
    Sound.note(660, 0, 0.12, 0.08, 'triangle', 990);
    hud();
}
$('hintBtn').addEventListener('click', useHint);

// ---------- flow ----------
function start() {
    Object.assign(game, { level: 1, score: 0, foundAll: 0, themeStart: Math.floor(Math.random() * THEMES.length), seed: (Math.random() * 2 ** 31) | 0 });
    buildScene();
    game.state = 'play';
    showOverlay(null);
    Sound.jingle();
    hud();
}

function clearScene() {
    game.state = 'clear';
    const bonus = Math.ceil(game.time) * 10;
    game.score += bonus;
    Sound.jingle();
    hud();
    setTimeout(() => {
        $('clearTitle').textContent = `Bild ${game.level} gschafft! ⭐`;
        $('clearText').textContent = `${game.scene.name}: alli ${game.diffs.length} Unterschiid gfunde. Zitbonus: +${fmt(bonus)} Pünkt.`;
        $('nextInfo').textContent = `Nächschts Bild: ${diffCount(game.level + 1)} Unterschiid in ${sceneTime(game.level + 1)} Sekunde.`;
        showOverlay($('clearOverlay'));
    }, 900);
}

function next() {
    if (game.state !== 'clear') return;
    game.level++;
    buildScene();
    game.state = 'play';
    showOverlay(null);
    hud();
}

function timeUp() {
    game.state = 'reveal';
    game.hint = -1;
    Sound.sad();
    vibrate(200);
    hud();
    setTimeout(over, 2200);
}

function over() {
    game.state = 'over';
    const rec = game.score > best();
    if (rec) store.set('suechbild.best', game.score);
    $('overTitle').textContent = rec && game.score > 0 ? 'Neue Rekord! 🏆' : 'D Zit isch um! ⏰';
    $('overScore').textContent = `${fmt(game.score)} Pünkt`;
    const done = game.level - 1;
    $('overText').textContent = `${done ? `${done} ${done === 1 ? 'Bild' : 'Bilder'} gschafft, ` : ''}${game.foundAll} Unterschiid gfunde.`;
    Kit.Scores.show($('overScores'), GAME, game.score, game.level);
    showOverlay($('overOverlay'));
    hud();
}

$('playBtn').addEventListener('click', start);
$('againBtn').addEventListener('click', start);
$('nextBtn').addEventListener('click', next);
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'h' || e.key === 'H') useHint();
    if (e.key === 'Enter' || e.key === ' ') {
        if (game.state === 'clear') { e.preventDefault(); next(); }
        else if (game.state === 'title') { e.preventDefault(); start(); }
    }
});

// ---------- render loop ----------
function drawSide(s) {
    const g = s.cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s.cv.width, s.cv.height);
    if (game.scene) g.drawImage(s.cache, 0, 0);
    g.setTransform(view.k, 0, 0, view.k, 0, 0);
    const now = game.clock;
    game.diffs.forEach((d, i) => {
        if (d.found) {
            const p = Math.min(1, (now - d.at) / 0.3), e = 1 + 0.25 * Math.sin(p * Math.PI);
            g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.85)';
            ellipse(g, d.cx, d.cy, d.rx * e * p + 1, d.ry * e * p + 1); g.stroke();
            g.lineWidth = 2.5; g.strokeStyle = '#00c853'; g.stroke();
        } else if (i === game.hint) {
            const q = 1 + 0.12 * Math.sin(now * 8);
            g.lineWidth = 3; g.strokeStyle = 'rgba(255,213,79,0.95)'; g.setLineDash([6, 5]);
            ellipse(g, d.cx, d.cy, (d.rx + 10) * q, (d.ry + 10) * q); g.stroke(); g.setLineDash([]);
        } else if (game.state === 'reveal' || game.state === 'over') {
            g.lineWidth = 3; g.strokeStyle = `rgba(255,82,82,${0.6 + 0.4 * Math.sin(now * 6)})`; g.setLineDash([5, 4]);
            ellipse(g, d.cx, d.cy, d.rx + 2, d.ry + 2); g.stroke(); g.setLineDash([]);
        }
    });
    for (const m of game.marks) {
        const a = 1 - (now - m.at) / 0.8;
        if (a <= 0 || m.side !== s.key) continue;
        g.strokeStyle = `rgba(255,23,68,${a})`; g.lineWidth = 4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(m.x - 9, m.y - 9); g.lineTo(m.x + 9, m.y + 9); g.moveTo(m.x + 9, m.y - 9); g.lineTo(m.x - 9, m.y + 9); g.stroke();
    }
}

let last = performance.now();
function frame(t) {
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    game.clock += dt;
    if (game.state === 'play') {
        const before = Math.ceil(game.time);
        game.time -= dt;
        const now = Math.ceil(game.time);
        if (now !== before) { if (now <= 5 && now > 0) Sound.note(1046.5, 0, 0.06, 0.05, 'sine'); hud(); }
        if (game.time <= 0) { game.time = 0; timeUp(); }
    }
    game.marks = game.marks.filter(m => game.clock - m.at < 0.8);
    for (const s of sides) drawSide(s);
    requestAnimationFrame(frame);
}

// ---------- boot ----------
function showTitle() {
    game.state = 'title';
    game.themeStart = Math.floor(Math.random() * THEMES.length);
    game.seed = (Math.random() * 2 ** 31) | 0;
    buildScene();
    game.diffs = [];
    const b = best();
    $('record').textContent = b ? `Din Rekord: ${fmt(b)} Pünkt` : '';
    hud();
}

addEventListener('resize', layout);
addEventListener('orientationchange', () => setTimeout(layout, 250));
if (window.ResizeObserver) new ResizeObserver(layout).observe($('stage'));
Kit.init();
showTitle();
layout();
requestAnimationFrame(frame);
