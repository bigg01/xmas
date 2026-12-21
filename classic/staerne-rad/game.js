// Stärne-Rad – spin the wheel, guess consonants, buy vowels, solve the phrase; you against two CPU players, 3 rounds.
'use strict';

const PHRASES = [
    ['Wiehnachte', 'STILLE NACHT HEILIGE NACHT'], ['Wiehnachte', 'O DU FRÖHLICHE'], ['Wiehnachte', 'FROHE WEIHNACHTEN'],
    ['Wiehnachte', 'DER SAMICHLAUS KOMMT'], ['Wiehnachte', 'ZIMTSTERNE UND MAILÄNDERLI'], ['Wiehnachte', 'GESCHENKE UNTER DEM BAUM'],
    ['Wiehnachte', 'ADVENTSKRANZ MIT VIER KERZEN'], ['Wiehnachte', 'GLÜHWEIN AM MÄRT'], ['Wiehnachte', 'SCHNEEMANN MIT KAROTTENNASE'],
    ['Wiehnachte', 'SCHÖNI WIEHNACHTE'], ['Wiehnachte', 'GUETS NEUS JAHR'], ['Wiehnachte', 'LEBKUCHENHAUS IM WALD'],
    ['Wiehnachte', 'KERZENLICHT UND TANNENDUFT'], ['Wiehnachte', 'VIERUNDZWANZIG TÜRCHEN'],
    ['Redewendig', 'DA STEPPT DER BÄR'], ['Redewendig', 'DIE KATZE IM SACK KAUFEN'], ['Redewendig', 'MIT DER TÜR INS HAUS FALLEN'],
    ['Redewendig', 'ZWEI FLIEGEN MIT EINER KLAPPE'], ['Redewendig', 'AUF WOLKE SIEBEN'], ['Redewendig', 'SCHWEIN GEHABT'],
    ['Redewendig', 'TOMATEN AUF DEN AUGEN'], ['Redewendig', 'DEN NAGEL AUF DEN KOPF TREFFEN'], ['Redewendig', 'EIN STEIN FÄLLT VOM HERZEN'],
    ['Redewendig', 'ALLES IN BUTTER'], ['Redewendig', 'DAS IST NICHT MEIN BIER'], ['Redewendig', 'EINEN KATER HABEN'],
    ['Schwiiz', 'RACLETTE UND FONDUE'], ['Schwiiz', 'DAS MATTERHORN'], ['Schwiiz', 'SCHIFFFAHRT AUF DEM GENFERSEE'],
    ['Schwiiz', 'ZÜRCHER GESCHNETZELTES'], ['Schwiiz', 'BERNER RÖSTI'], ['Schwiiz', 'ALPHORN UND JODEL'],
    ['Schwiiz', 'SECHSELÄUTEN IN ZÜRICH'], ['Schwiiz', 'MIT DEM ZUG DURCH DEN GOTTHARD'], ['Schwiiz', 'DER RHEINFALL'],
    ['Schwiiz', 'EIN TAG AM ZÜRICHSEE'], ['Schwiiz', 'TRAM IN DER BAHNHOFSTRASSE'],
    ['Ässe', 'BIRCHERMÜESLI'], ['Ässe', 'ÄLPLERMAGRONEN'], ['Ässe', 'GRITTIBÄNZ MIT ROSINEN'], ['Ässe', 'HEISSI MARRONI'],
    ['Ässe', 'CHÄSCHÜECHLI'], ['Ässe', 'ZOPF AM SONNTAG'], ['Ässe', 'HEISSE SCHOKOLADE'],
    ['Winter', 'SCHLITTELN AM HANG'], ['Winter', 'SKIFAHREN IN DEN BERGEN'], ['Winter', 'SCHNEEBALL WERFEN'],
    ['Winter', 'EISZAPFEN AM DACH'], ['Winter', 'PIROUETTEN AUF DEM EIS'], ['Winter', 'FUSSSPUREN IM SCHNEE'],
];
const VOWELS = 'AEIOUÄÖÜ', CONS = 'BCDFGHJKLMNPQRSTVWXYZ', VOWEL_PRICE = 250, ROUNDS = 3;
const WHEEL = [300, 500, 400, 800, 'CHOLE', 600, 350, 500, 900, 'USGSETZT', 700, 450, 350, 1000, 300, 600, 'CHOLE', 500, 400, 750, 'USGSETZT', 550, 650, 2000];
const SEG_COLORS = ['#e53935', '#43a047', '#1e88e5', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#d81b60'];
const FREQ = 'ENRSTHDLCGMBKFWZPVJYXQ';   // German consonant frequency for the CPU

if (typeof module !== 'undefined') module.exports = { PHRASES, WHEEL };

if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'staerne-rad';
    const PLAYERS = [{ name: 'Du', icon: '🧑', cpu: false }, { name: 'Samichlaus', icon: '🎅', cpu: true, skill: 0.5 }, { name: 'Christchindli', icon: '👼', cpu: true, skill: 0.62 }];
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const norm = s => s.toUpperCase().replace(/[^A-ZÄÖÜ]/g, '');

    let G = null;     // { round, phrases, phrase, cat, guessed:Set, turn, players:[{round, bank}], busy, phase }

    // ---------- wheel ----------
    const wc = $('wheel'), wx = wc.getContext('2d');
    let angle = 0;
    function drawWheel() {
        const S = wc.width, R = S / 2 - 6, n = WHEEL.length, seg = Math.PI * 2 / n;
        wx.clearRect(0, 0, S, S);
        wx.save(); wx.translate(S / 2, S / 2); wx.rotate(angle);
        for (let i = 0; i < n; i++) {
            const v = WHEEL[i];
            wx.beginPath(); wx.moveTo(0, 0); wx.arc(0, 0, R, i * seg - Math.PI / 2 - seg / 2, (i + 1) * seg - Math.PI / 2 - seg / 2); wx.closePath();
            wx.fillStyle = v === 'CHOLE' ? '#212121' : v === 'USGSETZT' ? '#eceff1' : v === 2000 ? '#ffd54f' : SEG_COLORS[i % SEG_COLORS.length];
            wx.fill(); wx.strokeStyle = '#fff8e1'; wx.lineWidth = 2; wx.stroke();
            wx.save(); wx.rotate(i * seg); wx.translate(0, -R * 0.62);
            wx.rotate(-Math.PI / 2);
            wx.fillStyle = v === 'USGSETZT' || v === 2000 ? '#212121' : '#fff';
            wx.font = `bold ${typeof v === 'number' ? Math.round(S * 0.045) : Math.round(S * 0.032)}px Fredoka, sans-serif`;
            wx.textAlign = 'center'; wx.textBaseline = 'middle';
            wx.fillText(v === 'CHOLE' ? '⚫ CHOLE' : v === 'USGSETZT' ? '⛔ USGSETZT' : v, 0, 0);
            wx.restore();
        }
        wx.beginPath(); wx.arc(0, 0, R * 0.14, 0, 7); wx.fillStyle = '#ffd54f'; wx.fill();
        wx.fillStyle = '#c62828'; wx.font = `${Math.round(S * 0.08)}px sans-serif`; wx.textAlign = 'center'; wx.textBaseline = 'middle'; wx.fillText('★', 0, 2);
        wx.restore();
        // pointer at the top
        wx.fillStyle = '#fff'; wx.strokeStyle = '#c62828'; wx.lineWidth = 3;
        wx.beginPath(); wx.moveTo(S / 2 - 14, 2); wx.lineTo(S / 2 + 14, 2); wx.lineTo(S / 2, 34); wx.closePath(); wx.fill(); wx.stroke();
    }
    const segAt = a => { const n = WHEEL.length, seg = Math.PI * 2 / n; return ((Math.round(-a / seg) % n) + n) % n; };
    function spinWheel() {
        return new Promise(res => {
            const start = angle, total = Math.PI * 2 * (3 + Math.random() * 2) + Math.random() * Math.PI * 2, dur = 3200, t0 = performance.now();
            let lastSeg = segAt(angle);
            const step = t => {
                const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
                angle = start + total * e;
                drawWheel();
                const s = segAt(angle);
                if (s !== lastSeg) { lastSeg = s; Sound.note(1200, 0, 0.015, 0.02, 'square'); }
                if (k < 1) requestAnimationFrame(step); else res(WHEEL[segAt(angle)]);
            };
            requestAnimationFrame(step);
        });
    }

    // ---------- board ----------
    function renderBoard() {
        const b = $('board');
        b.innerHTML = '';
        for (const word of G.phrase.split(' ')) {
            const w = document.createElement('div'); w.className = 'word';
            for (const ch of word) {
                const t = document.createElement('div');
                const letter = /[A-ZÄÖÜ]/.test(ch);
                t.className = 'tile' + (letter ? '' : ' punct') + (!letter || G.guessed.has(ch) || G.solved ? ' open' : '');
                t.textContent = !letter || G.guessed.has(ch) || G.solved ? ch : '';
                w.appendChild(t);
            }
            b.appendChild(w);
        }
        $('cat').textContent = `Kategorie: ${G.cat}`;
        $('used').textContent = [...G.guessed].sort().join(' ') || '–';
    }
    function hidden() { return [...new Set(norm(G.phrase))].filter(c => !G.guessed.has(c)); }
    const count = c => [...G.phrase].filter(x => x === c).length;

    function renderKeys() {
        const box = $('keys');
        box.innerHTML = '';
        for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ') {
            const b = document.createElement('button');
            b.textContent = ch;
            b.className = 'key' + (VOWELS.includes(ch) ? ' vowel' : '');
            b.disabled = true;
            b.dataset.ch = ch;
            b.addEventListener('click', () => pickLetter(ch));
            box.appendChild(b);
        }
    }
    function setKeys(mode) {   // mode: 'cons' | 'vowel' | null
        for (const b of $('keys').children) {
            const ch = b.dataset.ch, used = G.guessed.has(ch);
            b.classList.toggle('used', used);
            b.disabled = used || !mode || (mode === 'cons' ? VOWELS.includes(ch) : !VOWELS.includes(ch));
        }
    }

    function renderPlayers() {
        $('players').innerHTML = PLAYERS.map((p, i) => `<div class="pl${i === G.turn ? ' on' : ''}"><span class="ic">${p.icon}</span><b>${p.name}</b><span class="rm">${fmt(G.players[i].round)} Fr.</span><span class="bk">Kasse ${fmt(G.players[i].bank)}</span></div>`).join('');
    }

    function say(text) { $('msg').innerHTML = text; }

    function controls() {
        const me = G.turn === 0 && !G.busy && !G.solved;
        const cons = hidden().some(c => CONS.includes(c)), vows = hidden().some(c => VOWELS.includes(c));
        $('spinBtn').disabled = !me || G.phase !== 'turn' || !cons;
        $('buyBtn').disabled = !me || G.phase !== 'turn' || !vows || G.players[0].round < VOWEL_PRICE;
        $('solveBtn').disabled = !me || G.phase !== 'turn';
        $('buyBtn').textContent = `🅰 Vokal chaufe (${VOWEL_PRICE})`;
    }

    // ---------- flow ----------
    function newGame() {
        G = { round: 0, phrases: shuffle(PHRASES.slice()), players: PLAYERS.map(() => ({ round: 0, bank: 0 })), turn: 0 };
        showOverlay(null);
        renderKeys();
        nextRound();
    }

    function nextRound() {
        if (G.round >= ROUNDS) return finish();
        const [cat, phrase] = G.phrases[G.round];
        G.round++;
        Object.assign(G, { cat, phrase, guessed: new Set(), solved: false, busy: false, phase: 'turn', value: 0 });
        G.players.forEach(p => (p.round = 0));
        G.turn = (G.round - 1) % PLAYERS.length;
        $('roundNo').textContent = `Rundi ${G.round} vo ${ROUNDS}`;
        renderBoard(); renderPlayers(); setKeys(null);
        say(`Neui Rundi! ${PLAYERS[G.turn].icon} <b>${PLAYERS[G.turn].name}</b> faht aa.`);
        turnStart();
    }

    function turnStart() {
        G.phase = 'turn';
        renderPlayers(); controls();
        if (PLAYERS[G.turn].cpu) cpuTurn();
        else say(`Du bisch dra: <b>dräie</b>, <b>Vokal chaufe</b> oder <b>löse</b>.`);
    }

    function nextPlayer(text) {
        G.turn = (G.turn + 1) % PLAYERS.length;
        G.phase = 'turn';
        say(`${text} Jetzt isch ${PLAYERS[G.turn].icon} <b>${PLAYERS[G.turn].name}</b> dra.`);
        setKeys(null);
        setTimeout(turnStart, 900);
    }

    async function spin() {
        G.busy = true; G.phase = 'spinning'; controls(); setKeys(null);
        say(`${PLAYERS[G.turn].icon} ${PLAYERS[G.turn].name} dräit …`);
        const v = await spinWheel();
        G.busy = false;
        const p = G.players[G.turn];
        if (v === 'CHOLE') { p.round = 0; Sound.sad && Sound.sad(); vibrate([60, 40, 60]); renderPlayers(); nextPlayer('⚫ <b>Chole!</b> S Rundegeld isch weg.'); return null; }
        if (v === 'USGSETZT') { Sound.note(200, 0, 0.3, 0.08, 'square', 120); nextPlayer('⛔ <b>Usgsetzt!</b>'); return null; }
        G.value = v; G.phase = 'cons';
        return v;
    }

    function reveal(ch) {
        G.guessed.add(ch);
        renderBoard();
        const n = count(ch);
        if (n) { const tiles = [...document.querySelectorAll('.tile')].filter(t => t.textContent === ch); tiles.forEach((t, i) => setTimeout(() => t.classList.add('flip'), i * 120)); }
        return n;
    }

    function pickLetter(ch) {
        if (G.turn !== 0 || G.busy) return;
        if (G.phase === 'cons' && CONS.includes(ch)) consonant(ch);
        else if (G.phase === 'vowel' && VOWELS.includes(ch)) vowel(ch);
    }

    function consonant(ch) {
        setKeys(null);
        const n = reveal(ch), p = G.players[G.turn], who = PLAYERS[G.turn];
        if (n) {
            p.round += G.value * n;
            Sound.chime(); vibrate(20);
            renderPlayers();
            say(`${who.icon} ${who.name}: «${ch}» – ${n}× gfunde! +${fmt(G.value * n)} Fr.`);
            if (!hidden().length) return mustSolve();
            G.phase = 'turn';
            if (who.cpu) setTimeout(cpuTurn, 1100); else controls();
        } else {
            Sound.note(196, 0, 0.2, 0.08, 'square', 130);
            nextPlayer(`${who.icon} ${who.name}: «${ch}» isch leider nöd drin.`);
        }
    }

    function buyVowel() {
        if (G.players[G.turn].round < VOWEL_PRICE) return;
        G.phase = 'vowel';
        controls();
        setKeys('vowel');
        say('Weli Vokal wotsch chaufe?');
    }
    function vowel(ch) {
        setKeys(null);
        const p = G.players[G.turn], who = PLAYERS[G.turn];
        p.round -= VOWEL_PRICE;
        const n = reveal(ch);
        renderPlayers();
        if (n) {
            Sound.chime();
            say(`${who.icon} ${who.name} chauft «${ch}» – ${n}× drin.`);
            if (!hidden().length) return mustSolve();
            G.phase = 'turn';
            if (who.cpu) setTimeout(cpuTurn, 1100); else controls();
        } else nextPlayer(`${who.icon} ${who.name} chauft «${ch}» – nöd drin.`);
    }

    function mustSolve() {
        G.phase = 'turn';
        say(`Alli Buechstabe sind ufdeckt – ${PLAYERS[G.turn].icon} ${PLAYERS[G.turn].name} löst!`);
        setTimeout(() => winRound(G.turn), 1000);
    }

    function trySolve(text) {
        if (norm(text) === norm(G.phrase)) winRound(G.turn);
        else { Sound.note(196, 0, 0.25, 0.08, 'square', 130); nextPlayer(`❌ «${text}» isch falsch.`); }
    }

    function winRound(i) {
        G.solved = true;
        const p = G.players[i];
        const won = Math.max(p.round, 1000);
        p.bank += won;
        renderBoard(); renderPlayers(); setKeys(null); controls();
        if (i === 0) { Sound.jingle(); vibrate([30, 40, 80]); } else Sound.note(330, 0, 0.3, 0.06, 'triangle');
        say(`🎉 ${PLAYERS[i].icon} <b>${PLAYERS[i].name}</b> het glöst und gwünnt ${fmt(won)} Fr.!`);
        setTimeout(() => {
            $('roundTitle').textContent = `${PLAYERS[i].icon} ${PLAYERS[i].name} löst d Rundi ${G.round}!`;
            $('roundText').textContent = `«${G.phrase}» – ${G.players.map((q, k) => `${PLAYERS[k].icon} ${fmt(q.bank)}`).join(' · ')}`;
            $('nextRoundBtn').textContent = G.round < ROUNDS ? '▶ Nächschti Rundi' : '🏁 Uswertig';
            showOverlay($('roundOverlay'));
        }, 1800);
    }

    function finish() {
        const mine = G.players[0].bank, bestOther = Math.max(...G.players.slice(1).map(p => p.bank));
        const best = store.get('staerneRad.best', 0), rec = mine > best;
        if (rec) store.set('staerneRad.best', mine);
        $('overTitle').textContent = mine > bestOther ? '🏆 Du hesch gwunne!' : mine === bestOther ? '🤝 Unentschiede!' : '😅 Nächschts Mal!';
        $('overScore').textContent = `${fmt(mine)} Fr.`;
        $('overText').textContent = G.players.map((p, k) => `${PLAYERS[k].icon} ${PLAYERS[k].name}: ${fmt(p.bank)} Fr.`).join(' · ') + (rec && mine ? ' · Neue Rekord!' : '');
        Kit.Scores.show($('overScores'), GAME, mine, mine > bestOther ? 1 : 0, 'Fr.');
        showOverlay($('overOverlay'));
    }

    // ---------- CPU ----------
    async function cpuTurn() {
        if (G.solved) return;
        const i = G.turn, me = PLAYERS[i], p = G.players[i];
        G.busy = true; controls();
        await sleep(900);
        const hid = hidden(), letters = norm(G.phrase).length;
        const shown = [...norm(G.phrase)].filter(c => G.guessed.has(c)).length / letters;
        // solve when most of the phrase is visible
        if (shown > 0.72 && Math.random() < 0.35 + shown * 0.4) {
            say(`${me.icon} ${me.name}: «Ich möcht löse!»`);
            await sleep(1200);
            G.busy = false;
            return winRound(i);
        }
        const consLeft = hid.filter(c => CONS.includes(c)), vowLeft = hid.filter(c => VOWELS.includes(c));
        if ((!consLeft.length || (vowLeft.length && p.round >= VOWEL_PRICE && Math.random() < 0.3)) && vowLeft.length && p.round >= VOWEL_PRICE) {
            G.busy = false;
            const ch = Math.random() < 0.8 ? vowLeft[Math.floor(Math.random() * vowLeft.length)] : pickAny(VOWELS);
            say(`${me.icon} ${me.name} chauft en Vokal …`);
            await sleep(700);
            return vowel(ch);
        }
        if (!consLeft.length) { G.busy = false; return winRound(i); }
        G.busy = false;
        const v = await spin();
        if (v === null) return;
        G.busy = true;
        await sleep(800);
        G.busy = false;
        const ch = Math.random() < me.skill ? consLeft.sort((a, b) => FREQ.indexOf(a) - FREQ.indexOf(b))[0] : pickAny(CONS);
        consonant(ch);
    }
    function pickAny(set) {
        const free = [...set].filter(c => !G.guessed.has(c)).sort((a, b) => FREQ.indexOf(a) - FREQ.indexOf(b));
        return free[Math.min(free.length - 1, Math.floor(Math.random() * Math.min(8, free.length)))];
    }

    // ---------- buttons ----------
    $('spinBtn').addEventListener('click', async () => {
        const v = await spin();
        if (v === null) return;
        say(`${typeof v === 'number' && v >= 2000 ? '⭐ ' : ''}<b>${fmt(v)} Fr.</b> pro Buechstabe – wähl en Konsonant!`);
        setKeys('cons');
    });
    $('buyBtn').addEventListener('click', buyVowel);
    $('solveBtn').addEventListener('click', () => { G.phase = 'solve'; controls(); $('solveIn').value = ''; showOverlay($('solveOverlay')); setTimeout(() => $('solveIn').focus(), 50); });
    $('solveOk').addEventListener('click', () => { showOverlay(null); trySolve($('solveIn').value); });
    $('solveCancel').addEventListener('click', () => { showOverlay(null); G.phase = 'turn'; controls(); });
    $('solveIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('solveOk').click(); });
    $('playBtn').addEventListener('click', newGame);
    $('againBtn').addEventListener('click', newGame);
    $('nextRoundBtn').addEventListener('click', () => { showOverlay(null); nextRound(); });
    document.addEventListener('keydown', e => {
        if (!G || e.target.tagName === 'INPUT' || G.turn !== 0) return;
        const ch = e.key.toUpperCase();
        if (/^[A-ZÄÖÜ]$/.test(ch)) pickLetter(ch);
    });

    function sizeWheel() {
        const s = Math.round(Math.min(340, $('wheelBox').clientWidth) * Math.min(2, window.devicePixelRatio || 1));
        wc.width = wc.height = s;
        drawWheel();
    }
    addEventListener('resize', sizeWheel);

    Kit.init();
    sizeWheel();
    if (document.fonts) document.fonts.ready.then(drawWheel);
    $('record').textContent = store.get('staerneRad.best', 0) ? `Din Rekord: ${fmt(store.get('staerneRad.best', 0))} Fr.` : '';
})();
