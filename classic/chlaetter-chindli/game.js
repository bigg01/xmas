// Chlätter-Chindli – climb the sloped beams and ladders, jump the coal sacks rolling down.
'use strict';

const { $, store, fmt, rand, Sound, showOverlay, vibrate } = Kit;
const W = 360, H = 540;
const GRAV = 900, JUMP_V = -265, WALK = 88, CLIMB = 62;
const PR = 9;                     // player half width
const SACK_R = 8;

// Beams, bottom to top. A sack rolls towards the lower end and drops off there.
const BEAMS = [
    { x1: 0, x2: 360, y1: 526, y2: 526 },
    { x1: 0, x2: 320, y1: 446, y2: 460 },
    { x1: 40, x2: 360, y1: 376, y2: 362 },
    { x1: 0, x2: 320, y1: 290, y2: 304 },
    { x1: 40, x2: 360, y1: 218, y2: 204 },
    { x1: 0, x2: 320, y1: 120, y2: 132 },
    { x1: 140, x2: 250, y1: 58, y2: 58 },        // the goal ledge with the present
];
const LADDERS = [
    { x: 262, from: 0 }, { x: 70, from: 0, broken: true },
    { x: 92, from: 1 }, { x: 196, from: 1 },
    { x: 152, from: 2 }, { x: 276, from: 2 },
    { x: 100, from: 3 }, { x: 228, from: 3, broken: true },
    { x: 286, from: 4 }, { x: 150, from: 4 },
    { x: 200, from: 5 },
];
const beamY = (i, x) => { const b = BEAMS[i]; return b.y1 + (b.y2 - b.y1) * ((x - b.x1) / (b.x2 - b.x1)); };
// which way a sack rolls on beam i (+1 right, -1 left)
const rollDir = i => i === 0 ? -1 : BEAMS[i].y2 > BEAMS[i].y1 ? 1 : -1;
const ladderTop = l => beamY(l.from + 1, l.x);
const ladderBottom = l => beamY(l.from, l.x);

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const input = { left: false, right: false, up: false, down: false, jump: false };
const game = {
    state: 'title',      // title | play | dying | clear | over
    paused: false,
    level: 1, score: 0, lives: 3, bonus: 0,
    sacks: [], stars: [], particles: [], popups: [],
    throwIn: 0, bonusT: 0, timer: 0, time: 0,
    best: store.get('chlaetterChindli.best', 0),
};
const P = { x: 40, y: 0, vx: 0, vy: 0, beam: 0, mode: 'walk', ladder: null, face: 1, star: 0, walkT: 0 };
const boss = { arm: 0 };

// --------------------------------------------------------------------------
function newGame() {
    Sound.unlock();
    Object.assign(game, { level: 1, score: 0, lives: 3 });
    startLevel();
    $('pauseBtn').style.visibility = 'visible';
    Sound.jingle();
}

function startLevel() {
    Object.assign(game, { state: 'play', paused: false, sacks: [], particles: [], popups: [], throwIn: 1.2, bonus: 3000 + game.level * 1000, bonusT: 0 });
    game.stars = [{ x: 300, beam: 1, taken: false }, { x: 70, beam: 3, taken: false }];
    Object.assign(P, { x: 30, y: beamY(0, 30), vx: 0, vy: 0, beam: 0, mode: 'walk', ladder: null, face: 1, star: 0 });
    showOverlay(null);
    updateHud();
}

const cfg = () => ({
    speed: Math.min(150, 78 + game.level * 10),
    every: Math.max(1.1, 2.7 - game.level * 0.25),
    ladderChance: Math.min(0.5, 0.22 + game.level * 0.04),
});

// --------------------------------------------------------------------------
function update(dt) {
    game.time += dt;
    game.particles = game.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; return p.t < p.life; });
    game.popups = game.popups.filter(p => (p.t += dt) < 1);
    boss.arm = Math.max(0, boss.arm - dt);
    if (game.paused || game.state === 'title' || game.state === 'over') return;

    if (game.state === 'dying' || game.state === 'clear') {
        if ((game.timer -= dt) <= 0) {
            if (game.state === 'clear') { game.level++; startLevel(); }
            else if (game.lives <= 0) gameOver();
            else startLevel();
        }
        return;
    }

    // Bonus counts down; at zero you lose a life
    game.bonusT += dt;
    if (game.bonusT >= 2) {
        game.bonusT -= 2;
        game.bonus = Math.max(0, game.bonus - 100);
        if (game.bonus === 0) return die();
        updateHud();
    }

    updatePlayer(dt);
    updateSacks(dt);

    // Schmutzli throws a new sack
    if ((game.throwIn -= dt) <= 0) {
        game.throwIn = cfg().every * rand(0.75, 1.25);
        boss.arm = 0.4;
        game.sacks.push({ x: 46, y: beamY(5, 46) - SACK_R, beam: 5, dir: 1, mode: 'roll', vy: 0, rot: 0, jumped: false, ladder: null });
        Sound.note(140, 0, 0.12, 0.08, 'square');
    }

    // Goal
    if (P.beam === 6 && P.mode === 'walk' && Math.abs(P.x - 222) < 18) levelClear();
}

function updatePlayer(dt) {
    P.star = Math.max(0, P.star - dt);
    if (P.mode === 'climb') {
        const l = P.ladder;
        const top = ladderTop(l), bottom = ladderBottom(l);
        const reach = l.broken ? bottom - (bottom - top) * 0.45 : top;   // broken ladders only go part way
        input.jump = false;
        let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        P.y += dy * CLIMB * dt;
        P.walkT += Math.abs(dy) * dt;
        if (P.y >= bottom) { P.y = bottom; P.mode = 'walk'; P.beam = l.from; P.ladder = null; }
        else if (P.y <= reach) {
            P.y = reach;
            if (!l.broken) { P.mode = 'walk'; P.beam = l.from + 1; P.ladder = null; }
        }
        return;
    }
    if (P.mode === 'walk') {
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir) P.face = dir;
        P.vx = dir * WALK;
        P.walkT += Math.abs(dir) * dt;
        // Start climbing?
        const near = LADDERS.find(l => Math.abs(l.x - P.x) < 9 && ((input.up && l.from === P.beam) || (input.down && l.from + 1 === P.beam && !l.broken)));
        if (near && (input.up || input.down)) {
            P.mode = 'climb';
            P.ladder = near;
            P.x = near.x;
            P.vx = 0;
            return;
        }
        if (input.jump) {
            input.jump = false;
            P.mode = 'air';
            P.vy = JUMP_V;
            Sound.note(520, 0, 0.12, 0.08, 'triangle', 900);
            return;
        }
        P.x = clampToBeam(P.beam, P.x + P.vx * dt);
        P.y = beamY(P.beam, P.x);
        return;
    }
    // In the air
    input.jump = false;
    P.vy += GRAV * dt;
    P.x = clampToBeam(P.beam, P.x + P.vx * dt);
    P.y += P.vy * dt;
    const ground = beamY(P.beam, P.x);
    if (P.vy > 0 && P.y >= ground) { P.y = ground; P.vy = 0; P.mode = 'walk'; }
}

function clampToBeam(i, x) {
    const b = BEAMS[i];
    return Math.max(b.x1 + PR, Math.min(b.x2 - PR, x));
}

function updateSacks(dt) {
    const c = cfg();
    for (const s of game.sacks) {
        if (s.mode === 'roll') {
            s.x += s.dir * c.speed * dt;
            s.rot += s.dir * c.speed * dt / SACK_R;
            const b = BEAMS[s.beam];
            s.y = beamY(s.beam, Math.max(b.x1, Math.min(b.x2, s.x))) - SACK_R;
            // Maybe take a ladder down (once per ladder), more likely when the player is below
            for (const l of LADDERS) {
                if (l.from + 1 !== s.beam || l.broken || Math.abs(l.x - s.x) > 2 || s.lastLadder === l) continue;
                s.lastLadder = l;
                const chance = c.ladderChance + (P.beam < s.beam && Math.abs(P.x - l.x) < 80 ? 0.25 : 0);
                if (Math.random() < chance) { s.mode = 'ladder'; s.ladder = l; s.x = l.x; }
                break;
            }
            if (s.beam === 0) { if (s.x < -SACK_R || s.x > W + SACK_R) s.dead = true; }
            else if (s.x < b.x1 - 2 || s.x > b.x2 + 2) { s.mode = 'fall'; s.vy = 40; }
        } else if (s.mode === 'ladder') {
            s.y += c.speed * 0.8 * dt;
            if (s.y + SACK_R >= ladderBottom(s.ladder)) {
                s.beam = s.ladder.from;
                s.mode = 'roll';
                s.dir = rollDir(s.beam);
            }
        } else if (s.mode === 'fall') {
            s.vy += GRAV * dt;
            s.y += s.vy * dt;
            s.x += s.dir * 20 * dt;
            const below = s.beam - 1;
            if (below >= 0 && s.y + SACK_R >= beamY(below, Math.max(BEAMS[below].x1, Math.min(BEAMS[below].x2, s.x)))) {
                s.beam = below;
                s.mode = 'roll';
                s.dir = rollDir(below);
                s.lastLadder = null;
                Sound.note(90, 0, 0.08, 0.06, 'triangle');
            }
        }
        // Player interaction
        const px = P.x, py = P.y - 12;
        const d = Math.hypot(s.x - px, s.y - py);
        if (d < SACK_R + 8) {
            if (P.star > 0) {
                s.dead = true;
                addScore(300, s.x, s.y);
                puff(s.x, s.y, '#5d4037', 14);
                Sound.noise(0.2, 0.15, 1200);
            } else if (game.state === 'play') {
                return die();
            }
        } else if (!s.jumped && P.mode === 'air' && Math.abs(s.x - px) < 10 && s.y > P.y - 4 && s.y - P.y < 40 && s.beam === P.beam) {
            s.jumped = true;
            addScore(100, s.x, s.y - 20);
            Sound.bell(1046.5, 0, 0.2, 0.08);
        }
    }
    game.sacks = game.sacks.filter(s => !s.dead);
    // Stars
    for (const st of game.stars) {
        if (st.taken) continue;
        if (Math.abs(st.x - P.x) < 14 && Math.abs(beamY(st.beam, st.x) - 14 - (P.y - 12)) < 20) {
            st.taken = true;
            P.star = 7;
            addScore(200, st.x, beamY(st.beam, st.x) - 20);
            Sound.chime();
        }
    }
}

function addScore(n, x, y) {
    game.score += n;
    game.popups.push({ x, y, text: `+${n}`, t: 0 });
    updateHud();
}

function puff(x, y, color, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = rand(30, 140);
        game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.3, 0.7), color });
    }
}

function die() {
    game.state = 'dying';
    game.timer = 1.6;
    game.lives--;
    puff(P.x, P.y - 12, '#ffffff', 22);
    Sound.sad();
    vibrate([60, 40, 100]);
    updateHud();
}

function levelClear() {
    game.state = 'clear';
    game.timer = 2.2;
    addScore(game.bonus, P.x, P.y - 30);
    puff(222, 44, '#ffd54f', 30);
    Sound.jingle();
}

function gameOver() {
    game.state = 'over';
    $('pauseBtn').style.visibility = 'hidden';
    const record = game.score > game.best;
    if (record) { game.best = game.score; store.set('chlaetterChindli.best', game.score); }
    $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : 'Fertig gspilt';
    $('overScore').textContent = `${fmt(game.score)} Pünkt`;
    $('overText').textContent = `Du bisch bis Level ${game.level} cho.`;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'chlaetter-chindli', game.score, game.level);
}

// --------------------------------------------------------------------------
// Rendering
// --------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 10); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function drawBeam(b) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.lineTo(b.x2, b.y2 + 9); ctx.lineTo(b.x1, b.y1 + 9); ctx.closePath();
    ctx.fillStyle = '#b71c1c';
    ctx.fill();
    ctx.clip();
    // candy cane stripes
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    for (let x = b.x1 - 20; x < b.x2 + 20; x += 16) { ctx.beginPath(); ctx.moveTo(x, Math.min(b.y1, b.y2) - 5); ctx.lineTo(x + 14, Math.max(b.y1, b.y2) + 14); ctx.stroke(); }
    ctx.restore();
    // snow on top
    ctx.strokeStyle = '#f4f8ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1 - 1); ctx.lineTo(b.x2, b.y2 - 1); ctx.stroke();
}

function drawLadder(l) {
    const top = ladderTop(l) + 9, bottom = ladderBottom(l);
    const reach = l.broken ? bottom - (bottom - top) * 0.5 : top;
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(l.x - 8, bottom); ctx.lineTo(l.x - 8, reach);
    ctx.moveTo(l.x + 8, bottom); ctx.lineTo(l.x + 8, reach);
    if (l.broken) { ctx.moveTo(l.x - 8, top); ctx.lineTo(l.x - 8, top + 8); ctx.moveTo(l.x + 8, top); ctx.lineTo(l.x + 8, top + 8); }
    for (let y = bottom - 6; y > reach; y -= 9) { ctx.moveTo(l.x - 8, y); ctx.lineTo(l.x + 8, y); }
    ctx.stroke();
}

function drawSack(s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.fillStyle = '#6d4c41';
    circle(0, 0, SACK_R);
    ctx.fillStyle = '#4e342e';
    ctx.fillRect(-SACK_R, -1.5, SACK_R * 2, 3);
    ctx.fillStyle = '#212121';
    circle(-3, -4, 2); circle(3, 3, 2);
    ctx.restore();
}

function drawPlayer() {
    const x = P.x, y = P.y;
    const blink = game.state === 'dying' && Math.floor(game.time * 10) % 2;
    if (blink) return;
    ctx.save();
    ctx.translate(x, y);
    if (P.mode !== 'climb') ctx.scale(P.face, 1);
    if (P.star > 0) { ctx.fillStyle = `rgba(255,213,79,${0.3 + Math.sin(game.time * 12) * 0.15})`; circle(0, -12, 17); }
    const step = Math.sin(P.walkT * 16) * 3;
    // robe
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(4, -17); ctx.lineTo(-4, -17); ctx.fill();
    ctx.fillStyle = '#ffd54f'; ctx.fillRect(-5, -10, 10, 2);
    // feet
    ctx.fillStyle = '#ffe0b2';
    ctx.fillRect(-5 + (P.mode === 'walk' ? step : 0), -1, 3, 2); ctx.fillRect(2 - (P.mode === 'walk' ? step : 0), -1, 3, 2);
    // wings
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-8, -13, 6, 3, -0.6 + Math.sin(game.time * 8) * 0.2, 0, Math.PI * 2); ctx.fill();
    // head, hair, crown
    ctx.fillStyle = '#ffe0b2'; circle(0, -21, 5);
    ctx.fillStyle = '#ffcc33'; ctx.beginPath(); ctx.arc(0, -22, 5.6, Math.PI * 0.9, Math.PI * 2.1); ctx.fill(); ctx.fillRect(-6, -22, 2.5, 6);
    ctx.fillStyle = '#ffc107'; ctx.fillRect(-4, -29, 8, 3);
    ctx.fillStyle = '#5d4037'; if (P.mode !== 'climb') circle(2.5, -21, 0.9);
    ctx.restore();
}

function drawBoss() {
    const x = 26, y = beamY(5, 26);
    ctx.save();
    ctx.translate(x, y);
    // dark brown hooded robe, big beard, rosy face (Samichlaus' helper)
    ctx.fillStyle = '#3e2723';
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(9, -30); ctx.lineTo(-9, -30); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -36, 10, Math.PI, 0); ctx.lineTo(10, -28); ctx.lineTo(-10, -28); ctx.fill();
    ctx.fillStyle = '#ffccbc'; circle(0, -32, 6);
    ctx.fillStyle = '#9e9e9e'; ctx.beginPath(); ctx.moveTo(-7, -31); ctx.quadraticCurveTo(0, -12, 7, -31); ctx.fill();
    ctx.fillStyle = '#212121'; circle(-2.5, -34, 1); circle(2.5, -34, 1);
    ctx.strokeStyle = '#212121'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-5, -37.5); ctx.lineTo(-1, -36.5); ctx.moveTo(5, -37.5); ctx.lineTo(1, -36.5); ctx.stroke();
    // arm throwing
    ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8, -22); ctx.lineTo(boss.arm > 0 ? 18 : 12, boss.arm > 0 ? -12 : -28); ctx.stroke();
    // sack pile
    ctx.restore();
    ctx.fillStyle = '#6d4c41';
    for (const [dx, dy] of [[-18, -6], [-10, -6], [-14, -14]]) circle(x + dx + 2, y + dy, 6);
}

function drawGoal() {
    const x = 222, y = 58;
    ctx.fillStyle = '#43a047'; ctx.fillRect(x - 12, y - 22, 24, 22);
    ctx.fillStyle = '#ffd54f'; ctx.fillRect(x - 2, y - 22, 4, 22); ctx.fillRect(x - 12, y - 13, 24, 4);
    ctx.beginPath(); ctx.ellipse(x - 6, y - 25, 6, 3.5, -0.5, 0, Math.PI * 2); ctx.ellipse(x + 6, y - 25, 6, 3.5, 0.5, 0, Math.PI * 2); ctx.fill();
    const glow = 0.4 + Math.sin(game.time * 4) * 0.2;
    ctx.fillStyle = `rgba(255,213,79,${glow * 0.3})`; circle(x, y - 12, 24);
}

function drawStar(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(game.time * 2);
    ctx.fillStyle = '#8d5524';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = -Math.PI / 2 + i * Math.PI / 5; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fffdf5'; circle(0, 0, 3.5);
    ctx.restore();
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b1538');
    bg.addColorStop(1, '#1d2f6b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // attic window with moon
    ctx.fillStyle = '#2a3f7a'; ctx.fillRect(282, 30, 50, 50);
    ctx.fillStyle = '#fff8e1'; circle(300, 50, 10);
    ctx.fillStyle = '#2a3f7a'; circle(305, 46, 9);
    ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 3; ctx.strokeRect(282, 30, 50, 50);
    ctx.beginPath(); ctx.moveTo(307, 30); ctx.lineTo(307, 80); ctx.moveTo(282, 55); ctx.lineTo(332, 55); ctx.stroke();

    for (const l of LADDERS) drawLadder(l);
    for (const b of BEAMS) drawBeam(b);
    drawGoal();
    for (const st of game.stars) if (!st.taken) drawStar(st.x, beamY(st.beam, st.x) - 14 + Math.sin(game.time * 3) * 2);
    drawBoss();
    // furnace at the bottom left that swallows sacks
    ctx.fillStyle = '#424242'; ctx.fillRect(0, 498, 22, 28);
    ctx.fillStyle = `rgba(255,${120 + Math.sin(game.time * 9) * 40},0,0.9)`; ctx.fillRect(4, 506, 14, 14);
    for (const s of game.sacks) drawSack(s);
    if (game.state !== 'title') drawPlayer();

    for (const p of game.particles) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.color; circle(p.x, p.y, 2.5); }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = '700 14px Fredoka, sans-serif';
    for (const p of game.popups) {
        ctx.globalAlpha = 1 - p.t;
        ctx.fillStyle = '#ffd54f';
        ctx.fillText(p.text, p.x, p.y - p.t * 24);
    }
    ctx.globalAlpha = 1;
    if (game.state === 'clear') {
        ctx.font = '700 26px Fredoka, sans-serif';
        ctx.fillStyle = '#ffd54f';
        ctx.fillText('Gschänkli grettet! 🎁', W / 2, H / 2);
    }
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudBonus').textContent = fmt(game.bonus);
    $('hudLevel').textContent = game.level;
    $('hudLives').textContent = '❤️'.repeat(Math.max(0, game.lives)) || '–';
}

function setPaused(on) {
    if (!['play', 'dying', 'clear'].includes(game.state)) return;
    game.paused = on;
    showOverlay(on ? $('pauseOverlay') : null);
    $('pauseBtn').textContent = on ? '▶' : '⏸';
}

// --------------------------------------------------------------------------
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ' ': 'jump' };
document.addEventListener('keydown', e => {
    const k = KEYS[e.key];
    if (k) {
        e.preventDefault();
        if (k === 'jump' && (game.state === 'title' || game.state === 'over')) return newGame();
        if (!e.repeat) input[k] = true;
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused(!game.paused);
});
document.addEventListener('keyup', e => { const k = KEYS[e.key]; if (k && k !== 'jump') input[k] = false; });
Kit.bindControls(input);
if (Kit.isTouch()) $('hint').textContent = 'Mit de Chnöpf unde spile';

$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('pauseBtn').addEventListener('click', () => setPaused(!game.paused));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

let last = performance.now(), acc = 0;
function frame(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
    render();
    requestAnimationFrame(frame);
}
Kit.init();
$('pauseBtn').style.visibility = 'hidden';
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
