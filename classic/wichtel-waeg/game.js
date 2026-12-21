// Wichtel-Wäg – guide the Wichtel from the gift box to the Wichtel-Hüsli by handing out jobs.
// Pixel terrain W×H (0 empty, 1 snow, 2 ice rock = can't dig, 3 gingerbread brick), walkers tick at 20 Hz.
// The simulation (everything before "UI") has no DOM access, so it can be tested headless.
'use strict';

const W = 320, H = 180, TICK = 1 / 20;
const SPLAT = 62;              // falls longer than this kill a Wichtel without umbrella
const BRICKS = 15;
const SKILLS = [
    { id: 'block', icon: '✋', name: 'Stopper' },
    { id: 'build', icon: '🧱', name: 'Brüggebauer' },
    { id: 'dig', icon: '⛏️', name: 'Gräber' },
    { id: 'bash', icon: '🪓', name: 'Schufler' },
    { id: 'climb', icon: '🧗', name: 'Chlätterer' },
    { id: 'float', icon: '☂️', name: 'Schirmli' },
];

// Terrain shapes: ['r', x, y, w, h, type] rectangle, ['e', cx, cy, rx, ry, type] ellipse, ['p', [[x,y],...], type] polygon.
// type 0 carves. Entrance: where the Wichtel drop in; exit: feet position in front of the Hüsli door.
const LEVELS = [
    {
        name: 'Ab is Hüsli', tip: 'Die Wichtel laufed eifach gradus. Lueg zue!',
        n: 10, need: 5, rate: 40, time: 120, entrance: [40, 112], exit: [280, 139], skills: {},
        shapes: [['r', 0, 140, 320, 40, 1], ['e', 160, 140, 30, 10, 1], ['e', 230, 141, 14, 5, 1]],
    },
    {
        name: 'Halt, Wichtel!', tip: 'Rechts gaht’s i d Tüüfi. Tipp ✋ und denn uf en Wichtel, dass er d andere zrugg schickt.',
        n: 10, need: 7, rate: 50, time: 120, entrance: [120, 112], exit: [25, 139], skills: { block: 2 },
        shapes: [['r', 0, 140, 200, 40, 1]],
    },
    {
        name: 'Bau e Brugg', tip: 'De 🧱 Brüggebauer leit Lebchueche-Stäge. Fang knapp vor em Rand aa!',
        n: 12, need: 9, rate: 70, time: 150, entrance: [40, 112], exit: [290, 139], skills: { build: 3, block: 1 },
        shapes: [['r', 0, 140, 130, 40, 1], ['r', 154, 140, 166, 40, 1]],
    },
    {
        name: 'Grab abe!', tip: 'S Hüsli isch im Chäller. De ⛏️ Gräber grabt es Loch.',
        n: 10, need: 8, rate: 40, time: 150, entrance: [60, 96], exit: [210, 169], skills: { dig: 2 },
        shapes: [['r', 0, 120, 320, 60, 1], ['r', 130, 146, 120, 24, 0], ['r', 0, 175, 320, 5, 2]],
    },
    {
        name: 'Dur de Bärg', tip: 'De 🪓 Schufler macht en Tunnel dur de Schneebärg.',
        n: 10, need: 8, rate: 40, time: 150, entrance: [40, 112], exit: [290, 139], skills: { bash: 2 },
        shapes: [['r', 0, 140, 320, 40, 1], ['p', [[140, 140], [158, 70], [180, 64], [200, 140]], 1]],
    },
    {
        name: 'Schirmli uf!', tip: 'Z tüüf zum Gumpe! Gib jedem Wichtel es ☂️ Schirmli – au im Flug.',
        n: 10, need: 6, rate: 55, time: 150, entrance: [40, 32], exit: [280, 164], skills: { float: 8 },
        shapes: [['r', 0, 60, 120, 120, 1], ['r', 120, 165, 200, 15, 1], ['e', 200, 166, 20, 4, 1]],
    },
    {
        name: 'D Iiswand', tip: 'Dur Iis cha niemer grabe – aber 🧗 Chlätterer chönd drüber.',
        n: 10, need: 6, rate: 50, time: 150, entrance: [40, 112], exit: [290, 139], skills: { climb: 8 },
        shapes: [['r', 0, 140, 320, 40, 1], ['r', 160, 96, 12, 44, 2], ['r', 156, 140, 20, 40, 2]],
    },
    {
        name: 'Brugg und Bärg', tip: 'Zerscht e Brugg, denn en Tunnel. Und de Stopper hebt d Wichtel zrugg.',
        n: 12, need: 9, rate: 75, time: 180, entrance: [30, 112], exit: [295, 139], skills: { build: 2, bash: 2, block: 1 },
        shapes: [['r', 0, 140, 110, 40, 1], ['r', 134, 140, 186, 40, 1], ['r', 200, 78, 30, 62, 1]],
    },
    {
        name: 'Tüüf abe', tip: 'Under em Schnee isch e grossi Höhli. Grabe – und denn s Schirmli!',
        n: 10, need: 7, rate: 50, time: 180, entrance: [40, 42], exit: [250, 169], skills: { dig: 2, float: 10 },
        shapes: [['r', 0, 70, 320, 30, 1], ['r', 0, 170, 320, 10, 2], ['r', 100, 70, 6, 30, 2]],
    },
    {
        name: 'Wichtel-Meischter', tip: 'Alles zäme: abe, über d Lücke und dur de Bärg.',
        n: 15, need: 10, rate: 60, time: 240, entrance: [30, 36], exit: [305, 119], skills: { block: 2, build: 2, dig: 1, bash: 2, climb: 4, float: 4 },
        shapes: [['r', 0, 64, 90, 116, 1], ['r', 90, 120, 110, 60, 1], ['r', 225, 120, 95, 60, 1], ['r', 260, 70, 20, 50, 1], ['r', 150, 150, 30, 30, 2]],
    },
];

// ---------- terrain ----------
function buildTerrain(level) {
    const t = new Uint8Array(W * H);
    for (const s of level.shapes) {
        if (s[0] === 'r') {
            const [, x0, y0, w, h, type] = s;
            for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++)
                for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) t[y * W + x] = type;
        } else if (s[0] === 'e') {
            const [, cx, cy, rx, ry, type] = s;
            for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(H - 1, Math.ceil(cy + ry)); y++)
                for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(W - 1, Math.ceil(cx + rx)); x++)
                    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) t[y * W + x] = type;
        } else if (s[0] === 'p') {
            const [, pts, type] = s;
            const ys = pts.map(p => p[1]), xs = pts.map(p => p[0]);
            for (let y = Math.max(0, Math.min(...ys)); y <= Math.min(H - 1, Math.max(...ys)); y++)
                for (let x = Math.max(0, Math.min(...xs)); x <= Math.min(W - 1, Math.max(...xs)); x++) {
                    let inside = false;
                    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                        const [xi, yi] = pts[i], [xj, yj] = pts[j];
                        if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < (xj - xi) * (y + 0.5 - yi) / (yj - yi) + xi) inside = !inside;
                    }
                    if (inside) t[y * W + x] = type;
                }
        }
    }
    return t;
}

// ---------- simulation ----------
function createSim(levelIndex) {
    const level = LEVELS[levelIndex];
    const sim = {
        level, index: levelIndex, terrain: buildTerrain(level), walkers: [], released: 0, saved: 0, dead: 0,
        tick: 0, timeLeft: level.time, skills: { ...level.skills }, dirty: true, done: false, events: [],
    };
    return sim;
}

const at = (s, x, y) => (x < 0 || x >= W ? 2 : y < 0 || y >= H ? 0 : s.terrain[y * W + x]);
const solid = (s, x, y) => at(s, x, y) !== 0;
function clear(s, x, y) {
    if (x < 0 || x >= W || y < 0 || y >= H) return false;
    const i = y * W + x, v = s.terrain[i];
    if (v === 0 || v === 2) return false;
    s.terrain[i] = 0; s.dirty = true;
    return true;
}
const alive = w => w.state !== 'gone';
const active = w => alive(w) && w.state !== 'exit' && w.state !== 'splat';

function assign(s, w, skill) {
    if (!w || !active(w) || !s.skills[skill]) return false;
    const onGround = ['walk', 'build', 'dig', 'bash'].includes(w.state);
    if (skill === 'climb') { if (w.climber) return false; w.climber = true; }
    else if (skill === 'float') { if (w.floater) return false; w.floater = true; }
    else if (!onGround || w.state === skill) return false;
    else if (skill === 'block') { w.state = 'block'; }
    else if (skill === 'build') { w.state = 'build'; w.bricks = BRICKS; w.timer = 0; }
    else if (skill === 'dig') { w.state = 'dig'; w.timer = 0; }
    else if (skill === 'bash') { w.state = 'bash'; w.timer = 0; bashColumns(s, w, 1, 5); }
    s.skills[skill]--;
    s.events.push('assign');
    return true;
}

function bashColumns(s, w, from, to) {
    for (let d = from; d <= to; d++) {
        const x = w.x + w.dir * d;
        for (let r = 0; r <= 10; r++) {
            if (at(s, x, w.y - r) === 2) return false;
            clear(s, x, w.y - r);
        }
    }
    return true;
}

function startFall(w) { w.state = 'fall'; w.fall = 0; }

function step(s) {
    if (s.done) return;
    s.tick++;
    s.timeLeft = Math.max(0, s.level.time - s.tick * TICK);
    const L = s.level;
    if (s.released < L.n && s.tick >= 30 && (s.tick - 30) % L.rate === 0) {
        s.walkers.push({ id: s.released, x: L.entrance[0], y: L.entrance[1], dir: 1, state: 'fall', fall: 0, timer: 0, climber: false, floater: false, bricks: 0, anim: 0 });
        s.released++;
    }
    const blockers = s.walkers.filter(w => w.state === 'block');
    for (const w of s.walkers) {
        if (!alive(w)) continue;
        w.anim++;
        switch (w.state) {
            case 'fall': {
                const sp = w.floater && w.fall > 10 ? 1 : 3;
                for (let k = 0; k < sp; k++) {
                    if (solid(s, w.x, w.y + 1)) {
                        if (w.fall > SPLAT && !w.floater) { w.state = 'splat'; w.timer = 16; s.events.push('splat'); }
                        else { w.state = 'walk'; w.fall = 0; }
                        break;
                    }
                    w.y++; w.fall++;
                    if (w.y >= H + 10) { w.state = 'gone'; s.dead++; s.events.push('lost'); break; }
                }
                break;
            }
            case 'walk': walk(s, w, blockers); break;
            case 'block': if (!solid(s, w.x, w.y + 1)) startFall(w); break;
            case 'climb': {
                if (solid(s, w.x, w.y - 10)) { w.dir = -w.dir; w.x += w.dir; startFall(w); break; }
                if (solid(s, w.x + w.dir, w.y)) w.y--;
                else { w.x += w.dir; w.state = 'walk'; }
                break;
            }
            case 'build': {
                if (!solid(s, w.x, w.y + 1)) { startFall(w); break; }
                if (++w.timer % 4) break;
                if (w.bricks <= 0) { w.state = 'walk'; break; }
                if (solid(s, w.x + w.dir, w.y - 1) || solid(s, w.x + w.dir * 2, w.y - 1) || solid(s, w.x + w.dir * 2, w.y - 9)) { w.state = 'walk'; w.dir = -w.dir; break; }
                for (let i = 0; i < 8; i++) {
                    const px = w.x + w.dir * i;
                    if (px >= 0 && px < W && w.y >= 0 && w.y < H && s.terrain[w.y * W + px] === 0) s.terrain[w.y * W + px] = 3;
                }
                s.dirty = true;
                w.bricks--;
                w.x += w.dir * 2; w.y -= 1;
                if (w.bricks <= 3 && w.bricks > 0) s.events.push('brick');
                break;
            }
            case 'dig': {
                if (++w.timer % 3) break;
                if (at(s, w.x, w.y + 1) === 2) { w.state = 'walk'; break; }
                let any = false;
                for (let dx = -4; dx <= 4; dx++) if (clear(s, w.x + dx, w.y + 1)) any = true;
                if (!any) { startFall(w); break; }
                w.y++;
                break;
            }
            case 'bash': {
                if (!solid(s, w.x, w.y + 1)) { startFall(w); break; }
                if (++w.timer % 2) break;
                let ahead = false;
                for (let d = 1; d <= 10 && !ahead; d++) for (let r = 1; r <= 9; r++) if (solid(s, w.x + w.dir * d, w.y - r) && w.x + w.dir * d >= 0 && w.x + w.dir * d < W) { ahead = true; break; }
                if (!ahead) { w.state = 'walk'; break; }
                if (!bashColumns(s, w, 6, 6)) { w.state = 'walk'; w.dir = -w.dir; break; }
                w.x += w.dir;
                break;
            }
            case 'exit': if (--w.timer <= 0) { w.state = 'gone'; s.saved++; s.events.push('saved'); } break;
            case 'splat': if (--w.timer <= 0) { w.state = 'gone'; s.dead++; } break;
        }
        if (w.state !== 'exit' && w.state !== 'gone' && w.state !== 'splat' && Math.abs(w.x - L.exit[0]) <= 3 && w.y >= L.exit[1] - 6 && w.y <= L.exit[1] + 1 && w.state !== 'fall') {
            w.state = 'exit'; w.timer = 12;
        }
    }
    const busy = s.walkers.some(w => alive(w) && w.state !== 'block');
    if ((s.released === L.n && !busy) || s.timeLeft <= 0) s.done = true;
}

function walk(s, w, blockers) {
    if (!solid(s, w.x, w.y + 1)) { startFall(w); return; }
    const nx = w.x + w.dir;
    for (const b of blockers) {
        if (b !== w && (b.x - w.x) * w.dir > 0 && Math.abs(b.x - nx) <= 3 && Math.abs(b.y - w.y) < 9) { w.dir = -w.dir; return; }
    }
    if (solid(s, nx, w.y)) {
        let up = 1;
        while (up <= 5 && solid(s, nx, w.y - up)) up++;
        if (up <= 5 && nx >= 0 && nx < W) { w.x = nx; w.y -= up; }
        else if (w.climber && nx >= 0 && nx < W) w.state = 'climb';
        else w.dir = -w.dir;
        return;
    }
    w.x = nx;
    let d = 0;
    while (d < 4 && !solid(s, w.x, w.y + 1)) { w.y++; d++; }
    if (!solid(s, w.x, w.y + 1)) { w.state = 'fall'; w.fall = d; }
}

// pick the Wichtel nearest to a point (virtual pixels), preferring ones that can take the skill
function pick(s, x, y, skill) {
    let best = null, bd = 1e9;
    for (const w of s.walkers) {
        if (!active(w)) continue;
        const d = Math.hypot(w.x - x, w.y - 5 - y);
        if (d > 10) continue;
        const useless = (skill === 'climb' && w.climber) || (skill === 'float' && w.floater) || w.state === skill;
        const score = d + (useless ? 20 : 0);
        if (score < bd) { bd = score; best = w; }
    }
    return best;
}

if (typeof module !== 'undefined') module.exports = { LEVELS, W, H, createSim, step, assign, pick, at };

// ---------- UI ----------
if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'wichtel-waeg';
    const cv = $('game'), g = cv.getContext('2d');
    const terrainCv = document.createElement('canvas');
    terrainCv.width = W; terrainCv.height = H;
    const tg = terrainCv.getContext('2d');
    const img = tg.createImageData(W, H);
    let view = { k: 1, scale: 1 };
    let sim = null, mode = 'campaign', hearts = 3, total = 0, skill = 'block', paused = false, fast = false, hover = null, ended = false;

    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    function renderTerrain() {
        const d = img.data, t = sim.terrain;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = y * W + x, o = i * 4, v = t[i], n = hash(x, y);
            let r, gg, b;
            if (v === 0) {
                const k = y / H;
                r = 10 + 20 * k; gg = 18 + 40 * k; b = 52 + 70 * k;
                if (n > 0.9975 && y < 120) { r = gg = b = 200 + n * 50; }
            } else if (v === 1) {
                const top = y === 0 || t[i - W] === 0, top2 = y > 1 && t[i - 2 * W] === 0;
                const base = top ? 252 : top2 ? 236 : 214 - (n * 22 | 0);
                r = base - 14; gg = base - 4; b = 255;
                if (!top && n < 0.04) { r -= 30; gg -= 20; }
            } else if (v === 2) {
                const stripe = ((x + y) >> 2) % 2;
                r = 92 + stripe * 18 + n * 10; gg = 128 + stripe * 20 + n * 10; b = 168 + stripe * 22;
            } else {
                const seam = (x % 8 === 0) || (y % 2 === 0 && n < 0.3);
                r = seam ? 120 : 170 + n * 20; gg = seam ? 70 : 104 + n * 14; b = seam ? 30 : 52;
            }
            d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
        }
        tg.putImageData(img, 0, 0);
        sim.dirty = false;
    }

    function px(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    function drawEntrance(x, y) {
        px(x - 9, y - 24, 18, 12, '#c62828');
        px(x - 2, y - 24, 4, 12, '#ffd54f');
        px(x - 9, y - 19, 18, 3, '#ffd54f');
        px(x - 11, y - 28, 9, 3, '#e53935');
        px(x + 2, y - 28, 9, 3, '#e53935');
        px(x - 9, y - 12, 18, 1, '#4e0d0d');
    }
    function drawExit(x, y) {
        px(x - 9, y - 14, 18, 15, '#8d4a24');
        g.fillStyle = '#c62828'; g.beginPath(); g.moveTo(x - 12, y - 13); g.lineTo(x, y - 24); g.lineTo(x + 12, y - 13); g.closePath(); g.fill();
        px(x - 12, y - 14, 24, 2, '#f4f8ff');
        const glow = 0.6 + 0.4 * Math.sin(sim.tick / 4);
        px(x - 3, y - 8, 6, 9, `rgba(255,213,79,${glow})`);
        px(x - 7, y - 11, 3, 3, '#ffd54f'); px(x + 4, y - 11, 3, 3, '#ffd54f');
        px(x + 4, y - 23, 3, 5, '#5d4037');
    }
    function drawWichtel(w) {
        const x = w.x, y = w.y, d = w.dir, step = (w.anim >> 2) & 1;
        if (w.state === 'splat') { const k = 16 - w.timer; px(x - 2 - k / 3, y, 5 + k / 1.5, 1, '#e53935'); px(x - 1, y - 1, 3, 1, '#2e7d32'); return; }
        const fade = w.state === 'exit' ? Math.max(0.2, w.timer / 12) : 1;
        g.globalAlpha = fade;
        if (w.floater && w.state === 'fall' && w.fall > 10) {
            px(x - 4, y - 14, 9, 1, '#e53935'); px(x - 3, y - 15, 7, 1, '#f4f8ff'); px(x - 1, y - 16, 3, 1, '#e53935'); px(x, y - 13, 1, 4, '#5d4037');
        }
        px(x + d, y - 10, 1, 1, '#f4f8ff');
        px(x, y - 9, 1, 1, '#d32f2f'); px(x - 1, y - 8, 3, 1, '#d32f2f'); px(x - 2, y - 7, 5, 1, '#e53935');
        px(x - 1, y - 6, 3, 1, '#ffccbc'); px(x + d, y - 6, 1, 1, '#3e2723');
        px(x - 1, y - 5, 3, 1, '#f4f8ff');
        px(x - 2, y - 4, 5, 3, w.climber ? '#00897b' : '#2e7d32');
        if (w.state === 'block') { px(x - 4, y - 4, 2, 1, '#f4f8ff'); px(x + 3, y - 4, 2, 1, '#f4f8ff'); }
        if (w.state === 'build') px(x + d * 3, y - 3, 2, 2, '#a0522d');
        if (w.state === 'dig') { px(x + d * 2, y - 2, 1, 3, '#9e9e9e'); px(x + d * 2 - 1, y, 3, 1, '#bdbdbd'); }
        if (w.state === 'bash') px(x + d * 3, y - 4 + step, 2, 1, '#bdbdbd');
        if (w.state === 'climb') px(x + d * 2, y - 6 + step, 1, 2, '#ffccbc');
        const moving = w.state === 'walk';
        px(x - 2 + (moving && step ? 1 : 0), y - 1, 2, 2, '#4e342e');
        px(x + 1 - (moving && step ? 1 : 0), y - 1, 2, 2, '#4e342e');
        g.globalAlpha = 1;
    }

    function draw() {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
        if (!sim) return;
        if (sim.dirty) renderTerrain();
        g.imageSmoothingEnabled = false;
        g.setTransform(view.k, 0, 0, view.k, 0, 0);
        g.drawImage(terrainCv, 0, 0);
        drawEntrance(sim.level.entrance[0], sim.level.entrance[1] - 2);
        drawExit(sim.level.exit[0], sim.level.exit[1]);
        for (const w of sim.walkers) if (w.state !== 'gone') drawWichtel(w);
        if (hover && active(hover)) {
            g.strokeStyle = '#ffd54f'; g.lineWidth = 1 / view.scale * 2;
            g.strokeRect(hover.x - 4.5, hover.y - 11.5, 10, 14);
        }
    }

    function layout() {
        const r = $('stage').getBoundingClientRect();
        const scale = Math.max(1, Math.min((r.width - 8) / W, (r.height - 8) / H));
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        cv.style.width = Math.round(W * scale) + 'px'; cv.style.height = Math.round(H * scale) + 'px';
        cv.width = Math.round(W * scale * dpr); cv.height = Math.round(H * scale * dpr);
        view = { scale, k: scale * dpr };
    }

    // skill bar
    const bar = $('skills');
    const buttons = {};
    for (const sk of SKILLS) {
        const b = document.createElement('button');
        b.className = 'skill'; b.type = 'button'; b.title = sk.name;
        b.innerHTML = `<span class="ic">${sk.icon}</span><span class="nm">${sk.name}</span><span class="ct">0</span>`;
        b.addEventListener('click', () => { skill = sk.id; Sound.unlock(); Sound.note(880, 0, 0.05, 0.05); hud(); });
        bar.appendChild(b);
        buttons[sk.id] = b;
    }
    function hud() {
        if (!sim) return;
        for (const sk of SKILLS) {
            const b = buttons[sk.id], n = sim.skills[sk.id] || 0;
            b.querySelector('.ct').textContent = n;
            b.classList.toggle('on', skill === sk.id);
            b.classList.toggle('empty', !n);
        }
        $('hudLevel').textContent = `${sim.index + 1}/${LEVELS.length}`;
        const out = sim.walkers.filter(w => active(w)).length;
        $('hudOut').textContent = `${out}`;
        $('hudSaved').textContent = `${sim.saved}/${sim.level.need}`;
        $('hudSaved').classList.toggle('ok', sim.saved >= sim.level.need);
        const t = Math.ceil(sim.timeLeft);
        $('hudTime').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
        $('hudHearts').textContent = mode === 'campaign' ? '❤️'.repeat(hearts) + '🤍'.repeat(3 - hearts) : 'Üebe';
        $('pauseBtn').textContent = paused ? '▶' : '⏸';
        $('fastBtn').classList.toggle('on', fast);
    }

    function toVirtual(e) {
        const r = cv.getBoundingClientRect();
        return [(e.clientX - r.left) / view.scale, (e.clientY - r.top) / view.scale];
    }
    cv.addEventListener('pointermove', e => { if (sim) { const [x, y] = toVirtual(e); hover = pick(sim, x, y, skill); } });
    cv.addEventListener('pointerleave', () => { hover = null; });
    cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        Sound.unlock();
        if (!sim || sim.done || ended) return;
        const [x, y] = toVirtual(e);
        const w = pick(sim, x, y, skill);
        if (w && assign(sim, w, skill)) { vibrate(15); }
        else if (w) Sound.note(160, 0, 0.08, 0.06, 'square');
        hud();
    });

    function playEvents() {
        for (const ev of sim.events) {
            if (ev === 'assign') Sound.note(1046, 0, 0.06, 0.07, 'triangle', 1568);
            else if (ev === 'saved') Sound.bell(1318.5, 0, 0.25, 0.08);
            else if (ev === 'splat') Sound.noise(0.15, 0.15, 900);
            else if (ev === 'lost') Sound.note(330, 0, 0.3, 0.06, 'sine', 110);
            else if (ev === 'brick') Sound.note(660, 0, 0.03, 0.04, 'square');
        }
        sim.events.length = 0;
    }

    // ---------- flow ----------
    const unlocked = () => store.get('wichtel.unlocked', 1);
    function startLevel(i) {
        sim = createSim(i);
        ended = false; paused = false; fast = false; hover = null;
        const first = SKILLS.find(sk => sim.skills[sk.id]);
        skill = first ? first.id : 'block';
        $('lvlTitle').textContent = `Level ${i + 1}: ${sim.level.name}`;
        $('lvlText').textContent = sim.level.tip;
        $('lvlGoal').textContent = `${sim.level.n} Wichtel – rette mindestens ${sim.level.need}. Zit: ${Math.floor(sim.level.time / 60)}:${String(sim.level.time % 60).padStart(2, '0')}`;
        showOverlay($('levelOverlay'));
        paused = true;
        hud();
    }
    $('goBtn').addEventListener('click', () => { paused = false; showOverlay(null); Sound.jingle(); hud(); });

    function finishLevel() {
        ended = true;
        const s = sim, ok = s.saved >= s.level.need;
        const pts = ok ? s.saved * 100 + Math.floor(s.timeLeft) * 2 + (s.saved === s.level.n ? 500 : 0) : 0;
        $('resTitle').textContent = ok ? (s.saved === s.level.n ? 'Alli grettet! 🌟' : 'Gschafft! 🎉') : 'Z wenig Wichtel deheim 😢';
        $('resText').textContent = `${s.saved} vo ${s.level.n} Wichtel grettet (bruucht: ${s.level.need}).` + (ok && mode === 'campaign' ? ` +${fmt(pts)} Pünkt` : '');
        $('resNext').hidden = !ok || s.index === LEVELS.length - 1 && mode === 'campaign';
        $('resRetry').hidden = ok;
        $('resRetry').textContent = mode === 'campaign' ? `↻ Nomal (${hearts - 1 > 0 ? 'choscht es ❤️' : 'letschts ❤️'})` : '↻ Nomal';
        if (ok) {
            Sound.jingle();
            if (s.index + 1 > unlocked() - 1) store.set('wichtel.unlocked', Math.min(LEVELS.length, Math.max(unlocked(), s.index + 2)));
            if (mode === 'campaign') {
                total += pts;
                if (s.index === LEVELS.length - 1) return gameOver(true);
            }
        } else {
            Sound.sad();
            if (mode === 'campaign') {
                hearts--;
                if (hearts <= 0) return gameOver(false);
            }
        }
        $('resNext').textContent = mode === 'campaign' ? 'Nächschts Level ➜' : 'Nächschts Level ➜';
        showOverlay($('resultOverlay'));
        hud();
    }
    $('resNext').addEventListener('click', () => startLevel(sim.index + 1));
    $('resRetry').addEventListener('click', () => startLevel(sim.index));
    $('resMenu').addEventListener('click', showTitle);

    function gameOver(won) {
        const best = store.get('wichtel.best', 0);
        if (total > best) store.set('wichtel.best', total);
        $('overTitle').textContent = won ? 'Alli Level gschafft! 🏠🎄' : 'Kei Härzli meh 💔';
        $('overScore').textContent = `${fmt(total)} Pünkt`;
        $('overText').textContent = won ? 'Du bisch en ächte Wichtel-Meischter!' : `Bis Level ${sim.index + 1} cho.`;
        Kit.Scores.show($('overScores'), GAME, total, sim.index + 1);
        showOverlay($('overOverlay'));
    }

    function showTitle() {
        sim = createSim(0);
        sim.walkers = [];
        paused = true; ended = true;
        const sel = $('levelSel');
        sel.textContent = '';
        for (let i = 0; i < unlocked(); i++) {
            const b = document.createElement('button');
            b.className = 'btn small secondary'; b.textContent = i + 1; b.title = LEVELS[i].name;
            b.addEventListener('click', () => { mode = 'practice'; startLevel(i); });
            sel.appendChild(b);
        }
        const best = store.get('wichtel.best', 0);
        $('record').textContent = best ? `Din Rekord: ${fmt(best)} Pünkt` : '';
        showOverlay($('titleOverlay'));
        hud();
    }
    $('playBtn').addEventListener('click', () => { mode = 'campaign'; hearts = 3; total = 0; startLevel(0); });
    $('againBtn').addEventListener('click', () => { mode = 'campaign'; hearts = 3; total = 0; startLevel(0); });
    $('pauseBtn').addEventListener('click', () => { if (!ended) { paused = !paused; hud(); } });
    $('fastBtn').addEventListener('click', () => { fast = !fast; hud(); });
    $('endBtn').addEventListener('click', () => { if (sim && !ended && !paused) { sim.done = true; } });
    $('restartBtn').addEventListener('click', () => { if (sim && !ended) { if (mode === 'campaign') { hearts--; if (hearts <= 0) { sim.done = true; return; } } startLevel(sim.index); } });
    document.addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT') return;
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= SKILLS.length) { skill = SKILLS[n - 1].id; hud(); }
        if (e.key === 'p' || e.key === 'P' || e.key === ' ') { e.preventDefault(); if (!ended) { paused = !paused; hud(); } }
        if (e.key === 'f' || e.key === 'F') { fast = !fast; hud(); }
    });

    let last = performance.now(), acc = 0, hudT = 0;
    function frame(t) {
        const dt = Math.min(0.1, (t - last) / 1000);
        last = t;
        if (sim && !paused && !ended) {
            acc += dt * (fast ? 3 : 1);
            while (acc >= TICK) { step(sim); acc -= TICK; if (sim.done) break; }
            playEvents();
            if ((hudT += dt) > 0.2) { hudT = 0; hud(); }
            if (sim.done) { acc = 0; setTimeout(finishLevel, 700); ended = true; hud(); }
        }
        draw();
        requestAnimationFrame(frame);
    }

    addEventListener('resize', layout);
    if (window.ResizeObserver) new ResizeObserver(layout).observe($('stage'));
    Kit.init();
    layout();
    showTitle();
    requestAnimationFrame(frame);
})();
