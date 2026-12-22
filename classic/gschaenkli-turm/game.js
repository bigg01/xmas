// Gschänkli-Turm – one-tap stacking game with presents.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 360, H = 600;
const BH = 28;                 // block height
const BASE_W = 200;
const PERFECT = 5;             // px tolerance for a perfect drop
const COLORS = [
    ['#e53935', '#ffd54f'], ['#43a047', '#ffffff'], ['#1e88e5', '#ffd54f'], ['#8e24aa', '#ffffff'],
    ['#fb8c00', '#ffffff'], ['#00897b', '#ffd54f'], ['#d81b60', '#ffffff'], ['#fdd835', '#e53935'],
];

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const game = {
    state: 'title',         // title | play | over
    tower: [],              // { x, w, color }
    moving: null,           // { x, w, dir, speed, color }
    debris: [],             // falling cut-offs { x, y, w, vy, vx, rot, vr, color }
    particles: [],
    popups: [],
    camY: 0,                // world y of the screen top (world y grows upwards in "levels")
    camTarget: 0,
    combo: 0,
    best: store.get('gschaenkliTurm.best', 0),
    time: 0,
    flakes: Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: rand(0.6, 2), v: rand(12, 30) })),
};

const score = () => Math.max(0, game.tower.length - 1);
const blockY = i => H - 70 - i * BH;          // world-space top of block i (before camera)

function newGame() {
    Sound.unlock();
    game.tower = [{ x: (W - BASE_W) / 2, w: BASE_W, color: COLORS[0] }];
    game.debris = [];
    game.particles = [];
    game.popups = [];
    game.combo = 0;
    game.camY = game.camTarget = 0;
    spawnMoving();
    game.state = 'play';
    showOverlay(null);
    updateHud();
}

function spawnMoving() {
    const top = game.tower[game.tower.length - 1];
    const n = game.tower.length;
    const fromLeft = n % 2 === 1;
    game.moving = {
        x: fromLeft ? -top.w : W,
        w: top.w,
        dir: fromLeft ? 1 : -1,
        speed: Math.min(330, 120 + n * 7),
        color: COLORS[n % COLORS.length],
    };
}

function drop() {
    if (game.state !== 'play' || !game.moving) return;
    const m = game.moving;
    const top = game.tower[game.tower.length - 1];
    const y = blockY(game.tower.length);
    const left = Math.max(m.x, top.x), right = Math.min(m.x + m.w, top.x + top.w);
    const overlap = right - left;

    if (overlap <= 0) {
        game.debris.push({ x: m.x, y, w: m.w, vy: 0, vx: m.dir * 40, rot: 0, vr: m.dir * 2, color: m.color });
        game.moving = null;
        gameOver();
        return;
    }

    let x = left, w = overlap;
    if (Math.abs(m.x - top.x) <= PERFECT) {
        // Perfect: snap onto the block below
        x = top.x;
        w = top.w;
        game.combo++;
        if (game.combo >= 3 && w < BASE_W) {
            const grow = Math.min(12, BASE_W - w);
            x = Math.max(0, x - grow / 2);
            w += grow;
            popup(x + w / 2, y - 10, 'Breiter! ✨', '#69f0ae');
        } else {
            popup(x + w / 2, y - 10, 'Perfekt!', '#ffd54f');
        }
        sparkle(x + w / 2, y + BH / 2);
        Sound.bell(784 + Math.min(game.combo, 8) * 98, 0, 0.35, 0.14);
        vibrate(15);
    } else {
        game.combo = 0;
        // Cut-off piece falls away
        const cutX = m.x < top.x ? m.x : right;
        const cutW = m.w - overlap;
        game.debris.push({ x: cutX, y, w: cutW, vy: 0, vx: (m.x < top.x ? -1 : 1) * 30, rot: 0, vr: (m.x < top.x ? -1 : 1) * 1.5, color: m.color });
        Sound.note(520 + Math.min(score(), 30) * 12, 0, 0.12, 0.1, 'triangle');
    }

    game.tower.push({ x, w, color: m.color });
    game.camTarget = Math.max(0, (game.tower.length - 9) * BH);
    spawnMoving();
    updateHud();
}

function gameOver() {
    game.state = 'over';
    Sound.noise(0.4, 0.2, 900);
    Sound.sad();
    vibrate([40, 30, 80]);
    const s = score();
    const record = s > 0 && s > game.best;
    if (record) { game.best = s; store.set('gschaenkliTurm.best', s); }
    setTimeout(() => {
        $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'Umgheit!';
        $('overScore').textContent = `${fmt(s)} Gschänkli`;
        $('overText').textContent = s >= 30 ? 'Wow, en Turm bis is Himmelriich!'
            : s >= 15 ? 'Starch! S Christchindli isch stolz.' : 'Probiers nomal – guet zile!';
        showOverlay($('overOverlay'));
        Kit.Scores.show($('overScores'), 'gschaenkli-turm', s, 0, 'Gschänkli');
        if (record) Sound.jingle();
        updateHud();
    }, 900);
}

function popup(x, y, text, color) { game.popups.push({ x, y, text, color, t: 0 }); }
function sparkle(x, y) {
    for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(40, 140);
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 0.8), color: i % 2 ? '#ffd54f' : '#ffffff' });
    }
}

function update(dt) {
    game.time += dt;
    if (game.state === 'play' && game.moving) {
        const m = game.moving;
        m.x += m.dir * m.speed * dt;
        if (m.x + m.w > W + 10 && m.dir > 0) m.dir = -1;
        if (m.x < -10 && m.dir < 0) m.dir = 1;
    }
    game.camY += (game.camTarget - game.camY) * Math.min(1, dt * 6);
    game.debris = game.debris.filter(d => {
        d.vy += 900 * dt;
        d.y += d.vy * dt;
        d.x += d.vx * dt;
        d.rot += d.vr * dt;
        return d.y - game.camY < H + 200;
    });
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    for (const f of game.flakes) { f.y += f.v * dt; if (f.y > H) { f.y = -4; f.x = Math.random() * W; } }
}

// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H); render(); }     // resizing clears the canvas

function drawPresent(x, y, w, color, bow) {
    const [box, ribbon] = color;
    ctx.fillStyle = box;
    ctx.fillRect(x, y, w, BH);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(x, y + BH - 5, w, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = ribbon;
    const rw = Math.min(8, w * 0.2);
    ctx.fillRect(x + w / 2 - rw / 2, y, rw, BH);
    if (bow && w > 16) {
        ctx.beginPath();
        ctx.ellipse(x + w / 2 - 7, y - 4, 7, 4, -0.5, 0, Math.PI * 2);
        ctx.ellipse(x + w / 2 + 7, y - 4, 7, 4, 0.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    // Sky darkens and northern lights appear as the tower grows
    const h = Math.min(1, score() / 40);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `rgb(${11 - h * 6}, ${21 - h * 10}, ${56 - h * 20})`);
    sky.addColorStop(1, '#1d3270');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    if (h > 0.2) {
        ctx.globalAlpha = (h - 0.2) * 0.6;
        const g = ctx.createLinearGradient(0, 40, W, 160);
        g.addColorStop(0, 'rgba(105,240,174,0)');
        g.addColorStop(0.5, 'rgba(105,240,174,0.5)');
        g.addColorStop(1, 'rgba(64,196,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 120 + Math.sin(game.time) * 10);
        ctx.quadraticCurveTo(W / 2, 30 + Math.sin(game.time * 0.7) * 20, W, 110);
        ctx.lineTo(W, 150);
        ctx.quadraticCurveTo(W / 2, 80, 0, 170);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const f of game.flakes) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }

    ctx.save();
    ctx.translate(0, game.camY);
    // Snowy ground with a little tree
    ctx.fillStyle = '#e8f1ff';
    ctx.fillRect(0, H - 42, W, 400);
    ctx.fillStyle = '#1b5e20';
    for (const tx of [40, 320]) {
        ctx.beginPath();
        ctx.moveTo(tx, H - 110);
        ctx.lineTo(tx + 24, H - 42);
        ctx.lineTo(tx - 24, H - 42);
        ctx.fill();
    }
    // Table the presents sit on
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect((W - BASE_W) / 2 - 10, H - 70 + BH, BASE_W + 20, 8);

    game.tower.forEach((b, i) => drawPresent(b.x, blockY(i), b.w, b.color, i === game.tower.length - 1 && !game.moving));
    if (game.moving) drawPresent(game.moving.x, blockY(game.tower.length), game.moving.w, game.moving.color, true);
    for (const d of game.debris) {
        ctx.save();
        ctx.translate(d.x + d.w / 2, d.y + BH / 2);
        ctx.rotate(d.rot);
        drawPresent(-d.w / 2, -BH / 2, d.w, d.color, false);
        ctx.restore();
    }
    for (const p of game.particles) {
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const p of game.popups) {
        ctx.globalAlpha = 1 - p.t;
        ctx.font = '700 18px Fredoka, sans-serif';
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y - p.t * 30);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Big height counter
    if (game.state !== 'title') {
        ctx.font = '700 44px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(String(score()), W / 2, 64);
    }
}

function updateHud() {
    $('hudScore').textContent = fmt(score());
    $('hudBest').textContent = fmt(game.best);
    $('hudCombo').textContent = game.combo ? `${game.combo}×` : '–';
}

// --------------------------------------------------------------------------
stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.overlay')) return;
    drop();
});
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;          // typing the name for the leaderboard
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.repeat) return;
        if (game.state === 'play') drop();
        else if (document.querySelector('.overlay.show')) newGame();    // not while the tower is still falling
    }
});
$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
if (Kit.isTouch()) $('hint').textContent = 'Tipp eifach ufs Spielfeld';

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
Kit.init();
game.tower = [{ x: (W - BASE_W) / 2, w: BASE_W, color: COLORS[0] }];
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
