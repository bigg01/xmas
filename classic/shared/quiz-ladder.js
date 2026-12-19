// Quiz-ladder engine shared by the million quizzes (Weihnachts-, Auto-, IT and AI Million).
// 12 questions from 100 to 1'000'000 francs in four difficulty tiers; safety steps keep the money won and you can
// stop any time. Jokers: 50:50, a poll (#jPoll) and a helper's guess (#jChlaus) that gets less reliable per tier.
// Each game's game.js sets window.QUIZ = { game, bestKey, lang ('de' | 'en'), tiers, pollTitle, helper(tier, letter), helperIcon, winTitle, winText }
// before this file is loaded.
'use strict';
const QUIZ = window.QUIZ;

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const LADDER = [100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000, 250000, 1000000];
const SAFE = new Set([3, 6]);              // indexes of 1'000 and 10'000
const TIER_OF = i => (i < 3 ? 0 : i < 6 ? 1 : i < 9 ? 2 : 3);
const RELIABLE = [0.95, 0.85, 0.7, 0.55];  // the helper and the poll get less sure on harder tiers

// UI wording per language
const TEXT = {
    de: {
        cur: 'Fr.', unit: 'Franken', q: (n, m) => `Frage ${n} · um ${m}`, stop: '🏳 Aufhören', stopWith: m => `🏳 Aufhören mit ${m}`,
        right: m => `Richtig! ${m}`, secured: ' – gesichert! 🔒', wrong: 'Leider falsch!',
        stopped: 'Klug aufgehört! 🏳', safe: 'Auf der Sicherheitsstufe gelandet', lost: 'Schade! ❄️',
        reached: n => `Bis Frage ${n} gekommen`, record: ' · neuer persönlicher Rekord',
    },
    en: {
        cur: 'CHF', unit: 'CHF', q: (n, m) => `Question ${n} · for ${m}`, stop: '🏳 Walk away', stopWith: m => `🏳 Walk away with ${m}`,
        right: m => `Correct! ${m}`, secured: ' – secured! 🔒', wrong: 'Sorry, wrong!',
        stopped: 'Smart move! 🏳', safe: 'Landed on the safety net', lost: 'Too bad! ❄️',
        reached: n => `Made it to question ${n}`, record: ' · new personal best',
    },
};
const T = TEXT[QUIZ.lang] || TEXT.de;



const game = {
    state: 'title', step: 0, q: null, answers: [], removed: new Set(), locked: false,
    jokers: { half: true, poll: true, chlaus: true }, won: 0, used: new Set(),
    best: store.get(QUIZ.bestKey, 0),
};

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}
const money = n => (T.cur === 'CHF' ? `CHF ${fmt(n)}` : `${fmt(n)} Fr.`);
const safeWin = () => { let w = 0; for (let i = 0; i < game.step; i++) if (SAFE.has(i)) w = LADDER[i]; return w; };

function newGame() {
    Sound.unlock();
    Object.assign(game, { state: 'play', step: 0, jokers: { half: true, poll: true, chlaus: true }, won: 0, used: new Set() });
    showOverlay(null);
    buildLadder();
    ask();
}

function ask() {
    const pool = QUIZ.tiers[TIER_OF(game.step)].filter(q => !game.used.has(q[0]));
    const q = pool[Math.floor(Math.random() * pool.length)];
    game.used.add(q[0]);
    game.q = q;
    game.answers = shuffle(q.slice(1).map((text, k) => ({ text, ok: k === 0 })));
    game.removed = new Set();
    game.locked = false;
    $('qHead').textContent = T.q(game.step + 1, money(LADDER[game.step]));
    $('question').textContent = q[0];
    const box = $('answers');
    box.textContent = '';
    game.answers.forEach((a, k) => {
        const b = document.createElement('button');
        b.className = 'ans';
        b.innerHTML = `<span class="key">${'ABCD'[k]}</span>`;
        b.appendChild(document.createTextNode(a.text));
        b.addEventListener('click', () => pick(k));
        box.appendChild(b);
    });
    $('poll').hidden = true;
    $('chlausSays').hidden = true;
    $('stopBtn').textContent = game.step ? T.stopWith(money(LADDER[game.step - 1])) : T.stop;
    $('stopBtn').disabled = game.step === 0;
    $('card').classList.remove('pop'); void $('card').offsetWidth; $('card').classList.add('pop');
    updateJokers();
    updateLadder();
    updateHud();
    Sound.note(392, 0, 0.25, 0.06, 'triangle');
}

function pick(k) {
    if (game.locked || game.state !== 'play' || game.removed.has(k)) return;
    game.locked = true;
    const btns = [...$('answers').children];
    btns[k].classList.add('chosen');
    Sound.note(523, 0, 0.15, 0.06, 'triangle');
    // a little suspense, longer for more money
    const wait = 900 + TIER_OF(game.step) * 500;
    setTimeout(() => reveal(k), wait);
}

function reveal(k) {
    const btns = [...$('answers').children];
    const ok = game.answers.findIndex(a => a.ok);
    btns[ok].classList.add('right');
    if (k === ok) {
        game.won = LADDER[game.step];
        Sound.chime([784, 988, 1175, 1568].slice(0, 2 + TIER_OF(game.step)));
        vibrate(20);
        flash(T.right(money(game.won)) + (SAFE.has(game.step) ? T.secured : ''), 'good');
        updateHud();
        if (game.step === LADDER.length - 1) { setTimeout(() => finish('million'), 1600); return; }
        game.step++;
        updateLadder();
        setTimeout(ask, 1800);
    } else {
        btns[k].classList.add('wrong');
        Sound.sad();
        vibrate([40, 30, 80]);
        game.won = safeWin();
        flash(T.wrong, 'bad');
        setTimeout(() => finish('wrong'), 2000);
    }
}

function stop() {
    if (game.locked || game.state !== 'play' || !game.step) return;
    game.won = LADDER[game.step - 1];
    // show what would have been right
    const ok = game.answers.findIndex(a => a.ok);
    $('answers').children[ok].classList.add('right');
    game.locked = true;
    setTimeout(() => finish('stop'), 1400);
}

function finish(how) {
    game.state = 'over';
    const s = game.won;
    const record = s > 0 && s > game.best;
    if (record) { game.best = s; store.set(QUIZ.bestKey, s); }
    updateHud();
    $('overTitle').textContent = how === 'million' ? QUIZ.winTitle : how === 'stop' ? T.stopped : s ? T.safe : T.lost;
    $('overScore').textContent = money(s);
    $('overText').textContent = how === 'million' ? QUIZ.winText
        : T.reached(game.step + 1) + (record ? T.record : '');
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), QUIZ.game, s, game.step + (how === 'million' ? 1 : 0), T.unit);
    if (how === 'million') Sound.jingle();
}

// ---------------------------------------------------------------------------
// Jokers
// ---------------------------------------------------------------------------
function jokerHalf() {
    if (!game.jokers.half || game.locked) return;
    game.jokers.half = false;
    const btns = [...$('answers').children];
    const wrong = shuffle(game.answers.map((_, k) => k).filter(k => !game.answers[k].ok)).slice(0, 2);
    for (const k of wrong) { game.removed.add(k); btns[k].disabled = true; btns[k].classList.add('gone'); }
    Sound.bell(660, 0, 0.3, 0.1);
    updateJokers();
}

function jokerPoll() {
    if (!game.jokers.poll || game.locked) return;
    game.jokers.poll = false;
    const p = RELIABLE[TIER_OF(game.step)];
    const ok = game.answers.findIndex(a => a.ok);
    const live = game.answers.map((_, k) => k).filter(k => !game.removed.has(k));
    // the right answer gets a share that shrinks on harder questions; sometimes the crowd is simply wrong
    const votes = {};
    let favourite = Math.random() < p ? ok : live.filter(k => k !== ok)[Math.floor(Math.random() * (live.length - 1))];
    for (const k of live) votes[k] = Math.random() * 20 + 5;
    votes[favourite] += 40 + p * 40;
    const sum = live.reduce((a, k) => a + votes[k], 0);
    const box = $('poll');
    box.textContent = '';
    const h = document.createElement('div');
    h.className = 'phead';
    h.textContent = QUIZ.pollTitle;
    box.appendChild(h);
    for (let k = 0; k < 4; k++) {
        const pct = live.includes(k) ? Math.round((votes[k] / sum) * 100) : 0;
        const row = document.createElement('div');
        row.className = 'prow';
        row.innerHTML = `<span>${'ABCD'[k]}</span><div class="pbar"><i style="width:${pct}%"></i></div><b>${pct}%</b>`;
        box.appendChild(row);
    }
    box.hidden = false;
    Sound.chime([523, 659, 784]);
    updateJokers();
}

function jokerChlaus() {
    if (!game.jokers.chlaus || game.locked) return;
    game.jokers.chlaus = false;
    const t = TIER_OF(game.step);
    const ok = game.answers.findIndex(a => a.ok);
    const live = game.answers.map((_, k) => k).filter(k => !game.removed.has(k));
    const right = Math.random() < RELIABLE[t];
    const guess = right ? ok : live.filter(k => k !== ok)[Math.floor(Math.random() * (live.length - 1))];
    const lines = QUIZ.helper(t, 'ABCD'[guess]);
    const el = $('chlausSays');
    el.textContent = QUIZ.helperIcon + ' ' + lines[Math.floor(Math.random() * lines.length)];
    el.hidden = false;
    Sound.bell(392, 0, 0.4, 0.1);
    updateJokers();
}

function updateJokers() {
    $('jHalf').disabled = !game.jokers.half || game.locked;
    $('jPoll').disabled = !game.jokers.poll || game.locked;
    $('jChlaus').disabled = !game.jokers.chlaus || game.locked;
}

// ---------------------------------------------------------------------------
function buildLadder() {
    const ol = $('ladder');
    ol.textContent = '';
    for (let i = LADDER.length - 1; i >= 0; i--) {
        const li = document.createElement('li');
        li.dataset.i = i;
        li.className = SAFE.has(i) ? 'safe' : '';
        li.innerHTML = `<span>${i + 1}</span><b>${money(LADDER[i])}</b>`;
        ol.appendChild(li);
    }
}
function updateLadder() {
    for (const li of $('ladder').children) {
        const i = +li.dataset.i;
        li.classList.toggle('now', i === game.step && game.state === 'play');
        li.classList.toggle('done', i < game.step);
    }
}

function flash(text, cls) {
    const el = $('flash');
    el.textContent = text;
    el.className = 'flash show ' + cls;
    clearTimeout(flash.t);
    flash.t = setTimeout(() => { el.className = 'flash'; }, 1500);
}

function updateHud() {
    $('hudWon').textContent = money(game.won);
    $('hudSafe').textContent = money(game.state === 'play' ? safeWin() : 0);
    $('hudBest').textContent = money(game.best);
}

// ---------------------------------------------------------------------------
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (game.state === 'play') {
        const k = 'abcd1234'.indexOf(e.key.toLowerCase());
        if (k >= 0) pick(k % 4);
    } else if ((e.key === 'Enter' || e.key === ' ') && document.querySelector('.overlay.show #playBtn, .overlay.show #againBtn')) {
        e.preventDefault();
        newGame();
    }
});
$('jHalf').addEventListener('click', jokerHalf);
$('jPoll').addEventListener('click', jokerPoll);
$('jChlaus').addEventListener('click', jokerChlaus);
$('stopBtn').addEventListener('click', stop);
$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);

Kit.init();
buildLadder();
updateHud();
