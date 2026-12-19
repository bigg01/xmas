// Wiehnachts-Wörtli – guess the Swiss German Christmas word of the day in six tries.
// Tiles turn green (right letter, right place), gold (in the word elsewhere) or grey (not in the word).
// The daily word is the same for everybody; practice words are random. Progress is kept in localStorage.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const TRIES = 6;
const WORDS = [
    'STERN', 'ENGEL', 'CHERZE', 'KRIPPE', 'CHUGLE', 'SCHLITTE', 'GSCHÄNK', 'GLOGGE', 'ADVENT', 'CHRANZ',
    'TANNE', 'CHLAUS', 'SCHNEE', 'RENTIER', 'GUETZLI', 'BRUNSLI', 'CHRÄBELI', 'FONDUE', 'RACLETTE', 'HIRTE',
    'MYRRHE', 'STALL', 'LAMETTA', 'BÖIMLI', 'NÜSSLI', 'ZAPFE', 'SCHAL', 'KAPPE', 'FRÖID', 'PÄCKLI',
    'SINGE', 'LIEDLI', 'ORGEL', 'KAMIN', 'RUETE', 'SÄCKLI', 'ZUCKER', 'WUNSCH', 'ENGELI', 'FLOCKE',
    'IISZAPFE', 'MANDARINE', 'GRITTI', 'ZIMT', 'MARRONI', 'SCHLITTSCHUE', 'GLÜEHWII', 'FIIRTIG',
].filter(w => w.length >= 5 && w.length <= 8);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ';
const START = new Date(2026, 11, 1);       // word 1 = 1 December 2026

// a fixed shuffle so the daily order is not alphabetical but the same for everybody
const ORDER = (() => {
    const a = WORDS.map((_, i) => i);
    let s = 2026;
    for (let i = a.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
})();
const dayNumber = (d = new Date()) => Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - START) / 86400000);
const dailyWord = n => WORDS[ORDER[((n % WORDS.length) + WORDS.length) % WORDS.length]];

const game = {
    mode: 'daily', day: dayNumber(), word: '', guesses: [], current: '', done: false, won: false, busy: false,
    stats: store.get('woertli.stats', { played: 0, won: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0], lastDay: null }),
};

// ---------------------------------------------------------------------------
function score(guess, word) {
    // two passes so repeated letters are coloured fairly
    const res = Array(word.length).fill('miss'), rest = {};
    for (let i = 0; i < word.length; i++) {
        if (guess[i] === word[i]) res[i] = 'hit';
        else rest[word[i]] = (rest[word[i]] || 0) + 1;
    }
    for (let i = 0; i < word.length; i++) {
        if (res[i] !== 'hit' && rest[guess[i]] > 0) { res[i] = 'near'; rest[guess[i]]--; }
    }
    return res;
}

function startDaily() {
    game.mode = 'daily';
    game.day = dayNumber();
    game.word = dailyWord(game.day);
    const saved = store.get('woertli.today', null);
    game.guesses = saved && saved.day === game.day ? saved.guesses : [];
    game.current = '';
    game.won = game.guesses.includes(game.word);
    game.done = game.won || game.guesses.length >= TRIES;
    build();
    if (game.done) setTimeout(showResult, 400);
}

function startPractice() {
    game.mode = 'practice';
    let w;
    do w = WORDS[Math.floor(Math.random() * WORDS.length)]; while (w === dailyWord(game.day) && WORDS.length > 1);
    Object.assign(game, { word: w, guesses: [], current: '', done: false, won: false });
    showOverlay(null);
    build();
    message('🎲 Übigswort – zählt nöd für d Serie');
}

// ---------------------------------------------------------------------------
// Board and keyboard
// ---------------------------------------------------------------------------
function build() {
    const grid = $('grid');
    grid.textContent = '';
    grid.style.setProperty('--n', game.word.length);
    for (let r = 0; r < TRIES; r++) {
        const row = document.createElement('div');
        row.className = 'grow';
        for (let c = 0; c < game.word.length; c++) row.appendChild(document.createElement('div')).className = 'tile';
        grid.appendChild(row);
    }
    sizeGrid();
    paint(true);
    updateHud();
}

function sizeGrid() {
    const r = $('stage').getBoundingClientRect();
    const n = game.word.length || 6;
    const kb = $('keys').getBoundingClientRect().height + 40;
    const t = Math.floor(Math.min((r.width - 24 - (n - 1) * 5) / n, (r.height - kb - 30 - 5 * 5) / TRIES, 62));
    $('grid').style.setProperty('--t', Math.max(26, t) + 'px');
}

function paint(all) {
    const rows = $('grid').children;
    game.guesses.forEach((g, r) => {
        const res = score(g, game.word);
        [...rows[r].children].forEach((el, i) => {
            el.textContent = g[i];
            if (all) el.className = `tile ${res[i]}`;
        });
    });
    const r = game.guesses.length;
    if (r < TRIES && rows[r]) [...rows[r].children].forEach((el, i) => { el.textContent = game.current[i] || ''; el.className = 'tile' + (game.current[i] ? ' filled' : ''); });
    paintKeys();
}

function paintKeys() {
    const rank = { miss: 1, near: 2, hit: 3 }, best = {};
    for (const g of game.guesses) score(g, game.word).forEach((s, i) => { if (!best[g[i]] || rank[s] > rank[best[g[i]]]) best[g[i]] = s; });
    document.querySelectorAll('.key[data-k]').forEach(k => { k.className = 'key' + (k.dataset.k.length > 1 ? ' wide' : '') + (best[k.dataset.k] ? ' ' + best[k.dataset.k] : ''); });
}

function buildKeys() {
    const rows = ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', ['ENTER', ...'YXCVBNM', 'BACK']];
    const box = $('keys');
    for (const row of rows) {
        const div = document.createElement('div');
        div.className = 'krow';
        for (const k of row) {
            const b = document.createElement('button');
            b.className = 'key' + (k.length > 1 ? ' wide' : '');
            b.dataset.k = k;
            b.tabIndex = -1;          // never keep focus: Space/Enter on a focused key would repeat it
            b.addEventListener('mousedown', e => e.preventDefault());
            b.textContent = k === 'ENTER' ? 'Prüefe' : k === 'BACK' ? '⌫' : k;
            b.addEventListener('click', () => press(k));
            div.appendChild(b);
        }
        box.appendChild(div);
    }
}

function message(t, ms = 2200) {
    $('msg').textContent = t;
    clearTimeout(message.timer);
    if (ms) message.timer = setTimeout(() => { $('msg').textContent = ''; }, ms);
}

// ---------------------------------------------------------------------------
function press(k) {
    if (game.done || game.busy) return;
    Sound.unlock();
    if (k === 'BACK') { game.current = game.current.slice(0, -1); paint(); return; }
    if (k === 'ENTER') { submit(); return; }
    if (LETTERS.includes(k) && game.current.length < game.word.length) {
        game.current += k;
        Sound.note(500 + game.current.length * 40, 0, 0.04, 0.04, 'triangle');
        paint();
    }
}

function submit() {
    const row = $('grid').children[game.guesses.length];
    if (game.current.length < game.word.length) {
        message(`S Wort het ${game.word.length} Buechstabe`);
        row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake');
        vibrate(40);
        return;
    }
    const guess = game.current;
    game.guesses.push(guess);
    game.current = '';
    if (game.mode === 'daily') store.set('woertli.today', { day: game.day, guesses: game.guesses });
    // reveal tile by tile
    const res = score(guess, game.word);
    game.busy = true;
    [...row.children].forEach((el, i) => setTimeout(() => {
        el.classList.add('flip');
        setTimeout(() => { el.className = `tile ${res[i]} flip`; }, 220);
        Sound.note(res[i] === 'hit' ? 880 : res[i] === 'near' ? 660 : 330, 0, 0.08, 0.06, 'triangle');
    }, i * 220));
    setTimeout(() => {
        game.busy = false;
        paintKeys();
        if (guess === game.word) { game.won = game.done = true; finish(); }
        else if (game.guesses.length >= TRIES) { game.done = true; finish(); }
        else paint();
    }, guess.length * 220 + 300);
}

function finish() {
    if (game.mode === 'daily') {
        const st = game.stats;
        if (st.lastDay !== game.day) {
            st.played++;
            if (game.won) {
                st.won++;
                st.dist[game.guesses.length - 1]++;
                st.streak = st.lastDay === game.day - 1 ? st.streak + 1 : 1;
                st.best = Math.max(st.best, st.streak);
            } else st.streak = 0;
            st.lastDay = game.day;
            store.set('woertli.stats', st);
        }
    }
    if (game.won) { Sound.jingle(); message(['Gnial! 🤩', 'Super! 🌟', 'Bravo! 🎉', 'Guet gmacht! 👍', 'Knapp! 😅', 'Puh, grad no! 😮‍💨'][game.guesses.length - 1], 0); }
    else { Sound.sad(); message(`S Wort wär gsi: ${game.word}`, 0); }
    updateHud();
    setTimeout(showResult, 1400);
}

function points() { return game.won ? (TRIES + 1 - game.guesses.length) * 100 + (game.word.length - 5) * 25 + Math.min(game.stats.streak, 10) * 10 : 0; }

function showResult() {
    const st = game.stats;
    const daily = game.mode === 'daily';
    $('overTitle').textContent = game.won ? `Gfunde in ${game.guesses.length}! 🎉` : 'Schad! ❄️';
    $('overScore').textContent = game.won ? `${fmt(points())} Pünkt` : game.word;
    $('overText').textContent = daily ? `Wort Nr. ${game.day + 1} – morn gits es neus.` : 'Übigswort';
    $('stats').innerHTML = `<div><b>${st.played}</b><span>gspilt</span></div><div><b>${st.played ? Math.round(st.won / st.played * 100) : 0}%</b><span>gwunne</span></div><div><b>${st.streak}</b><span>Serie</span></div><div><b>${st.best}</b><span>beschti Serie</span></div>`;
    if (daily && game.won) {
        if (store.get('woertli.submitted', -1) !== game.day) Kit.Scores.show($('overScores'), 'wiehnachts-woertli', points(), game.guesses.length);
        else $('overScores').textContent = '';
    } else $('overScores').textContent = '';
    $('shareBtn').hidden = !daily;
    showOverlay($('overOverlay'));
}

function share() {
    const e = { hit: '🟩', near: '🟨', miss: '⬛' };
    const lines = game.guesses.map(g => score(g, game.word).map(s => e[s]).join(''));
    const text = `🎄 Wiehnachts-Wörtli Nr. ${game.day + 1}: ${game.won ? game.guesses.length : 'X'}/${TRIES}\n${lines.join('\n')}`;
    if (navigator.share) navigator.share({ text, url: location.href }).catch(() => {});
    else navigator.clipboard?.writeText(text).then(() => message('Resultat kopiert 📋'), () => message(text, 6000));
}

function updateHud() {
    $('hudDay').textContent = game.mode === 'daily' ? `Nr. ${game.day + 1}` : '🎲';
    $('hudStreak').textContent = game.stats.streak;
    $('hudWon').textContent = game.stats.won;
}

// ---------------------------------------------------------------------------
document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (document.querySelector('.overlay.show')) return;   // help or result screen is open
    if (e.key === 'Enter') { e.preventDefault(); press('ENTER'); }
    else if (e.key === 'Backspace') { e.preventDefault(); press('BACK'); }
    else { const k = e.key.toUpperCase(); if (k.length === 1 && LETTERS.includes(k)) press(k); }
});
$('startBtn').addEventListener('click', () => { store.set('woertli.seen', true); showOverlay(null); });
$('helpBtn').addEventListener('click', () => showOverlay($('titleOverlay')));
$('shareBtn').addEventListener('click', share);
$('practiceBtn').addEventListener('click', startPractice);
$('closeBtn').addEventListener('click', () => { showOverlay(null); if (game.mode === 'practice' && game.done) startDaily(); });
// remember that today's word went to the leaderboard (Kit.Scores posts from its own form)
document.addEventListener('submit', () => { if (game.mode === 'daily') store.set('woertli.submitted', game.day); }, true);

Kit.init();
buildKeys();
startDaily();
if (!store.get('woertli.seen', false)) showOverlay($('titleOverlay'));
new ResizeObserver(sizeGrid).observe($('stage'));
