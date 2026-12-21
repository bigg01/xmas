// Wo isch de Wichtel? – find one wanted Wichtel in a crowded winter scene (drag to pan, pinch/wheel to zoom).
// Every figure is a combination of hat, hat colour, jacket, scarf, beard and extra; the wanted one is unique,
// and on higher levels more look-alikes share most of its traits.
'use strict';

const WORLD_W = 1500, WORLD_H = 950;
const TRAITS = {
    hat: ['zipfel', 'muetze', 'zylinder', 'ohrechappe', 'keine'],
    hatColor: ['#d32f2f', '#388e3c', '#1976d2', '#fbc02d', '#7b1fa2', '#f57c00', '#eceff1'],
    coat: ['#c62828', '#2e7d32', '#1565c0', '#6a1b9a', '#ef6c00', '#5d4037', '#00838f', '#ad1457'],
    scarf: ['#ffeb3b', '#e53935', '#43a047', '#1e88e5', '#ffffff', '#8e24aa', null],
    beard: [true, false],
    extra: ['none', 'paeckli', 'laterne', 'ski', 'sack', 'stern'],
};
const KEYS = Object.keys(TRAITS);
const THEMES = ['maert', 'hang', 'iisbahn', 'dorf'];
const THEME_NAMES = { maert: 'Wiehnachtsmärt', hang: 'Schlittelhang', iisbahn: 'Iisbahn', dorf: 'Dorfplatz' };

function rng(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

function randomLook(r) { const o = {}; for (const k of KEYS) o[k] = pick(r, TRAITS[k]); if (o.hat === 'keine') o.hatColor = null; return o; }
const same = (a, b) => KEYS.every(k => a[k] === b[k]);
const shared = (a, b) => KEYS.filter(k => a[k] === b[k]).length;

// level → crowd, look-alike share, time
function levelSpec(level) {
    return {
        count: Math.min(420, 90 + level * 45),
        alike: Math.min(0.55, 0.12 + level * 0.06),       // share of figures that differ from the target in only 1–2 traits
        time: Math.max(45, 100 - level * 7),
        theme: THEMES[(level - 1) % THEMES.length],
    };
}

function makeScene(seed, level) {
    const r = rng(seed), spec = levelSpec(level);
    const target = randomLook(r);
    if (target.hat === 'keine') { target.hat = 'zipfel'; }
    target.hatColor = target.hatColor || pick(r, TRAITS.hatColor);
    const people = [];
    // spread positions on a jittered grid so figures overlap a little but not completely
    const slots = [];
    const top = 230, cols = Math.ceil(Math.sqrt(spec.count * WORLD_W / (WORLD_H - top))), rows = Math.ceil(spec.count / cols) + 1;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        slots.push({ x: 30 + (x + 0.5) * (WORLD_W - 60) / cols + (r() - 0.5) * (WORLD_W / cols) * 0.8, y: top + (y + 0.5) * (WORLD_H - top - 20) / rows + (r() - 0.5) * ((WORLD_H - top) / rows) * 0.7 });
    }
    for (let k = slots.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [slots[k], slots[j]] = [slots[j], slots[k]]; }
    for (let i = 0; i < spec.count; i++) {
        let look;
        if (r() < spec.alike) {
            // a look-alike: copy the target and change one or two traits
            look = { ...target };
            const n = r() < 0.6 ? 1 : 2;
            const ks = KEYS.slice().sort(() => r() - 0.5).slice(0, n);
            for (const k of ks) { let v; do v = pick(r, TRAITS[k]); while (v === target[k]); look[k] = v; }
            if (look.hat === 'keine') look.hatColor = null; else if (!look.hatColor) look.hatColor = pick(r, TRAITS.hatColor);
        } else look = randomLook(r);
        if (same(look, target)) { i--; continue; }
        people.push({ ...look, x: slots[i].x, y: slots[i].y, s: 0.85 + r() * 0.3, flip: r() < 0.5, skin: pick(r, ['#ffe0bd', '#f1c27d', '#e0ac69', '#c68642', '#8d5524']) });
    }
    // the wanted one takes a random slot among the crowd (not at the very edge)
    const ti = Math.floor(r() * people.length);
    const tp = people[ti];
    const wanted = { ...target, x: Math.min(WORLD_W - 60, Math.max(60, tp.x)), y: Math.min(WORLD_H - 40, Math.max(top + 20, tp.y)), s: 1, flip: r() < 0.5, skin: pick(r, ['#ffe0bd', '#f1c27d', '#e0ac69']), wanted: true };
    people[ti] = wanted;
    people.sort((a, b) => a.y - b.y);
    return { people, target: wanted, spec, seed };
}

if (typeof module !== 'undefined') module.exports = { makeScene, levelSpec, same, shared, KEYS, TRAITS };

// ---------- UI ----------
if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'wichtel-suechi';
    const RES = 2;     // scene is pre-rendered at this resolution

    // ----- drawing a figure (feet at 0,0, about 46 px tall at s = 1)
    function drawFigure(c, p) {
        c.save();
        c.translate(p.x, p.y);
        c.scale(p.s * (p.flip ? -1 : 1), p.s);
        // shadow
        c.fillStyle = 'rgba(0,0,40,0.18)';
        c.beginPath(); c.ellipse(0, 0, 11, 3.5, 0, 0, Math.PI * 2); c.fill();
        // extras behind
        if (p.extra === 'ski') { c.strokeStyle = '#8d6e63'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-9, -2); c.lineTo(-5, -40); c.moveTo(-5, -2); c.lineTo(-1, -40); c.stroke(); }
        if (p.extra === 'sack') { c.fillStyle = '#a1887f'; c.beginPath(); c.ellipse(-10, -20, 8, 10, -0.3, 0, Math.PI * 2); c.fill(); c.fillStyle = '#6d4c41'; c.fillRect(-12, -31, 5, 3); }
        // legs and boots
        c.fillStyle = '#37474f'; c.fillRect(-6, -12, 5, 10); c.fillRect(1, -12, 5, 10);
        c.fillStyle = '#212121'; c.fillRect(-7, -3, 7, 3); c.fillRect(1, -3, 7, 3);
        // coat
        c.fillStyle = p.coat;
        c.beginPath(); c.moveTo(-9, -11); c.lineTo(9, -11); c.lineTo(7, -28); c.lineTo(-7, -28); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(-9, -13, 18, 2.5);
        c.fillStyle = '#212121'; c.fillRect(-8, -19, 16, 2);
        c.fillStyle = '#fdd835'; c.fillRect(-1.5, -19.5, 3, 3);
        // arms
        c.fillStyle = p.coat; c.fillRect(-11, -27, 4, 12); c.fillRect(7, -27, 4, 12);
        c.fillStyle = p.skin; c.beginPath(); c.arc(-9, -14, 2.3, 0, 7); c.arc(9, -14, 2.3, 0, 7); c.fill();
        // head
        c.fillStyle = p.skin; c.beginPath(); c.arc(0, -34, 7, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#263238'; c.beginPath(); c.arc(-2.5, -35, 1.1, 0, 7); c.arc(2.5, -35, 1.1, 0, 7); c.fill();
        c.fillStyle = '#e57373'; c.beginPath(); c.arc(0, -32.5, 1.4, 0, 7); c.fill();
        if (p.beard) { c.fillStyle = '#fafafa'; c.beginPath(); c.moveTo(-6.5, -32); c.quadraticCurveTo(0, -18, 6.5, -32); c.quadraticCurveTo(0, -28, -6.5, -32); c.fill(); }
        // scarf
        if (p.scarf) { c.fillStyle = p.scarf; c.fillRect(-7, -28.5, 14, 3.5); c.fillRect(3, -27, 3.5, 8); }
        // hat
        const hc = p.hatColor;
        if (p.hat === 'zipfel') {
            c.fillStyle = hc; c.beginPath(); c.moveTo(-7.5, -38); c.quadraticCurveTo(-2, -58, 10, -52); c.lineTo(7.5, -38); c.closePath(); c.fill();
            c.fillStyle = '#fff'; c.fillRect(-8, -40, 16, 3.2); c.beginPath(); c.arc(10, -52, 2.6, 0, 7); c.fill();
        } else if (p.hat === 'muetze') {
            c.fillStyle = hc; c.beginPath(); c.arc(0, -39, 7.5, Math.PI, 0); c.fill(); c.fillRect(-7.5, -40, 15, 3);
            c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -47, 2.8, 0, 7); c.fill();
        } else if (p.hat === 'zylinder') {
            c.fillStyle = hc; c.fillRect(-9, -41, 18, 2.5); c.fillRect(-6, -53, 12, 12);
            c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-6, -44, 12, 2.5);
        } else if (p.hat === 'ohrechappe') {
            c.fillStyle = hc; c.beginPath(); c.arc(0, -37, 7.8, Math.PI, 0); c.fill();
            c.fillRect(-8, -37, 3.5, 7); c.fillRect(4.5, -37, 3.5, 7);
        } else {
            c.fillStyle = '#6d4c41'; c.beginPath(); c.arc(0, -37, 7, Math.PI, 0); c.fill();
        }
        // extras in front
        if (p.extra === 'paeckli') { c.fillStyle = '#e53935'; c.fillRect(6, -21, 10, 9); c.fillStyle = '#ffeb3b'; c.fillRect(10, -21, 2, 9); c.fillRect(6, -17.5, 10, 2); }
        if (p.extra === 'laterne') { c.strokeStyle = '#424242'; c.lineWidth = 1; c.beginPath(); c.moveTo(10, -14); c.lineTo(12, -8); c.stroke(); c.fillStyle = '#ffca28'; c.fillRect(9, -8, 7, 8); c.fillStyle = '#424242'; c.fillRect(9, -9, 7, 1.5); }
        if (p.extra === 'stern') { c.fillStyle = '#ffd54f'; star(c, 13, -28, 6); }
        c.restore();
    }
    function star(c, x, y, R) {
        c.beginPath();
        for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? R * 0.45 : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
        c.closePath(); c.fill();
    }

    // ----- background scenery
    function drawBackground(c, theme, seed) {
        const r = rng(seed ^ 0x5eed);
        const sky = c.createLinearGradient(0, 0, 0, 260);
        sky.addColorStop(0, theme === 'iisbahn' ? '#0d1b3d' : '#5c8bd6'); sky.addColorStop(1, theme === 'iisbahn' ? '#2a3f73' : '#cfe3ff');
        c.fillStyle = sky; c.fillRect(0, 0, WORLD_W, 260);
        // mountains
        c.fillStyle = theme === 'iisbahn' ? '#3a4f80' : '#9fb7d9';
        c.beginPath(); c.moveTo(0, 220);
        for (let x = 0; x <= WORLD_W; x += 60) c.lineTo(x, 120 + Math.sin(x * 0.006 + seed) * 40 + r() * 30);
        c.lineTo(WORLD_W, 260); c.lineTo(0, 260); c.fill();
        // snow ground
        const g = c.createLinearGradient(0, 200, 0, WORLD_H);
        g.addColorStop(0, '#f5f9ff'); g.addColorStop(1, '#dde8f5');
        c.fillStyle = g;
        if (theme === 'hang') { c.beginPath(); c.moveTo(0, 190); c.quadraticCurveTo(WORLD_W * 0.5, 160, WORLD_W, 260); c.lineTo(WORLD_W, WORLD_H); c.lineTo(0, WORLD_H); c.fill(); }
        else c.fillRect(0, 210, WORLD_W, WORLD_H);
        if (theme === 'iisbahn') {
            c.fillStyle = '#bfe3f5'; c.beginPath(); c.ellipse(WORLD_W / 2, 600, 620, 300, 0, 0, Math.PI * 2); c.fill();
            c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2;
            for (let k = 0; k < 40; k++) { const x = WORLD_W / 2 + (r() - 0.5) * 1000, y = 600 + (r() - 0.5) * 420; c.beginPath(); c.arc(x, y, 30 + r() * 80, r() * 6, r() * 6 + 1.5); c.stroke(); }
            // string of lights
            for (let x = 0; x < WORLD_W; x += 24) { c.fillStyle = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff'][(x / 24) % 4]; c.beginPath(); c.arc(x, 250 + Math.sin(x / 80) * 12, 4, 0, 7); c.fill(); }
        }
        // houses / stalls along the top
        const n = theme === 'hang' ? 4 : 9;
        for (let k = 0; k < n; k++) {
            const x = 40 + k * (WORLD_W - 80) / n + r() * 30, w = 110 + r() * 40, h = 80 + r() * 50, base = theme === 'hang' ? 200 + k * 12 : 230;
            if (theme === 'maert') {
                c.fillStyle = '#8d6e63'; c.fillRect(x, base - 70, w, 70);
                c.fillStyle = k % 2 ? '#c62828' : '#2e7d32'; c.beginPath(); c.moveTo(x - 10, base - 66); c.lineTo(x + w / 2, base - 105); c.lineTo(x + w + 10, base - 66); c.fill();
                c.fillStyle = '#fff'; c.fillRect(x - 10, base - 70, w + 20, 6);
                c.fillStyle = '#ffe082'; c.fillRect(x + 10, base - 55, w - 20, 25);
                for (let b = 0; b < 5; b++) { c.fillStyle = ['#e53935', '#ffd54f', '#43a047'][b % 3]; c.beginPath(); c.arc(x + 20 + b * (w - 40) / 4, base - 42, 5, 0, 7); c.fill(); }
            } else {
                c.fillStyle = ['#a1887f', '#d7ccc8', '#bcaaa4', '#ffccbc'][k % 4]; c.fillRect(x, base - h, w, h);
                c.fillStyle = '#6d4c41'; c.beginPath(); c.moveTo(x - 12, base - h); c.lineTo(x + w / 2, base - h - 50); c.lineTo(x + w + 12, base - h); c.fill();
                c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 12, base - h); c.lineTo(x + w / 2, base - h - 50); c.lineTo(x + w + 12, base - h); c.lineTo(x + w / 2, base - h - 38); c.fill();
                c.fillStyle = theme === 'iisbahn' ? '#ffd54f' : '#fff59d';
                c.fillRect(x + 15, base - h + 20, 22, 22); c.fillRect(x + w - 37, base - h + 20, 22, 22);
                c.fillStyle = '#5d4037'; c.fillRect(x + w / 2 - 12, base - 38, 24, 38);
            }
        }
        // trees and snowmen scattered in the crowd area
        const trees = theme === 'hang' ? 22 : 12;
        for (let k = 0; k < trees; k++) {
            const x = r() * WORLD_W, y = 260 + r() * (WORLD_H - 300);
            if (theme === 'iisbahn' && Math.hypot((x - WORLD_W / 2) / 620, (y - 600) / 300) < 1) continue;
            c.fillStyle = '#1b5e20';
            for (let t = 0; t < 3; t++) { c.beginPath(); c.moveTo(x - 22 + t * 4, y - 10 - t * 16); c.lineTo(x, y - 40 - t * 16); c.lineTo(x + 22 - t * 4, y - 10 - t * 16); c.fill(); }
            c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 8, y - 66); c.lineTo(x, y - 72); c.lineTo(x + 8, y - 66); c.fill();
            c.fillStyle = '#5d4037'; c.fillRect(x - 3, y - 10, 6, 10);
        }
        // snowflakes in the sky
        c.fillStyle = 'rgba(255,255,255,0.8)';
        for (let k = 0; k < 120; k++) { c.beginPath(); c.arc(r() * WORLD_W, r() * 220, 1 + r() * 2, 0, 7); c.fill(); }
    }

    // ----- state, view
    const cv = $('scene'), ctx = cv.getContext('2d');
    const layer = document.createElement('canvas');
    layer.width = WORLD_W * RES; layer.height = WORLD_H * RES;
    const lctx = layer.getContext('2d');
    const view = { x: 0, y: 0, z: 1, minZ: 1 };
    let W = 0, H = 0, DPR = 1;
    let game = null, scene = null, marks = [], hintCircle = null, foundAnim = 0;

    function resize() {
        const rect = cv.getBoundingClientRect();
        DPR = Math.min(2, window.devicePixelRatio || 1);
        W = rect.width; H = rect.height;
        cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
        view.minZ = Math.max(W / WORLD_W, H / WORLD_H);   // fill the view, pan for the rest
        clampView();
        render();
    }
    function clampView() {
        view.z = Math.max(view.minZ, Math.min(4, view.z));
        const vw = W / view.z, vh = H / view.z;
        view.x = vw >= WORLD_W ? (WORLD_W - vw) / 2 : Math.max(0, Math.min(WORLD_W - vw, view.x));
        view.y = vh >= WORLD_H ? (WORLD_H - vh) / 2 : Math.max(0, Math.min(WORLD_H - vh, view.y));
    }
    function zoomAt(sx, sy, f) {
        const wx = view.x + sx / view.z, wy = view.y + sy / view.z;
        view.z *= f; clampView();
        view.x = wx - sx / view.z; view.y = wy - sy / view.z; clampView();
        render();
    }

    function render() {
        if (!W) return;
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.fillStyle = '#0a1230'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.scale(view.z, view.z);
        ctx.translate(-view.x, -view.y);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(layer, 0, 0, WORLD_W, WORLD_H);
        for (const m of marks) {
            const a = Math.max(0, 1 - m.t / 1.2);
            ctx.strokeStyle = `rgba(255,23,68,${a})`; ctx.lineWidth = 4 / view.z;
            const s = 10 / view.z;
            ctx.beginPath(); ctx.moveTo(m.x - s, m.y - s); ctx.lineTo(m.x + s, m.y + s); ctx.moveTo(m.x + s, m.y - s); ctx.lineTo(m.x - s, m.y + s); ctx.stroke();
        }
        if (hintCircle) {
            ctx.strokeStyle = 'rgba(255,213,79,0.9)'; ctx.lineWidth = 5 / view.z; ctx.setLineDash([14 / view.z, 10 / view.z]);
            ctx.beginPath(); ctx.arc(hintCircle.x, hintCircle.y, hintCircle.r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        }
        if (foundAnim > 0 && scene) {
            const t = scene.target;
            ctx.strokeStyle = '#00e676'; ctx.lineWidth = 5 / view.z;
            ctx.beginPath(); ctx.arc(t.x, t.y - 24, 34 + (1 - foundAnim) * 30, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
    }

    function portrait() {
        const pc = $('wanted'), c = pc.getContext('2d');
        pc.width = pc.height = 120;
        c.fillStyle = '#fff8e1'; c.fillRect(0, 0, 120, 120);
        c.save(); c.translate(60, 104); c.scale(1.7, 1.7);
        drawFigure(c, { ...scene.target, x: 0, y: 0, s: 1, flip: false });
        c.restore();
    }

    function buildScene(level) {
        scene = makeScene((Math.random() * 2 ** 31) | 0, level);
        lctx.setTransform(RES, 0, 0, RES, 0, 0);
        drawBackground(lctx, scene.spec.theme, scene.seed);
        for (const p of scene.people) drawFigure(lctx, p);
        portrait();
        marks = []; hintCircle = null; foundAnim = 0;
        view.z = view.minZ; view.x = WORLD_W / 2; view.y = 0; clampView();
    }

    function startLevel() {
        buildScene(game.level);
        game.time = scene.spec.time; game.hint = false; game.playing = true;
        $('sceneName').textContent = `${THEME_NAMES[scene.spec.theme]} · ${scene.people.length} Figure`;
        showOverlay(null);
        hud(); render();
    }

    function start() {
        game = { level: 1, score: 0, found: 0 };
        $('levelTitle').textContent = 'Bild 1';
        startLevel();
    }

    function tap(sx, sy) {
        if (!game || !game.playing) return;
        const wx = view.x + sx / view.z, wy = view.y + sy / view.z;
        const t = scene.target;
        // hit box around the wanted figure (generous on small zoom)
        const pad = Math.max(6, 10 / view.z);
        if (wx > t.x - 14 - pad && wx < t.x + 14 + pad && wy > t.y - 56 - pad && wy < t.y + 4 + pad) return found();
        marks.push({ x: wx, y: wy, t: 0 });
        game.time = Math.max(0, game.time - 5);
        Sound.note(196, 0, 0.15, 0.08, 'square', 130); vibrate(40);
        flashPenalty('−5 s');
        hud(); render();
    }

    function found() {
        game.playing = false;
        const pts = 300 + game.level * 50 + Math.ceil(game.time) * 5 - (game.hint ? 100 : 0);
        game.score += pts; game.found++;
        foundAnim = 1;
        Sound.jingle(); vibrate([30, 40, 60]);
        // zoom onto the found one
        const t = scene.target;
        view.z = Math.max(view.z, 2); view.x = t.x - W / 2 / view.z; view.y = t.y - 24 - H / 2 / view.z; clampView();
        hud(); render();
        setTimeout(() => {
            $('levelTitle').textContent = `Gfunde! 🎉 +${pts}`;
            $('levelText').textContent = `Bild ${game.level} gschafft. Im nächschte Bild hets meh Lüüt und meh Doppelgänger.`;
            game.level++;
            showOverlay($('levelOverlay'));
        }, 1300);
    }

    function hint() {
        if (!game || !game.playing || game.hint) return;
        game.hint = true;
        game.time = Math.max(1, game.time - 10);
        const t = scene.target, r = 160;
        hintCircle = { x: t.x + (Math.random() - 0.5) * r, y: t.y - 24 + (Math.random() - 0.5) * r, r: r * 1.1 };
        Sound.bell && Sound.bell();
        flashPenalty('−10 s');
        hud(); render();
    }

    function flashPenalty(text) {
        const el = $('penalty');
        el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    }

    function gameOver() {
        game.playing = false;
        const t = scene.target;
        view.z = Math.max(view.minZ, 2); view.x = t.x - W / 2 / view.z; view.y = t.y - 24 - H / 2 / view.z; clampView();
        hintCircle = { x: t.x, y: t.y - 24, r: 40 };
        render();
        const best = store.get('wichtelSuechi.best', 0), rec = game.score > best;
        if (rec) store.set('wichtelSuechi.best', game.score);
        setTimeout(() => {
            $('overTitle').textContent = rec && game.score ? 'Zyt um – neue Rekord! 🏆' : 'Zyt um! ⏰';
            $('overScore').textContent = `${fmt(game.score)} Pünkt`;
            $('overText').textContent = `${game.found} Wichtel gfunde. Do isch er gsi – im gääle Chreis.`;
            Kit.Scores.show($('overScores'), GAME, game.score, game.found);
            showOverlay($('overOverlay'));
        }, 1600);
        hud();
    }

    function hud() {
        $('hudScore').textContent = fmt(game ? game.score : 0);
        $('hudLevel').textContent = game ? game.level : 1;
        $('hudFound').textContent = game ? game.found : 0;
        const t = game ? Math.max(0, game.time || 0) : 0;
        $('hudTime').textContent = `${Math.ceil(t)} s`;
        $('hudTime').classList.toggle('low', t < 10);
        $('hintBtn').disabled = !game || !game.playing || game.hint;
    }

    // ----- input: drag, wheel, pinch, tap
    const pointers = new Map();
    let downAt = null, moved = 0, pinch = null;
    cv.addEventListener('pointerdown', e => {
        cv.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
        if (pointers.size === 1) { downAt = { x: e.offsetX, y: e.offsetY, t: performance.now() }; moved = 0; }
        if (pointers.size === 2) {
            const [a, b] = [...pointers.values()];
            pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z };
            moved = 99;
        }
    });
    cv.addEventListener('pointermove', e => {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
        p.x = e.offsetX; p.y = e.offsetY;
        if (pointers.size === 2 && pinch) {
            const [a, b] = [...pointers.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
            zoomAt(cx, cy, (pinch.z * d / pinch.d) / view.z);
            return;
        }
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 6) { view.x -= dx / view.z; view.y -= dy / view.z; clampView(); render(); }
    });
    const up = e => {
        const had = pointers.has(e.pointerId);
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinch = null;
        if (had && pointers.size === 0 && moved <= 6 && downAt) tap(e.offsetX, e.offsetY);
        if (pointers.size === 0) downAt = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); pinch = null; downAt = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    cv.addEventListener('dblclick', e => zoomAt(e.offsetX, e.offsetY, 2));

    $('zoomIn').addEventListener('click', () => zoomAt(W / 2, H / 2, 1.5));
    $('zoomOut').addEventListener('click', () => zoomAt(W / 2, H / 2, 1 / 1.5));
    $('hintBtn').addEventListener('click', hint);
    $('playBtn').addEventListener('click', start);
    $('againBtn').addEventListener('click', start);
    $('nextBtn').addEventListener('click', startLevel);
    addEventListener('resize', resize);

    let last = performance.now();
    function frame(t) {
        const dt = Math.min(0.1, (t - last) / 1000); last = t;
        let dirty = false;
        if (game && game.playing && !document.hidden) {
            game.time -= dt;
            if (Math.ceil(game.time) !== Math.ceil(game.time + dt)) hud();
            if (game.time <= 0) { game.time = 0; gameOver(); }
        }
        if (marks.length) { marks.forEach(m => m.t += dt); marks = marks.filter(m => m.t < 1.2); dirty = true; }
        if (foundAnim > 0) { foundAnim = Math.max(0, foundAnim - dt); dirty = true; }
        if (dirty) render();
        requestAnimationFrame(frame);
    }

    Kit.init();
    // a scene behind the title screen
    buildScene(1);
    resize();
    $('record').textContent = store.get('wichtelSuechi.best', 0) ? `Din Rekord: ${fmt(store.get('wichtelSuechi.best', 0))} Pünkt` : '';
    hud();
    requestAnimationFrame(frame);
})();
