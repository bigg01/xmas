// Silvesterlauf – New Year's Eve run through the snowy old town. Alternate left/right to run, jump the snow heaps.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 480, H = 270;
const PPM = 12;                 // pixels per metre
const DIST = 300;               // race length in metres
const GROUND = 236;
const VMAX = 9, TAP = 1.6, DRAG = 0.35;
const JUMP_T = 0.55;

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const input = { left: false, right: false, jump: false };
const game = {
    state: 'title',           // title | countdown | run | finish | over
    t: 0, count: 0, time: 0,
    heaps: [], fireworks: [], sparks: [], popups: [],
    best: store.get('silvesterlauf.best', 0),
    finishOrder: [],
};
const COSTUMES = [
    { name: 'Du', body: '#e53935', trim: '#ffffff', hat: '#ffd54f', skin: '#ffe0b2', lane: 3 },
    { name: 'Samichlaus', body: '#c62828', trim: '#ffffff', hat: '#c62828', skin: '#ffccbc', beard: '#ffffff', lane: 0, pace: 6.95 },
    { name: 'Schmutzli', body: '#4e342e', trim: '#3e2723', hat: '#3e2723', skin: '#ffccbc', beard: '#9e9e9e', lane: 1, pace: 6.55 },
    { name: 'Grittibänz', body: '#c8803e', trim: '#e53935', hat: null, skin: '#c8803e', lane: 2, pace: 6.15 },
];
let runners = [];

function newRace() {
    Sound.unlock();
    runners = COSTUMES.map((c, i) => ({ ...c, x: 0, v: 0, phase: Math.random(), jump: 0, stumble: 0, lastFoot: null, human: i === 0, done: 0, wobble: rand(0, 6) }));
    game.heaps = [];
    for (let m = 35; m < DIST - 15; m += rand(28, 46)) game.heaps.push(Math.round(m));
    game.fireworks = [];
    game.sparks = [];
    game.popups = [];
    game.finishOrder = [];
    game.time = 0;
    game.state = 'countdown';
    game.count = 3.99;
    showOverlay(null);
    updateHud();
}

// --------------------------------------------------------------------------
function step(foot) {
    if (game.state !== 'run') return;
    const p = runners[0];
    if (p.stumble > 0 || p.done) return;
    const alt = p.lastFoot !== foot;
    p.v += TAP * (alt ? 1 : 0.3) * (1 - p.v / VMAX);
    p.lastFoot = foot;
    Sound.note(alt ? 180 : 140, 0, 0.04, 0.05, 'triangle');
}

function jump(r) {
    if (r.jump > 0 || r.stumble > 0 || r.done) return;
    r.jump = JUMP_T;
    if (r.human) Sound.note(420, 0, 0.18, 0.07, 'triangle', 820);
}

function update(dt) {
    game.t += dt;
    for (const f of game.fireworks) f.t += dt;
    game.fireworks = game.fireworks.filter(f => f.t < 2.2);
    game.sparks = game.sparks.filter(s => { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 60 * dt; s.vx *= 0.99; return s.t < s.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    // random fireworks; more of them near the end and after the finish
    const p = runners[0];
    const rate = game.state === 'title' ? 0.6 : game.state === 'finish' || game.state === 'over' ? 3 : 0.4 + (p ? p.x / DIST : 0) * 1.2;
    if (Math.random() < rate * dt) firework(rand(40, W - 40), rand(30, 110));

    if (game.state === 'countdown') {
        const before = Math.ceil(game.count);
        game.count -= dt;
        if (Math.ceil(game.count) !== before && game.count > 0) Sound.note(660, 0, 0.15, 0.1, 'square');
        if (game.count <= 0) { game.state = 'run'; Sound.note(1320, 0, 0.4, 0.12, 'square'); }
        return;
    }
    if (game.state !== 'run' && game.state !== 'finish') return;
    if (game.state === 'run') game.time += dt;

    for (const r of runners) {
        if (r.done && game.state === 'finish') { r.v *= Math.max(0, 1 - dt * 1.5); }
        if (!r.human && !r.done) {
            // pace with a little variation, slight rubber band towards the player
            const gap = r.x - runners[0].x;
            const target = r.pace * (1 + Math.sin(game.t * 0.7 + r.wobble) * 0.04) * (gap > 25 ? 0.95 : gap < -25 ? 1.06 : 1);
            if (r.stumble <= 0) r.v += (target - r.v) * Math.min(1, dt * 1.5);
            // jump the heaps (and sometimes miss)
            const next = game.heaps.find(h => h > r.x);
            if (next !== undefined && next - r.x < r.v * 0.28 && r.jump <= 0 && r.stumble <= 0) {
                if (!r.missFor || r.missFor !== next) {
                    r.missFor = next;
                    if (Math.random() < 0.9) jump(r);
                }
            }
        }
        if (r.human) r.v -= DRAG * r.v * dt;
        if (r.stumble > 0) { r.stumble -= dt; r.v *= Math.max(0, 1 - dt * 3); }
        r.v = Math.max(0, r.v);
        const prev = r.x;
        r.x += r.v * dt;
        r.phase += r.v * dt * 0.55;
        if (r.jump > 0) r.jump = Math.max(0, r.jump - dt);
        // hitting a heap while on the ground
        for (const h of game.heaps) {
            if (prev < h - 0.3 && r.x >= h - 0.3 && r.jump <= 0.06 && !r.done) {
                r.stumble = 0.7;
                r.v *= 0.5;
                if (r.human) { Sound.noise(0.25, 0.18, 900); vibrate(60); game.popups.push({ x: h, text: 'Hoppla!', t: 0 }); }
            }
        }
        if (!r.done && r.x >= DIST) {
            r.done = game.time;
            game.finishOrder.push(r);
            if (r.human) finish();
        }
    }
    if (input.jump) { input.jump = false; jump(runners[0]); }
    if (game.state === 'finish' && (game.t - game.finishAt > 2.5)) showResult();
    updateHud();
}

function finish() {
    game.state = 'finish';
    game.finishAt = game.t;
    for (let i = 0; i < 6; i++) setTimeout(() => firework(rand(60, W - 60), rand(30, 100)), i * 200);
    Sound.jingle();
}

function showResult() {
    game.state = 'over';
    const place = game.finishOrder.indexOf(runners[0]) + 1;
    const t = runners[0].done;
    const score = Math.max(0, Math.round((100 - t) * 100)) + [3000, 2000, 1000, 500][place - 1];
    const record = score > game.best;
    if (record) { game.best = score; store.set('silvesterlauf.best', score); }
    $('overTitle').textContent = place === 1 ? 'Gwunne! 🥇 E guets Neus!' : place === 2 ? 'Zwöite! 🥈' : place === 3 ? 'Dritte! 🥉' : 'Im Ziil!';
    $('overScore').textContent = `${fmt(score)} Pünkt`;
    $('overText').textContent = `Zit: ${t.toFixed(2).replace('.', ',')} s · Platz ${place} vo 4` + (record ? ' · neue Rekord!' : '');
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'silvesterlauf', score, place);
}

function firework(x, y) {
    const hue = Math.floor(rand(0, 360));
    game.fireworks.push({ x, y, t: 0, hue });
    const n = 36;
    for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, v = rand(40, 75);
        game.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(1, 1.6), hue: hue + rand(-20, 20) });
    }
    if (game.state !== 'title') Sound.noise(0.5, 0.06, 500);
}

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 10); render(); }     // resizing clears the canvas
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

// deterministic pseudo random per house index
const hrnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

function drawTown(camX) {
    // far: church tower and roofs
    const far = camX * 0.25;
    ctx.fillStyle = '#16224d';
    for (let i = Math.floor(far / 60) - 1; i < Math.floor(far / 60) + 10; i++) {
        const x = i * 60 - far, h = 60 + hrnd(i, 1) * 50;
        ctx.fillRect(x, GROUND - 40 - h, 58, h + 40);
        ctx.beginPath(); ctx.moveTo(x - 2, GROUND - 40 - h); ctx.lineTo(x + 29, GROUND - 70 - h); ctx.lineTo(x + 60, GROUND - 40 - h); ctx.fill();
        if (i % 7 === 3) {    // church tower with clock
            ctx.fillRect(x + 18, GROUND - 190, 24, 120);
            ctx.beginPath(); ctx.moveTo(x + 16, GROUND - 190); ctx.lineTo(x + 30, GROUND - 235); ctx.lineTo(x + 44, GROUND - 190); ctx.fill();
            ctx.fillStyle = '#fff8e1'; circle(x + 30, GROUND - 170, 7);
            ctx.strokeStyle = '#16224d'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(x + 30, GROUND - 170); ctx.lineTo(x + 30, GROUND - 176); ctx.moveTo(x + 30, GROUND - 170); ctx.lineTo(x + 30 - 1, GROUND - 175); ctx.stroke();
            ctx.fillStyle = '#16224d';
        }
    }
    // near: old town houses with lit windows
    const near = camX * 0.6;
    for (let i = Math.floor(near / 70) - 1; i < Math.floor(near / 70) + 9; i++) {
        const x = i * 70 - near, h = 70 + hrnd(i, 2) * 40;
        const hue = Math.floor(hrnd(i, 3) * 4);
        ctx.fillStyle = ['#3b2f5c', '#4a2f3a', '#2f4a5c', '#4a4a2f'][hue];
        ctx.fillRect(x, GROUND - 22 - h, 66, h);
        ctx.fillStyle = '#e8f1ff';
        ctx.beginPath(); ctx.moveTo(x - 4, GROUND - 22 - h); ctx.lineTo(x + 33, GROUND - 52 - h); ctx.lineTo(x + 70, GROUND - 22 - h); ctx.fill();
        for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++) {
            if (GROUND - 22 - h + 10 + wy * 22 > GROUND - 40) continue;
            ctx.fillStyle = hrnd(i * 9 + wx, wy) > 0.35 ? '#ffd54f' : '#1a1a2e';
            ctx.fillRect(x + 8 + wx * 19, GROUND - 22 - h + 10 + wy * 22, 11, 13);
        }
        // garland
        ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, GROUND - 30); ctx.quadraticCurveTo(x + 33, GROUND - 20, x + 66, GROUND - 30); ctx.stroke();
        for (let k = 0; k < 4; k++) { ctx.fillStyle = ['#e53935', '#ffd54f', '#29b6f6', '#ab47bc'][(k + i) % 4]; circle(x + 10 + k * 15, GROUND - 25 + Math.sin(k) * 2, 1.6); }
    }
}

function drawRunner(r, camX) {
    const x = r.x * PPM - camX + 140;
    if (x < -40 || x > W + 40) return;
    const laneY = GROUND - 30 + r.lane * 9;
    const jumpH = r.jump > 0 ? Math.sin((1 - r.jump / JUMP_T) * Math.PI) * 26 : 0;
    const y = laneY - jumpH;
    const ph = r.phase * Math.PI * 2;
    const stride = Math.min(1, r.v / 6);
    ctx.save();
    ctx.translate(x, y);
    if (r.stumble > 0) ctx.rotate(0.5);
    // shadow
    ctx.fillStyle = 'rgba(20,30,70,0.25)';
    ctx.beginPath(); ctx.ellipse(0, jumpH + 1, 9, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'round';
    // legs
    ctx.strokeStyle = r.human ? '#1e3a8a' : r.body;
    ctx.lineWidth = 4;
    for (const s of [0, Math.PI]) {
        const a = Math.sin(ph + s) * 0.9 * stride;
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(Math.sin(a) * 8, -14 + Math.cos(a) * 8); ctx.lineTo(Math.sin(a) * 8 - (Math.sin(ph + s) > 0 ? 0 : 4 * stride), -14 + Math.cos(a) * 8 + 6); ctx.stroke();
    }
    // body
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.roundRect(-5, -30, 10, 17, 4); ctx.fill();
    ctx.fillStyle = r.trim; ctx.fillRect(-5, -17, 10, 3);
    // start number on the player
    if (r.human) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-3.5, -27, 7, 6); ctx.fillStyle = '#212121'; ctx.font = '700 5px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('1', 0, -22.3); }
    // arms
    ctx.strokeStyle = r.body; ctx.lineWidth = 3;
    for (const s of [Math.PI, 0]) { const a = Math.sin(ph + s) * 1.0 * stride; ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(Math.sin(a) * 7, -27 + Math.cos(a) * 7); ctx.stroke(); }
    // head
    ctx.fillStyle = r.skin; circle(1, -35, 5);
    if (r.beard) { ctx.fillStyle = r.beard; ctx.beginPath(); ctx.moveTo(-2, -35); ctx.quadraticCurveTo(4, -24, 7, -34); ctx.fill(); }
    if (r.name === 'Grittibänz') { ctx.fillStyle = '#3e2723'; circle(3, -36, 0.9); circle(0, -36, 0.9); }
    else { ctx.fillStyle = '#212121'; circle(3.5, -36, 0.9); }
    if (r.hat) {   // pointy hat with pompom
        ctx.fillStyle = r.hat;
        const flop = Math.sin(ph) * 2;
        ctx.beginPath(); ctx.moveTo(-4, -38); ctx.lineTo(6, -38); ctx.lineTo(-6 + flop, -48); ctx.fill();
        ctx.fillStyle = '#ffffff'; circle(-6 + flop, -48, 2); ctx.fillRect(-4.5, -39.5, 11, 2.5);
    }
    ctx.restore();
    if (!r.human && x > 0 && x < W) {
        ctx.font = '600 7px Fredoka, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText(r.name, x, y - 52);
    }
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#050a1f'); sky.addColorStop(1, '#1b2a66');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) circle((i * 97) % W, (i * 31) % 120, (i % 3) * 0.3 + 0.3);

    // fireworks
    for (const f of game.fireworks) if (f.t < 0.25) { ctx.fillStyle = `hsla(${f.hue},100%,80%,${1 - f.t / 0.25})`; circle(f.x, f.y, 14 * (f.t / 0.25)); }
    for (const s of game.sparks) {
        ctx.fillStyle = `hsla(${s.hue},100%,${60 + (1 - s.t / s.life) * 20}%,${1 - s.t / s.life})`;
        ctx.fillRect(s.x, s.y, 2, 2);
    }

    const p = runners[0];
    const camX = p ? Math.min(p.x * PPM, DIST * PPM + 120) : 0;
    drawTown(camX);

    // street with snow
    ctx.fillStyle = '#dfe9f7'; ctx.fillRect(0, GROUND - 36, W, H - GROUND + 36);
    ctx.fillStyle = '#c3d3ec'; ctx.fillRect(0, GROUND - 36, W, 3);
    ctx.fillStyle = 'rgba(120,150,200,0.25)';
    for (let i = 0; i < 4; i++) ctx.fillRect(0, GROUND - 26 + i * 9, W, 1);
    // metre markers
    ctx.font = '600 8px Fredoka, sans-serif'; ctx.textAlign = 'center';
    for (let m = 0; m <= DIST; m += 50) {
        const x = m * PPM - camX + 140;
        if (x < -20 || x > W + 20) continue;
        ctx.fillStyle = '#90a4ae'; ctx.fillRect(x - 0.5, GROUND - 36, 1, 40);
        ctx.fillStyle = '#5c6bc0'; ctx.fillText(m === 0 ? 'Start' : `${m} m`, x, GROUND + 14);
    }
    // finish banner
    const fx = DIST * PPM - camX + 140;
    if (fx > -40 && fx < W + 60) {
        ctx.fillStyle = '#eeeeee'; ctx.fillRect(fx - 40, GROUND - 100, 3, 100); ctx.fillRect(fx + 37, GROUND - 100, 3, 100);
        ctx.fillStyle = '#e53935'; ctx.fillRect(fx - 40, GROUND - 104, 80, 16);
        ctx.fillStyle = '#ffffff'; ctx.font = '700 11px Fredoka, sans-serif'; ctx.fillText('ZIIL 2027', fx, GROUND - 92);
        for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#212121' : '#ffffff'; ctx.fillRect(fx - 2, GROUND - 36 + i * 5, 4, 5); }
    }
    // snow heaps
    for (const h of game.heaps) {
        const x = h * PPM - camX + 140;
        if (x < -20 || x > W + 20) continue;
        for (let lane = 0; lane < 4; lane++) {
            const y = GROUND - 30 + lane * 9;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.ellipse(x, y, 7, 6, 0, Math.PI, 0); ctx.fill();
            ctx.fillStyle = 'rgba(120,160,220,0.35)'; ctx.fillRect(x - 7, y - 1, 14, 1);
        }
    }
    // runners, back lanes first
    [...runners].sort((a, b) => a.lane - b.lane).forEach(r => drawRunner(r, camX));

    // spectators in the front
    for (let i = Math.floor(camX * 1.3 / 34) - 1; i < Math.floor(camX * 1.3 / 34) + 16; i++) {
        const x = i * 34 - camX * 1.3;
        const bounce = Math.abs(Math.sin(game.t * 6 + i)) * 2;
        ctx.fillStyle = ['#283593', '#4527a0', '#00695c', '#6d4c41'][Math.floor(hrnd(i, 5) * 4)];
        ctx.beginPath(); ctx.ellipse(x, H + 4 - bounce, 11, 16, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#ffccbc'; circle(x, H - 16 - bounce, 5);
        ctx.fillStyle = ['#e53935', '#ffd54f', '#43a047', '#ffffff'][Math.floor(hrnd(i, 6) * 4)];
        ctx.beginPath(); ctx.moveTo(x - 5, H - 19 - bounce); ctx.lineTo(x + 5, H - 19 - bounce); ctx.lineTo(x, H - 29 - bounce); ctx.fill();
    }

    // falling snow
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 50; i++) circle(((i * 53 - camX * 0.9 + Math.sin(game.t + i) * 8) % W + W) % W, (i * 41 + game.t * (25 + i % 4 * 8)) % H, (i % 3) * 0.4 + 0.5);

    ctx.textAlign = 'center';
    if (game.state === 'countdown') {
        ctx.font = '700 64px Fredoka, sans-serif';
        ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#b71c1c'; ctx.lineWidth = 5;
        const n = Math.ceil(game.count);
        ctx.strokeText(String(n), W / 2, 120); ctx.fillText(String(n), W / 2, 120);
    } else if (game.state === 'run' && game.time < 1) {
        ctx.font = '700 48px Fredoka, sans-serif';
        ctx.fillStyle = `rgba(105,240,174,${1 - game.time})`;
        ctx.fillText('LOS!', W / 2, 120);
    }
    for (const pp of game.popups) {
        ctx.globalAlpha = 1 - pp.t;
        ctx.font = '700 14px Fredoka, sans-serif';
        ctx.fillStyle = '#ff8a80';
        ctx.fillText(pp.text, 140, GROUND - 80 - pp.t * 20);
    }
    ctx.globalAlpha = 1;
    // speed meter
    if (p && game.state !== 'title') {
        ctx.fillStyle = 'rgba(5,10,31,0.6)'; ctx.fillRect(10, 10, 104, 12);
        ctx.fillStyle = p.v > 6.8 ? '#69f0ae' : p.v > 5 ? '#ffd54f' : '#ff8a80';
        ctx.fillRect(12, 12, 100 * Math.min(1, p.v / 8.5), 8);
        ctx.font = '600 8px Fredoka, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
        ctx.fillText(`${(p.v * 3.6).toFixed(0)} km/h`, 118, 20);
    }
}

function place() {
    const p = runners[0];
    if (!p) return '–';
    if (p.done) return game.finishOrder.indexOf(p) + 1;
    return 1 + runners.filter(r => r !== p && (r.done || r.x > p.x)).length;
}

function updateHud() {
    const p = runners[0];
    $('hudDist').textContent = p ? Math.min(DIST, Math.floor(p.x)) : 0;
    $('hudTime').textContent = (p && p.done ? p.done : game.time).toFixed(1).replace('.', ',');
    $('hudPlace').textContent = game.state === 'title' ? '–' : `${place()}.`;
    $('hudBest').textContent = game.best ? fmt(game.best) : '–';
}

// --------------------------------------------------------------------------
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump' };
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;          // typing the name for the leaderboard
    const k = KEYS[e.key];
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    if (game.state === 'title' || game.state === 'over') { if (k === 'jump') newRace(); return; }
    if (k === 'jump') input.jump = true;
    else step(k);
});
Kit.bindControls(input, key => { if (key === 'left' || key === 'right') step(key); });
if (Kit.isTouch()) $('hint').textContent = 'Di zwei 👣-Chnöpf abwächslend tippe, ⤴ zum Gumpe';

$('playBtn').addEventListener('click', newRace);
$('againBtn').addEventListener('click', newRace);

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
runners = COSTUMES.map(c => ({ ...c, x: 0, v: 0, phase: Math.random(), jump: 0, stumble: 0, done: 0, human: c.name === 'Du' }));
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
