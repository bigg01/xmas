// Schlittelbahn – endless downhill sled run, seen from above.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 360, H = 600;
const PLAYER_Y = 170;           // the sled stays here; the slope scrolls up
const START_SPEED = 170, MAX_SPEED = 470;

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const game = {
    state: 'title',             // title | play | crash | over
    paused: false,
    speed: START_SPEED,
    dist: 0,                    // pixels travelled
    cookies: 0,
    lives: 3,
    best: store.get('schlittelbahn.best', 0),
    objects: [],                // { kind, x, y, r, hit }
    spawnIn: 0,
    tracks: [],                 // sled tracks { x, y }
    particles: [],
    popups: [],
    time: 0,
    timer: 0,
};
const sled = { x: W / 2, vx: 0, air: 0, invuln: 0, lean: 0 };
const input = { left: false, right: false, touch: false, touchX: W / 2 };

const meters = () => Math.floor(game.dist / 20);
const points = () => meters() + game.cookies * 10;

function newGame() {
    Sound.unlock();
    Object.assign(game, { state: 'play', paused: false, speed: START_SPEED, dist: 0, cookies: 0, lives: 3, objects: [], spawnIn: 0, tracks: [], particles: [], popups: [] });
    Object.assign(sled, { x: W / 2, vx: 0, air: 0, invuln: 1.5, lean: 0 });
    showOverlay(null);
    $('pauseBtn').style.visibility = 'visible';
    updateHud();
    Sound.jingle();
}

// --------------------------------------------------------------------------
// Spawning: rows of obstacles with a guaranteed gap
// --------------------------------------------------------------------------
function spawnRow() {
    const difficulty = Math.min(1, game.dist / 30000);
    const count = 1 + Math.floor(Math.random() * (1.5 + difficulty * 2.5));
    const gapX = rand(50, W - 50);                // keep a free lane around here
    const gapW = 90 - difficulty * 25;
    const y = H + 40;
    const used = [];
    for (let i = 0; i < count; i++) {
        let x, tries = 0;
        do { x = rand(20, W - 20); tries++; } while ((Math.abs(x - gapX) < gapW / 2 + 20 || used.some(u => Math.abs(u - x) < 46)) && tries < 20);
        if (tries >= 20) continue;
        used.push(x);
        const r = Math.random();
        const kind = r < 0.62 ? 'tree' : r < 0.85 ? 'rock' : 'snowman';
        game.objects.push({ kind, x, y: y + rand(-20, 20), r: kind === 'tree' ? 15 : kind === 'rock' ? 12 : 13 });
    }
    // Goodies in or near the free lane
    if (Math.random() < 0.55) game.objects.push({ kind: 'cookie', x: gapX + rand(-20, 20), y: y + rand(30, 60), r: 11 });
    if (Math.random() < 0.12 + difficulty * 0.08) game.objects.push({ kind: 'ramp', x: gapX, y: y + 80, r: 18 });
    game.spawnIn = rand(120, 190) - difficulty * 50;
}

// --------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    if (game.paused || game.state === 'title' || game.state === 'over') return;

    if (game.state === 'crash') {
        game.speed = Math.max(0, game.speed - 600 * dt);
        scroll(dt);
        if ((game.timer -= dt) <= 0) {
            if (game.lives <= 0) return gameOver();
            game.state = 'play';
            game.speed = START_SPEED + Math.min(120, game.dist / 400);
            sled.invuln = 1.6;
        }
        return;
    }

    game.speed = Math.min(MAX_SPEED, game.speed + dt * 4);
    sled.invuln = Math.max(0, sled.invuln - dt);
    sled.air = Math.max(0, sled.air - dt);

    // Steering
    let target = 0;
    if (input.touch) target = Math.max(-1, Math.min(1, (input.touchX - sled.x) / 40));
    else target = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const maxV = 200 + game.speed * 0.35;
    sled.vx += (target * maxV - sled.vx) * Math.min(1, dt * 8);
    sled.x = Math.max(16, Math.min(W - 16, sled.x + sled.vx * dt));
    sled.lean = sled.vx / maxV;

    scroll(dt);
    if ((game.spawnIn -= game.speed * dt) <= 0) spawnRow();

    // Collisions
    for (const o of game.objects) {
        if (o.hit) continue;
        const dx = o.x - sled.x, dy = o.y - PLAYER_Y;
        if (Math.hypot(dx, dy) > o.r + 11) continue;
        if (o.kind === 'cookie') {
            o.hit = true;
            game.cookies++;
            popup(o.x, o.y, '+10', '#ffd54f');
            Sound.bell(1318.5 + (game.cookies % 4) * 98, 0, 0.18, 0.08);
            updateHud();
        } else if (o.kind === 'ramp') {
            if (!sled.air) {
                o.hit = true;
                sled.air = 0.9;
                popup(sled.x, PLAYER_Y - 20, 'Juhuii!', '#81d4fa');
                Sound.note(400, 0, 0.5, 0.1, 'triangle', 900);
            }
        } else if (!sled.air && !sled.invuln) {
            o.hit = true;
            crash(o);
        }
    }
    updateHud();
}

function scroll(dt) {
    const dy = game.speed * dt;
    game.dist += dy;
    for (const o of game.objects) o.y -= dy;
    game.objects = game.objects.filter(o => o.y > -60);
    for (const t of game.tracks) t.y -= dy;
    if (game.state === 'play' && !sled.air) game.tracks.push({ x: sled.x, y: PLAYER_Y });
    game.tracks = game.tracks.filter(t => t.y > -10).slice(-400);
    if (game.speed > 60 && Math.random() < 0.5) {
        game.particles.push({ x: sled.x + rand(-6, 6), y: PLAYER_Y - 14, vx: rand(-20, 20), vy: -game.speed * 0.3, t: 0, life: 0.35, color: '#ffffff' });
    }
}

function crash(o) {
    game.lives--;
    game.state = 'crash';
    game.timer = 1.1;
    for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(40, 160);
        game.particles.push({ x: sled.x, y: PLAYER_Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.4, 0.8), color: i % 3 ? '#ffffff' : o.kind === 'tree' ? '#2e7d32' : '#90a4ae' });
    }
    Sound.noise(0.35, 0.25, 1200);
    vibrate([50, 30, 90]);
    updateHud();
}

function gameOver() {
    game.state = 'over';
    $('pauseBtn').style.visibility = 'hidden';
    const p = points();
    const record = p > game.best;
    if (record) { game.best = p; store.set('schlittelbahn.best', p); }
    $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'Bruchlandig!';
    $('overScore').textContent = `${fmt(p)} Pünkt`;
    $('overText').textContent = `${fmt(meters())} Meter und ${game.cookies} Guetzli.`;
    record ? Sound.jingle() : Sound.sad();
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'schlittelbahn', p, meters());
    updateHud();
}

function popup(x, y, text, color) { game.popups.push({ x, y, text, color, t: 0 }); }

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H); }

function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function drawTree(x, y) {
    ctx.fillStyle = 'rgba(30,60,100,0.15)';
    ctx.beginPath(); ctx.ellipse(x + 6, y + 10, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1b5e20'; circle(x, y, 17);
    ctx.fillStyle = '#2e7d32'; circle(x - 2, y - 2, 12);
    ctx.fillStyle = '#43a047'; circle(x - 3, y - 4, 7);
    ctx.fillStyle = '#ffffff';
    circle(x - 7, y - 6, 3); circle(x + 5, y - 9, 2.5); circle(x + 2, y + 4, 2);
}
function drawRock(x, y) {
    ctx.fillStyle = 'rgba(30,60,100,0.15)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 8, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#78909c';
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 6); ctx.lineTo(x - 9, y - 8); ctx.lineTo(x + 4, y - 12); ctx.lineTo(x + 13, y - 2); ctx.lineTo(x + 10, y + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(x - 9, y - 8); ctx.lineTo(x + 4, y - 12); ctx.lineTo(x + 8, y - 6); ctx.lineTo(x - 6, y - 4); ctx.closePath(); ctx.fill();
}
function drawSnowman(x, y) {
    ctx.fillStyle = 'rgba(30,60,100,0.15)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 10, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f8ff'; circle(x, y + 3, 12);
    ctx.fillStyle = '#ffffff'; circle(x, y - 8, 8);
    ctx.fillStyle = '#212121'; ctx.fillRect(x - 7, y - 16, 14, 3); ctx.fillRect(x - 4, y - 24, 8, 9);
    ctx.fillStyle = '#e53935'; ctx.fillRect(x - 8, y - 2, 16, 3);
    ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 5); ctx.lineTo(x + 7, y - 6); ctx.fill();
}
function drawCookie(x, y) {
    const s = 1 + Math.sin(game.time * 6 + x) * 0.08;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(255,213,79,0.3)'; circle(0, 0, 13);
    ctx.fillStyle = '#8d5524';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 4.5 : 10, a = -Math.PI / 2 + i * Math.PI / 5;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fffdf5'; circle(0, 0, 4);
    ctx.restore();
}
function drawRamp(x, y) {
    ctx.fillStyle = '#b3e5fc';
    ctx.beginPath(); ctx.moveTo(x - 24, y + 10); ctx.lineTo(x + 24, y + 10); ctx.lineTo(x + 18, y - 12); ctx.lineTo(x - 18, y - 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(x - 18, y - 14, 36, 4);
    ctx.fillStyle = '#e53935';
    for (const dx of [-8, 8]) { ctx.beginPath(); ctx.moveTo(x + dx - 5, y + 4); ctx.lineTo(x + dx + 5, y + 4); ctx.lineTo(x + dx, y - 5); ctx.fill(); }
}
function drawSled(x, y, lean, air) {
    const s = 1 + (air > 0 ? Math.sin((0.9 - air) / 0.9 * Math.PI) * 0.45 : 0);
    if (air > 0) { ctx.fillStyle = 'rgba(30,60,100,0.2)'; ctx.beginPath(); ctx.ellipse(x + 10 * s, y + 12 * s, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(-lean * 0.35 + Math.PI);   // pointing down the slope
    // runners
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-9, -14); ctx.lineTo(-9, 12); ctx.quadraticCurveTo(-9, 17, -5, 17); ctx.moveTo(9, -14); ctx.lineTo(9, 12); ctx.quadraticCurveTo(9, 17, 5, 17); ctx.stroke();
    // sled body
    ctx.fillStyle = '#c62828'; ctx.fillRect(-8, -12, 16, 24);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-8, -12, 16, 3);
    // Christchindli seen from above: white robe, golden curls, crown
    ctx.fillStyle = '#ffffff'; circle(0, -2, 7);
    ctx.fillStyle = '#ffcc33'; circle(0, 6, 7);
    ctx.fillStyle = '#ffc107'; ctx.beginPath(); ctx.arc(0, 6, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff59d'; circle(0, 6, 1.6);
    // wings
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const flap = Math.sin(game.time * 12) * 0.2;
    ctx.beginPath(); ctx.ellipse(-11, 0, 6, 3, 0.4 + flap, 0, Math.PI * 2); ctx.ellipse(11, 0, 6, 3, -0.4 - flap, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    ctx.fillStyle = '#eef5ff';
    ctx.fillRect(0, 0, W, H);
    // subtle snow texture moving with the slope
    ctx.fillStyle = 'rgba(160, 190, 230, 0.25)';
    const off = game.dist % 60;
    for (let y = -off; y < H; y += 60) for (let x = (y / 60 % 2) * 30; x < W; x += 60) circle(x + 10, y + 20, 2);
    // edges of the run
    ctx.fillStyle = 'rgba(46, 125, 50, 0.25)';
    ctx.fillRect(0, 0, 6, H); ctx.fillRect(W - 6, 0, 6, H);

    // sled tracks
    ctx.strokeStyle = 'rgba(120, 160, 210, 0.35)';
    ctx.lineWidth = 2;
    for (const dx of [-7, 7]) {
        ctx.beginPath();
        game.tracks.forEach((t, i) => (i ? ctx.lineTo(t.x + dx, t.y) : ctx.moveTo(t.x + dx, t.y)));
        ctx.stroke();
    }

    const objs = [...game.objects].sort((a, b) => a.y - b.y);
    for (const o of objs) {
        if (o.hit && o.kind === 'cookie') continue;
        if (o.kind === 'ramp') drawRamp(o.x, o.y);
    }
    for (const o of objs) {
        if (o.hit && o.kind === 'cookie') continue;
        if (o.kind === 'tree') drawTree(o.x, o.y);
        else if (o.kind === 'rock') drawRock(o.x, o.y);
        else if (o.kind === 'snowman') drawSnowman(o.x, o.y);
        else if (o.kind === 'cookie') drawCookie(o.x, o.y);
    }

    const blink = sled.invuln > 0 && Math.floor(game.time * 10) % 2 === 0;
    if (game.state !== 'title' && !(game.state === 'crash' && Math.floor(game.time * 8) % 2) && !blink) drawSled(sled.x, PLAYER_Y, sled.lean, sled.air);
    if (game.state === 'title') drawSled(W / 2, PLAYER_Y, 0, 0);

    for (const p of game.particles) {
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        circle(p.x, p.y, 2.4);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const p of game.popups) {
        ctx.globalAlpha = 1 - p.t;
        ctx.font = '700 16px Fredoka, sans-serif';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.strokeText(p.text, p.x, p.y - p.t * 30);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y - p.t * 30);
    }
    ctx.globalAlpha = 1;

    // speed meter
    if (game.state !== 'title') {
        ctx.fillStyle = 'rgba(13, 27, 62, 0.55)';
        ctx.fillRect(10, H - 18, 100, 8);
        ctx.fillStyle = '#e53935';
        ctx.fillRect(10, H - 18, 100 * (game.speed - START_SPEED * 0.5) / (MAX_SPEED - START_SPEED * 0.5), 8);
    }
}

function updateHud() {
    $('hudDist').textContent = fmt(meters());
    $('hudCookies').textContent = fmt(game.cookies);
    $('hudBest').textContent = fmt(game.best);
    $('hudLives').textContent = '❤️'.repeat(Math.max(0, game.lives)) || '–';
}

function setPaused(on) {
    if (game.state !== 'play' && game.state !== 'crash') return;
    game.paused = on;
    showOverlay(on ? $('pauseOverlay') : null);
    $('pauseBtn').textContent = on ? '▶' : '⏸';
}

// --------------------------------------------------------------------------
document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { input.left = true; input.touch = false; e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { input.right = true; input.touch = false; e.preventDefault(); }
    else if ((e.key === ' ' || e.key === 'Enter') && (game.state === 'title' || game.state === 'over')) { e.preventDefault(); newGame(); }
    else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused(!game.paused);
});
document.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = false;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = false;
});
const toX = cx => { const r = canvas.getBoundingClientRect(); return (cx - r.left) / r.width * W; };
stage.addEventListener('pointerdown', e => { if (e.target.closest('.overlay')) return; input.touch = true; input.touchX = toX(e.clientX); });
stage.addEventListener('pointermove', e => { if (input.touch) input.touchX = toX(e.clientX); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(ev, () => { input.touch = false; });
if (Kit.isTouch()) $('hint').textContent = 'Finger ufs Spielfeld und nach links oder rächts zieh';

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('pauseBtn').addEventListener('click', () => setPaused(!game.paused));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

let last = performance.now();
function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
Kit.init();
$('pauseBtn').style.visibility = 'hidden';
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
