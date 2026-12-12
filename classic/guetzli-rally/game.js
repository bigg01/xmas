// Guetzli-Rally – an easy top-down car race: the car accelerates by itself, you only steer.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 360, H = 480;              // viewport in world pixels
const ROAD = 46;                     // half width of the road
const LAPS = 3;
const VMAX = 230, OFFROAD = 95;

// Tracks as loops of control points (smoothed with Catmull-Rom)
const TRACKS = [
    { name: 'Tannewald', pts: [[300, 900], [300, 500], [420, 260], [700, 220], [880, 380], [800, 600], [620, 640], [600, 860], [820, 980], [980, 1180], [800, 1360], [450, 1320], [300, 1150]] },
    { name: 'Bärgdorf', pts: [[260, 1000], [240, 620], [380, 360], [620, 300], [700, 520], [540, 640], [560, 820], [860, 760], [1060, 560], [1200, 760], [1120, 1080], [840, 1260], [560, 1220], [420, 1300], [260, 1220]] },
];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1, scale: 1 };

const input = { left: false, right: false, brake: false };
const game = {
    state: 'title',            // title | countdown | race | done | over
    track: store.get('guetzliRally.track', 0),
    path: [], len: 0, trees: [], cookies: [],
    cars: [], time: 0, count: 0, t: 0, finishOrder: [], skid: [], popups: [],
    cookieCount: 0,
    best: store.get('guetzliRally.best', 0),
};

// --------------------------------------------------------------------------
// Track building
// --------------------------------------------------------------------------
function buildTrack(i) {
    const pts = TRACKS[i].pts;
    const path = [];
    const n = pts.length;
    for (let k = 0; k < n; k++) {
        const p0 = pts[(k - 1 + n) % n], p1 = pts[k], p2 = pts[(k + 1) % n], p3 = pts[(k + 2) % n];
        for (let s = 0; s < 24; s++) {
            const t = s / 24, t2 = t * t, t3 = t2 * t;
            const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
            path.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
        }
    }
    // tangents and cumulative length
    let len = 0;
    for (let k = 0; k < path.length; k++) {
        const a = path[k], b = path[(k + 1) % path.length];
        a.a = Math.atan2(b.y - a.y, b.x - a.x);
        a.d = len;
        len += Math.hypot(b.x - a.x, b.y - a.y);
    }
    game.path = path;
    game.len = len;
    // scenery: trees away from the road (deterministic)
    let s = 99 + i * 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const xs = path.map(p => p.x), ys = path.map(p => p.y);
    const minX = Math.min(...xs) - 250, maxX = Math.max(...xs) + 250, minY = Math.min(...ys) - 250, maxY = Math.max(...ys) + 250;
    game.bounds = { minX, maxX, minY, maxY };
    game.trees = [];
    for (let k = 0; k < 500 && game.trees.length < 170; k++) {
        const x = minX + r() * (maxX - minX), y = minY + r() * (maxY - minY);
        if (nearest(x, y).dist > ROAD + 40) game.trees.push({ x, y, s: 0.7 + r() * 0.6 });
    }
    resetCookies();
}

function resetCookies() {
    game.cookies = [];
    for (let k = 10; k < game.path.length; k += 14) {
        const p = game.path[k];
        const off = (k % 3 - 1) * ROAD * 0.5;
        game.cookies.push({ x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off, gone: 0 });
    }
}

// nearest path index (optionally searching only near a hint index)
function nearest(x, y, hint) {
    const P = game.path, n = P.length;
    let best = 0, bd = Infinity;
    const from = hint === undefined ? 0 : hint - 30, to = hint === undefined ? n : hint + 30;
    for (let k = from; k < to; k++) {
        const i = ((k % n) + n) % n;
        const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2;
        if (d < bd) { bd = d; best = i; }
    }
    return { i: best, dist: Math.sqrt(bd) };
}

// --------------------------------------------------------------------------
const CARS = [
    { name: 'Du', color: '#e53935', roof: '#ffd54f', human: true },
    { name: 'Samichlaus', color: '#b71c1c', roof: '#ffffff', skill: 1.0 },
    { name: 'Schmutzli', color: '#5d4037', roof: '#3e2723', skill: 0.97 },
    { name: 'Grittibänz', color: '#d18b47', roof: '#e53935', skill: 0.93 },
];

function newRace() {
    Sound.unlock();
    buildTrack(game.track);
    const p0 = game.path[0];
    game.cars = CARS.map((c, i) => {
        const back = 28 + Math.floor(i / 2) * 34, side = (i % 2 ? 1 : -1) * 18;
        const p = game.path[(game.path.length - Math.round(back / 8)) % game.path.length];
        return {
            ...c, x: p.x - Math.sin(p0.a) * side, y: p.y + Math.cos(p0.a) * side, a: p0.a, v: 0,
            idx: nearest(p.x, p.y).i, lap: 0, prog: 0, done: 0, boost: 0, laneOff: side * 0.4, wob: rand(0, 6),
        };
    });
    game.cars.forEach(c => { c.prog = -((game.path.length - c.idx) % game.path.length); });
    game.finishOrder = [];
    game.skid = [];
    game.popups = [];
    game.cookieCount = 0;
    game.time = 0;
    game.count = 3.99;
    game.state = 'countdown';
    showOverlay(null);
    updateHud();
}

// --------------------------------------------------------------------------
function update(dt) {
    game.t += dt;
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    for (const c of game.cookies) if (c.gone > 0) c.gone = Math.max(0, c.gone - dt);
    if (game.state === 'countdown') {
        const before = Math.ceil(game.count);
        game.count -= dt;
        if (Math.ceil(game.count) !== before && game.count > 0) Sound.note(523, 0, 0.18, 0.1, 'square');
        if (game.count <= 0) { game.state = 'race'; Sound.note(1046, 0, 0.4, 0.12, 'square'); }
        return;
    }
    if (game.state !== 'race' && game.state !== 'done') return;
    if (game.state === 'race') game.time += dt;
    const n = game.path.length;

    for (const c of game.cars) {
        const near = nearest(c.x, c.y, c.idx);
        const moved = ((near.i - c.idx + n + n / 2) % n) - n / 2;   // signed index delta
        c.prog += moved;
        c.idx = near.i;
        const off = near.dist > ROAD;
        let steer = 0, target = VMAX;
        if (c.human && !c.done) {
            steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
            // easy mode: without input the car gently follows the road
            if (!steer) {
                const look = game.path[(c.idx + 6) % n];
                const want = Math.atan2(look.y - c.y, look.x - c.x);
                const da = wrap(want - c.a);
                steer = Math.max(-1, Math.min(1, da * 2.2)) * 0.5;
            }
            if (input.brake) target = VMAX * 0.45;
        } else {
            // computer driver (also drives the player's car after the finish)
            const look = game.path[(c.idx + 7) % n];
            const lp = game.path[(c.idx + 7) % n];
            const tx = look.x - Math.sin(lp.a) * (c.laneOff || 0), ty = look.y + Math.cos(lp.a) * (c.laneOff || 0);
            const da = wrap(Math.atan2(ty - c.y, tx - c.x) - c.a);
            steer = Math.max(-1, Math.min(1, da * 3));
            // slow for sharp bends
            const bend = Math.abs(wrap(game.path[(c.idx + 14) % n].a - game.path[c.idx].a));
            const skill = c.skill || 0.85;
            const lead = c.prog - game.cars[0].prog;
            const rubber = c.human ? 0.8 : lead > 60 ? 0.94 : lead < -60 ? 1.06 : 1;
            target = VMAX * skill * rubber * (1 - Math.min(0.3, bend * 0.3)) * (1 + Math.sin(game.t * 0.5 + c.wob) * 0.03);
        }
        if (off) target = Math.min(target, OFFROAD);
        if (c.boost > 0) { c.boost -= dt; target *= 1.3; }
        c.v += (target - c.v) * Math.min(1, dt * (c.v < target ? 1.1 : 2.5));
        c.a += steer * 2.7 * dt * Math.min(1, c.v / 90);
        c.x += Math.cos(c.a) * c.v * dt;
        c.y += Math.sin(c.a) * c.v * dt;
        if (off && c.v > 60 && Math.random() < 0.5) game.skid.push({ x: c.x, y: c.y, t: 0 });

        // laps
        const lapNow = Math.floor(c.prog / n);
        if (lapNow > c.lap) {
            c.lap = lapNow;
            if (c.lap >= LAPS && !c.done) {
                c.done = game.time;
                game.finishOrder.push(c);
                if (c.human) finish();
            } else if (c.human && c.lap > 0) {
                game.popups.push({ text: c.lap === LAPS - 1 ? 'Letschti Rundi!' : `Rundi ${c.lap + 1}`, t: 0 });
                Sound.chime();
            }
        }
        // cookies
        for (const k of game.cookies) {
            if (k.gone || Math.hypot(k.x - c.x, k.y - c.y) > 16) continue;
            k.gone = 6;
            c.boost = 1.2;
            if (c.human && !c.done) { game.cookieCount++; Sound.bell(1318, 0, 0.15, 0.08); }
        }
    }
    // car to car bumps
    for (let i = 0; i < game.cars.length; i++) for (let j = i + 1; j < game.cars.length; j++) {
        const a = game.cars[i], b = game.cars[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0 && d < 20) {
            const push = (20 - d) / 2;
            a.x -= dx / d * push; a.y -= dy / d * push;
            b.x += dx / d * push; b.y += dy / d * push;
            if (a.human || b.human) { if (Math.random() < 0.1) Sound.note(120, 0, 0.06, 0.06, 'square'); }
        }
    }
    game.skid = game.skid.filter(s => (s.t += dt) < 3).slice(-300);
    if (game.state === 'done' && game.t - game.doneAt > 3) showResult();
    updateHud();
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function finish() {
    game.state = 'done';
    game.doneAt = game.t;
    Sound.jingle();
    vibrate(30);
}

function showResult() {
    game.state = 'over';
    const me = game.cars[0];
    // cars still racing finish in their current order
    const rest = game.cars.filter(c => !game.finishOrder.includes(c)).sort((a, b) => b.prog - a.prog);
    const order = [...game.finishOrder, ...rest];
    const place = order.indexOf(me) + 1;
    const score = [3000, 2000, 1000, 500][place - 1] + Math.max(0, Math.round((150 - me.done) * 20)) + game.cookieCount * 25;
    const record = score > game.best;
    if (record) { game.best = score; store.set('guetzliRally.best', score); }
    $('overTitle').textContent = place === 1 ? 'Gwunne! 🏆' : `${place}. Platz`;
    $('overScore').textContent = `${fmt(score)} Pünkt`;
    $('overText').textContent = `${TRACKS[game.track].name} · ${me.done.toFixed(1).replace('.', ',')} s · ${game.cookieCount} Guetzli` + (record ? ' · neue Rekord!' : '');
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'guetzli-rally', score, place);
}

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() {
    view = Kit.fitCanvas(canvas, stage, W, H, 10);
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function strokePath(width, style, dash) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    game.path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
}

function drawCar(c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.a);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.roundRect(-11, -6, 24, 14, 4); ctx.fill();
    ctx.fillStyle = '#212121';
    for (const [x, y] of [[-7, -8], [5, -8], [-7, 6], [5, 6]]) ctx.fillRect(x, y, 5, 2.5);
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.roundRect(-12, -7, 24, 14, 4); ctx.fill();
    ctx.fillStyle = c.roof; ctx.beginPath(); ctx.roundRect(-5, -5, 9, 10, 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.9)'; ctx.fillRect(4, -5, 3, 10);
    ctx.fillStyle = '#fff59d'; ctx.fillRect(10, -6, 2, 3); ctx.fillRect(10, 3, 2, 3);
    if (c.human) { ctx.fillStyle = '#ffd54f'; ctx.font = '8px serif'; ctx.textAlign = 'center'; ctx.fillText('★', -1, 3); }
    if (c.boost > 0) { ctx.fillStyle = `rgba(255,${150 + Math.random() * 100},0,0.8)`; ctx.beginPath(); ctx.moveTo(-12, -3); ctx.lineTo(-20 - Math.random() * 6, 0); ctx.lineTo(-12, 3); ctx.fill(); }
    ctx.restore();
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    ctx.fillStyle = '#eef5ff';
    ctx.fillRect(0, 0, W, H);
    if (!game.path.length) return;
    const me = game.cars[0] || { x: game.path[0].x, y: game.path[0].y, a: 0, v: 0 };
    // camera looks a bit ahead of the player's car
    const camX = me.x + Math.cos(me.a) * me.v * 0.35 - W / 2;
    const camY = me.y + Math.sin(me.a) * me.v * 0.35 - H / 2;
    game.cam = game.cam ? { x: game.cam.x + (camX - game.cam.x) * 0.12, y: game.cam.y + (camY - game.cam.y) * 0.12 } : { x: camX, y: camY };
    ctx.save();
    ctx.translate(-Math.round(game.cam.x), -Math.round(game.cam.y));

    // snow texture
    ctx.fillStyle = 'rgba(160,190,230,0.35)';
    const gx = Math.floor(game.cam.x / 40) * 40, gy = Math.floor(game.cam.y / 40) * 40;
    for (let y = gy; y < gy + H + 40; y += 40) for (let x = gx; x < gx + W + 40; x += 40) circle(x + ((y / 40) % 2) * 20, y, 1.5);
    // road: kerbs, asphalt, centre line
    strokePath(ROAD * 2 + 10, '#e53935', [14, 14]);
    ctx.lineDashOffset = 14;
    strokePath(ROAD * 2 + 10, '#ffffff', [14, 14]);
    ctx.lineDashOffset = 0;
    strokePath(ROAD * 2, '#78849a');
    strokePath(ROAD * 2 - 6, '#8a96ab');
    strokePath(2, 'rgba(255,255,255,0.7)', [12, 12]);
    // start/finish line
    const p0 = game.path[0];
    ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(p0.a);
    for (let i = -ROAD; i < ROAD; i += 6) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i / 6 + j) % 2 ? '#212121' : '#ffffff'; ctx.fillRect(j * 6 - 6, i, 6, 6); }
    ctx.restore();
    // skid marks in snow
    for (const s of game.skid) { ctx.fillStyle = `rgba(150,170,200,${0.5 * (1 - s.t / 3)})`; circle(s.x, s.y, 3); }
    // cookies
    for (const k of game.cookies) {
        if (k.gone) continue;
        ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(game.t);
        ctx.fillStyle = '#8d5524';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.2 : 7, a = i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.fill(); ctx.fillStyle = '#fffdf5'; circle(0, 0, 2.5);
        ctx.restore();
    }
    for (const c of game.cars) drawCar(c);
    // trees on top (cars can drive behind them)
    for (const t of game.trees) {
        if (t.x < game.cam.x - 30 || t.x > game.cam.x + W + 30 || t.y < game.cam.y - 30 || t.y > game.cam.y + H + 30) continue;
        ctx.fillStyle = 'rgba(30,60,100,0.15)'; ctx.beginPath(); ctx.ellipse(t.x + 6, t.y + 8, 14 * t.s, 6 * t.s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b5e20'; circle(t.x, t.y, 14 * t.s);
        ctx.fillStyle = '#2e7d32'; circle(t.x - 2, t.y - 2, 9 * t.s);
        ctx.fillStyle = '#ffffff'; circle(t.x - 5 * t.s, t.y - 5 * t.s, 3 * t.s); circle(t.x + 4 * t.s, t.y - 7 * t.s, 2 * t.s);
    }
    // names over the computer cars
    ctx.font = '600 8px Fredoka, sans-serif'; ctx.textAlign = 'center';
    for (const c of game.cars) if (!c.human) { ctx.fillStyle = 'rgba(13,27,62,0.7)'; ctx.fillText(c.name, c.x, c.y - 14); }
    ctx.restore();

    // mini map
    const b = game.bounds, mw = 70, ms = mw / (b.maxX - b.minX);
    const mh = (b.maxY - b.minY) * ms;
    ctx.fillStyle = 'rgba(13,27,62,0.55)'; ctx.fillRect(W - mw - 10, 8, mw + 4, mh + 4);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath();
    game.path.forEach((p, i) => { const x = W - mw - 8 + (p.x - b.minX) * ms, y = 10 + (p.y - b.minY) * ms; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath(); ctx.stroke();
    for (const c of game.cars) { ctx.fillStyle = c.human ? '#ffd54f' : c.color; circle(W - mw - 8 + (c.x - b.minX) * ms, 10 + (c.y - b.minY) * ms, c.human ? 3 : 2.2); }

    ctx.textAlign = 'center';
    if (game.state === 'countdown') {
        // traffic light
        const n = Math.ceil(game.count);
        ctx.fillStyle = 'rgba(13,27,62,0.8)'; ctx.beginPath(); ctx.roundRect(W / 2 - 50, 60, 100, 36, 10); ctx.fill();
        for (let i = 0; i < 3; i++) { ctx.fillStyle = 3 - i >= n ? '#e53935' : '#4a1010'; circle(W / 2 - 30 + i * 30, 78, 11); }
    } else if (game.state === 'race' && game.time < 1) {
        ctx.font = '700 44px Fredoka, sans-serif'; ctx.fillStyle = `rgba(105,240,174,${1 - game.time})`; ctx.fillText('LOS!', W / 2, 100);
    }
    for (const p of game.popups) {
        ctx.globalAlpha = 1 - p.t;
        ctx.font = '700 24px Fredoka, sans-serif'; ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4;
        ctx.strokeText(p.text, W / 2, 110); ctx.fillText(p.text, W / 2, 110);
    }
    ctx.globalAlpha = 1;
    if (game.state === 'done') {
        ctx.font = '700 30px Fredoka, sans-serif'; ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#b71c1c'; ctx.lineWidth = 5;
        ctx.strokeText('🏁 Im Ziil!', W / 2, 110); ctx.fillText('🏁 Im Ziil!', W / 2, 110);
    }
    // speedometer
    if (game.cars.length) {
        ctx.fillStyle = 'rgba(13,27,62,0.6)'; ctx.fillRect(10, H - 22, 90, 12);
        ctx.fillStyle = game.cars[0].boost > 0 ? '#ff9800' : '#69f0ae';
        ctx.fillRect(12, H - 20, 86 * Math.min(1, game.cars[0].v / (VMAX * 1.3)), 8);
    }
}

function place() {
    const me = game.cars[0];
    if (!me) return '–';
    if (me.done) return game.finishOrder.indexOf(me) + 1;
    return 1 + game.cars.filter(c => c !== me && (c.done || c.prog > me.prog)).length;
}

function updateHud() {
    const me = game.cars[0];
    $('hudLap').textContent = me && game.state !== 'title' ? `${Math.min(LAPS, Math.max(1, me.lap + 1))}/${LAPS}` : '–';
    $('hudPlace').textContent = me && game.state !== 'title' ? `${place()}.` : '–';
    $('hudTime').textContent = (me && me.done ? me.done : game.time).toFixed(1).replace('.', ',');
    $('hudCookies').textContent = game.cookieCount;
}

// --------------------------------------------------------------------------
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'brake', s: 'brake', S: 'brake' };
document.addEventListener('keydown', e => {
    const k = KEYS[e.key];
    if (k) { e.preventDefault(); input[k] = true; }
    else if ((e.key === ' ' || e.key === 'Enter') && (game.state === 'title' || game.state === 'over')) { e.preventDefault(); newRace(); }
});
document.addEventListener('keyup', e => { const k = KEYS[e.key]; if (k) input[k] = false; });
Kit.bindControls(input);
if (Kit.isTouch()) $('hint').textContent = 'Mit ◀ ▶ unde stüüre – ohni drucke fahrt s Auto elei de Strecki na';

function renderChoices() {
    $('trackSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.track));
}
$('trackSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.track = Number(b.dataset.v);
    store.set('guetzliRally.track', game.track);
    renderChoices();
    buildTrack(game.track);
    game.cam = null;
});
$('playBtn').addEventListener('click', newRace);
$('againBtn').addEventListener('click', newRace);
$('menuBtn').addEventListener('click', () => { game.state = 'title'; renderChoices(); showOverlay($('titleOverlay')); });

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
renderChoices();
buildTrack(game.track);
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
