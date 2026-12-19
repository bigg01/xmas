// D Wiehnachts-Million – a quiz-ladder game: 12 questions from 100 to 1'000'000 Franke, getting harder.
// Safety steps keep the money won; you can stop any time. Jokers: 50:50, "Frog d Stube" (family poll),
// "Samichlaus-Tipp" (a guess that gets less reliable on harder questions).
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const LADDER = [100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000, 250000, 1000000];
const SAFE = new Set([3, 6]);              // indexes of 1'000 and 10'000
const TIER_OF = i => (i < 3 ? 0 : i < 6 ? 1 : i < 9 ? 2 : 3);
const RELIABLE = [0.95, 0.85, 0.7, 0.55];  // Samichlaus and the family get less sure

// [question, right answer, ...wrong answers] by tier
const TIERS = [[
    ['Wievill Bei hät e Spinne?', '8', '6', '10', '12'],
    ['Weli Farb hät de Mantel vom Samichlaus?', 'Rot', 'Grüen', 'Blau', 'Gälb'],
    ['Wie heisst d Bundesstadt vo de Schwiiz?', 'Bern', 'Zürich', 'Genf', 'Basel'],
    ['Wievill Täg hät de Dezämber?', '31', '30', '28', '32'],
    ['Was isch es Mailänderli?', 'Es Guetzli', 'En Stadtteil vo Mailand', 'En Tanz', 'Es Auto'],
    ['Weles Tier ziet de Schlitte vom Wiehnachtsmaa?', 'S Rentier', 'S Ross', 'De Hund', 'De Esel'],
    ['Wievill Cherze hät en Adväntschranz?', '4', '3', '5', '7'],
    ['Was isch gfrorns Wasser?', 'Iis', 'Dampf', 'Nebel', 'Räge'],
    ['Weli Jahresziit chunnt nach em Herbst?', 'Winter', 'Früehlig', 'Summer', 'Herbst nomal'],
    ['Wievill Minute hät e Stund?', '60', '100', '24', '30'],
    ['Mit was tunkt mer s Brot is Fondue?', 'Mit ere Fonduegable', 'Mit emne Löffel', 'Mit Stäbli', 'Mit em Mässer'],
    ['Was hanget zoberst am Christbaum?', 'En Stärn', 'En Socke', 'En Schlüssel', 'En Rüebli'],
    ['Wie heisst s Brotmanndli zum Samichlaus?', 'Grittibänz', 'Zopfmaa', 'Brötli-Hans', 'Lebkuecheli'],
    ['Wievill Bei hät es Insekt?', '6', '4', '8', '10'],
], [
    ['Am welem Tag chunnt de Samichlaus?', '6. Dezämber', '24. Dezämber', '1. Dezämber', '13. Dezämber'],
    ['Wievill Landessprache hät d Schwiiz?', '4', '3', '2', '5'],
    ['Wievill Kantön hät d Schwiiz?', '26', '23', '24', '28'],
    ['Wer begleitet de Samichlaus i de Schwiiz?', 'De Schmutzli', 'De Krampus', 'De Knecht Ruprecht', 'S Christchindli'],
    ['Us welem Land chunnt de Panettone?', 'Italie', 'Frankriich', 'Spanie', 'Österriich'],
    ['Weli Planet isch am nöchschte bi de Sunne?', 'Merkur', 'Venus', 'Mars', 'Jupiter'],
    ['Wievill Spieler vo eim Team stönd bim Fuessball uf em Fäld?', '11', '10', '9', '12'],
    ['Weli Stadt isch bekannt für d Läckerli?', 'Basel', 'Bern', 'Luzern', 'St. Galle'],
    ['Was fiired mer i de Schwiiz am 1. Auguscht?', 'De Nationalfiirtag', 'S Erntedankfescht', 'D Fasnacht', 'De Bärchtelistag'],
    ['Weles isch de gröscht See, wo ganz i de Schwiiz liit?', 'Neueburgersee', 'Genfersee', 'Bodesee', 'Vierwaldstättersee'],
    ['Was isch H₂O?', 'Wasser', 'Salz', 'Suurstoff', 'Zucker'],
    ['Weli Währig hät Japan?', 'Yen', 'Won', 'Yuan', 'Ringgit'],
    ['Wie heisst de gröscht Planet vom Sunnesystem?', 'Jupiter', 'Saturn', 'Neptun', 'Uranus'],
    ['Weles Land hät s Fondue «Moitié-moitié» bekannt gmacht?', 'D Schwiiz', 'Italie', 'Dütschland', 'Belgie'],
], [
    ['I welem Jahr isch d Eidgenosseschaft traditionell gründet worde?', '1291', '1315', '1499', '1848'],
    ['Weles chemische Element hät s Zeiche «Au»?', 'Gold', 'Silber', 'Aluminium', 'Argon'],
    ['Wer hät d Melodie vo «Stille Nacht» komponiert?', 'Franz Xaver Gruber', 'Joseph Mohr', 'Johann Sebastian Bach', 'Wolfgang Amadeus Mozart'],
    ['Weli Stadt isch de Sitz vom Internationale Olympische Komitee?', 'Lausanne', 'Genf', 'Züri', 'Paris'],
    ['Weles isch de längscht Iisebahntunnel vo de Wält?', 'Gotthard-Basistunnel', 'Simplontunnel', 'Eurotunnel', 'Seikan-Tunnel'],
    ['Wer hät a de Relativitätstheorie gschaffet, wo-n-er z Bern gwohnt hät?', 'Albert Einstein', 'Isaac Newton', 'Niels Bohr', 'Max Planck'],
    ['Weles Land hät sit 2023 am meischte Iiwohner?', 'Indie', 'China', 'USA', 'Indonesie'],
    ['Weles Element hät d Ordnigszahl 1?', 'Wasserstoff', 'Helium', 'Suurstoff', 'Kohlestoff'],
    ['Wer hät «E Wiehnachtsgschicht» mit em Ebenezer Scrooge gschribe?', 'Charles Dickens', 'Mark Twain', 'Oscar Wilde', 'Jane Austen'],
    ['Wie heisst d Hauptstadt vo Australie?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
    ['Wie heisst de höchst Bärg vo Afrika?', 'Kilimandscharo', 'Mount Kenya', 'Atlas', 'Ruwenzori'],
    ['Wer isch 1961 als erschte Mänsch is Weltall gfloge?', 'Juri Gagarin', 'Neil Armstrong', 'Alan Shepard', 'John Glenn'],
    ['Wie heisst de höchst Bärg vo de Schwiiz?', 'Dufourspitze', 'Matterhorn', 'Dom', 'Weisshorn'],
    ['Wer hät de Nussknacker-Ballett komponiert?', 'Pjotr Tschaikowski', 'Sergei Prokofjew', 'Igor Strawinsky', 'Johann Strauss'],
], [
    ['I welem Jahr händ d Schwiizer Fraue s Stimmrächt uf Bundesebeni becho?', '1971', '1959', '1981', '1990'],
    ['I welem Jahr isch d Schwiiz de UNO biträte?', '2002', '1945', '1992', '2010'],
    ['Wer hät 1865 als erschte s Matterhorn bestiege?', 'Edward Whymper', 'Horace-Bénédict de Saussure', 'Jean-Antoine Carrel', 'Alexander Seiler'],
    ['I welem Jahr isch de Gotthard-Basistunnel eröffnet worde?', '2016', '2007', '2012', '2020'],
    ['Wie hoch isch d Dufourspitze ungefähr?', '4634 m', '4478 m', '4810 m', '4545 m'],
    ['Wer hät 1901 zäme mit em Frédéric Passy de erscht Friedensnobelpriis becho?', 'Henri Dunant', 'Alfred Nobel', 'Bertha von Suttner', 'Guillaume-Henri Dufour'],
    ['Wievill Chnoche hät en erwachsene Mänsch ungefähr?', '206', '186', '250', '312'],
    ['Wie schnäll isch s Liecht ungefähr?', '300’000 km pro Sekunde', '30’000 km pro Sekunde', '3 Millione km pro Sekunde', '1’000 km pro Sekunde'],
    ['I welem Jahr isch d Bundesverfassig vom moderne Schwiizer Bundesstaat in Chraft trätte?', '1848', '1798', '1874', '1815'],
    ['Wie heisst d Hauptstadt vom Kanton Graubünde?', 'Chur', 'Davos', 'St. Moritz', 'Ilanz'],
    ['Weles Tier isch s Wappetier vom Kanton Uri?', 'De Stier', 'De Bär', 'De Steibock', 'De Adler'],
    ['Wer hät s Rote Chrüz gründet?', 'Henri Dunant', 'Florence Nightingale', 'Guillaume-Henri Dufour', 'Johann Heinrich Pestalozzi'],
    ['I welem Jahrhundert isch de Brauch vom gschmückte Christbaum i de Schwiiz verbreitet worde?', 'Im 19. Jahrhundert', 'Im 15. Jahrhundert', 'Im 17. Jahrhundert', 'Im 20. Jahrhundert'],
]];

const game = {
    state: 'title', step: 0, q: null, answers: [], removed: new Set(), locked: false,
    jokers: { half: true, poll: true, chlaus: true }, won: 0, used: new Set(),
    best: store.get('wiehnachtsMillion.best', 0),
};

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}
const money = n => `${fmt(n)} Fr.`;
const safeWin = () => { let w = 0; for (let i = 0; i < game.step; i++) if (SAFE.has(i)) w = LADDER[i]; return w; };

function newGame() {
    Sound.unlock();
    Object.assign(game, { state: 'play', step: 0, jokers: { half: true, poll: true, chlaus: true }, won: 0, used: new Set() });
    showOverlay(null);
    buildLadder();
    ask();
}

function ask() {
    const pool = TIERS[TIER_OF(game.step)].filter(q => !game.used.has(q[0]));
    const q = pool[Math.floor(Math.random() * pool.length)];
    game.used.add(q[0]);
    game.q = q;
    game.answers = shuffle(q.slice(1).map((text, k) => ({ text, ok: k === 0 })));
    game.removed = new Set();
    game.locked = false;
    $('qHead').textContent = `Frog ${game.step + 1} · um ${money(LADDER[game.step])}`;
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
    $('stopBtn').textContent = game.step ? `🏳 Uufhöre mit ${money(LADDER[game.step - 1])}` : '🏳 Uufhöre';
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
        flash(`Richtig! ${money(game.won)}` + (SAFE.has(game.step) ? ' – gsicheret! 🔒' : ''), 'good');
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
        flash('Leider falsch!', 'bad');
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
    if (record) { game.best = s; store.set('wiehnachtsMillion.best', s); }
    updateHud();
    $('overTitle').textContent = how === 'million' ? 'Wiehnachts-Millionär:in! 🎉' : how === 'stop' ? 'Klug ufghört! 🏳' : s ? 'Uf de Sicherheitsstufe glandet' : 'Schad! ❄️';
    $('overScore').textContent = money(s);
    $('overText').textContent = how === 'million' ? 'Alli 12 Froge richtig – s Christchindli isch beidruckt!'
        : `Bis Frog ${game.step + 1} cho` + (record ? ' · neue persönliche Rekord' : '');
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'wiehnachts-million', s, game.step + (how === 'million' ? 1 : 0), 'Franke');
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
    // the right answer gets a share that shrinks on harder questions; sometimes the family is simply wrong
    const votes = {};
    let favourite = Math.random() < p ? ok : live.filter(k => k !== ok)[Math.floor(Math.random() * (live.length - 1))];
    for (const k of live) votes[k] = Math.random() * 20 + 5;
    votes[favourite] += 40 + p * 40;
    const sum = live.reduce((a, k) => a + votes[k], 0);
    const box = $('poll');
    box.textContent = '';
    const h = document.createElement('div');
    h.className = 'phead';
    h.textContent = '👨‍👩‍👧‍👦 D Stube stimmt ab:';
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
    const letter = 'ABCD'[guess];
    const lines = t === 0 ? [`Ho ho ho, das isch eifach: ${letter}!`, `Das weiss doch jedes Chind: ${letter}.`]
        : t === 1 ? [`Ich bi zimli sicher, es isch ${letter}.`, `Mmh … ich würd ${letter} säge.`]
        : t === 2 ? [`Puh, schwirig … ich tippe uf ${letter}, aber ohni Garantie.`, `De Schmutzli meint ${letter}. Ich glaub's au, öppe.`]
        : [`Oje, das hämmer i de Chlausschuel nie gha. Villicht ${letter}?`, `Ehrlich gseit: kei Ahnig. Wenn ich müesst: ${letter}.`];
    const el = $('chlausSays');
    el.textContent = '🎅 ' + lines[Math.floor(Math.random() * lines.length)];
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
