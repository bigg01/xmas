// Schneeball-Pingpong – two sled boards and a snowball. Player 0 plays at the bottom, player 1 at the top.
// Modes: against the computer, two players on one device (each one touches their half), online.
// Online the host runs the physics and sends the state; the guest sends its board position and sees the table turned.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const W = 360, H = 560;
const PW = 84, PH = 14, PY = [H - 40, 40], R = 9;
const WIN = 7;
const DIFFS = [{ name: 'Liecht', speed: 240, err: 70, bonus: 500 }, { name: 'Mittel', speed: 340, err: 55, bonus: 1000 }, { name: 'Schwär', speed: 470, err: 43, bonus: 2000 }];
// the computer aims worse the faster the ball flies
const cpuError = () => (Math.random() - 0.5) * 2 * DIFFS[game.diff].err * (0.6 + Math.hypot(game.ball.vx, game.ball.vy) / 900);

const canvas = $('game');
const ctx = canvas.getContext('2d');
const stage = $('stage');
let view = { k: 1 };

const game = {
    mode: 'cpu',            // cpu | duo | online
    state: 'title',         // title | serve | play | over
    diff: store.get('pingpong.diff', 1),
    pad: [W / 2, W / 2], target: [W / 2, W / 2],
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0 },
    score: [0, 0], wait: 0, serveTo: 0, hits: 0, rally: 0,
    names: ['Du', 'Computer'],
    net: null, me: 0, flip: false,
    sendAcc: 0, lastState: 0, t: 0, trail: [], flash: [], cpuErr: 0,
};
const keys = {};

// ---------------------------------------------------------------------------
function startMatch(mode, net) {
    Sound.unlock();
    game.mode = mode;
    game.net = net || null;
    game.me = net ? net.you : 0;
    game.flip = !!net && net.you === 1;
    game.names = mode === 'cpu' ? [store.get('chindliChase.name', '') || 'Du', `Computer (${DIFFS[game.diff].name})`]
        : mode === 'duo' ? ['Unde', 'Obe'] : net.names.slice();
    resetMatch();
    $('quitBtn').hidden = mode === 'cpu';
    showOverlay(null);
    updateHud();
}

function resetMatch() {
    Object.assign(game, { winner: -1, score: [0, 0], pad: [W / 2, W / 2], target: [W / 2, W / 2], trail: [], rally: 0 });
    serve(Math.random() < 0.5 ? 0 : 1, 1.6);
}

function serve(to, wait = 1) {
    game.state = 'serve';
    game.serveTo = to;
    game.wait = wait;
    Object.assign(game.ball, { x: W / 2, y: H / 2, vx: 0, vy: 0 });
    game.hits = 0;
}

// ---------------------------------------------------------------------------
// Physics (local games and the online host)
// ---------------------------------------------------------------------------
function physics(dt) {
    const b = game.ball;
    if (game.state === 'serve') {
        if ((game.wait -= dt) <= 0) {
            game.state = 'play';
            const a = (Math.random() - 0.5) * 0.7;
            const dir = game.serveTo === 0 ? 1 : -1;
            b.vx = Math.sin(a) * 300;
            b.vy = Math.cos(a) * 300 * dir;
            game.cpuErr = cpuError();
            Sound.note(660, 0, 0.08, 0.06, 'square');
        }
        return;
    }
    if (game.state !== 'play') return;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); bump(); }
    if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); bump(); }
    for (let p = 0; p < 2; p++) {
        const toward = p === 0 ? b.vy > 0 : b.vy < 0;
        const face = p === 0 ? PY[0] - PH / 2 : PY[1] + PH / 2;
        if (!toward || Math.abs(b.y - face) > R || (p === 0 ? b.y > PY[0] + PH : b.y < PY[1] - PH)) continue;
        const off = (b.x - game.pad[p]) / (PW / 2 + R);
        if (Math.abs(off) > 1) continue;
        const speed = Math.min(760, Math.hypot(b.vx, b.vy) * 1.05 + 6);
        const a = off * 1.05;
        b.vx = Math.sin(a) * speed;
        b.vy = Math.cos(a) * speed * (p === 0 ? -1 : 1);
        b.y = p === 0 ? face - R : face + R;
        game.hits++;
        game.rally++;
        game.cpuErr = cpuError();
        hitFx(p);
    }
    if (b.y > H + R * 2 || b.y < -R * 2) {
        const scorer = b.y > H ? 1 : 0;
        game.score[scorer]++;
        pointFx(scorer);
        if (game.score[scorer] >= WIN) endMatch(scorer);
        else serve(1 - scorer);
    }
}

function bump() { Sound.note(330, 0, 0.04, 0.04, 'triangle'); }
function hitFx(p) {
    Sound.note(p ? 520 : 440, 0, 0.07, 0.08, 'square');
    if (p === game.me || game.mode === 'duo') vibrate(12);
    game.flash.push({ x: game.ball.x, y: game.ball.y, t: 0 });
}
function pointFx(scorer) {
    const mine = game.mode === 'duo' || scorer === game.me;
    if (mine) Sound.chime(); else Sound.note(220, 0, 0.25, 0.08, 'sawtooth');
    updateHud();
}

function endMatch(winner) {
    game.state = 'over';
    game.winner = winner;
    syncNow();
    showResult();
}

function showResult() {
    const w = game.winner, me = game.me;
    const [a, b] = game.score;
    if (game.mode === 'cpu') {
        const pts = Math.max(0, a * 100 - b * 30 + (w === 0 ? DIFFS[game.diff].bonus : 0));
        $('overTitle').textContent = w === 0 ? 'Gwunne! 🏆' : 'De Computer gwünnt 😅';
        $('overScore').textContent = `${fmt(pts)} Pünkt`;
        $('overText').textContent = `${a} : ${b} gäge ${DIFFS[game.diff].name}`;
        if (pts > 0) Kit.Scores.show($('overScores'), 'schneeball-pingpong', pts, game.diff + 1);
        else $('overScores').textContent = '';
    } else {
        $('overTitle').textContent = game.mode === 'duo' ? `${game.names[w]} gwünnt! 🏆` : w === me ? 'Du häsch gwunne! 🏆' : `${game.names[w]} gwünnt`;
        $('overScore').textContent = game.flip ? `${b} : ${a}` : `${a} : ${b}`;
        $('overText').textContent = game.mode === 'online' ? `Gäge ${game.names[1 - me]}` : '';
        $('overScores').textContent = '';
    }
    if (game.mode === 'duo' || w === me) Sound.jingle(); else Sound.sad();
    showOverlay($('overOverlay'));
}

// ---------------------------------------------------------------------------
// Computer: predicts where the ball crosses its line (with an error that shrinks on harder levels)
// ---------------------------------------------------------------------------
function cpuTarget() {
    const b = game.ball;
    if (game.state !== 'play' || b.vy > 0) return W / 2 + (b.x - W / 2) * 0.3;
    let x = b.x + b.vx * ((PY[1] + PH / 2 + R - b.y) / b.vy);
    // unfold wall bounces
    const span = W - 2 * R;
    x -= R;
    x = ((x % (2 * span)) + 2 * span) % (2 * span);
    if (x > span) x = 2 * span - x;
    return x + R + game.cpuErr;
}

// ---------------------------------------------------------------------------
function update(dt) {
    game.t += dt;
    game.flash = game.flash.filter(f => (f.t += dt) < 0.35);
    if (game.state === 'title') return;
    // keyboard
    const kb = (l, r) => (keys[r] ? 1 : 0) - (keys[l] ? 1 : 0);
    if (game.mode === 'duo') {
        moveTarget(0, kb('ArrowLeft', 'ArrowRight') * 460 * dt);
        moveTarget(1, kb('a', 'd') * 460 * dt);
    } else {
        const dir = kb('ArrowLeft', 'ArrowRight') + kb('a', 'd');
        moveTarget(game.me, dir * 460 * dt * (game.flip ? -1 : 1));
    }
    if (game.mode === 'cpu') game.target[1] = cpuTarget();
    // boards follow their targets with a speed limit
    for (let p = 0; p < 2; p++) {
        if (game.mode === 'online' && !game.net.host && p !== game.me) continue;
        const max = game.mode === 'cpu' && p === 1 ? DIFFS[game.diff].speed : 1400;
        const d = game.target[p] - game.pad[p];
        game.pad[p] += Math.max(-max * dt, Math.min(max * dt, d));
        game.pad[p] = Math.max(PW / 2, Math.min(W - PW / 2, game.pad[p]));
    }
    if (game.mode !== 'online' || game.net.host) {
        physics(dt);
    } else {
        // guest: move the ball between the host's updates
        const b = game.ball;
        if (game.state === 'play') {
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
            if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
        }
    }
    if (game.state === 'play') {
        game.trail.push({ x: game.ball.x, y: game.ball.y });
        if (game.trail.length > 10) game.trail.shift();
    } else game.trail = [];
    // online traffic
    if (game.net) {
        game.sendAcc += dt;
        if (game.sendAcc >= 1 / 30) {
            game.sendAcc = 0;
            if (game.net.host) syncNow();
            else if (Math.abs(game.pad[game.me] - (game.lastSentPad || 0)) > 0.5) {
                game.lastSentPad = game.pad[game.me];
                game.net.send({ t: 'pad', x: Math.round(game.pad[game.me] * 10) / 10 }, 'pad');
            }
        }
    }
}

function moveTarget(p, dx) { if (dx) game.target[p] = Math.max(PW / 2, Math.min(W - PW / 2, game.target[p] + dx)); }

function syncNow() {
    if (!game.net || !game.net.host) return;
    const b = game.ball, r = v => Math.round(v * 10) / 10;
    game.net.send({ t: 'st', b: [r(b.x), r(b.y), r(b.vx), r(b.vy)], p: [r(game.pad[0]), r(game.pad[1])], sc: game.score, s: game.state, w: game.winner ?? -1, h: game.hits }, 'st');
}

function startOnline(net) {
    startMatch('online', net);
    net.on('msg', m => {
        if (net.host) {
            if (m.t === 'pad' && typeof m.x === 'number') game.pad[1] = game.target[1] = Math.max(PW / 2, Math.min(W - PW / 2, m.x));
            else if (m.t === 'again' && game.state === 'over') { showOverlay(null); resetMatch(); updateHud(); }
        } else if (m.t === 'st') {
            const [x, y, vx, vy] = m.b;
            if (m.h > game.hits) hitFx(Math.sign(vy) > 0 ? 1 : 0);
            const scored = m.sc[0] + m.sc[1] > game.score[0] + game.score[1];
            const restarted = game.state === 'over' && m.s !== 'over';
            Object.assign(game.ball, { x, y, vx, vy });
            game.pad[0] = m.p[0];
            game.hits = m.h;
            if (scored) { const who = m.sc[0] > game.score[0] ? 0 : 1; game.score = m.sc; pointFx(who); }
            game.score = m.sc;
            if (restarted) showOverlay(null);
            if (m.s === 'over' && game.state !== 'over') { game.state = 'over'; game.winner = m.w; showResult(); }
            else game.state = m.s;
            updateHud();
        }
    });
}

function quit() {
    if (game.net) { const n = game.net; game.net = null; n.leave(); }
    toMenu();
}

function toMenu() {
    game.state = 'title';
    game.mode = 'cpu';
    game.flip = false;
    game.me = 0;
    $('quitBtn').hidden = true;
    renderChoices();
    showOverlay($('titleOverlay'));
    updateHud();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function resize() { view = Kit.fitCanvas(canvas, stage, W, H, 8); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function drawBoard(p) {
    const x = game.pad[p], y = PY[p];
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.roundRect(x - PW / 2 + 3, y - PH / 2 + 4, PW, PH, 7); ctx.fill();
    const g = ctx.createLinearGradient(0, y - PH / 2, 0, y + PH / 2);
    g.addColorStop(0, p === 0 ? '#ef5350' : '#42a5f5');
    g.addColorStop(1, p === 0 ? '#b71c1c' : '#1565c0');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(x - PW / 2, y - PH / 2, PW, PH, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x - PW / 2 + 8, y - PH / 2 + 3, PW - 16, 2.5);
    ctx.fillStyle = '#ffd54f';
    for (const dx of [-PW / 2 + 10, PW / 2 - 10]) circle(x + dx, y, 2.5);
}

function render() {
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    // table: icy rink
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#d6ecff'); g.addColorStop(0.5, '#eef7ff'); g.addColorStop(1, '#d6ecff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (game.flip) { ctx.translate(W, H); ctx.rotate(Math.PI); }
    ctx.strokeStyle = 'rgba(66,165,245,0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(229,57,53,0.35)';
    ctx.strokeRect(6, 6, W - 12, H - 12);
    // snow sparkles
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 26; i++) circle((i * 97) % W, (i * 193) % H, 1.4);
    // trail and ball
    game.trail.forEach((t, i) => { ctx.fillStyle = `rgba(179,229,252,${i / 20})`; circle(t.x, t.y, R * (0.4 + i / 18)); });
    for (const f of game.flash) { ctx.strokeStyle = `rgba(255,213,79,${1 - f.t / 0.35})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, R + f.t * 70, 0, Math.PI * 2); ctx.stroke(); }
    if (game.state !== 'title') {
        const b = game.ball;
        ctx.fillStyle = 'rgba(40,80,140,0.2)'; circle(b.x + 3, b.y + 4, R);
        ctx.fillStyle = '#ffffff'; circle(b.x, b.y, R);
        ctx.fillStyle = '#cfe3f7'; circle(b.x + 2.5, b.y + 2.5, R * 0.55);
        ctx.fillStyle = '#ffffff'; circle(b.x - 2, b.y - 2, R * 0.45);
    }
    drawBoard(0);
    drawBoard(1);
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    // big score on the table, own score at the bottom
    const bottom = game.flip ? 1 : 0;
    ctx.textAlign = 'center';
    ctx.font = '700 46px Fredoka, sans-serif';
    ctx.fillStyle = 'rgba(21,101,192,0.18)';
    ctx.fillText(game.score[1 - bottom], W / 2, H / 2 - 66);
    ctx.fillText(game.score[bottom], W / 2, H / 2 + 98);
    if (game.state === 'serve') {
        ctx.font = '700 22px Fredoka, sans-serif';
        ctx.fillStyle = '#1565c0';
        const toMe = game.mode === 'duo' ? null : game.serveTo === game.me;
        ctx.fillText(toMe === null ? 'Achtung…' : toMe ? 'De Ball chunnt zu dir!' : 'Achtung…', W / 2, H / 2 + 8);
    }
    if (game.mode === 'duo' && game.state !== 'title') {
        ctx.font = '600 12px Fredoka, sans-serif';
        ctx.fillStyle = 'rgba(21,101,192,0.5)';
        ctx.fillText('▼ Obe: Finger i de obere Helfti oder A / D', W / 2, 20);
        ctx.fillText('▲ Unde: Finger i de undere Helfti oder ← →', W / 2, H - 10);
    }
}

function updateHud() {
    const bottom = game.flip ? 1 : 0;
    $('n0').textContent = game.names[bottom];
    $('n1').textContent = game.names[1 - bottom];
    $('s0').textContent = game.score[bottom];
    $('s1').textContent = game.score[1 - bottom];
}

function renderChoices() {
    $('diffSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === game.diff));
}

// ---------------------------------------------------------------------------
// Input: every finger steers the board on its half (or your own board)
// ---------------------------------------------------------------------------
function pointerTo(e) {
    if (game.state === 'title' || e.target.closest('.overlay')) return;
    const r = canvas.getBoundingClientRect();
    let x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    if (game.flip) { x = W - x; y = H - y; }
    const p = game.mode === 'duo' ? (y > H / 2 ? 0 : 1) : game.me;
    game.target[p] = Math.max(PW / 2, Math.min(W - PW / 2, x));
}
canvas.addEventListener('pointerdown', e => { Sound.unlock(); canvas.setPointerCapture?.(e.pointerId); pointerTo(e); });
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) pointerTo(e); });

document.addEventListener('keydown', e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(k)) { e.preventDefault(); keys[k] = true; }
});
document.addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; });

const onlineOpts = {
    game: 'schneeball-pingpong', title: 'Schneeball-Pingpong',
    onStart: startOnline,
    onEnd: () => { if (game.mode === 'online') { game.net = null; toMenu(); } },
};
$('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    game.diff = Number(b.dataset.v);
    store.set('pingpong.diff', game.diff);
    renderChoices();
});
$('cpuBtn').addEventListener('click', () => startMatch('cpu'));
$('duoBtn').addEventListener('click', () => startMatch('duo'));
$('onlineBtn').addEventListener('click', () => Online.open(onlineOpts));
$('againBtn').addEventListener('click', () => {
    if (game.mode !== 'online') return startMatch(game.mode);
    if (game.net.host) { showOverlay(null); resetMatch(); updateHud(); }
    else { game.net.send({ t: 'again' }); $('overText').textContent = `Warte uf ${game.names[0]}…`; }
});
$('menuBtn').addEventListener('click', () => (game.net ? quit() : toMenu()));
$('quitBtn').addEventListener('click', quit);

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
updateHud();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
Online.autoJoin(onlineOpts);
